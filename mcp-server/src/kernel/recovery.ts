import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm
} from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import { canonicalJson } from "./canonicalJson.js";
import {
  LEDGER_SEGMENT_EVENT_LIMIT,
  MAX_ARRAY_ITEMS
} from "./constants.js";
import { authorizeErasurePayload } from "./erasureAuthorization.js";
import {
  clearPendingRecovery,
  HEAD_PUBLISH_TEMP_PATTERN,
  hashRecoveryBytes,
  LEDGER_RECOVERY_TEMP_PATTERN,
  PAYLOAD_PUBLISH_TEMP_PATTERN,
  pendingErasedPayloadHashes,
  pendingRecoveryWithErasedPayloadHashes,
  readPendingRecovery,
  RECOVERY_PENDING_TEMP_PATTERN,
  writePendingRecovery,
  type PendingOrphanFile,
  type PendingRecovery,
  type PendingTailRepair
} from "./recoveryJournal.js";
import type { LedgerEvent, LedgerHead, PayloadEnvelope } from "./types.js";

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const SEGMENT_PATTERN = /^events-([0-9]{6,})\.jsonl$/;
const QUARANTINE_PATTERN = /^q-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.bin$/;
const MAX_RECOVERY_TEMPORARIES = 1_024;
const MAX_RECOVERY_QUARANTINE_NAMES = 64;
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
  pending_recovery: PendingRecovery | null;
}

export interface RecoveryEventPayload {
  quarantined_count: number;
  quarantined_files: string[];
  quarantined_files_truncated: boolean;
  removed_orphan_payload_count: number;
  completed_erasure_count: number;
}

export type RecoveryFailpoint =
  | "after_recovery_pending_sync"
  | "after_recovery_quarantine_sync"
  | "after_recovery_tail_repair"
  | "after_recovery_orphan_removal"
  | "after_recovery_erasure"
  | "before_recovery_event"
  | "after_recovery_payload_sync"
  | "after_recovery_event_sync"
  | "before_recovery_head_commit"
  | "after_recovery_head_commit";

export interface VerifiedCommittedSnapshot {
  head: LedgerHead | null;
  events: LedgerEvent[];
}

export interface RecoveryStore {
  readonly project_storage_root: string;
  readVerifiedCommittedSnapshot(): Promise<VerifiedCommittedSnapshot>;
  readPayload<T = unknown>(hash: string): Promise<PayloadEnvelope<T>>;
  runRecoveryFailpoint(name: RecoveryFailpoint): Promise<void>;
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
  const snapshot = await store.readVerifiedCommittedSnapshot();
  const { head, events } = snapshot;
  const paths = recoveryPaths(store.project_storage_root);
  let pending = await readPendingRecovery(store.project_storage_root);
  if (
    pending?.recovery_event_hash !== null
    && pending?.recovery_event_hash === (head?.event_hash ?? null)
  ) {
    await assertCommittedRecoveryEvent(pending, head, events, store);
    await clearPendingRecovery(store.project_storage_root);
    return emptyRecoveryResult(head);
  }
  if (pending) {
    assertPendingBaseHead(pending, head);
    await assertPendingRecoveryAuthority(pending, events, store);
  }
  if (pending?.recovery_event_hash) {
    pending = { ...pending, recovery_event_hash: null };
    await writePendingRecovery(store.project_storage_root, pending);
    await store.runRecoveryFailpoint("after_recovery_pending_sync");
  }

  const discovered = await discoverPendingRecovery(paths, head, events, store, pending);
  if (!discovered) return emptyRecoveryResult(head);
  if (!pending || canonicalPending(discovered) !== canonicalPending(pending)) {
    pending = discovered;
    await writePendingRecovery(store.project_storage_root, pending);
    await store.runRecoveryFailpoint("after_recovery_pending_sync");
  } else {
    pending = discovered;
  }

  await executePendingRecovery(paths, pending, store);

