import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import {
  collectLegacyCandidates,
  writeLegacyRollbackManifest,
  type ObservationDraft
} from "./legacyImport.js";
import { LedgerStore, type AppendEventResult } from "./ledger.js";
import {
  initializeProjectIdentity,
  projectStorageRoot,
  type ProjectIdentityDependencies
} from "./projectIdentity.js";
import { reduceKernelState } from "./reducers.js";
import { assertPayloadBounds, detectSensitiveData } from "./sensitiveData.js";
import type {
  EvidenceRef,
  KernelState,
  MutationCandidate,
  Observation,
  ObserveProjectInput,
  ObserveProjectResult
} from "./types.js";

const DEFAULT_MAX_FILES = 5_000;
const DEFAULT_MAX_DEPTH = 6;
const MAX_SCAN_FILES = 10_000;
const MAX_SCAN_DEPTH = 16;
const MAX_MANIFEST_BYTES = 256 * 1024;
const MAX_FACT_ITEMS = 64;
const MAX_TEXT_BYTES = 512;
const MAX_PATH_BYTES = 256;
const IGNORED_DIRECTORIES = new Set([
  ".codedna",
  ".git",
  ".hg",
  ".next",
  ".svn",
  ".venv",
  "build",
  "coverage",
  "dist",
  "node_modules",
  "target",
  "venv"
]);
const RECOGNIZED_MANIFESTS = new Set([
  "package.json",
  "pyproject.toml",
  "cargo.toml",
  "go.mod"
]);
const TEST_CONFIG_PATTERN = /^(?:jest|vitest|playwright)\.config\.[^.]+$|^(?:pytest\.ini|tox\.ini)$/i;
const HASH_PATTERN = /^[0-9a-f]{64}$/;

export interface ObserverDependencies {
  data_root: string;
  identity?: Partial<ProjectIdentityDependencies>;
  now?: () => string;
}

export interface ProjectPhenotypeScan {
  observations: ObservationDraft[];
  mutation_candidates: MutationCandidate[];
  scan: ObserveProjectResult["scan"];
}

interface ScannedFile {
  path: string;
  size: number;
  name: string;
}

