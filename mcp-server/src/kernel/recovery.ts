import { randomUUID } from "node:crypto";
import {
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm
} from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import {
  LEDGER_SEGMENT_EVENT_LIMIT,
  MAX_ARRAY_ITEMS
} from "./constants.js";
import type { LedgerEvent, LedgerHead, PayloadEnvelope } from "./types.js";

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const SEGMENT_PATTERN = /^events-([0-9]{6,})\.jsonl$/;
const QUARANTINE_PATTERN = /^q-[0-9a-f]{8}-[0-9a-f-]{27}\.bin$/i;
const WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES = new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);

export interface RecoveryResult {
  recovered: boolean;
  restored_head: LedgerHead | null;
  quarantined_paths: string[];
  removed_orphan_payloads: string[];
  completed_erasure_hashes: string[];
}

export interface RecoveryStore {
  readonly project_storage_root: string;
  readHead(): Promise<LedgerHead | null>;
  readCommittedEvents(): Promise<LedgerEvent[]>;
  readPayload<T = unknown>(hash: string): Promise<PayloadEnvelope<T>>;
  verifyCommittedChain(): Promise<{
    valid: boolean;
    error: { code: string; message: string } | null;
  }>;
}

export interface CommittedErasureState {
  erased_payload_hashes: string[];
  tombstone_payload_hashes: Set<string>;
}

interface TailRepair {
  source: string;
  quarantine_bytes: Buffer;
  committed_prefix: Buffer | null;
}

interface RecoveryPaths {
  root: string;
  ledger: string;
  payloads: string;
  quarantine: string;
}

export async function recoverLedgerForWrite(store: RecoveryStore): Promise<RecoveryResult> {
  const verification = await store.verifyCommittedChain();
  if (!verification.valid) {
    const code = verification.error?.code ?? "UNKNOWN";
    const detail = verification.error?.message ?? "committed ledger verification failed";
    throw new Error(`RECOVERY_COMMITTED_CHAIN_INVALID:${code}:${detail}`);
  }

  const head = await store.readHead();
  const events = await store.readCommittedEvents();
  const paths = recoveryPaths(store.project_storage_root);
  const quarantinedPaths: string[] = [];

  for (const repair of await discoverTailRepairs(paths, head)) {
    quarantinedPaths.push(await writeQuarantineFile(paths, repair.quarantine_bytes));
    if (repair.committed_prefix === null) {
      await removeWholeTailSegment(paths, repair.source);
    } else {
      await replaceWithCommittedPrefix(paths, repair.source, repair.committed_prefix);
    }
  }

  const referencedPayloads = new Set(events.map((event) => event.payload_hash));
  const removedOrphanPayloads: string[] = [];
  for (const hash of await listPayloadHashes(paths)) {
    if (referencedPayloads.has(hash)) continue;
    const source = containedPath(paths.root, "payloads", `${hash}.json`);
    const bytes = await readFile(source);
    quarantinedPaths.push(await writeQuarantineFile(paths, bytes));
    await removePublishedFile(source, paths.payloads, `orphan payload ${hash}`);
    removedOrphanPayloads.push(hash);
  }

  const erasureState = await collectCommittedErasureState(store, events);
  const completedErasureHashes = await removeErasedPayloads(
    paths,
    erasureState.erased_payload_hashes
  );

  return {
    recovered: quarantinedPaths.length > 0 || completedErasureHashes.length > 0,
    restored_head: head,
    quarantined_paths: quarantinedPaths,
    removed_orphan_payloads: removedOrphanPayloads,
    completed_erasure_hashes: completedErasureHashes
  };
}

export async function collectCommittedErasureState(
  store: Pick<RecoveryStore, "readPayload">,
  events: readonly LedgerEvent[]
): Promise<CommittedErasureState> {
  const referencedPayloads = new Set(events.map((event) => event.payload_hash));
  const tombstones = events.filter((event) => event.event_type === "mutation_erased");
  const tombstonePayloadHashes = new Set(tombstones.map((event) => event.payload_hash));
  const erased = new Set<string>();

  for (const event of tombstones) {
    const envelope = await store.readPayload(event.payload_hash);
    for (const hash of validateErasedPayloadHashes(envelope.value)) {
      if (!referencedPayloads.has(hash)) {
        throw new Error(`ERASURE_TOMBSTONE_INVALID:uncommitted payload hash ${hash}`);
      }
      if (tombstonePayloadHashes.has(hash)) {
        throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payloads cannot be erased");
      }
      erased.add(hash);
    }
  }

  return {
    erased_payload_hashes: [...erased],
    tombstone_payload_hashes: tombstonePayloadHashes
  };
}