  return {
    recovered: true,
    restored_head: head,
    quarantined_paths: [
      ...pending.tail_repairs.map((repair) => repair.quarantine_basename),
      ...pending.orphan_files.map((orphan) => orphan.quarantine_basename),
      ...pending.ledger_orphan_files.map((orphan) => orphan.quarantine_basename)
    ],
    removed_orphan_payloads: pending.orphan_files
      .map(({ source_basename }) => /^([0-9a-f]{64})\.json$/.exec(source_basename)?.[1])
      .filter((hash): hash is string => Boolean(hash)),
    completed_erasure_hashes: pendingErasedPayloadHashes(pending),
    pending_recovery: pending
  };
}

export async function armPendingRecoveryEvent(
  root: string,
  eventHash: string
): Promise<void> {
  assertPayloadHash(eventHash);
  const pending = await readPendingRecovery(root);
  if (!pending) throw new Error("Pending ledger recovery disappeared before head commit.");
  await writePendingRecovery(root, { ...pending, recovery_event_hash: eventHash });
}

export async function completePendingRecovery(root: string, eventHash: string): Promise<void> {
  assertPayloadHash(eventHash);
  const pending = await readPendingRecovery(root);
  if (!pending || pending.recovery_event_hash !== eventHash) {
    throw new Error("Pending ledger recovery does not match the committed recovery event.");
  }
  await clearPendingRecovery(root);
}

async function discoverPendingRecovery(
  paths: RecoveryPaths,
  head: LedgerHead | null,
  events: readonly LedgerEvent[],
  store: RecoveryStore,
  existing: PendingRecovery | null
): Promise<PendingRecovery | null> {
  const tailRepairs = [...(existing?.tail_repairs ?? [])];
  const tailSources = new Set(tailRepairs.map((repair) => (
    `${repair.source_basename}:${repair.source_hash}`
  )));
  for (const repair of await discoverTailRepairs(paths, head)) {
    const sourceBasename = basename(repair.source);
    const sourceHash = hashRecoveryBytes(Buffer.concat([
      repair.committed_prefix ?? Buffer.alloc(0),
      repair.quarantine_bytes
    ]));
    const sourceIdentity = `${sourceBasename}:${sourceHash}`;
    if (tailSources.has(sourceIdentity)) continue;
    const quarantineBasename = quarantineName();
    tailRepairs.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineBasename,
      source_hash: sourceHash,
      quarantine_hash: hashRecoveryBytes(repair.quarantine_bytes),
      committed_prefix_hash: repair.committed_prefix === null
        ? null
        : hashRecoveryBytes(repair.committed_prefix)
    });
    tailSources.add(sourceIdentity);
  }

  const orphanFiles = [...(existing?.orphan_files ?? [])];
  const orphanBySource = new Set(orphanFiles.map((orphan) => orphan.source_basename));
  const referencedPayloads = new Set(events.map((event) => event.payload_hash));
  for (const hash of await listPayloadHashes(paths)) {
    if (referencedPayloads.has(hash)) continue;
    const sourceBasename = `${hash}.json`;
    if (orphanBySource.has(sourceBasename)) continue;
    const source = containedPath(paths.root, "payloads", sourceBasename);
    const bytes = await readRegularFile(source, `orphan payload ${hash}`);
    orphanFiles.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineName(),
      content_hash: hashRecoveryBytes(bytes)
    });
    orphanBySource.add(sourceBasename);
  }

  const ledgerOrphanFiles = [...(existing?.ledger_orphan_files ?? [])];
  const ledgerOrphanBySource = new Set(
    ledgerOrphanFiles.map((orphan) => orphan.source_basename)
  );
  const temporaryFiles = await listInternalTemporaryFiles(paths);
  for (const sourceBasename of temporaryFiles.payloads) {
    if (orphanBySource.has(sourceBasename)) continue;
    const source = containedPath(paths.root, "payloads", sourceBasename);
    const bytes = await readRegularFile(source, `payload temporary ${sourceBasename}`);
    orphanFiles.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineName(),
      content_hash: hashRecoveryBytes(bytes)
    });
    orphanBySource.add(sourceBasename);
  }
  for (const sourceBasename of temporaryFiles.ledger) {
    if (ledgerOrphanBySource.has(sourceBasename)) continue;
    const source = containedPath(paths.root, "ledger", sourceBasename);
    const bytes = await readRegularFile(source, `ledger temporary ${sourceBasename}`);
    ledgerOrphanFiles.push({
      source_basename: sourceBasename,
      quarantine_basename: quarantineName(),
      content_hash: hashRecoveryBytes(bytes)
    });
    ledgerOrphanBySource.add(sourceBasename);
  }

  const erasureState = await collectCommittedErasureState(store, events);
  const erasedPayloadHashes = new Set(
    existing ? pendingErasedPayloadHashes(existing) : []
  );
  for (const hash of erasureState.erased_payload_hashes) {
    const target = containedPath(paths.root, "payloads", `${hash}.json`);
    if (await regularFileExists(target, `committed erasure ${hash}`)) {
      erasedPayloadHashes.add(hash);
    }
  }

  if (
    tailRepairs.length === 0
    && orphanFiles.length === 0
    && ledgerOrphanFiles.length === 0
    && erasedPayloadHashes.size === 0
  ) {
    return null;
  }
  return pendingRecoveryWithErasedPayloadHashes({
    base_head_sequence: head?.sequence ?? 0,
    base_head_hash: head?.event_hash ?? null,
    base_head_segment: head?.segment ?? null,
    recovery_event_hash: null,
    tail_repairs: tailRepairs,
    orphan_files: orphanFiles,
    ledger_orphan_files: ledgerOrphanFiles
  }, [...erasedPayloadHashes].sort());
}