export async function observeProject(
  rawInput: ObserveProjectInput,
  dependencies: ObserverDependencies
): Promise<ObserveProjectResult> {
  const input = validateObserveInput(rawInput);
  const gitAnchor = input.git_anchor ?? null;
  const dataRoot = resolve(requiredString(dependencies.data_root, "OBSERVE_DATA_ROOT_INVALID"));
  const hostEvidence = normalizeHostEvidence(input.host_evidence ?? []);
  const scan = await scanProjectPhenotype({
    project_root: input.project_root,
    max_files: input.max_files,
    max_depth: input.max_depth,
    data_root: dataRoot,
    git_anchor: input.git_anchor,
    host_evidence: hostEvidence
  });
  const legacy = await collectLegacyCandidates({
    project_root: input.project_root,
    legacy_roots: input.legacy_roots,
    git_anchor: input.git_anchor
  });
  if (detectSensitiveData({
    observations: [...scan.observations, ...legacy.observations],
    mutation_candidates: [...scan.mutation_candidates, ...legacy.mutation_candidates]
  }).length > 0) {
    throw new Error("SENSITIVE_PAYLOAD_REJECTED");
  }
  assertObservationBatchBounds(scan.observations, scan.mutation_candidates, scan.scan);
  assertLegacyBatchBounds(legacy.observations, legacy.mutation_candidates);

  const marker = await initializeProjectIdentity({
    project_root: input.project_root,
    continuous_inheritance: input.continuous_inheritance
  }, dependencies.identity);
  const storageRoot = projectStorageRoot(dataRoot, marker.project_id);
  const ledger = new LedgerStore({
    project_storage_root: storageRoot,
    project_id: marker.project_id
  });
  let head = await ledger.readHead();
  if (!head) {
    const initialized = await ledger.append({
      event_type: "project_initialized",
      payload: { marker },
      expected_head: null,
      git_anchor: gitAnchor
    });
    head = initialized.head;
  }

  const state = await loadState(ledger);
  const knownCandidates = new Set([
    ...state.genotype.genes.keys(),
    ...state.phenotype.candidates.keys()
  ]);
  const scanCandidates = scan.mutation_candidates.filter(({ gene_id }) => (
    !knownCandidates.has(gene_id)
  ));
  const scanAppend = await appendObservationBatch(
    ledger,
    head.event_hash,
    gitAnchor,
    scan.observations,
    scanCandidates,
    scan.scan
  );
  head = scanAppend.append.head;
  for (const candidate of scanCandidates) knownCandidates.add(candidate.gene_id);

  const knownLegacyHashes = new Set(
    [...state.phenotype.observations.values()]
      .flatMap(({ evidence_refs }) => evidence_refs)
      .filter(({ kind, sha256 }) => kind === "legacy" && sha256 !== null)
      .map(({ sha256 }) => sha256 as string)
  );
  const newLegacyFiles = legacy.files.filter(({ sha256 }) => !knownLegacyHashes.has(sha256));
  const newLegacyPaths = new Set(newLegacyFiles.map(({ path }) => path));
  const legacyObservations = legacy.observations.filter(({ paths }) => (
    paths.some((path) => newLegacyPaths.has(path))
  ));
  const legacyCandidates = legacy.mutation_candidates.filter(({ gene_id }) => (
    !knownCandidates.has(gene_id)
  ));
  let committedLegacyObservations: Observation[] = [];
  if (legacyObservations.length > 0 || legacyCandidates.length > 0) {
    const legacyAppend = await appendLegacyBatch(
      ledger,
      head.event_hash,
      gitAnchor,
      legacyObservations,
      legacyCandidates
    );
    head = legacyAppend.append.head;
    committedLegacyObservations = legacyAppend.observations;
    await writeLegacyRollbackManifest({
      project_storage_root: storageRoot,
      files: newLegacyFiles,
      created_at: (dependencies.now ?? (() => new Date().toISOString()))()
    });
  }

  return {
    status: "observed",
    project_id: marker.project_id,
    ledger_head: head.event_hash,
    observations: [...scanAppend.observations, ...committedLegacyObservations],
    mutation_candidates: [...scanCandidates, ...legacyCandidates],
    scan: scan.scan,
    recovery: null
  };
}

