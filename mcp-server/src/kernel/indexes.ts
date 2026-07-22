import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readFile,
  realpath,
  rename,
  rm
} from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJson, sha256Canonical } from "./canonicalJson.js";
import { KERNEL_SCHEMA_VERSION } from "./constants.js";
import type {
  ExpressionIndex,
  GeneIndexRecord,
  IndexReadResult,
  KernelIndexPaths,
  KernelState,
  LedgerHead,
  PhenotypeIndex
} from "./types.js";

const EXPRESSION_INDEX_FILENAME = "expression-v1.json";
const PHENOTYPE_INDEX_FILENAME = "phenotype-v1.json";
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const WINDOWS_RETRY_LIMIT = 8;
const WINDOWS_RETRY_MS = 10;
const WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES = new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);

interface IndexFileHandle {
  writeFile(data: string | Uint8Array, encoding?: BufferEncoding): Promise<void>;
  sync(): Promise<void>;
  close(): Promise<void>;
}

export interface IndexFileOperations {
  open: (path: string, flags: string) => Promise<IndexFileHandle>;
  rename: (source: string, target: string) => Promise<void>;
  rm: (path: string, options?: { force?: boolean }) => Promise<void>;
  mkdir: (path: string) => Promise<void>;
  sync_directory: (path: string) => Promise<void>;
}

export function buildExpressionIndex(
  state: KernelState,
  head: LedgerHead | string
): ExpressionIndex {
  const projectId = requireProjectId(state);
  const genes = [...state.genotype.genes.values()]
    .filter((gene) => gene.status !== "erased")
    .map((gene): GeneIndexRecord => {
      const payloadHash = gene.lineage.payload_hashes.at(-1);
      if (!payloadHash || !HASH_PATTERN.test(payloadHash)) {
        throw new Error(`INDEX_GENE_PAYLOAD_HASH_INVALID:${gene.gene_id}`);
      }
      return {
        gene_id: gene.gene_id,
        semantic_key: gene.semantic_key,
        kind: gene.kind,
        status: gene.status,
        scope: cloneScope(gene.scope),
        expression_predicates: {
          task_kinds: [...gene.expression_predicates.task_kinds],
          operations: [...gene.expression_predicates.operations]
        },
        regulates: [...gene.regulates],
        relationships: gene.lineage.relationships.map((relationship) => ({ ...relationship })),
        git_anchor: gene.git_anchor,
        payload_hash: payloadHash,
        constraint_hash: sha256Canonical({
          kind: gene.kind,
          statement: gene.statement,
          scope: gene.scope,
          expression_predicates: gene.expression_predicates,
          regulates: gene.regulates
        })
      };
    })
    .sort(compareGeneRecords);

  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: projectId,
    source_head_hash: headHash(head),
    genes
  };
}

export function buildPhenotypeIndex(
  state: KernelState,
  head: LedgerHead | string
): PhenotypeIndex {
  const observations = [...state.phenotype.observations.values()]
    .map((observation) => ({
      observation_id: observation.observation_id,
      fact_type: observation.fact_type,
      paths: [...observation.paths],
      git_anchor: observation.git_anchor
    }))
    .sort((left, right) => compareText(left.observation_id, right.observation_id));
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: requireProjectId(state),
    source_head_hash: headHash(head),
    observations
  };
}

export async function readExpressionIndex(
  paths: KernelIndexPaths,
  expectedHead: string
): Promise<IndexReadResult<ExpressionIndex>> {
  return readIndex(
    resolve(paths.project_storage_root),
    EXPRESSION_INDEX_FILENAME,
    expectedHead,
    parseExpressionIndex
  );
}

export async function readPhenotypeIndex(
  paths: KernelIndexPaths,
  expectedHead: string
): Promise<IndexReadResult<PhenotypeIndex>> {
  return readIndex(
    resolve(paths.project_storage_root),
    PHENOTYPE_INDEX_FILENAME,
    expectedHead,
    parsePhenotypeIndex
  );
}

