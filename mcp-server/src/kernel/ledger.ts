import { randomUUID } from "node:crypto";
import {
  link,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm
} from "node:fs/promises";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import { canonicalJson, sha256Canonical } from "./canonicalJson.js";
import {
  KERNEL_SCHEMA_VERSION,
  LEDGER_SEGMENT_EVENT_LIMIT,
  MAX_EVENT_PAYLOAD_BYTES
} from "./constants.js";
import { ProjectLock } from "./projectLock.js";
import { assertPayloadBounds } from "./sensitiveData.js";
import type { LedgerEvent, LedgerHead, PayloadEnvelope } from "./types.js";

const HEAD_FILENAME = "head.json";
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEGMENT_PATTERN = /^events-([0-9]{6,})\.jsonl$/;
const STORAGE_DIRECTORIES = [
  "ledger",
  "checkpoints",
  "indexes",
  "payloads",
  "quarantine",
  "backups"
] as const;

export interface LedgerStoreOptions {
  project_storage_root: string;
  project_id: string;
}

export interface AppendEventInput {
  event_type: string;
  payload: unknown | ((event_id: string) => unknown);
  expected_head: string | null;
  git_anchor: string | null;
  after_commit?: (head: LedgerHead) => Promise<void>;
}

export interface AppendEventResult {
  event: LedgerEvent;
  head: LedgerHead;
  payload_hash: string;
  post_commit_degraded: boolean;
}

export type LedgerTailState = "clean" | "uncommitted_tail" | "corrupt_uncommitted_tail" | "unknown";

export interface LedgerVerificationError {
  code: string;
  message: string;
  sequence?: number;
  segment?: string;
}

export interface LedgerVerificationResult {
  valid: boolean;
  head: LedgerHead | null;
  committed_event_count: number;
  tail_state: LedgerTailState;
  error: LedgerVerificationError | null;
}

interface LedgerPaths {
  root: string;
  ledger: string;
  checkpoints: string;
  indexes: string;
  payloads: string;
  quarantine: string;
  backups: string;
  head: string;
}

interface SegmentRecord {
  text: string;
  terminated: boolean;
  segment: string;
  line: number;
}

interface SegmentScan {
  committed: LedgerEvent[];
  tail_state: Exclude<LedgerTailState, "unknown">;
}

class LedgerDataError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly sequence?: number,
    readonly segment?: string
  ) {
    super(message);
  }
}

export class LedgerStore {
  readonly project_storage_root: string;
  readonly project_id: string;
  private readonly paths: LedgerPaths;
  private readonly lock: ProjectLock;

  constructor(options: LedgerStoreOptions) {
    if (typeof options.project_id !== "string" || !UUID_PATTERN.test(options.project_id)) {
      throw new Error("Ledger project_id must be an RFC-style UUID.");
    }
    this.project_storage_root = resolve(options.project_storage_root);
    this.project_id = options.project_id;
    this.paths = createLedgerPaths(this.project_storage_root);
    this.lock = new ProjectLock(this.project_storage_root);
  }

