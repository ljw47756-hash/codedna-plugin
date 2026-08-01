import { createHash, randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readFile,
  rename,
  rm
} from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJson } from "./canonicalJson.js";

export const RECOVERY_PENDING_FILENAME = "recovery.pending.json";
const UUID_PATTERN_TEXT = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const PAYLOAD_PUBLISH_TEMP_PATTERN = new RegExp(
  `^\\.[0-9a-f]{64}\\.json\\.[1-9][0-9]*\\.${UUID_PATTERN_TEXT}\\.tmp$`
);
export const HEAD_PUBLISH_TEMP_PATTERN = new RegExp(
  `^\\.head\\.json\\.[1-9][0-9]*\\.${UUID_PATTERN_TEXT}\\.tmp$`
);
export const LEDGER_RECOVERY_TEMP_PATTERN = new RegExp(
  `^\\.recovery-[1-9][0-9]*-${UUID_PATTERN_TEXT}\\.tmp$`
);
export const RECOVERY_PENDING_TEMP_PATTERN = new RegExp(
  `^\\.recovery\\.pending\\.json\\.[1-9][0-9]*\\.${UUID_PATTERN_TEXT}\\.tmp$`
);
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const SEGMENT_PATTERN = /^events-([0-9]{6,})\.jsonl$/;
const PAYLOAD_BASENAME_PATTERN = /^[0-9a-f]{64}\.json$/;
const QUARANTINE_PATTERN = new RegExp(`^q-${UUID_PATTERN_TEXT}\\.bin$`);
const MAX_LEGACY_PENDING_BYTES = 262_144;
const MAX_PENDING_WRITE_BYTES = 65_536;
const MAX_PENDING_ACTIONS = 1_024;
const MAX_PERSISTED_ARRAY_ITEMS = 64;
const WINDOWS_RETRY_LIMIT = 8;
const WINDOWS_RETRY_MS = 10;
const WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES = new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);

export interface PendingTailRepair {
  source_basename: string;
  quarantine_basename: string;
  source_hash: string;
  quarantine_hash: string;
  committed_prefix_hash: string | null;
}

export interface PendingOrphanFile {
  source_basename: string;
  quarantine_basename: string;
  content_hash: string;
}

interface PendingRecoveryBase {
  base_head_sequence: number;
  base_head_hash: string | null;
  base_head_segment: string | null;
  recovery_event_hash: string | null;
  tail_repairs: PendingTailRepair[];
  orphan_files: PendingOrphanFile[];
  ledger_orphan_files: PendingOrphanFile[];
}

export interface PendingRecoveryV1 extends PendingRecoveryBase {
  schema_version: 1;
  erased_payload_hashes: string[];
}

export interface PendingRecoveryV2 extends PendingRecoveryBase {
  schema_version: 2;
  erased_payload_hash_batches: string[][];
}

export type PendingRecovery = PendingRecoveryV1 | PendingRecoveryV2;

export function pendingErasedPayloadHashes(pending: PendingRecovery): string[] {
  return pending.schema_version === 1
    ? [...pending.erased_payload_hashes]
    : pending.erased_payload_hash_batches.flat();
}

export function pendingRecoveryWithErasedPayloadHashes(
  base: Omit<PendingRecoveryBase, never>,
  hashes: readonly string[]
): PendingRecovery {
  const validated = hashes.map((hash) => requiredHash(hash, "erased payload hash"));
  assertUnique(validated, "erased payload hashes");
  if (validated.length <= MAX_PERSISTED_ARRAY_ITEMS) {
    return {
      ...base,
      schema_version: 1,
      erased_payload_hashes: [...validated]
    };
  }
  const batches: string[][] = [];
  for (let index = 0; index < validated.length; index += MAX_PERSISTED_ARRAY_ITEMS) {
    batches.push(validated.slice(index, index + MAX_PERSISTED_ARRAY_ITEMS));
  }
  if (batches.length > MAX_PERSISTED_ARRAY_ITEMS) {
    throw new Error("Pending ledger recovery erasure batches exceed the item limit.");
  }
  return {
    ...base,
    schema_version: 2,
    erased_payload_hash_batches: batches
  };
}