export async function writeIndexesAtomically(
  paths: KernelIndexPaths,
  state: KernelState,
  head: LedgerHead,
  overrides: Partial<IndexFileOperations> = {}
): Promise<void> {
  const operations = indexFileOperations(overrides);
  const root = resolve(paths.project_storage_root);
  const directory = containedPath(root, "indexes");
  const expression = buildExpressionIndex(state, head);
  const phenotype = buildPhenotypeIndex(state, head);
  const publications = [
    {
      target: containedPath(root, "indexes", EXPRESSION_INDEX_FILENAME),
      bytes: Buffer.from(`${canonicalJson(expression)}\n`, "utf8")
    },
    {
      target: containedPath(root, "indexes", PHENOTYPE_INDEX_FILENAME),
      bytes: Buffer.from(`${canonicalJson(phenotype)}\n`, "utf8")
    }
  ];

  const temporaries: string[] = [];
  try {
    await ensureSafeIndexParent(root, directory, operations);
    for (const publication of publications) {
      await assertSafeIndexParent(root, directory);
      const temporary = containedPath(
        root,
        "indexes",
        `.${publication.target.split(/[\\/]/).at(-1)}.${process.pid}.${randomUUID()}.tmp`
      );
      temporaries.push(temporary);
      await writeSynced(temporary, publication.bytes, operations);
    }
    for (let index = 0; index < publications.length; index += 1) {
      await assertSafeIndexParent(root, directory);
      await assertReplaceableIndexTarget(publications[index].target);
      await retryWindowsOperation(() => operations.rename(
        temporaries[index],
        publications[index].target
      ));
      temporaries[index] = "";
      await assertSafeIndexParent(root, directory);
      await assertRegularIndexFile(publications[index].target);
    }
    await assertSafeIndexParent(root, directory);
    await operations.sync_directory(directory);
    await assertSafeIndexParent(root, directory);
    await operations.sync_directory(root);
  } catch (error) {
    const cleanupErrors: unknown[] = [];
    for (const temporary of temporaries) {
      if (!temporary) continue;
      try {
        await assertSafeIndexParent(root, directory);
        await retryWindowsOperation(() => operations.rm(temporary, { force: true }));
      } catch (cleanupError) {
        cleanupErrors.push(cleanupError);
      }
    }
    const suffix = cleanupErrors.length === 0
      ? ""
      : `; index temporary cleanup failed: ${cleanupErrors.map(messageFrom).join("; ")}`;
    throw new Error(`Failed to publish kernel indexes: ${messageFrom(error)}${suffix}`, {
      cause: error
    });
  }
}

async function readIndex<T>(
  root: string,
  filename: string,
  expectedHead: string,
  parse: (value: unknown) => T & { source_head_hash: string }
): Promise<IndexReadResult<T>> {
  const directory = containedPath(root, "indexes");
  const parentStatus = await inspectIndexParent(root, directory);
  if (parentStatus !== "ok") {
    return { status: parentStatus, index: null };
  }
  const path = containedPath(root, "indexes", filename);
  try {
    const metadata = await lstat(path);
    if (!metadata.isFile() || metadata.isSymbolicLink()) {
      return { status: "invalid", index: null };
    }
    const raw = await readFile(path, "utf8");
    if (await inspectIndexParent(root, directory) !== "ok") {
      return { status: "invalid", index: null };
    }
    const afterRead = await lstat(path);
    if (!afterRead.isFile() || afterRead.isSymbolicLink()) {
      return { status: "invalid", index: null };
    }
    const parsed = parse(JSON.parse(raw));
    if (raw !== `${canonicalJson(parsed)}\n`) return { status: "invalid", index: null };
    if (parsed.source_head_hash !== expectedHead) return { status: "stale", index: null };
    return { status: "ok", index: parsed };
  } catch (error) {
    return isNodeError(error, "ENOENT")
      ? { status: "missing", index: null }
      : { status: "invalid", index: null };
  }
}

async function ensureSafeIndexParent(
  root: string,
  directory: string,
  operations: IndexFileOperations
): Promise<void> {
  await ensurePlainDirectory(root, "project storage root", operations);
  await assertPlainDirectory(root, "project storage root");
  await ensurePlainDirectory(directory, "kernel indexes directory", operations);
  await assertSafeIndexParent(root, directory);
}

async function ensurePlainDirectory(
  path: string,
  label: string,
  operations: IndexFileOperations
): Promise<void> {
  try {
    await assertPlainDirectory(path, label);
    return;
  } catch (error) {
    if (!isNodeError(error, "ENOENT")) throw error;
  }
  await operations.mkdir(path);
  await assertPlainDirectory(path, label);
}

async function assertSafeIndexParent(root: string, directory: string): Promise<void> {
  await assertPlainDirectory(root, "project storage root");
  await assertPlainDirectory(directory, "kernel indexes directory");
  const [actualRoot, actualDirectory] = await Promise.all([
    realpath(root),
    realpath(directory)
  ]);
  const relativeDirectory = relative(actualRoot, actualDirectory);
  const normalizedDirectory = process.platform === "win32"
    ? relativeDirectory.toLowerCase()
    : relativeDirectory;
  if (normalizedDirectory !== "indexes") {
    throw new Error("Kernel indexes directory escapes the real project storage root.");
  }
}