async function executePendingRecovery(
  paths: RecoveryPaths,
  pending: PendingRecovery,
  store: RecoveryStore
): Promise<void> {
  for (const repair of pending.tail_repairs) {
    await executeTailRepair(paths, pending, repair, store);
  }
  for (const orphan of pending.orphan_files) {
    await executeOrphanRemoval(paths, paths.payloads, orphan, store);
  }
  for (const orphan of pending.ledger_orphan_files) {
    await executeOrphanRemoval(paths, paths.ledger, orphan, store);
  }
  for (const hash of pendingErasedPayloadHashes(pending)) {
    const target = containedPath(paths.root, "payloads", `${hash}.json`);
    if (!await regularFileExists(target, `committed erasure ${hash}`)) continue;
    await removePublishedFile(target, paths.payloads, `committed erasure ${hash}`);
    await store.runRecoveryFailpoint("after_recovery_erasure");
  }
}

async function executeTailRepair(
  paths: RecoveryPaths,
  pending: PendingRecovery,
  repair: PendingTailRepair,
  store: RecoveryStore
): Promise<void> {
  const source = containedPath(paths.root, "ledger", repair.source_basename);
  const bytes = await readRegularFileOrNull(source, `tail segment ${repair.source_basename}`);
  if (bytes === null) {
    await assertQuarantineFile(paths, repair.quarantine_basename, repair.quarantine_hash);
    return;
  }
  const currentHash = hashRecoveryBytes(bytes);
  if (repair.committed_prefix_hash !== null && currentHash === repair.committed_prefix_hash) {
    await assertQuarantineFile(paths, repair.quarantine_basename, repair.quarantine_hash);
    return;
  }
  if (repair.committed_prefix_hash !== null && currentHash !== repair.source_hash) {
    const currentSplit = splitPendingTail(bytes, pending, repair.source_basename);
    if (
      currentSplit.prefix !== null
      && hashRecoveryBytes(currentSplit.prefix) === repair.committed_prefix_hash
    ) {
      await assertQuarantineFile(paths, repair.quarantine_basename, repair.quarantine_hash);
      return;
    }
  }
  if (currentHash !== repair.source_hash) {
    throw new Error(`RECOVERY_TAIL_CHANGED:${repair.source_basename}`);
  }

  const split = splitPendingTail(bytes, pending, repair.source_basename);
  if (hashRecoveryBytes(split.quarantine) !== repair.quarantine_hash) {
    throw new Error(`RECOVERY_TAIL_HASH_MISMATCH:${repair.source_basename}`);
  }
  if (
    repair.committed_prefix_hash !== null
    && (split.prefix === null || hashRecoveryBytes(split.prefix) !== repair.committed_prefix_hash)
  ) {
    throw new Error(`RECOVERY_PREFIX_HASH_MISMATCH:${repair.source_basename}`);
  }
  await ensureQuarantineFile(
    paths,
    repair.quarantine_basename,
    split.quarantine,
    repair.quarantine_hash
  );
  await store.runRecoveryFailpoint("after_recovery_quarantine_sync");
  if (split.prefix === null) {
    await removeWholeTailSegment(paths, source);
  } else {
    await replaceWithCommittedPrefix(paths, source, split.prefix);
  }
  await store.runRecoveryFailpoint("after_recovery_tail_repair");
}