export function recoveryPendingPath(root: string): string {
  return containedPath(resolve(root), "ledger", RECOVERY_PENDING_FILENAME);
}

export function hashRecoveryBytes(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function readPendingRecovery(root: string): Promise<PendingRecovery | null> {
  const target = recoveryPendingPath(root);
  let metadata;
  try {
    metadata = await lstat(target);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return null;
    throw new Error(`Failed to inspect pending ledger recovery: ${safeMessage(error)}`, {
      cause: error
    });
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error("Invalid pending ledger recovery artifact.");
  }
  if (metadata.size > MAX_LEGACY_PENDING_BYTES) {
    throw new Error("Invalid pending ledger recovery: metadata exceeds the size limit.");
  }

  let raw: string;
  try {
    raw = await readFile(target, "utf8");
  } catch (error) {
    throw new Error(`Failed to read pending ledger recovery: ${safeMessage(error)}`, {
      cause: error
    });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error("Invalid pending ledger recovery: malformed JSON.", { cause: error });
  }
  const pending = validatePendingRecovery(parsed);
  if (raw !== `${canonicalJson(pending)}\n`) {
    throw new Error("Invalid pending ledger recovery: metadata is not canonical.");
  }
  return pending;
}

export async function writePendingRecovery(root: string, pending: PendingRecovery): Promise<void> {
  const validated = validatePendingRecovery(pending);
  const ledger = containedPath(resolve(root), "ledger");
  const target = containedPath(ledger, RECOVERY_PENDING_FILENAME);
  const temporaryName = `.${RECOVERY_PENDING_FILENAME}.${process.pid}.${randomUUID()}.tmp`;
  if (!RECOVERY_PENDING_TEMP_PATTERN.test(temporaryName)) {
    throw new Error("Unsafe pending ledger recovery temporary filename generated.");
  }
  const temporary = containedPath(ledger, temporaryName);
  const bytes = Buffer.from(`${canonicalJson(validated)}\n`, "utf8");
  if (bytes.length > MAX_PENDING_WRITE_BYTES) {
    throw new Error("Pending ledger recovery metadata exceeds the size limit.");
  }
  await mkdir(ledger, { recursive: true });

  let handle;
  let primaryError: unknown;
  try {
    handle = await open(temporary, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await retryWindowsOperation(() => rename(temporary, target));
    await syncRecoveryDirectory(ledger);
    return;
  } catch (error) {
    primaryError = error;
  }

  const cleanupErrors: unknown[] = [];
  if (handle) {
    try {
      await handle.close();
    } catch (error) {
      cleanupErrors.push(error);
    }
  }
  try {
    await retryWindowsOperation(() => rm(temporary, { force: true }));
  } catch (error) {
    cleanupErrors.push(error);
  }
  const cleanup = cleanupErrors.length === 0
    ? ""
    : `; temporary cleanup failed: ${cleanupErrors.map(safeMessage).join("; ")}`;
  throw new Error(`Failed to persist pending ledger recovery: ${safeMessage(primaryError)}${cleanup}`, {
    cause: primaryError
  });
}

export async function clearPendingRecovery(root: string): Promise<void> {
  const target = recoveryPendingPath(root);
  try {
    await retryWindowsOperation(() => rm(target));
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return;
    throw new Error(`Failed to clear pending ledger recovery: ${safeMessage(error)}`, {
      cause: error
    });
  }
  await syncRecoveryDirectory(containedPath(resolve(root), "ledger"));
}

export async function syncRecoveryDirectory(path: string): Promise<void> {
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
  if (primaryError) {
    throw new Error(`Failed to sync recovery directory ${basename(path)}: ${safeMessage(primaryError)}`, {
      cause: primaryError
    });
  }
}

function validatePendingRecovery(value: unknown): PendingRecovery {
  if (!isRecord(value)) throw new Error("Invalid pending ledger recovery metadata.");
  const commonKeys = [
    "base_head_hash",
    "base_head_segment",
    "base_head_sequence",
    "ledger_orphan_files",
    "orphan_files",
    "recovery_event_hash",
    "schema_version",
    "tail_repairs"
  ];
  const schemaVersion = value.schema_version;
  const erasureKey = schemaVersion === 1
    ? "erased_payload_hashes"
    : schemaVersion === 2
      ? "erased_payload_hash_batches"
      : null;
  if (erasureKey === null || !sameKeys(value, [...commonKeys, erasureKey])) {
    throw new Error("Invalid pending ledger recovery schema.");
  }
  if (!Number.isSafeInteger(value.base_head_sequence) || Number(value.base_head_sequence) < 0) {
    throw new Error("Invalid pending ledger recovery base head sequence.");
  }
  const baseHeadSequence = Number(value.base_head_sequence);
  const baseHeadHash = nullableHash(value.base_head_hash, "base head hash");
  const recoveryEventHash = nullableHash(value.recovery_event_hash, "recovery event hash");
  const baseHeadSegment = value.base_head_segment;
  if (baseHeadSegment !== null && (
    typeof baseHeadSegment !== "string"
    || !isCanonicalSegment(baseHeadSegment)
  )) {
    throw new Error("Invalid pending ledger recovery base head segment.");
  }
  if (
    (baseHeadSequence === 0 && (baseHeadHash !== null || baseHeadSegment !== null))
    || (baseHeadSequence > 0 && (baseHeadHash === null || baseHeadSegment === null))
  ) {
    throw new Error("Invalid pending ledger recovery base head identity.");
  }

  const tailRepairs = validateArray(value.tail_repairs, "tail repairs").map((item) => {
    if (!isRecord(item) || !sameKeys(item, [
      "committed_prefix_hash",
      "quarantine_basename",
      "quarantine_hash",
      "source_basename",
      "source_hash"
    ])) throw new Error("Invalid pending ledger recovery tail repair.");
    if (typeof item.source_basename !== "string" || !isCanonicalSegment(item.source_basename)) {
      throw new Error("Invalid pending ledger recovery tail source basename.");
    }
    const quarantineBasename = validateQuarantineBasename(item.quarantine_basename);
    return {
      source_basename: item.source_basename,
      quarantine_basename: quarantineBasename,
      source_hash: requiredHash(item.source_hash, "tail source hash"),
      quarantine_hash: requiredHash(item.quarantine_hash, "tail quarantine hash"),
      committed_prefix_hash: nullableHash(item.committed_prefix_hash, "committed prefix hash")
    } satisfies PendingTailRepair;
  });
  const orphanFiles = validateOrphanFiles(value.orphan_files, "payload", (name) => (
    PAYLOAD_BASENAME_PATTERN.test(name) || PAYLOAD_PUBLISH_TEMP_PATTERN.test(name)
  ));
  const ledgerOrphanFiles = validateOrphanFiles(value.ledger_orphan_files, "ledger", (name) => (
    HEAD_PUBLISH_TEMP_PATTERN.test(name)
    || LEDGER_RECOVERY_TEMP_PATTERN.test(name)
    || RECOVERY_PENDING_TEMP_PATTERN.test(name)
  ));
  const erasedPayloadHashBatches = schemaVersion === 1
    ? [validatePersistedArray(value.erased_payload_hashes, "erased payload hashes")]
    : validatePersistedArray(
        value.erased_payload_hash_batches,
        "erased payload hash batches"
      ).map((batch) => {
        const values = validatePersistedArray(batch, "erased payload hash batch");
        if (values.length === 0) {
          throw new Error("Invalid pending ledger recovery empty erased payload hash batch.");
        }
        return values;
      });
  const erasedPayloadHashes = erasedPayloadHashBatches
    .flat()
    .map((hash) => requiredHash(hash, "erased payload hash"));
  assertUnique(
    tailRepairs.map((item) => `${item.source_basename}:${item.source_hash}`),
    "tail source identities"
  );
  assertUnique(orphanFiles.map((item) => item.source_basename), "orphan source basenames");
  assertUnique(
    ledgerOrphanFiles.map((item) => item.source_basename),
    "ledger orphan source basenames"
  );
  assertUnique([
    ...tailRepairs.map((item) => item.quarantine_basename),
    ...orphanFiles.map((item) => item.quarantine_basename),
    ...ledgerOrphanFiles.map((item) => item.quarantine_basename)
  ], "quarantine basenames");
  assertUnique(erasedPayloadHashes, "erased payload hashes");

  const base = {
    base_head_sequence: baseHeadSequence,
    base_head_hash: baseHeadHash,
    base_head_segment: baseHeadSegment,
    recovery_event_hash: recoveryEventHash,
    tail_repairs: tailRepairs,
    orphan_files: orphanFiles,
    ledger_orphan_files: ledgerOrphanFiles
  };
  return schemaVersion === 1
    ? {
        ...base,
        schema_version: 1,
        erased_payload_hashes: erasedPayloadHashes
      }
    : {
        ...base,
        schema_version: 2,
        erased_payload_hash_batches: erasedPayloadHashBatches.map((batch) => (
          batch.map((hash) => requiredHash(hash, "erased payload hash"))
        ))
      };
}

function validateOrphanFiles(
  value: unknown,
  directoryLabel: string,
  allowedName: (name: string) => boolean
): PendingOrphanFile[] {
  return validateArray(value, `${directoryLabel} orphan files`).map((item) => {
    if (!isRecord(item) || !sameKeys(item, [
      "content_hash",
      "quarantine_basename",
      "source_basename"
    ])) throw new Error(`Invalid pending ledger recovery ${directoryLabel} orphan file.`);
    if (
      typeof item.source_basename !== "string"
      || !isSafeBasename(item.source_basename)
      || !allowedName(item.source_basename)
    ) {
      throw new Error(`Invalid pending ledger recovery ${directoryLabel} orphan basename.`);
    }
    return {
      source_basename: item.source_basename,
      quarantine_basename: validateQuarantineBasename(item.quarantine_basename),
      content_hash: requiredHash(item.content_hash, "orphan content hash")
    } satisfies PendingOrphanFile;
  });
}

function validateArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > MAX_PENDING_ACTIONS) {
    throw new Error(`Invalid pending ledger recovery ${label}.`);
  }
  return value;
}