async function inspectIndexParent(
  root: string,
  directory: string
): Promise<"ok" | "missing" | "invalid"> {
  try {
    await assertSafeIndexParent(root, directory);
    return "ok";
  } catch (error) {
    return isNodeError(error, "ENOENT") ? "missing" : "invalid";
  }
}

async function assertPlainDirectory(path: string, label: string): Promise<void> {
  const metadata = await lstat(path);
  if (!metadata.isDirectory() || metadata.isSymbolicLink()) {
    throw new Error(`${label} must be a plain directory.`);
  }
}

async function assertReplaceableIndexTarget(path: string): Promise<void> {
  try {
    await assertRegularIndexFile(path);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return;
    throw error;
  }
}

async function assertRegularIndexFile(path: string): Promise<void> {
  const metadata = await lstat(path);
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error("Kernel index target must be a regular file.");
  }
}

function parseExpressionIndex(value: unknown): ExpressionIndex {
  const index = exactRecord(
    value,
    ["genes", "project_id", "schema_version", "source_head_hash"],
    "expression index"
  );
  if (index.schema_version !== KERNEL_SCHEMA_VERSION) throw new Error("Invalid expression index schema.");
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: requiredString(index.project_id, "expression index project_id"),
    source_head_hash: requiredString(index.source_head_hash, "expression index source_head_hash"),
    genes: parseArray(index.genes, "expression index genes", parseGeneIndexRecord)
  };
}

function parseGeneIndexRecord(value: unknown): GeneIndexRecord {
  const record = exactRecord(value, [
    "constraint_hash",
    "expression_predicates",
    "gene_id",
    "git_anchor",
    "kind",
    "payload_hash",
    "regulates",
    "relationships",
    "scope",
    "semantic_key",
    "status"
  ], "gene index record");
  const kind = requiredString(record.kind, "gene index kind") as GeneIndexRecord["kind"];
  if (!["hard_constraint", "contract", "decision", "invariant", "preference"].includes(kind)) {
    throw new Error("Invalid gene index kind.");
  }
  const status = requiredString(record.status, "gene index status") as GeneIndexRecord["status"];
  if (!["active", "recessive", "superseded", "revoked", "erased"].includes(status)) {
    throw new Error("Invalid gene index status.");
  }
  const scope = exactRecord(record.scope, ["modules", "paths"], "gene index scope");
  const predicates = exactRecord(
    record.expression_predicates,
    ["operations", "task_kinds"],
    "gene index predicates"
  );
  return {
    gene_id: requiredString(record.gene_id, "gene index gene_id"),
    semantic_key: requiredString(record.semantic_key, "gene index semantic_key"),
    kind,
    status,
    scope: {
      paths: stringArray(scope.paths, "gene index paths"),
      modules: stringArray(scope.modules, "gene index modules")
    },
    expression_predicates: {
      task_kinds: stringArray(predicates.task_kinds, "gene index task kinds"),
      operations: stringArray(predicates.operations, "gene index operations")
    },
    regulates: stringArray(record.regulates, "gene index regulates"),
    relationships: parseArray(record.relationships, "gene index relationships", (item) => {
      const relationship = exactRecord(item, ["gene_id", "type"], "gene index relationship");
      const type = requiredString(relationship.type, "gene index relationship type") as GeneIndexRecord["relationships"][number]["type"];
      if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(type)) {
        throw new Error("Invalid gene index relationship type.");
      }
      return {
        gene_id: requiredString(relationship.gene_id, "gene index relationship gene_id"),
        type
      };
    }),
    git_anchor: nullableString(record.git_anchor, "gene index git_anchor"),
    payload_hash: requiredHash(record.payload_hash, "gene index payload_hash"),
    constraint_hash: requiredHash(record.constraint_hash, "gene index constraint_hash")
  };
}