async function executeOrphanRemoval(
  paths: RecoveryPaths,
  parent: string,
  orphan: PendingOrphanFile,
  store: RecoveryStore
): Promise<void> {
  const source = containedPath(parent, orphan.source_basename);
  const bytes = await readRegularFileOrNull(source, `orphan file ${orphan.source_basename}`);
  if (bytes === null) {
    await assertQuarantineFile(paths, orphan.quarantine_basename, orphan.content_hash);
    return;
  }
  if (hashRecoveryBytes(bytes) !== orphan.content_hash) {
    throw new Error(`RECOVERY_ORPHAN_CHANGED:${orphan.source_basename}`);
  }
  await ensureQuarantineFile(paths, orphan.quarantine_basename, bytes, orphan.content_hash);
  await store.runRecoveryFailpoint("after_recovery_quarantine_sync");
  await removePublishedFile(source, parent, `orphan file ${orphan.source_basename}`);
  await store.runRecoveryFailpoint("after_recovery_orphan_removal");
}

function splitPendingTail(
  bytes: Buffer,
  pending: PendingRecovery,
  sourceBasename: string
): { prefix: Buffer | null; quarantine: Buffer } {
  const sourceNumber = segmentNumber(sourceBasename);
  const headNumber = pending.base_head_segment === null
    ? null
    : segmentNumber(pending.base_head_segment);
  if (sourceNumber === null || (pending.base_head_segment !== null && headNumber === null)) {
    throw new Error(`RECOVERY_SEGMENT_NAME_INVALID:${sourceBasename}`);
  }
  if (headNumber === null || sourceNumber > headNumber) {
    return { prefix: null, quarantine: bytes };
  }
  if (sourceNumber !== headNumber) {
    throw new Error(`RECOVERY_SEGMENT_ORDER_INVALID:${sourceBasename}`);
  }
  const committedRecords = (pending.base_head_sequence - 1) % LEDGER_SEGMENT_EVENT_LIMIT + 1;
  const prefixLength = byteOffsetAfterNewlines(bytes, committedRecords);
  if (prefixLength === null) throw new Error(`RECOVERY_COMMITTED_PREFIX_MISSING:${sourceBasename}`);
  return {
    prefix: bytes.subarray(0, prefixLength),
    quarantine: bytes.subarray(prefixLength)
  };
}

async function ensureQuarantineFile(
  paths: RecoveryPaths,
  name: string,
  bytes: Buffer,
  expectedHash: string
): Promise<void> {
  await mkdir(paths.quarantine, { recursive: true });
  const target = containedPath(paths.root, "quarantine", name);
  try {
    await writeSyncedFile(target, bytes, "wx", `quarantine file ${name}`);
    await syncDirectory(paths.quarantine);
  } catch (error) {
    if (!isNodeErrorWithCause(error, "EEXIST")) throw error;
  }
  await assertQuarantineFile(paths, name, expectedHash);
}

async function assertQuarantineFile(
  paths: RecoveryPaths,
  name: string,
  expectedHash: string
): Promise<void> {
  const target = containedPath(paths.root, "quarantine", name);
  const bytes = await readRegularFile(target, `quarantine file ${name}`);
  if (hashRecoveryBytes(bytes) !== expectedHash) {
    throw new Error(`RECOVERY_QUARANTINE_HASH_MISMATCH:${name}`);
  }
}