  async readHead(): Promise<LedgerHead | null> {
    let raw: string;
    try {
      raw = await readFile(this.paths.head, "utf8");
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return null;
      throw new Error(`Failed to read ledger head ${this.paths.head}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    let value: unknown;
    try {
      value = JSON.parse(raw);
      return validateHead(value);
    } catch (error) {
      throw new Error(`Invalid ledger head ${this.paths.head}: ${messageFrom(error)}`, {
        cause: error
      });
    }
  }

  async readCommittedEvents(): Promise<LedgerEvent[]> {
    const head = await this.readHead();
    if (!head) return [];
    return (await this.scanSegments(head, false)).committed;
  }

  async readPayload<T = unknown>(hash: string): Promise<PayloadEnvelope<T>> {
    if (!HASH_PATTERN.test(hash)) throw new Error(`Invalid payload hash: ${hash}.`);
    const target = resolveContainedPath(this.paths.root, "payloads", `${hash}.json`);
    let raw: string;
    try {
      raw = await readFile(target, "utf8");
    } catch (error) {
      if (isNodeError(error, "ENOENT")) throw new Error(`PAYLOAD_NOT_FOUND:${hash}`);
      throw new Error(`Failed to read payload ${hash}: ${messageFrom(error)}`, { cause: error });
    }

    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch (error) {
      throw new Error(`PAYLOAD_INVALID:${hash}:malformed JSON`, { cause: error });
    }
    const envelope = validatePayloadEnvelope(value, hash);
    assertPayloadBounds(envelope, {
      label: "event payload",
      max_bytes: MAX_EVENT_PAYLOAD_BYTES
    });
    const canonicalBytes = `${canonicalJson(envelope)}\n`;
    if (raw !== canonicalBytes) throw new Error(`PAYLOAD_NON_CANONICAL:${hash}`);
    if (sha256Canonical(envelope) !== hash) throw new Error(`PAYLOAD_HASH_MISMATCH:${hash}`);
    return envelope as PayloadEnvelope<T>;
  }

  async append(input: AppendEventInput): Promise<AppendEventResult> {
    validateAppendInput(input);
    return this.lock.withLock(async () => {
      const current = await this.readHead();
      if ((current?.event_hash ?? null) !== input.expected_head) {
        throw new Error("STALE_LEDGER_HEAD");
      }

      const eventId = randomUUID();
      const payloadValue = typeof input.payload === "function"
        ? input.payload(eventId)
        : input.payload;
      const payloadEnvelope: PayloadEnvelope<unknown> = {
        payload_id: randomUUID(),
        schema_version: KERNEL_SCHEMA_VERSION,
        value: payloadValue
      };
      assertPayloadBounds(payloadEnvelope, {
        label: "event payload",
        max_bytes: MAX_EVENT_PAYLOAD_BYTES
      });
      const payloadHash = sha256Canonical(payloadEnvelope);

      await this.createLayout();
      await this.writePayload(payloadHash, payloadEnvelope);

      const sequence = (current?.sequence ?? 0) + 1;
      const eventWithoutHash: Omit<LedgerEvent, "event_hash"> = {
        event_id: eventId,
        sequence,
        event_type: input.event_type,
        project_id: this.project_id,
        previous_event_hash: current?.event_hash ?? null,
        payload_hash: payloadHash,
        git_anchor: input.git_anchor,
        recorded_at: new Date().toISOString(),
        schema_version: KERNEL_SCHEMA_VERSION
      };
      const event: LedgerEvent = {
        ...eventWithoutHash,
        event_hash: sha256Canonical(eventWithoutHash)
      };
      const segment = ledgerSegmentNameForSequence(sequence);
      await this.appendEvent(segment, event);

      const head: LedgerHead = {
        sequence,
        event_id: eventId,
        event_hash: event.event_hash,
        segment
      };
      await this.commitHead(head);

      let postCommitDegraded = false;
      try {
        await input.after_commit?.(head);
      } catch {
        postCommitDegraded = true;
      }
      return {
        event,
        head,
        payload_hash: payloadHash,
        post_commit_degraded: postCommitDegraded
      };
    });
  }

  async verifyCommittedChain(): Promise<LedgerVerificationResult> {
    let head: LedgerHead | null;
    try {
      head = await this.readHead();
    } catch (error) {
      return invalidVerification(null, 0, "unknown", "HEAD_INVALID", messageFrom(error));
    }

    if (!head) {
      const tailState = await this.inspectHeadlessTail();
      return {
        valid: true,
        head: null,
        committed_event_count: 0,
        tail_state: tailState,
        error: null
      };
    }

    let scan: SegmentScan;
    try {
      scan = await this.scanSegments(head, true);
    } catch (error) {
      const ledgerError = asLedgerDataError(error);
      return invalidVerification(
        head,
        ledgerError.sequence === undefined ? 0 : Math.max(ledgerError.sequence - 1, 0),
        "unknown",
        ledgerError.code,
        ledgerError.message,
        ledgerError.sequence,
        ledgerError.segment
      );
    }

    const expectedHeadSegment = ledgerSegmentNameForSequence(head.sequence);
    if (head.segment !== expectedHeadSegment) {
      return invalidVerification(
        head,
        scan.committed.length,
        scan.tail_state,
        "HEAD_SEGMENT_MISMATCH",
        `Ledger head segment ${head.segment} does not match sequence ${head.sequence}.`,
        head.sequence,
        head.segment
      );
    }

    let previousHash: string | null = null;
    for (let index = 0; index < scan.committed.length; index += 1) {
      const event = scan.committed[index];
      const expectedSequence = index + 1;
      if (event.sequence !== expectedSequence) {
        return invalidVerification(
          head,
          index,
          scan.tail_state,
          "EVENT_SEQUENCE_MISMATCH",
          `Expected ledger sequence ${expectedSequence}, received ${event.sequence}.`,
          event.sequence
        );
      }
      if (event.previous_event_hash !== previousHash) {
        return invalidVerification(
          head,
          index,
          scan.tail_state,
          "EVENT_PREVIOUS_HASH_MISMATCH",
          `Ledger sequence ${event.sequence} has an invalid previous hash.`,
          event.sequence
        );
      }
      if (event.project_id !== this.project_id) {
        return invalidVerification(
          head,
          index,
          scan.tail_state,
          "EVENT_PROJECT_MISMATCH",
          `Ledger sequence ${event.sequence} belongs to another project.`,
          event.sequence
        );
      }
      if (event.schema_version !== KERNEL_SCHEMA_VERSION) {
        return invalidVerification(
          head,
          index,
          scan.tail_state,
          "EVENT_SCHEMA_MISMATCH",
          `Ledger sequence ${event.sequence} has an unsupported schema.`,
          event.sequence
        );
      }

      const { event_hash: eventHash, ...eventWithoutHash } = event;
      if (sha256Canonical(eventWithoutHash) !== eventHash) {
        return invalidVerification(
          head,
          index,
          scan.tail_state,
          "EVENT_HASH_MISMATCH",
          `Ledger sequence ${event.sequence} has an invalid canonical hash.`,
          event.sequence
        );
      }

      try {
        await this.readPayload(event.payload_hash);
      } catch (error) {
        return invalidVerification(
          head,
          index,
          scan.tail_state,
          "PAYLOAD_INVALID",
          `Ledger sequence ${event.sequence} payload is unavailable or invalid: ${messageFrom(error)}`,
          event.sequence
        );
      }
      previousHash = eventHash;
    }

    const finalEvent = scan.committed.at(-1);
    if (!finalEvent
      || finalEvent.event_id !== head.event_id
      || finalEvent.event_hash !== head.event_hash
      || finalEvent.sequence !== head.sequence) {
      return invalidVerification(
        head,
        scan.committed.length,
        scan.tail_state,
        "HEAD_EVENT_MISMATCH",
        "Ledger head does not name the final committed event.",
        head.sequence,
        head.segment
      );
    }

    return {
      valid: true,
      head,
      committed_event_count: scan.committed.length,
      tail_state: scan.tail_state,
      error: null
    };
  }

  private async createLayout(): Promise<void> {
    await Promise.all(STORAGE_DIRECTORIES.map(async (name) => {
      await mkdir(resolveContainedPath(this.paths.root, name), { recursive: true });
    }));
  }

  private async writePayload(hash: string, envelope: PayloadEnvelope<unknown>): Promise<void> {
    const target = resolveContainedPath(this.paths.root, "payloads", `${hash}.json`);
    const bytes = Buffer.from(`${canonicalJson(envelope)}\n`, "utf8");
    const temporary = resolveContainedPath(
      this.paths.root,
      "payloads",
      `.${basename(target)}.${process.pid}.${randomUUID()}.tmp`
    );

    let handle;
    try {
      handle = await open(temporary, "wx");
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = undefined;

      try {
        await link(temporary, target);
      } catch (error) {
        if (!isNodeError(error, "EEXIST")) throw error;
        const existing = await readFile(target);
        if (!existing.equals(bytes)) throw new Error(`PAYLOAD_HASH_COLLISION:${hash}`);
      }
    } catch (error) {
      throw new Error(`Failed to publish payload ${hash}: ${messageFrom(error)}`, { cause: error });
    } finally {
      if (handle) await handle.close();
      await rm(temporary, { force: true });
    }
  }

  private async appendEvent(segment: string, event: LedgerEvent): Promise<void> {
    assertSafeSegmentName(segment);
    const target = resolveContainedPath(this.paths.root, "ledger", segment);
    let handle;
    try {
      handle = await open(target, "a");
      await handle.writeFile(`${canonicalJson(event)}\n`, "utf8");
      await handle.sync();
    } catch (error) {
      throw new Error(`Failed to append ledger event ${event.sequence}: ${messageFrom(error)}`, {
        cause: error
      });
    } finally {
      await handle?.close();
    }
  }

  private async commitHead(head: LedgerHead): Promise<void> {
    const bytes = Buffer.from(`${canonicalJson(head)}\n`, "utf8");
    const temporary = resolveContainedPath(
      this.paths.root,
      "ledger",
      `.${HEAD_FILENAME}.${process.pid}.${randomUUID()}.tmp`
    );
    let handle;
    try {
      handle = await open(temporary, "wx");
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = undefined;
      await rename(temporary, this.paths.head);
    } catch (error) {
      throw new Error(`Failed to commit ledger head ${head.sequence}: ${messageFrom(error)}`, {
        cause: error
      });
    } finally {
      if (handle) await handle.close();
      await rm(temporary, { force: true });
    }
  }

  private async scanSegments(head: LedgerHead, inspectTail: boolean): Promise<SegmentScan> {
    const records = await this.readSegmentRecords(
      inspectTail ? undefined : safeSegmentNumber(head.segment) ?? undefined
    );
    const committed: LedgerEvent[] = [];
    let headReached = false;
    let tailState: Exclude<LedgerTailState, "unknown"> = "clean";
    let tailPreviousHash = head.event_hash;
    let tailSequence = head.sequence + 1;

    for (const record of records) {
      if (!headReached) {
        if (record.text.length === 0 || !record.terminated) {
          throw new LedgerDataError(
            "EVENT_INVALID",
            `Committed ledger record ${record.segment}:${record.line} is incomplete.`,
            committed.length + 1,
            record.segment
          );
        }
        const event = parseEventRecord(record, committed.length + 1);
        committed.push(event);
        if (committed.length === head.sequence) {
          headReached = true;
          if (!inspectTail) break;
        }
        continue;
      }

      if (!inspectTail) break;
      if (record.text.length === 0 || !record.terminated) {
        tailState = "corrupt_uncommitted_tail";
        continue;
      }
      try {
        const event = parseEventRecord(record, tailSequence);
        const { event_hash: eventHash, ...eventWithoutHash } = event;
        const valid = event.sequence === tailSequence
          && event.previous_event_hash === tailPreviousHash
          && event.project_id === this.project_id
          && event.schema_version === KERNEL_SCHEMA_VERSION
          && sha256Canonical(eventWithoutHash) === eventHash;
        if (!valid) {
          tailState = "corrupt_uncommitted_tail";
          continue;
        }
        if (tailState === "clean") tailState = "uncommitted_tail";
        tailSequence += 1;
        tailPreviousHash = eventHash;
      } catch {
        tailState = "corrupt_uncommitted_tail";
      }
    }

    if (!headReached) {
      throw new LedgerDataError(
        "COMMITTED_HEAD_NOT_FOUND",
        `Ledger head sequence ${head.sequence} is not present in the segment files.`,
        committed.length + 1,
        head.segment
      );
    }
    return { committed, tail_state: tailState };
  }

  private async inspectHeadlessTail(): Promise<Exclude<LedgerTailState, "unknown">> {
    let records: SegmentRecord[];
    try {
      records = await this.readSegmentRecords();
    } catch {
      return "corrupt_uncommitted_tail";
    }
    if (records.length === 0) return "clean";

    let previousHash: string | null = null;
    let sequence = 1;
    for (const record of records) {
      if (record.text.length === 0 || !record.terminated) return "corrupt_uncommitted_tail";
      try {
        const event = parseEventRecord(record, sequence);
        const { event_hash: eventHash, ...eventWithoutHash } = event;
        if (event.sequence !== sequence
          || event.previous_event_hash !== previousHash
          || event.project_id !== this.project_id
          || event.schema_version !== KERNEL_SCHEMA_VERSION
          || sha256Canonical(eventWithoutHash) !== eventHash) {
          return "corrupt_uncommitted_tail";
        }
        sequence += 1;
        previousHash = eventHash;
      } catch {
        return "corrupt_uncommitted_tail";
      }
    }
    return "uncommitted_tail";
  }

  private async readSegmentRecords(maxSegmentNumber?: number): Promise<SegmentRecord[]> {
    let names: string[];
    try {
      names = (await readdir(this.paths.ledger))
        .filter((name) => {
          const number = safeSegmentNumber(name);
          return number !== null && (maxSegmentNumber === undefined || number <= maxSegmentNumber);
        })
        .sort(compareSegmentNames);
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return [];
      throw new LedgerDataError(
        "LEDGER_READ_FAILED",
        `Failed to list ledger segments: ${messageFrom(error)}`
      );
    }

    const records: SegmentRecord[] = [];
    for (const name of names) {
      const target = resolveContainedPath(this.paths.root, "ledger", name);
      let raw: string;
      try {
        raw = await readFile(target, "utf8");
      } catch (error) {
        throw new LedgerDataError(
          "LEDGER_READ_FAILED",
          `Failed to read ledger segment ${name}: ${messageFrom(error)}`,
          undefined,
          name
        );
      }
      const lines = raw.split("\n");
      const finalIndex = lines.length - 1;
      for (let index = 0; index < lines.length; index += 1) {
        if (index === finalIndex && lines[index] === "" && raw.endsWith("\n")) continue;
        records.push({
          text: lines[index],
          terminated: index < finalIndex,
          segment: name,
          line: index + 1
        });
      }
    }
    return records;
  }
}

export function ledgerSegmentNameForSequence(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error("Ledger sequence must be a positive safe integer.");
  }
  const segmentNumber = Math.floor((sequence - 1) / LEDGER_SEGMENT_EVENT_LIMIT) + 1;
  return `events-${String(segmentNumber).padStart(6, "0")}.jsonl`;
}

function createLedgerPaths(root: string): LedgerPaths {
  return {
    root,
    ledger: resolveContainedPath(root, "ledger"),
    checkpoints: resolveContainedPath(root, "checkpoints"),
    indexes: resolveContainedPath(root, "indexes"),
    payloads: resolveContainedPath(root, "payloads"),
    quarantine: resolveContainedPath(root, "quarantine"),
    backups: resolveContainedPath(root, "backups"),
    head: resolveContainedPath(root, "ledger", HEAD_FILENAME)
  };
}

function validateAppendInput(input: AppendEventInput): void {
  if (typeof input.event_type !== "string" || input.event_type.length === 0) {
    throw new Error("Ledger event_type must be a nonempty string.");
  }
  if (input.expected_head !== null && typeof input.expected_head !== "string") {
    throw new Error("Ledger expected_head must be a string or null.");
  }
  if (input.git_anchor !== null && typeof input.git_anchor !== "string") {
    throw new Error("Ledger git_anchor must be a string or null.");
  }
  if (typeof input.payload === "function" && input.payload.length > 1) {
    throw new Error("Ledger payload factory accepts only event_id.");
  }
}

function validateHead(value: unknown): LedgerHead {
  assertExactObjectKeys(value, ["event_hash", "event_id", "segment", "sequence"], "ledger head");
  const head = value as Record<string, unknown>;
  if (!Number.isSafeInteger(head.sequence) || Number(head.sequence) <= 0) {
    throw new Error("sequence must be a positive safe integer");
  }
  if (typeof head.event_id !== "string" || !UUID_PATTERN.test(head.event_id)) {
    throw new Error("event_id must be an RFC-style UUID");
  }
  if (typeof head.event_hash !== "string" || !HASH_PATTERN.test(head.event_hash)) {
    throw new Error("event_hash must be a lowercase SHA-256 hash");
  }
  if (typeof head.segment !== "string") throw new Error("segment must be a string");
  assertSafeSegmentName(head.segment);
  return {
    sequence: Number(head.sequence),
    event_id: head.event_id,
    event_hash: head.event_hash,
    segment: head.segment
  };
}

function validatePayloadEnvelope(value: unknown, hash: string): PayloadEnvelope<unknown> {
  try {
    assertExactObjectKeys(value, ["payload_id", "schema_version", "value"], "payload envelope");
    const envelope = value as Record<string, unknown>;
    if (typeof envelope.payload_id !== "string" || !UUID_PATTERN.test(envelope.payload_id)) {
      throw new Error("payload_id must be an RFC-style UUID");
    }
    if (envelope.schema_version !== KERNEL_SCHEMA_VERSION) {
      throw new Error(`schema_version must be ${KERNEL_SCHEMA_VERSION}`);
    }
    return {
      payload_id: envelope.payload_id,
      schema_version: KERNEL_SCHEMA_VERSION,
      value: envelope.value
    };
  } catch (error) {
    throw new Error(`PAYLOAD_INVALID:${hash}:${messageFrom(error)}`, { cause: error });
  }
}

function parseEventRecord(record: SegmentRecord, expectedSequence: number): LedgerEvent {
  let value: unknown;
  try {
    value = JSON.parse(record.text);
  } catch (error) {
    throw new LedgerDataError(
      "EVENT_INVALID",
      `Ledger record ${record.segment}:${record.line} is malformed JSON.`,
      expectedSequence,
      record.segment
    );
  }

  try {
    return validateEvent(value);
  } catch (error) {
    throw new LedgerDataError(
      "EVENT_INVALID",
      `Ledger record ${record.segment}:${record.line} is invalid: ${messageFrom(error)}`,
      expectedSequence,
      record.segment
    );
  }
}

function validateEvent(value: unknown): LedgerEvent {
  assertExactObjectKeys(value, [
    "event_hash",
    "event_id",
    "event_type",
    "git_anchor",
    "payload_hash",
    "previous_event_hash",
    "project_id",
    "recorded_at",
    "schema_version",
    "sequence"
  ], "ledger event");
  const event = value as Record<string, unknown>;
  if (typeof event.event_id !== "string" || !UUID_PATTERN.test(event.event_id)) {
    throw new Error("event_id must be an RFC-style UUID");
  }
  if (!Number.isSafeInteger(event.sequence) || Number(event.sequence) <= 0) {
    throw new Error("sequence must be a positive safe integer");
  }
  if (typeof event.event_type !== "string" || event.event_type.length === 0) {
    throw new Error("event_type must be nonempty");
  }
  if (typeof event.project_id !== "string" || !UUID_PATTERN.test(event.project_id)) {
    throw new Error("project_id must be an RFC-style UUID");
  }
  if (event.previous_event_hash !== null
    && (typeof event.previous_event_hash !== "string" || !HASH_PATTERN.test(event.previous_event_hash))) {
    throw new Error("previous_event_hash must be a lowercase SHA-256 hash or null");
  }
  if (typeof event.payload_hash !== "string" || !HASH_PATTERN.test(event.payload_hash)) {
    throw new Error("payload_hash must be a lowercase SHA-256 hash");
  }
  if (event.git_anchor !== null && typeof event.git_anchor !== "string") {
    throw new Error("git_anchor must be a string or null");
  }
  if (typeof event.recorded_at !== "string" || !Number.isFinite(Date.parse(event.recorded_at))) {
    throw new Error("recorded_at must be an ISO timestamp");
  }
  if (event.schema_version !== KERNEL_SCHEMA_VERSION) {
    throw new Error(`schema_version must be ${KERNEL_SCHEMA_VERSION}`);
  }
  if (typeof event.event_hash !== "string" || !HASH_PATTERN.test(event.event_hash)) {
    throw new Error("event_hash must be a lowercase SHA-256 hash");
  }
  return {
    event_id: event.event_id,
    sequence: Number(event.sequence),
    event_type: event.event_type,
    project_id: event.project_id,
    previous_event_hash: event.previous_event_hash as string | null,
    payload_hash: event.payload_hash,
    git_anchor: event.git_anchor as string | null,
    recorded_at: event.recorded_at,
    schema_version: KERNEL_SCHEMA_VERSION,
    event_hash: event.event_hash
  };
}

function assertExactObjectKeys(value: unknown, keys: string[], label: string): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index])) {
    throw new Error(`${label} has unexpected or missing fields`);
  }
}

function assertSafeSegmentName(name: string): void {
  if (safeSegmentNumber(name) === null) {
    throw new Error(`unsafe ledger segment name ${name}`);
  }
}

function compareSegmentNames(left: string, right: string): number {
  const leftNumber = safeSegmentNumber(left) ?? 0;
  const rightNumber = safeSegmentNumber(right) ?? 0;
  return leftNumber - rightNumber || (left < right ? -1 : left > right ? 1 : 0);
}

function safeSegmentNumber(name: string): number | null {
  const match = SEGMENT_PATTERN.exec(name);
  if (!match) return null;
  const number = Number(match[1]);
  if (!Number.isSafeInteger(number) || number <= 0) return null;
  return name === `events-${String(number).padStart(6, "0")}.jsonl`
    ? number
    : null;
}

function resolveContainedPath(root: string, ...parts: string[]): string {
  const target = resolve(root, ...parts);
  const relativePath = relative(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new Error(`Ledger path escapes project storage root ${root}.`);
  }
  return target;
}

function invalidVerification(
  head: LedgerHead | null,
  committedEventCount: number,
  tailState: LedgerTailState,
  code: string,
  message: string,
  sequence?: number,
  segment?: string
): LedgerVerificationResult {
  return {
    valid: false,
    head,
    committed_event_count: committedEventCount,
    tail_state: tailState,
    error: {
      code,
      message,
      ...(sequence === undefined ? {} : { sequence }),
      ...(segment === undefined ? {} : { segment })
    }
  };
}

function asLedgerDataError(error: unknown): LedgerDataError {
  return error instanceof LedgerDataError
    ? error
    : new LedgerDataError("LEDGER_READ_FAILED", messageFrom(error));
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