export async function scanProjectPhenotype(input: {
  project_root: string;
  max_files?: number;
  max_depth?: number;
  data_root?: string;
  git_anchor?: string | null;
  host_evidence?: EvidenceRef[];
}): Promise<ProjectPhenotypeScan> {
  const started = performance.now();
  const projectRoot = resolve(requiredString(input.project_root, "SCAN_PROJECT_ROOT_INVALID"));
  const maxFiles = boundedInteger(input.max_files ?? DEFAULT_MAX_FILES, 1, MAX_SCAN_FILES, (
    "SCAN_MAX_FILES_INVALID"
  ));
  const maxDepth = boundedInteger(input.max_depth ?? DEFAULT_MAX_DEPTH, 0, MAX_SCAN_DEPTH, (
    "SCAN_MAX_DEPTH_INVALID"
  ));
  const dataRoot = input.data_root ? resolve(input.data_root) : null;
  const files: ScannedFile[] = [];
  let skippedFiles = 0;
  let truncated = false;
  let visitedEntries = 0;
  let visitBudgetExhausted = false;
  const maxVisitedEntries = Math.min(
    MAX_SCAN_FILES * 4,
    Math.max(maxFiles * 4, maxFiles + 128)
  );

  const visit = async (directory: string, depth: number): Promise<void> => {
    if (visitBudgetExhausted) return;
    const entries = (await readdir(directory, { withFileTypes: true }))
      .sort((left, right) => compareText(left.name, right.name));
    for (let entryIndex = 0; entryIndex < entries.length; entryIndex += 1) {
      const entry = entries[entryIndex];
      visitedEntries += 1;
      if (visitedEntries > maxVisitedEntries) {
        skippedFiles += entries.length - entryIndex;
        truncated = true;
        visitBudgetExhausted = true;
        return;
      }
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        skippedFiles += 1;
        continue;
      }
      if (entry.isDirectory()) {
        if (
          IGNORED_DIRECTORIES.has(entry.name.toLowerCase())
          || (dataRoot !== null && sameOrDescendant(path, dataRoot))
          || depth >= maxDepth
        ) {
          skippedFiles += 1;
          if (depth >= maxDepth) truncated = true;
          continue;
        }
        await visit(path, depth + 1);
        continue;
      }
      if (!entry.isFile()) {
        skippedFiles += 1;
        continue;
      }
      if (files.length >= maxFiles) {
        skippedFiles += 1;
        truncated = true;
        continue;
      }
      const metadata = await lstat(path);
      const relativePath = relative(projectRoot, path).replaceAll("\\", "/");
      files.push({
        path: boundedObservedPath(relativePath),
        size: metadata.size,
        name: entry.name
      });
    }
  };
  await visit(projectRoot, 0);

  const scanEvidence = scanEvidenceRef(files, input.git_anchor ?? null);
  const observations: ObservationDraft[] = [sourceInventory(files, scanEvidence, (
    input.git_anchor ?? null
  ))];
  const candidates: MutationCandidate[] = [];
  const packageFile = files.find(({ path }) => path === "package.json");
  if (packageFile) {
    const packageFacts = await packageJsonFacts(
      projectRoot,
      packageFile,
      scanEvidence,
      files.map(({ path }) => path)
    );
    observations.push(...packageFacts.observations);
    candidates.push(...packageFacts.candidates);
  }
  const otherManifests = files
    .filter(({ name }) => RECOGNIZED_MANIFESTS.has(name.toLowerCase()) && name !== "package.json")
    .map(({ path }) => path)
    .sort(compareText);
  if (otherManifests.length > 0) {
    observations.push({
      fact_type: "dependency_manifests",
      summary: `Detected dependency manifests: ${otherManifests.slice(0, 16).join(", ")}.`,
      paths: otherManifests.slice(0, MAX_FACT_ITEMS),
      evidence_refs: [scanEvidence],
      git_anchor: input.git_anchor ?? null
    });
  }
  const testConfigs = files
    .filter(({ name }) => TEST_CONFIG_PATTERN.test(name))
    .map(({ path }) => path)
    .sort(compareText);
  if (testConfigs.length > 0) {
    observations.push({
      fact_type: "test_configuration",
      summary: `Detected ${testConfigs.length} test configuration file(s).`,
      paths: testConfigs.slice(0, MAX_FACT_ITEMS),
      evidence_refs: [scanEvidence],
      git_anchor: input.git_anchor ?? null
    });
  }
  for (const evidence of input.host_evidence ?? []) {
    observations.push({
      fact_type: "host_evidence",
      summary: evidence.summary,
      paths: [...evidence.paths],
      evidence_refs: [{ ...evidence, paths: [...evidence.paths] }],
      git_anchor: evidence.git_anchor
    });
  }

  return {
    observations: observations.slice(0, MAX_FACT_ITEMS),
    mutation_candidates: candidates.slice(0, MAX_FACT_ITEMS),
    scan: {
      scanned_files: files.length,
      skipped_files: skippedFiles,
      truncated,
      elapsed_ms: Number((performance.now() - started).toFixed(3))
    }
  };
}