async function readRegularFile(path: string, label: string): Promise<Buffer> {
  const bytes = await readRegularFileOrNull(path, label);
  if (bytes === null) throw new Error(`RECOVERY_FILE_MISSING:${basename(path)}`);
  return bytes;
}

async function readRegularFileOrNull(path: string, label: string): Promise<Buffer | null> {
  let metadata;
  try {
    metadata = await lstat(path);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return null;
    throw new Error(`Failed to inspect ${label}: ${safeErrorCode(error)}`, { cause: error });
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error(`RECOVERY_FILE_NOT_REGULAR:${basename(path)}`);
  }
  try {
    return await readFile(path);
  } catch (error) {
    throw new Error(`Failed to read ${label}: ${safeErrorCode(error)}`, { cause: error });
  }
}

async function regularFileExists(path: string, label: string): Promise<boolean> {
  let metadata;
  try {
    metadata = await lstat(path);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return false;
    throw new Error(`Failed to inspect ${label}: ${safeErrorCode(error)}`, { cause: error });
  }
  if (!metadata.isFile() || metadata.isSymbolicLink()) {
    throw new Error(`RECOVERY_FILE_NOT_REGULAR:${basename(path)}`);
  }
  return true;
}

function assertPendingBaseHead(pending: PendingRecovery, head: LedgerHead | null): void {
  if (
    pending.base_head_sequence !== (head?.sequence ?? 0)
    || pending.base_head_hash !== (head?.event_hash ?? null)
    || pending.base_head_segment !== (head?.segment ?? null)
  ) {
    throw new Error("PENDING_RECOVERY_HEAD_MISMATCH");
  }
}

function emptyRecoveryResult(head: LedgerHead | null): RecoveryResult {
  return {
    recovered: false,
    restored_head: head,
    quarantined_paths: [],
    removed_orphan_payloads: [],
    completed_erasure_hashes: [],
    pending_recovery: null
  };
}

function canonicalPending(pending: PendingRecovery): string {
  return JSON.stringify(pending);
}

export function recoveryEventPayload(pending: PendingRecovery): RecoveryEventPayload {
  const quarantineNames = [
    ...pending.tail_repairs.map((repair) => repair.quarantine_basename),
    ...pending.orphan_files.map((orphan) => orphan.quarantine_basename),
    ...pending.ledger_orphan_files.map((orphan) => orphan.quarantine_basename)
  ];
  const boundedNames = quarantineNames.slice(0, MAX_RECOVERY_QUARANTINE_NAMES);
  return {
    quarantined_count: quarantineNames.length,
    quarantined_files: boundedNames,
    quarantined_files_truncated: quarantineNames.length > boundedNames.length,
    removed_orphan_payload_count: pending.orphan_files.filter(({ source_basename }) => (
      /^([0-9a-f]{64})\.json$/.test(source_basename)
    )).length,
    completed_erasure_count: pendingErasedPayloadHashes(pending).length
  };
}

async function assertCommittedRecoveryEvent(
  pending: PendingRecovery,
  head: LedgerHead | null,
  events: readonly LedgerEvent[],
  store: RecoveryStore
): Promise<void> {
  const event = events.at(-1);
  const baseEvents = events.slice(0, -1);
  const baseEvent = baseEvents.at(-1);
  if (
    !head
    || !event
    || event.event_hash !== head.event_hash
    || event.event_hash !== pending.recovery_event_hash
    || event.event_type !== "ledger_recovered"
    || event.sequence !== pending.base_head_sequence + 1
    || event.previous_event_hash !== pending.base_head_hash
    || (baseEvent?.event_hash ?? null) !== pending.base_head_hash
    || (baseEvent?.sequence ?? 0) !== pending.base_head_sequence
    || segmentNameForSequence(pending.base_head_sequence) !== pending.base_head_segment
  ) {
    throw new Error("PENDING_RECOVERY_EVENT_MISMATCH");
  }

  await assertPendingRecoveryAuthority(pending, baseEvents, store);
  const envelope = await store.readPayload(event.payload_hash);
  if (canonicalJson(envelope.value) !== canonicalJson(recoveryEventPayload(pending))) {
    throw new Error("PENDING_RECOVERY_EVENT_MISMATCH");
  }
}

