import { createHash, randomUUID } from "node:crypto";
import {
  chmod,
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { canonicalJson, sha256Canonical } from "./canonicalJson.js";
import { detectSensitiveData } from "./sensitiveData.js";
import type { EvidenceRef, MutationCandidate, Observation } from "./types.js";

const MAX_LEGACY_ROOTS = 16;
const MAX_LEGACY_FILE_BYTES = 4 * 1024 * 1024;
const MAX_RULE_BYTES = 512;
const KNOWN_LEGACY_NAMES = new Set([
  "project-genome.json",
  "project-memory.json",
  "memory.json"
]);

export type ObservationDraft = Omit<Observation, "observation_id" | "created_event_id">;

export interface LegacySourceFile {
  source_path: string;
  path: string;
  schema: string;
  sha256: string;
  size_bytes: number;
}

export interface LegacyImportResult {
  observations: ObservationDraft[];
  mutation_candidates: MutationCandidate[];
  files: LegacySourceFile[];
}

export async function collectLegacyCandidates(input: {
  project_root: string;
  legacy_roots?: string[];
  git_anchor?: string | null;
}): Promise<LegacyImportResult> {
  const projectRoot = resolve(requiredString(input.project_root, "LEGACY_PROJECT_ROOT_INVALID"));
  const roots = input.legacy_roots ?? [];
  if (!Array.isArray(roots) || roots.length > MAX_LEGACY_ROOTS) {
    throw new Error("LEGACY_ROOTS_INVALID");
  }
  const candidates = new Map<string, MutationCandidate>();
  const observations: ObservationDraft[] = [];
  const files: LegacySourceFile[] = [];

  const sourcePaths = await recognizedSourcePaths(projectRoot, roots);
  for (const sourcePath of sourcePaths) {
    const metadata = await regularFileMetadata(sourcePath);
    if (!metadata || metadata.size > MAX_LEGACY_FILE_BYTES) continue;
    const sourceBytes = await readFile(sourcePath);
    const hash = createHash("sha256").update(sourceBytes).digest("hex");
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(sourceBytes.toString("utf8"));
    } catch {
      parsed = null;
    }
    const displayPath = displaySourcePath(projectRoot, sourcePath);
    const schema = legacySchema(parsed, sourcePath);
    const file: LegacySourceFile = {
      source_path: sourcePath,
      path: displayPath,
      schema,
      sha256: hash,
      size_bytes: metadata.size
    };
    files.push(file);
    const evidence = legacyEvidence(file, input.git_anchor ?? null);
    observations.push({
      fact_type: "legacy_source",
      summary: `Legacy project data detected at ${displayPath} (${schema}).`,
      paths: [displayPath],
      evidence_refs: [evidence],
      git_anchor: input.git_anchor ?? null
    });
    for (const candidate of candidatesFromLegacy(parsed, evidence)) {
      if (!candidates.has(candidate.semantic_key)) candidates.set(candidate.semantic_key, candidate);
    }
  }

  return {
    observations,
    mutation_candidates: [...candidates.values()].sort((left, right) => (
      compareText(left.semantic_key, right.semantic_key)
    )),
    files: files.sort((left, right) => compareText(left.path, right.path))
  };
}