async function packageJsonFacts(
  projectRoot: string,
  file: ScannedFile,
  evidence: EvidenceRef,
  scannedPaths: readonly string[]
): Promise<{ observations: ObservationDraft[]; candidates: MutationCandidate[] }> {
  if (file.size > MAX_MANIFEST_BYTES) return { observations: [], candidates: [] };
  let value: unknown;
  try {
    value = JSON.parse(await readFile(join(projectRoot, "package.json"), "utf8"));
  } catch {
    return { observations: [], candidates: [] };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { observations: [], candidates: [] };
  }
  const packageJson = value as Record<string, unknown>;
  const observations: ObservationDraft[] = [];
  const candidates: MutationCandidate[] = [];
  const packageManager = typeof packageJson.packageManager === "string"
    ? packageJson.packageManager.split("@")[0]
    : inferredPackageManager(scannedPaths);
  if (packageManager && detectSensitiveData(packageManager).length === 0) {
    observations.push({
      fact_type: "package_manager",
      summary: `Project package manager: ${boundedText(packageManager, "PACKAGE_MANAGER_INVALID")}.`,
      paths: ["package.json"],
      evidence_refs: [evidence],
      git_anchor: evidence.git_anchor
    });
  }

  const dependencyNames = ["dependencies", "devDependencies"]
    .flatMap((key) => objectKeys(packageJson[key]))
    .filter((name) => (
      /^[A-Za-z0-9@._/-]{1,128}$/.test(name) && detectSensitiveData(name).length === 0
    ))
    .sort(compareText)
    .slice(0, 32);
  if (dependencyNames.length > 0) {
    observations.push({
      fact_type: "dependencies",
      summary: `Declared package dependencies include: ${dependencyNames.join(", ")}.`,
      paths: ["package.json"],
      evidence_refs: [evidence],
      git_anchor: evidence.git_anchor
    });
  }

  const scripts = objectRecord(packageJson.scripts);
  const testCommand = scripts && typeof scripts.test === "string" ? scripts.test.trim() : "";
  if (
    testCommand.length > 0
    && Buffer.byteLength(testCommand, "utf8") <= 384
    && !/[\0\r\n]/.test(testCommand)
    && detectSensitiveData(testCommand).length === 0
    && !/(?:no test specified|^echo\s+['"]?error)/i.test(testCommand)
  ) {
    candidates.push({
      gene_id: deterministicUuid(`test.command:${testCommand}`),
      semantic_key: "test.command",
      kind: "contract",
      statement: `Use \`${testCommand}\` as the project test command.`,
      scope: { paths: [], modules: [] },
      expression_predicates: { task_kinds: [], operations: ["test"] },
      regulates: ["testing"],
      relationships: [],
      evidence_refs: [evidence.evidence_id],
      git_anchor: evidence.git_anchor,
      source: "observation"
    });
  }
  return { observations, candidates };
}

async function appendObservationBatch(
  ledger: LedgerStore,
  expectedHead: string,
  gitAnchor: string | null,
  drafts: readonly ObservationDraft[],
  candidates: readonly MutationCandidate[],
  scan: ObserveProjectResult["scan"]
): Promise<{ append: AppendEventResult; observations: Observation[] }> {
  let observations: Observation[] = [];
  const append = await ledger.append({
    event_type: "observation_recorded",
    payload: (eventId: string) => {
      observations = materializeObservations(drafts, eventId);
      const payload = {
        observations,
        mutation_candidates: candidates,
        scan
      };
      assertObservationPayloadBounds(payload);
      return payload;
    },
    expected_head: expectedHead,
    git_anchor: gitAnchor
  });
  return { append, observations };
}

async function appendLegacyBatch(
  ledger: LedgerStore,
  expectedHead: string,
  gitAnchor: string | null,
  drafts: readonly ObservationDraft[],
  candidates: readonly MutationCandidate[]
): Promise<{ append: AppendEventResult; observations: Observation[] }> {
  let observations: Observation[] = [];
  const append = await ledger.append({
    event_type: "legacy_imported",
    payload: (eventId: string) => {
      observations = materializeObservations(drafts, eventId);
      const payload = { observations, mutation_candidates: candidates };
      assertLegacyPayloadBounds(payload);
      return payload;
    },
    expected_head: expectedHead,
    git_anchor: gitAnchor
  });
  return { append, observations };
}

function assertObservationBatchBounds(
  drafts: readonly ObservationDraft[],
  candidates: readonly MutationCandidate[],
  scan: ObserveProjectResult["scan"]
): void {
  assertObservationPayloadBounds({
    observations: materializeObservations(
      drafts,
      "00000000-0000-4000-8000-000000000000"
    ),
    mutation_candidates: candidates,
    scan
  });
}

function assertLegacyBatchBounds(
  drafts: readonly ObservationDraft[],
  candidates: readonly MutationCandidate[]
): void {
  assertLegacyPayloadBounds({
    observations: materializeObservations(
      drafts,
      "00000000-0000-4000-8000-000000000000"
    ),
    mutation_candidates: candidates
  });
}

function assertObservationPayloadBounds(payload: unknown): void {
  assertPayloadBounds(payload, {
    label: "observation payload",
    max_bytes: 65_536,
    max_items: MAX_FACT_ITEMS,
    max_depth: 12
  });
}

function assertLegacyPayloadBounds(payload: unknown): void {
  assertPayloadBounds(payload, {
    label: "legacy import payload",
    max_bytes: 65_536,
    max_items: MAX_FACT_ITEMS,
    max_depth: 12
  });
}

function materializeObservations(
  drafts: readonly ObservationDraft[],
  eventId: string
): Observation[] {
  return drafts.map((draft, index) => ({
    ...draft,
    paths: [...draft.paths],
    evidence_refs: draft.evidence_refs.map((evidence) => ({
      ...evidence,
      paths: [...evidence.paths]
    })),
    observation_id: `${eventId}:observation:${index}`,
    created_event_id: eventId
  }));
}

async function loadState(ledger: LedgerStore): Promise<KernelState> {
  const events = await ledger.readCommittedEvents();
  return reduceKernelState(events, async (hash) => (await ledger.readPayload(hash)).value);
}

function sourceInventory(
  files: readonly ScannedFile[],
  evidence: EvidenceRef,
  gitAnchor: string | null
): ObservationDraft {
  const extensions = new Map<string, number>();
  let totalBytes = 0;
  for (const file of files) {
    totalBytes += file.size;
    const extension = extname(file.path).toLowerCase() || "[none]";
    extensions.set(extension, (extensions.get(extension) ?? 0) + 1);
  }
  const extensionSummary = [...extensions]
    .sort(([left], [right]) => compareText(left, right))
    .slice(0, 16)
    .map(([extension, count]) => `${extension}:${count}`)
    .join(", ");
  return {
    fact_type: "source_inventory",
    summary: `Observed ${files.length} project files (${totalBytes} bytes); extensions: ${extensionSummary || "none"}.`,
    paths: files.map(({ path }) => path).slice(0, MAX_FACT_ITEMS),
    evidence_refs: [evidence],
    git_anchor: gitAnchor
  };
}

function scanEvidenceRef(files: readonly ScannedFile[], gitAnchor: string | null): EvidenceRef {
  const digest = createHash("sha256");
  for (const file of files) {
    digest.update(file.path);
    digest.update("\0");
    digest.update(String(file.size));
    digest.update("\0");
  }
  const sha = digest.digest("hex");
  return {
    evidence_id: `scan-${sha.slice(0, 24)}`,
    kind: "project_scan",
    summary: `Bounded project inventory of ${files.length} files.`,
    paths: files.map(({ path }) => path).slice(0, MAX_FACT_ITEMS),
    sha256: sha,
    git_anchor: gitAnchor
  };
}

function normalizeHostEvidence(values: readonly EvidenceRef[]): EvidenceRef[] {
  if (!Array.isArray(values) || values.length > MAX_FACT_ITEMS) {
    throw new Error("HOST_EVIDENCE_INVALID");
  }
  if (detectSensitiveData(values).length > 0) throw new Error("SENSITIVE_PAYLOAD_REJECTED");
  const seen = new Set<string>();
  return values.map((value) => {
    if (!value || typeof value !== "object") throw new Error("HOST_EVIDENCE_INVALID");
    const evidenceId = boundedText(value.evidence_id, "HOST_EVIDENCE_ID_INVALID");
    if (seen.has(evidenceId)) throw new Error("HOST_EVIDENCE_DUPLICATE");
    seen.add(evidenceId);
    if (![
      "project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"
    ].includes(value.kind)) {
      throw new Error("HOST_EVIDENCE_KIND_INVALID");
    }
    if (!Array.isArray(value.paths) || value.paths.length > MAX_FACT_ITEMS) {
      throw new Error("HOST_EVIDENCE_PATHS_INVALID");
    }
    if (value.sha256 !== null && !HASH_PATTERN.test(value.sha256)) {
      throw new Error("HOST_EVIDENCE_HASH_INVALID");
    }
    return {
      evidence_id: evidenceId,
      kind: value.kind,
      summary: boundedText(value.summary, "HOST_EVIDENCE_SUMMARY_INVALID"),
      paths: value.paths.map((path: string) => boundedPathText(
        path,
        "HOST_EVIDENCE_PATH_INVALID"
      )),
      sha256: value.sha256,
      git_anchor: value.git_anchor === null
        ? null
        : boundedText(value.git_anchor, "HOST_EVIDENCE_GIT_ANCHOR_INVALID")
    };
  });
}

function validateObserveInput(input: ObserveProjectInput): ObserveProjectInput {
  if (!input || typeof input !== "object") throw new Error("OBSERVE_INPUT_INVALID");
  if (!["initialize", "milestone", "post_task"].includes(input.mode)) {
    throw new Error("OBSERVE_MODE_INVALID");
  }
  if (
    input.continuous_inheritance !== undefined
    && typeof input.continuous_inheritance !== "boolean"
  ) {
    throw new Error("CONTINUOUS_INHERITANCE_INVALID");
  }
  if (input.git_anchor !== undefined && input.git_anchor !== null) {
    boundedText(input.git_anchor, "OBSERVE_GIT_ANCHOR_INVALID");
  }
  return {
    ...input,
    project_root: requiredString(input.project_root, "OBSERVE_PROJECT_ROOT_INVALID"),
    max_files: input.max_files === undefined
      ? undefined
      : boundedInteger(input.max_files, 1, MAX_SCAN_FILES, "SCAN_MAX_FILES_INVALID"),
    max_depth: input.max_depth === undefined
      ? undefined
      : boundedInteger(input.max_depth, 0, MAX_SCAN_DEPTH, "SCAN_MAX_DEPTH_INVALID"),
    host_evidence: input.host_evidence ?? [],
    legacy_roots: input.legacy_roots ?? [],
    git_anchor: input.git_anchor ?? null
  };
}

function deterministicUuid(seed: string): string {
  const hex = createHash("sha256").update(seed).digest("hex").slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`;
}

function inferredPackageManager(paths: readonly string[]): string | null {
  if (paths.includes("pnpm-lock.yaml")) return "pnpm";
  if (paths.includes("yarn.lock")) return "yarn";
  if (paths.includes("bun.lock") || paths.includes("bun.lockb")) return "bun";
  if (paths.includes("package-lock.json") || paths.includes("npm-shrinkwrap.json")) return "npm";
  return null;
}

function sameOrDescendant(path: string, root: string): boolean {
  const rel = relative(root, resolve(path));
  return rel === "" || (!rel.startsWith("..") && !rel.includes(":"));
}

function objectKeys(value: unknown): string[] {
  const record = objectRecord(value);
  return record ? Object.keys(record) : [];
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function boundedInteger(value: unknown, minimum: number, maximum: number, code: string): number {
  if (!Number.isInteger(value) || Number(value) < minimum || Number(value) > maximum) {
    throw new Error(code);
  }
  return Number(value);
}

function boundedText(value: unknown, code: string): string {
  const text = requiredString(value, code);
  if (Buffer.byteLength(text, "utf8") > MAX_TEXT_BYTES || /[\0\r\n]/.test(text)) {
    throw new Error(code);
  }
  return text;
}

function boundedPathText(value: unknown, code: string): string {
  const text = requiredString(value, code);
  if (Buffer.byteLength(text, "utf8") > MAX_PATH_BYTES || /[\0\r\n]/.test(text)) {
    throw new Error(code);
  }
  return text;
}

function boundedObservedPath(value: string): string {
  if (Buffer.byteLength(value, "utf8") <= MAX_PATH_BYTES) return value;
  return `[long-path:${createHash("sha256").update(value).digest("hex")}]`;
}

function requiredString(value: unknown, code: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(code);
  return value;
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}