async function assertPendingRecoveryAuthority(
  pending: PendingRecovery,
  events: readonly LedgerEvent[],
  store: Pick<RecoveryStore, "readPayload">
): Promise<void> {
  const referencedPayloads = new Set(events.map((event) => event.payload_hash));
  for (const orphan of pending.orphan_files) {
    const payloadMatch = /^([0-9a-f]{64})\.json$/.exec(orphan.source_basename);
    if (payloadMatch && referencedPayloads.has(payloadMatch[1])) {
      throw new Error("PENDING_RECOVERY_UNAUTHORIZED:payload");
    }
  }

  const erased = new Set(
    (await collectCommittedErasureState(store, events)).erased_payload_hashes
  );
  if (pendingErasedPayloadHashes(pending).some((hash) => !erased.has(hash))) {
    throw new Error("PENDING_RECOVERY_UNAUTHORIZED:erasure");
  }

  const headSegmentNumber = pending.base_head_segment === null
    ? null
    : segmentNumber(pending.base_head_segment);
  for (const repair of pending.tail_repairs) {
    const sourceNumber = segmentNumber(repair.source_basename);
    const authorized = sourceNumber !== null && (
      headSegmentNumber === null
        ? repair.committed_prefix_hash === null
        : sourceNumber === headSegmentNumber
          ? repair.committed_prefix_hash !== null
          : sourceNumber > headSegmentNumber && repair.committed_prefix_hash === null
    );
    if (!authorized) throw new Error("PENDING_RECOVERY_UNAUTHORIZED:tail");
  }
}

function segmentNameForSequence(sequence: number): string | null {
  if (sequence === 0) return null;
  const number = Math.ceil(sequence / LEDGER_SEGMENT_EVENT_LIMIT);
  return `events-${String(number).padStart(6, "0")}.jsonl`;
}

function quarantineName(): string {
  const name = `q-${randomUUID()}.bin`;
  if (!QUARANTINE_PATTERN.test(name)) throw new Error("Unsafe quarantine filename generated.");
  return name;
}

export async function collectCommittedErasureState(
  store: Pick<RecoveryStore, "readPayload">,
  events: readonly LedgerEvent[]
): Promise<CommittedErasureState> {
  const tombstones = events.filter((event) => event.event_type === "mutation_erased");
  const tombstonePayloadHashes = new Set(tombstones.map((event) => event.payload_hash));
  const erased = new Set<string>();

  for (const event of tombstones) {
    const envelope = await store.readPayload(event.payload_hash);
    const authorized = await authorizeErasurePayload({
      project_id: event.project_id,
      erasure_sequence: event.sequence,
      events,
      payload: envelope.value,
      load_payload: async (hash) => (await store.readPayload(hash)).value,
      allow_missing_authorized_payloads: true
    });
    for (const hash of authorized.erased_payload_hashes) erased.add(hash);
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
  const payload = value as Record<string, unknown>;
  const hashes = payload.erased_payload_hashes;
  if (!Array.isArray(hashes) || hashes.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:erased_payload_hashes must contain 1-${MAX_ARRAY_ITEMS} hashes`
    );
  }

  const unique = new Set<string>();
  for (const hash of hashes) {
    assertErasedPayloadHash(hash);
    if (unique.has(hash)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:erased payload hashes must be unique");
    }
    unique.add(hash);
  }
  for (const hash of terminalPayloadHashes(payload.tombstone)) unique.add(hash);
  if (unique.size === 0) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:at least one erased payload hash is required");
  }
  return [...unique];
}

function terminalPayloadHashes(value: unknown): string[] {
  if (value === undefined) return [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone must be an object");
  }
  const terminals = (value as Record<string, unknown>).decision_terminals;
  if (terminals === undefined) return [];
  if (!Array.isArray(terminals) || terminals.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:decision_terminals must contain 0-${MAX_ARRAY_ITEMS} entries`
    );
  }
  const hashes: string[] = [];
  for (const value of terminals) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:decision terminal must be an object");
    }
    const terminal = value as Record<string, unknown>;
    assertErasedPayloadHash(terminal.decision_payload_hash);
    hashes.push(terminal.decision_payload_hash as string);
    if (terminal.proposal_payload_hash !== null && terminal.proposal_payload_hash !== undefined) {
      assertErasedPayloadHash(terminal.proposal_payload_hash);
      hashes.push(terminal.proposal_payload_hash as string);
    }
  }
  return hashes;
}