export function validateErasedPayloadHashes(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:payload must be an object");
  }
  const hashes = (value as Record<string, unknown>).erased_payload_hashes;
  if (!Array.isArray(hashes) || hashes.length === 0 || hashes.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:erased_payload_hashes must contain 1-${MAX_ARRAY_ITEMS} hashes`
    );
  }

  const unique = new Set<string>();
  for (const hash of hashes) {
    if (typeof hash !== "string" || !HASH_PATTERN.test(hash)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:erased payload hash is invalid");
    }
    if (unique.has(hash)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:erased payload hashes must be unique");
    }
    unique.add(hash);
  }
  return [...unique];
}

export function isMissingErasedPayloadError(error: unknown, hash: string): boolean {
  return error instanceof Error
    && error.message === `PAYLOAD_NOT_FOUND:${hash}`;
}

export function assertPayloadHash(hash: string): void {
  if (!HASH_PATTERN.test(hash)) throw new Error(`Invalid payload hash: ${hash}.`);
}

async function discoverTailRepairs(
  paths: RecoveryPaths,
  head: LedgerHead | null
): Promise<TailRepair[]> {
  let entries;
  try {
    entries = await readdir(paths.ledger, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return [];
    throw new Error(`Failed to list ledger recovery segments: ${messageFrom(error)}`, {
      cause: error
    });
  }

  const segments = entries
    .map((entry) => ({ entry, number: segmentNumber(entry.name) }))
    .filter((item): item is { entry: typeof entries[number]; number: number } => (
      item.number !== null
    ))
    .sort((left, right) => left.number - right.number);
  const headSegmentNumber = head ? segmentNumber(head.segment) : null;
  if (head && headSegmentNumber === null) {
    throw new Error(`RECOVERY_HEAD_SEGMENT_INVALID:${head.segment}`);
  }

  const repairs: TailRepair[] = [];
  for (const { entry, number } of segments) {
    if (!entry.isFile()) {
      throw new Error(`RECOVERY_SEGMENT_NOT_FILE:${entry.name}`);
    }
    if (headSegmentNumber !== null && number < headSegmentNumber) continue;

    const source = containedPath(paths.root, "ledger", entry.name);
    const bytes = await readFile(source);
    if (headSegmentNumber === null || number > headSegmentNumber) {
      repairs.push({ source, quarantine_bytes: bytes, committed_prefix: null });
      continue;
    }

    const committedRecords = ((head as LedgerHead).sequence - 1)
      % LEDGER_SEGMENT_EVENT_LIMIT + 1;
    const prefixLength = byteOffsetAfterNewlines(bytes, committedRecords);
    if (prefixLength === null) {
      throw new Error(`RECOVERY_COMMITTED_PREFIX_MISSING:${entry.name}`);
    }
    if (prefixLength < bytes.length) {
      repairs.push({
        source,
        quarantine_bytes: bytes.subarray(prefixLength),
        committed_prefix: bytes.subarray(0, prefixLength)
      });
    }
  }
  return repairs;
}

async function listPayloadHashes(paths: RecoveryPaths): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(paths.payloads, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return [];
    throw new Error(`Failed to list payloads during recovery: ${messageFrom(error)}`, {
      cause: error
    });
  }

  const hashes: string[] = [];
  for (const entry of entries) {
    const match = /^([0-9a-f]{64})\.json$/.exec(entry.name);
    if (!match) continue;
    if (!entry.isFile()) throw new Error(`RECOVERY_PAYLOAD_NOT_FILE:${entry.name}`);
    hashes.push(match[1]);
  }
  return hashes.sort();
}

async function writeQuarantineFile(paths: RecoveryPaths, bytes: Buffer): Promise<string> {
  await mkdir(paths.quarantine, { recursive: true });
  const name = `q-${randomUUID()}.bin`;
  if (!QUARANTINE_PATTERN.test(name)) throw new Error("Unsafe quarantine filename generated.");
  const target = containedPath(paths.root, "quarantine", name);
  await writeSyncedFile(target, bytes, "wx", `quarantine file ${name}`);
  await syncDirectory(paths.quarantine);
  return name;
}

async function replaceWithCommittedPrefix(
  paths: RecoveryPaths,
  target: string,
  prefix: Buffer
): Promise<void> {
  const temporary = containedPath(
    paths.root,
    "ledger",
    `.recovery-${process.pid}-${randomUUID()}.tmp`
  );
  let primaryError: unknown;
  try {
    await writeSyncedFile(temporary, prefix, "wx", `ledger recovery temporary ${basename(target)}`);
    await rename(temporary, target);
    await syncDirectory(paths.ledger);
    return;
  } catch (error) {
    primaryError = error;
  }

  try {
    await rm(temporary, { force: true });
  } catch (cleanupError) {
    throw new Error(
      `Failed to restore committed prefix for ${basename(target)}: ${messageFrom(primaryError)}; `
      + `temporary cleanup failed: ${messageFrom(cleanupError)}`,
      { cause: primaryError }
    );
  }
  throw new Error(
    `Failed to restore committed prefix for ${basename(target)}: ${messageFrom(primaryError)}`,
    { cause: primaryError }
  );
}

async function removeWholeTailSegment(paths: RecoveryPaths, target: string): Promise<void> {
  await removePublishedFile(target, paths.ledger, `uncommitted segment ${basename(target)}`);
}

async function removePublishedFile(
  target: string,
  parent: string,
  label: string
): Promise<void> {
  try {
    await rm(target);
    await syncDirectory(parent);
  } catch (error) {
    throw new Error(`Failed to remove ${label}: ${messageFrom(error)}`, { cause: error });
  }
}

async function removeErasedPayloads(
  paths: RecoveryPaths,
  hashes: readonly string[]
): Promise<string[]> {
  const removed: string[] = [];
  for (const hash of hashes) {
    assertPayloadHash(hash);
    const target = containedPath(paths.root, "payloads", `${hash}.json`);
    try {
      await rm(target);
      removed.push(hash);
    } catch (error) {
      if (!isNodeError(error, "ENOENT")) {
        throw new Error(`Failed to complete committed erasure ${hash}: ${messageFrom(error)}`, {
          cause: error
        });
      }
    }
  }
  if (removed.length > 0) await syncDirectory(paths.payloads);
  return removed;
}

async function writeSyncedFile(
  path: string,
  bytes: Buffer,
  flags: string,
  label: string
): Promise<void> {
  let handle;
  let primaryError: unknown;
  try {
    handle = await open(path, flags);
    await handle.writeFile(bytes);
    await handle.sync();
  } catch (error) {
    primaryError = error;
  }

  if (handle) {
    try {
      await handle.close();
    } catch (cleanupError) {
      if (primaryError) {
        throw new Error(
          `Failed to write ${label}: ${messageFrom(primaryError)}; close failed: ${messageFrom(cleanupError)}`,
          { cause: primaryError }
        );
      }
      throw new Error(`Failed to close ${label}: ${messageFrom(cleanupError)}`, {
        cause: cleanupError
      });
    }
  }
  if (primaryError) {
    throw new Error(`Failed to write ${label}: ${messageFrom(primaryError)}`, {
      cause: primaryError
    });
  }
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
    } catch (cleanupError) {
      if (primaryError) {
        throw new Error(
          `Failed to sync directory ${path}: ${messageFrom(primaryError)}; close failed: ${messageFrom(cleanupError)}`,
          { cause: primaryError }
        );
      }
      throw cleanupError;
    }
  }
  if (primaryError) {
    throw new Error(`Failed to sync directory ${path}: ${messageFrom(primaryError)}`, {
      cause: primaryError
    });
  }
}

function byteOffsetAfterNewlines(bytes: Buffer, count: number): number | null {
  let seen = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    if (bytes[index] !== 0x0a) continue;
    seen += 1;
    if (seen === count) return index + 1;
  }
  return null;
}

function segmentNumber(name: string): number | null {
  const match = SEGMENT_PATTERN.exec(name);
  if (!match) return null;
  const number = Number(match[1]);
  if (!Number.isSafeInteger(number) || number <= 0) return null;
  return name === `events-${String(number).padStart(6, "0")}.jsonl`
    ? number
    : null;
}

function recoveryPaths(root: string): RecoveryPaths {
  const resolved = resolve(root);
  return {
    root: resolved,
    ledger: containedPath(resolved, "ledger"),
    payloads: containedPath(resolved, "payloads"),
    quarantine: containedPath(resolved, "quarantine")
  };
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
    throw new Error(`Recovery path escapes project storage root ${root}.`);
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

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