function parsePhenotypeIndex(value: unknown): PhenotypeIndex {
  const index = exactRecord(
    value,
    ["observations", "project_id", "schema_version", "source_head_hash"],
    "phenotype index"
  );
  if (index.schema_version !== KERNEL_SCHEMA_VERSION) throw new Error("Invalid phenotype index schema.");
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: requiredString(index.project_id, "phenotype index project_id"),
    source_head_hash: requiredString(index.source_head_hash, "phenotype index source_head_hash"),
    observations: parseArray(index.observations, "phenotype observations", (item) => {
      const observation = exactRecord(
        item,
        ["fact_type", "git_anchor", "observation_id", "paths"],
        "phenotype observation"
      );
      return {
        observation_id: requiredString(observation.observation_id, "phenotype observation_id"),
        fact_type: requiredString(observation.fact_type, "phenotype fact_type"),
        paths: stringArray(observation.paths, "phenotype paths"),
        git_anchor: nullableString(observation.git_anchor, "phenotype git_anchor")
      };
    })
  };
}

function indexFileOperations(overrides: Partial<IndexFileOperations>): IndexFileOperations {
  return {
    open: overrides.open ?? (async (path, flags) => open(path, flags)),
    rename: overrides.rename ?? (async (source, target) => rename(source, target)),
    rm: overrides.rm ?? (async (path, options) => rm(path, options)),
    mkdir: overrides.mkdir ?? (async (path) => { await mkdir(path, { recursive: true }); }),
    sync_directory: overrides.sync_directory ?? syncDirectory
  };
}

async function writeSynced(
  path: string,
  bytes: Buffer,
  operations: IndexFileOperations
): Promise<void> {
  let handle: IndexFileHandle | undefined;
  let primaryError: unknown;
  try {
    handle = await operations.open(path, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
  } catch (error) {
    primaryError = error;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (error) {
      if (!primaryError) primaryError = error;
    }
  }
  if (primaryError) throw primaryError;
}

async function syncDirectory(path: string): Promise<void> {
  let handle;
  let primaryError: unknown;
  try {
    handle = await open(path, "r");
    await handle.sync();
  } catch (error) {
    if (!isUnsupportedWindowsDirectorySyncError(error)) primaryError = error;
  }
  if (handle) {
    try {
      await handle.close();
    } catch (error) {
      if (!primaryError) primaryError = error;
    }
  }
  if (primaryError) throw primaryError;
}

async function retryWindowsOperation(operation: () => Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error) {
      if (!isTransientWindowsContention(error) || attempt >= WINDOWS_RETRY_LIMIT - 1) throw error;
      await delay(WINDOWS_RETRY_MS);
    }
  }
}

function requireProjectId(state: KernelState): string {
  if (!state.project_id) throw new Error("INDEX_PROJECT_ID_MISSING");
  return state.project_id;
}

function headHash(head: LedgerHead | string): string {
  return typeof head === "string" ? head : head.event_hash;
}

function cloneScope(scope: GeneIndexRecord["scope"]): GeneIndexRecord["scope"] {
  return { paths: [...scope.paths], modules: [...scope.modules] };
}

function compareGeneRecords(left: GeneIndexRecord, right: GeneIndexRecord): number {
  return compareText(left.semantic_key, right.semantic_key)
    || compareText(left.gene_id, right.gene_id);
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function containedPath(root: string, ...parts: string[]): string {
  const target = resolve(root, ...parts);
  const relativePath = relative(root, target);
  if (
    relativePath === ""
    || relativePath === ".."
    || relativePath.startsWith(`..${sep}`)
    || isAbsolute(relativePath)
  ) {
    throw new Error("Kernel index path escapes the project storage root.");
  }
  return target;
}

function exactRecord(value: unknown, keys: string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  const record = value as Record<string, unknown>;
  const actual = Object.keys(record).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has unexpected or missing fields`);
  }
  return record;
}

function parseArray<T>(value: unknown, label: string, parse: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value.map(parse);
}

function stringArray(value: unknown, label: string): string[] {
  return parseArray(value, label, (item) => requiredString(item, label));
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a nonempty string`);
  return value;
}

function nullableString(value: unknown, label: string): string | null {
  return value === null ? null : requiredString(value, label);
}

function requiredHash(value: unknown, label: string): string {
  const hash = requiredString(value, label);
  if (!HASH_PATTERN.test(hash)) throw new Error(`${label} must be a SHA-256 hash`);
  return hash;
}

function isUnsupportedWindowsDirectorySyncError(error: unknown): boolean {
  return process.platform === "win32"
    && error instanceof Error
    && "code" in error
    && typeof error.code === "string"
    && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES.has(error.code);
}

function isTransientWindowsContention(error: unknown): boolean {
  return process.platform === "win32"
    && ["EACCES", "EBUSY", "EPERM"].includes(
      (error as NodeJS.ErrnoException | null)?.code ?? ""
    );
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