export async function writeLegacyRollbackManifest(input: {
  project_storage_root: string;
  files: readonly LegacySourceFile[];
  created_at: string;
}): Promise<string | null> {
  if (input.files.length === 0) return null;
  const root = resolve(requiredString(input.project_storage_root, "LEGACY_STORAGE_ROOT_INVALID"));
  const directory = join(root, "backups");
  await mkdir(directory, { recursive: true });
  const timestamp = requiredString(input.created_at, "LEGACY_CREATED_AT_INVALID")
    .replace(/[^0-9A-Za-z.-]/g, "-");
  const target = join(directory, `legacy-rollback-${timestamp}-${randomUUID()}.json`);
  const temporary = join(directory, `.legacy-rollback-${randomUUID()}.tmp`);
  const manifest = {
    schema_version: "kernel.legacy-rollback.v1",
    created_at: input.created_at,
    files: input.files.map(({ path, schema, sha256, size_bytes }) => ({
      path,
      schema,
      sha256,
      size_bytes
    }))
  };
  try {
    await writeFile(temporary, `${canonicalJson(manifest)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporary, target);
    await chmod(target, 0o444);
    return target;
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function recognizedSourcePaths(projectRoot: string, roots: readonly string[]): Promise<string[]> {
  const paths = new Set<string>();
  const defaultPath = join(projectRoot, ".codedna", "project-genome.json");
  if (await isRegularFile(defaultPath)) paths.add(resolve(defaultPath));
  for (const rootValue of roots) {
    const root = resolve(requiredString(rootValue, "LEGACY_ROOT_INVALID"));
    let metadata;
    try {
      metadata = await lstat(root);
    } catch (error) {
      if (isNodeError(error, "ENOENT")) continue;
      throw error;
    }
    if (metadata.isSymbolicLink()) continue;
    if (metadata.isFile()) {
      if (root.toLowerCase().endsWith(".json")) paths.add(root);
      continue;
    }
    if (!metadata.isDirectory()) continue;
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (entry.isFile() && KNOWN_LEGACY_NAMES.has(entry.name.toLowerCase())) {
        paths.add(resolve(root, entry.name));
      }
    }
  }
  return [...paths].sort(compareText);
}

function candidatesFromLegacy(value: unknown, evidence: EvidenceRef): MutationCandidate[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const record = value as Record<string, unknown>;
  const candidates: MutationCandidate[] = [];
  for (const path of stringValues(record.forbidden_zones)) {
    const normalized = path.trim().replaceAll("\\", "/");
    if (!safeRuleText(normalized)) continue;
    const semanticKey = `legacy.forbidden_zone.${semanticFragment(normalized)}`;
    candidates.push(candidate({
      semantic_key: semanticKey,
      kind: "hard_constraint",
      statement: `Do not modify files matching ${normalized}.`,
      paths: [normalized],
      evidence
    }));
  }

  for (const key of ["explicit_project_rules", "project_rules", "confirmed_rules"] as const) {
    const requireConfirmed = key !== "explicit_project_rules";
    for (const statement of ruleStatements(record[key], requireConfirmed)) {
      if (!safeRuleText(statement)) continue;
      candidates.push(candidate({
        semantic_key: `legacy.project_rule.${sha256Canonical(statement).slice(0, 16)}`,
        kind: "contract",
        statement,
        paths: [],
        evidence
      }));
    }
  }

  for (const statement of confirmedProjectMemory(record)) {
    if (!safeRuleText(statement)) continue;
    candidates.push(candidate({
      semantic_key: `legacy.project_memory.${sha256Canonical(statement).slice(0, 16)}`,
      kind: "preference",
      statement,
      paths: [],
      evidence
    }));
  }
  return candidates.filter((item) => detectSensitiveData(item).length === 0);
}

function candidate(input: {
  semantic_key: string;
  kind: MutationCandidate["kind"];
  statement: string;
  paths: string[];
  evidence: EvidenceRef;
}): MutationCandidate {
  return {
    gene_id: deterministicUuid(`${input.evidence.sha256}:${input.semantic_key}`),
    semantic_key: input.semantic_key,
    kind: input.kind,
    statement: input.statement,
    scope: { paths: input.paths, modules: [] },
    expression_predicates: { task_kinds: [], operations: [] },
    regulates: [],
    relationships: [],
    evidence_refs: [input.evidence.evidence_id],
    git_anchor: input.evidence.git_anchor,
    source: "legacy_import"
  };
}

function confirmedProjectMemory(record: Record<string, unknown>): string[] {
  const values: string[] = [];
  for (const item of arrayValues(record.confirmed_project_memory)) {
    if (typeof item === "string") values.push(item);
    else if (isConfirmedProjectRecord(item)) values.push(memoryStatement(item));
  }
  for (const key of ["project_memory", "memory"] as const) {
    for (const item of arrayValues(record[key])) {
      if (isConfirmedProjectRecord(item)) values.push(memoryStatement(item));
    }
  }
  return values.filter((value) => value.length > 0);
}

function isConfirmedProjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value)
    && typeof value === "object"
    && !Array.isArray(value)
    && (value as Record<string, unknown>).confirmed === true
    && (
      (value as Record<string, unknown>).scope === "project"
      || (value as Record<string, unknown>).project_scoped === true
    );
}

function memoryStatement(value: Record<string, unknown>): string {
  for (const key of ["statement", "text", "value"] as const) {
    if (typeof value[key] === "string") return value[key];
  }
  return "";
}

function ruleStatements(value: unknown, requireConfirmed: boolean): string[] {
  return arrayValues(value).flatMap((item) => {
    if (typeof item === "string") return requireConfirmed ? [] : [item];
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const record = item as Record<string, unknown>;
    if (requireConfirmed && record.confirmed !== true) return [];
    return [memoryStatement(record)].filter((statement) => statement.length > 0);
  });
}

function safeRuleText(value: string): boolean {
  return value.length > 0
    && Buffer.byteLength(value, "utf8") <= MAX_RULE_BYTES;
}

function legacyEvidence(file: LegacySourceFile, gitAnchor: string | null): EvidenceRef {
  return {
    evidence_id: `legacy-${file.sha256.slice(0, 24)}`,
    kind: "legacy",
    summary: `Legacy source ${file.path} (${file.schema}).`,
    paths: [file.path],
    sha256: file.sha256,
    git_anchor: gitAnchor
  };
}

function legacySchema(value: unknown, path: string): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const schema = (value as Record<string, unknown>).schema_version;
    if (typeof schema === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(schema)) return schema;
  }
  return `legacy.${basename(path).toLowerCase()}`;
}

async function regularFileMetadata(path: string): Promise<{ size: number } | null> {
  try {
    const metadata = await lstat(path);
    return metadata.isFile() && !metadata.isSymbolicLink() ? { size: metadata.size } : null;
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return null;
    throw error;
  }
}

async function isRegularFile(path: string): Promise<boolean> {
  return (await regularFileMetadata(path)) !== null;
}

function displaySourcePath(projectRoot: string, path: string): string {
  const rel = relative(projectRoot, path);
  if (rel && !rel.startsWith("..") && !isAbsolute(rel)) return rel.replaceAll("\\", "/");
  return resolve(path).replaceAll("\\", "/");
}

function deterministicUuid(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}

function semanticFragment(value: string): string {
  const normalized = value.toLowerCase().replace(/[^a-z0-9._-]/g, "-");
  return normalized.length > 0 ? normalized.slice(0, 128) : sha256Canonical(value).slice(0, 16);
}

function stringValues(value: unknown): string[] {
  return arrayValues(value).filter((item): item is string => typeof item === "string");
}

function arrayValues(value: unknown): unknown[] {
  return Array.isArray(value) ? value.slice(0, 64) : [];
}

function requiredString(value: unknown, code: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(code);
  return value;
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