function assertErasedPayloadHash(value: unknown): asserts value is string {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    throw new Error("ERASURE_TOMBSTONE_INVALID:erased payload hash is invalid");
  }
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
    throw new Error(`Failed to list ledger recovery segments: ${safeErrorCode(error)}`, {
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
    throw new Error(`Failed to list payloads during recovery: ${safeErrorCode(error)}`, {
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

async function listInternalTemporaryFiles(paths: RecoveryPaths): Promise<{
  payloads: string[];
  ledger: string[];
}> {
  const payloads = await listMatchingTemporaries(
    paths.payloads,
    [PAYLOAD_PUBLISH_TEMP_PATTERN]
  );
  const ledger = await listMatchingTemporaries(
    paths.ledger,
    [
      HEAD_PUBLISH_TEMP_PATTERN,
      LEDGER_RECOVERY_TEMP_PATTERN,
      RECOVERY_PENDING_TEMP_PATTERN
    ]
  );
  if (payloads.length + ledger.length > MAX_RECOVERY_TEMPORARIES) {
    throw new Error("RECOVERY_TEMP_LIMIT_EXCEEDED");
  }
  return { payloads, ledger };
}

async function listMatchingTemporaries(
  directory: string,
  patterns: readonly RegExp[]
): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return [];
    throw new Error(`Failed to list recovery temporaries in ${basename(directory)}: ${safeErrorCode(error)}`, {
      cause: error
    });
  }
  const names: string[] = [];
  for (const entry of entries) {
    if (!patterns.some((pattern) => pattern.test(entry.name))) continue;
    if (!entry.isFile() || entry.isSymbolicLink()) {
      throw new Error(`RECOVERY_TEMP_NOT_REGULAR:${entry.name.slice(0, 255)}`);
    }
    names.push(entry.name);
    if (names.length > MAX_RECOVERY_TEMPORARIES) {
      throw new Error("RECOVERY_TEMP_LIMIT_EXCEEDED");
    }
  }
  return names.sort();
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
      `Failed to restore committed prefix for ${basename(target)}: ${safeErrorCode(primaryError)}; `
      + `temporary cleanup failed: ${safeErrorCode(cleanupError)}`,
      { cause: primaryError }
    );
  }
  throw new Error(
    `Failed to restore committed prefix for ${basename(target)}: ${safeErrorCode(primaryError)}`,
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
    throw new Error(`Failed to remove ${label}: ${safeErrorCode(error)}`, { cause: error });
  }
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
          `Failed to write ${label}: ${safeErrorCode(primaryError)}; close failed: ${safeErrorCode(cleanupError)}`,
          { cause: primaryError }
        );
      }
      throw new Error(`Failed to close ${label}: ${safeErrorCode(cleanupError)}`, {
        cause: cleanupError
      });
    }
  }
  if (primaryError) {
    throw new Error(`Failed to write ${label}: ${safeErrorCode(primaryError)}`, {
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
          `Failed to sync recovery directory ${basename(path)}: ${safeErrorCode(primaryError)}; `
          + `close failed: ${safeErrorCode(cleanupError)}`,
          { cause: primaryError }
        );
      }
      throw cleanupError;
    }
  }
  if (primaryError) {
    throw new Error(`Failed to sync recovery directory ${basename(path)}: ${safeErrorCode(primaryError)}`, {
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
    throw new Error("Recovery path escapes the project storage root.");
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

function isNodeErrorWithCause(error: unknown, code: string): boolean {
  let current = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    if ("code" in current && current.code === code) return true;
    current = current.cause;
  }
  return false;
}

function safeErrorCode(error: unknown): string {
  return error instanceof Error && "code" in error && typeof error.code === "string"
    ? error.code.slice(0, 32)
    : "UNKNOWN";
}