function validatePersistedArray(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > MAX_PERSISTED_ARRAY_ITEMS) {
    throw new Error(`Invalid pending ledger recovery ${label}.`);
  }
  return value;
}

function validateQuarantineBasename(value: unknown): string {
  if (typeof value !== "string" || !QUARANTINE_PATTERN.test(value) || !isSafeBasename(value)) {
    throw new Error("Invalid pending ledger recovery quarantine basename.");
  }
  return value;
}

function requiredHash(value: unknown, label: string): string {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    throw new Error(`Invalid pending ledger recovery ${label}.`);
  }
  return value;
}

function nullableHash(value: unknown, label: string): string | null {
  return value === null ? null : requiredHash(value, label);
}

function isCanonicalSegment(name: string): boolean {
  const match = SEGMENT_PATTERN.exec(name);
  if (!match) return false;
  const number = Number(match[1]);
  return Number.isSafeInteger(number)
    && number > 0
    && name === `events-${String(number).padStart(6, "0")}.jsonl`;
}

function isSafeBasename(name: string): boolean {
  return name.length > 0
    && name.length <= 255
    && basename(name) === name
    && !name.includes("/")
    && !name.includes("\\");
}

function sameKeys(value: Record<string, unknown>, expected: string[]): boolean {
  return Object.keys(value).sort().join("\0") === [...expected].sort().join("\0");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertUnique(values: string[], label: string): void {
  if (new Set(values).size !== values.length) {
    throw new Error(`Invalid pending ledger recovery duplicate ${label}.`);
  }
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

function containedPath(root: string, ...parts: string[]): string {
  const target = resolve(root, ...parts);
  const relativePath = relative(root, target);
  if (
    relativePath === ""
    || relativePath === ".."
    || relativePath.startsWith(`..${sep}`)
    || isAbsolute(relativePath)
  ) {
    throw new Error("Recovery journal path escapes its storage root.");
  }
  return target;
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

function safeMessage(error: unknown): string {
  const code = error instanceof Error && "code" in error && typeof error.code === "string"
    ? error.code
    : "UNKNOWN";
  return code.slice(0, 32);
}
