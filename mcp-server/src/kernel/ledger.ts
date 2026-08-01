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
import { authorizeErasurePayload } from "./erasureAuthorization.js";
import { ProjectLock } from "./projectLock.js";
import {
  writeIndexesAtomically,
  type IndexFileOperations
} from "./indexes.js";
import { reduceKernelState } from "./reducers.js";
import {
  armPendingRecoveryEvent,
  assertPayloadHash,
  collectCommittedErasureState,
  completePendingRecovery,
  isMissingErasedPayloadError,
  recoverLedgerForWrite,
  recoveryEventPayload,
  type RecoveryFailpoint,
  type RecoveryResult,
  type RecoveryStore,
  type VerifiedCommittedSnapshot
} from "./recovery.js";
import { assertPayloadBounds } from "./sensitiveData.js";
import type {
  DecisionLifecycleBinding,
  DecisionLifecycleOutcome,
  LedgerEvent,
  LedgerHead,
  PayloadEnvelope,
  ProposalAction
} from "./types.js";

const HEAD_FILENAME = "head.json";
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SEGMENT_PATTERN = /^events-([0-9]{6,})\.jsonl$/;
const MAX_DECISION_BINDING_STRING_BYTES = 256;
const PROPOSAL_ACTIONS = new Set<ProposalAction>([
  "introduce",
  "supersede",
  "revoke",
  "erase"
]);
const DECISION_OUTCOMES = new Set<DecisionLifecycleOutcome>([
  "accepted",
  "rejected",
  "superseded",
  "revoked"
]);
const LEDGER_EVENT_KEYS = [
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
] as const;
const WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES = new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);
const STORAGE_DIRECTORIES = [
  "ledger",
  "checkpoints",
  "indexes",
  "payloads",
  "quarantine",
  "backups"
] as const;
export type LedgerFailpoint =
  | "after_payload_sync"
  | "after_event_sync"
  | "after_head_commit"
  | "after_erasure_commit"
  | RecoveryFailpoint;

export type LedgerFailpointHook = (name: LedgerFailpoint) => void | Promise<void>;

export interface LedgerStoreOptions {
  project_storage_root: string;
  project_id: string;
  file_operations?: Partial<LedgerFileOperations>;
  index_file_operations?: Partial<IndexFileOperations>;
  failpoint?: LedgerFailpointHook;
}

interface LedgerFileHandle {
  writeFile(data: string | Uint8Array, encoding?: BufferEncoding): Promise<void>;
  sync(): Promise<void>;
  close(): Promise<void>;
}

export interface LedgerFileOperations {
  open: (path: string, flags: string) => Promise<LedgerFileHandle>;
  link: (existingPath: string, newPath: string) => Promise<void>;
  rename: (source: string, target: string) => Promise<void>;
  rm: (path: string, options?: { force?: boolean }) => Promise<void>;
  sync_directory: (path: string) => Promise<void>;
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
  committed: CommittedSegmentEvent[];
  head_record: SegmentRecord;
}

interface CommittedSegmentEvent {
  event: LedgerEvent;
  segment: string;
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

function assertCommittedEventIntegrity(
  event: LedgerEvent,
  previousHash: string | null,
  projectId: string,
  segment: string
): void {
  if (event.previous_event_hash !== previousHash) {
    throw new LedgerDataError(
      "EVENT_PREVIOUS_HASH_MISMATCH",
      `Ledger sequence ${event.sequence} has an invalid previous hash.`,
      event.sequence,
      segment
    );
  }
  if (event.project_id !== projectId) {
    throw new LedgerDataError(
      "EVENT_PROJECT_MISMATCH",
      `Ledger sequence ${event.sequence} belongs to another project.`,
      event.sequence,
      segment
    );
  }
  if (event.schema_version !== KERNEL_SCHEMA_VERSION) {
    throw new LedgerDataError(
      "EVENT_SCHEMA_MISMATCH",
      `Ledger sequence ${event.sequence} has an unsupported schema.`,
      event.sequence,
      segment
    );
  }

  const { event_hash: eventHash, ...eventWithoutHash } = event;
  if (sha256Canonical(eventWithoutHash) !== eventHash) {
    throw new LedgerDataError(
      "EVENT_HASH_MISMATCH",
      `Ledger sequence ${event.sequence} has an invalid canonical hash.`,
      event.sequence,
      segment
    );
  }
}

export class LedgerWriteError extends Error {
  constructor(
    readonly code: "INJECTED_FAILURE" | "LEDGER_RETRY_REQUIRED" | "STALE_LEDGER_HEAD",
    message: string,
    readonly current_head: LedgerHead | null,
    readonly committed: boolean,
    options?: { cause?: unknown }
  ) {
    super(message, options);
  }
}

export class LedgerStore implements RecoveryStore {
  readonly project_storage_root: string;
  readonly project_id: string;
  private readonly paths: LedgerPaths;
  private readonly lock: ProjectLock;
  private readonly file_operations: LedgerFileOperations;
  private readonly index_file_operations: Partial<IndexFileOperations>;
  private readonly failpoint: LedgerFailpointHook | undefined;

  constructor(options: LedgerStoreOptions) {
    if (typeof options.project_id !== "string" || !UUID_PATTERN.test(options.project_id)) {
      throw new Error("Ledger project_id must be an RFC-style UUID.");
    }
    this.project_storage_root = resolve(options.project_storage_root);
    this.project_id = options.project_id;
    this.paths = createLedgerPaths(this.project_storage_root);
    this.lock = new ProjectLock(this.project_storage_root);
    this.failpoint = options.failpoint;
    this.index_file_operations = options.index_file_operations ?? {};
    this.file_operations = {
      open: options.file_operations?.open ?? (async (path, flags) => open(path, flags)),
      link: options.file_operations?.link ?? (async (existingPath, newPath) => link(existingPath, newPath)),
      rename: options.file_operations?.rename ?? (async (source, target) => rename(source, target)),
      rm: options.file_operations?.rm ?? (async (path, rmOptions) => rm(path, rmOptions)),
      sync_directory: options.file_operations?.sync_directory ?? syncDirectory
    };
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
    return (await this.scanCommittedSegments(head)).committed.map(({ event }) => event);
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
    const preflightHead = await this.readHead();
    if ((preflightHead?.event_hash ?? null) !== input.expected_head) {
      throw staleLedgerHead(preflightHead);
    }

    return this.lock.withLock(async () => {
      const preRecoveryHead = await this.readHead();
      if ((preRecoveryHead?.event_hash ?? null) !== input.expected_head) {
        throw staleLedgerHead(preRecoveryHead);
      }

      const { recovery, write_head: writeHead } = await this.completeRecoveryUnderLock();

      try {
        return await this.appendUnderLock(input, writeHead);
      } catch (error) {
        if (!recovery.recovered) throw error;
        const visibleHead = await this.readHead();
        if ((visibleHead?.event_hash ?? null) !== (writeHead?.event_hash ?? null)) {
          throw error;
        }
        throw new LedgerWriteError(
          "LEDGER_RETRY_REQUIRED",
          `LEDGER_RETRY_REQUIRED:current_head=${headLabel(visibleHead)}:${messageFrom(error)}`,
          visibleHead,
          false,
          { cause: error }
        );
      }
    });
  }

  async removeCommittedPayloads(hashes: readonly string[]): Promise<string[]> {
    const requested = validatePayloadHashes(hashes);
    return this.lock.withLock(async () => {
      await this.completeRecoveryUnderLock();
      const snapshot = await this.inspectCommittedSnapshot();
      if (!snapshot.verification.valid) {
        const code = snapshot.verification.error?.code ?? "UNKNOWN";
        const detail = snapshot.verification.error?.message ?? "committed ledger verification failed";
        throw new Error(`COMMITTED_CHAIN_INVALID:${code}:${detail}`);
      }
      const committed = await collectCommittedErasureState(this, snapshot.events);
      const authorized = new Set(committed.erased_payload_hashes);
      for (const hash of requested) {
        if (!authorized.has(hash)) {
          throw new Error(`ERASURE_NOT_COMMITTED:${hash}`);
        }
      }
      return this.removePayloadHashes(requested);
    });
  }

  async recover(): Promise<RecoveryResult> {
    return this.lock.withLock(async () => (
      await this.completeRecoveryUnderLock()
    ).recovery);
  }

  private async completeRecoveryUnderLock(): Promise<{
    recovery: RecoveryResult;
    write_head: LedgerHead | null;
  }> {
    const recovery = await recoverLedgerForWrite(this);
    let writeHead = recovery.restored_head;
    if (!recovery.recovered) return { recovery, write_head: writeHead };

    await this.runRecoveryFailpoint("before_recovery_event");
    const recoveryWrite = await this.appendUnderLock(
      recoveryEventInput(recovery),
      writeHead,
      {
        recovery: true,
        before_head_commit: async (event) => {
          await armPendingRecoveryEvent(this.project_storage_root, event.event_hash);
        }
      }
    );
    writeHead = recoveryWrite.head;
    await completePendingRecovery(this.project_storage_root, recoveryWrite.event.event_hash);
    return { recovery, write_head: writeHead };
  }

  private async appendUnderLock(
    input: AppendEventInput,
    current: LedgerHead | null,
    options: {
      recovery?: boolean;
      before_head_commit?: (event: LedgerEvent) => Promise<void>;
    } = {}
  ): Promise<AppendEventResult> {
    const eventId = randomUUID();
    const payloadValue = typeof input.payload === "function"
      ? input.payload(eventId)
      : input.payload;
    const decisionBinding = await this.resolveDecisionBinding(
      input.event_type,
      payloadValue,
      eventId
    );
    const erasureHashes = input.event_type === "mutation_erased"
      ? await this.authorizeErasureAppend(payloadValue, (current?.sequence ?? 0) + 1)
      : [];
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
    if (erasureHashes.includes(payloadHash)) {
      throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payload cannot erase itself");
    }

    await this.createLayout();
    await this.writePayload(payloadHash, payloadEnvelope);
    await this.runFailpoint("after_payload_sync");
    if (options.recovery) await this.runRecoveryFailpoint("after_recovery_payload_sync");

    const sequence = (current?.sequence ?? 0) + 1;
    const eventWithoutHash: Omit<LedgerEvent, "event_hash"> = {
      event_id: eventId,
      sequence,
      event_type: input.event_type,
      project_id: this.project_id,
      previous_event_hash: current?.event_hash ?? null,
      payload_hash: payloadHash,
      ...(decisionBinding === undefined ? {} : { decision_binding: decisionBinding }),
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
    await this.runFailpoint("after_event_sync");
    if (options.recovery) await this.runRecoveryFailpoint("after_recovery_event_sync");
    await options.before_head_commit?.(event);
    if (options.recovery) await this.runRecoveryFailpoint("before_recovery_head_commit");

    const head: LedgerHead = {
      sequence,
      event_id: eventId,
      event_hash: event.event_hash,
      segment
    };
    let postCommitDegraded = await this.commitHead(head);

    try {
      await this.runFailpoint("after_head_commit");
      if (options.recovery) await this.runRecoveryFailpoint("after_recovery_head_commit");
    } catch (error) {
      throw committedFailpointError(
        options.recovery ? "after_recovery_head_commit" : "after_head_commit",
        head,
        error
      );
    }

    if (erasureHashes.length > 0) {
      try {
        await this.runFailpoint("after_erasure_commit");
      } catch (error) {
        throw committedFailpointError("after_erasure_commit", head, error);
      }
      try {
        await this.removePayloadHashes(erasureHashes);
      } catch {
        postCommitDegraded = true;
      }
    }

    try {
      await this.rebuildIndexes(head);
    } catch {
      postCommitDegraded = true;
    }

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
  }

  private async resolveDecisionBinding(
    eventType: string,
    payload: unknown,
    eventId: string
  ): Promise<DecisionLifecycleBinding | undefined> {
    const outcome = decisionOutcomeForEventType(eventType);
    if (outcome === null) return undefined;

    const identity = decisionProposalIdentity(payload);
    const events = await this.readCommittedEvents();
    const erasedPayloadHashes = new Set(
      (await collectCommittedErasureState(this, events)).erased_payload_hashes
    );
    for (let index = events.length - 1; index >= 0; index -= 1) {
      const event = events[index];
      if (event.event_type !== "mutation_proposed") continue;
      if (erasedPayloadHashes.has(event.payload_hash)) continue;
      const proposal = mutationProposalRecord((await this.readPayload(event.payload_hash)).value);
      if (
        proposal.proposal_id !== identity.proposal_id
        || proposal.proposal_hash !== identity.proposal_hash
      ) {
        continue;
      }
      const action = requiredProposalAction(proposal.action);
      const target = decisionProposalTarget(proposal, action);
      const requiredAction = outcomeAction(outcome);
      if (requiredAction !== null && action !== requiredAction) {
        throw new Error(
          `DECISION_BINDING_ACTION_MISMATCH:${identity.proposal_id}:${eventType}`
        );
      }
      return {
        ...identity,
        action,
        outcome,
        decision_event_id: eventId,
        gene_id: target.gene_id,
        semantic_key: target.semantic_key
      };
    }
    throw new Error(`DECISION_BINDING_PROPOSAL_NOT_FOUND:${identity.proposal_id}`);
  }

  private async authorizeErasureAppend(
    payload: unknown,
    erasureSequence: number
  ): Promise<string[]> {
    const events = await this.readCommittedEvents();
    let state;
    try {
      state = await reduceKernelState(events, async (hash) => (
        await this.readPayload(hash)
      ).value);
    } catch (error) {
      throw new Error("ERASURE_AUTHORIZATION_PRESTATE_INVALID", { cause: error });
    }

    const authorized = await authorizeErasurePayload({
      project_id: this.project_id,
      erasure_sequence: erasureSequence,
      events,
      payload,
      load_payload: async (hash) => (await this.readPayload(hash)).value
    });
    const target = state.genotype.genes.get(authorized.gene_id);
    if (
      !target
      || target.semantic_key !== authorized.semantic_key
      || target.status === "erased"
    ) {
      throw new Error("ERASURE_AUTHORIZATION_TARGET_STATE_INVALID");
    }
    const proposal = state.genotype.proposals.get(authorized.proposal_id);
    if (
      !proposal
      || proposal.status !== "proposed"
      || proposal.proposal.proposal_hash !== authorized.proposal_hash
      || proposal.proposal.action !== "erase"
      || proposal.proposal.target_gene_id !== authorized.gene_id
      || proposal.proposal.semantic_key !== authorized.semantic_key
    ) {
      throw new Error("ERASURE_AUTHORIZATION_PROPOSAL_STATE_INVALID");
    }
    return authorized.erased_payload_hashes;
  }

  private async rebuildIndexes(head: LedgerHead): Promise<void> {
    const events = await this.readCommittedEvents();
    const state = await reduceKernelState(events, async (hash) => (
      await this.readPayload(hash)
    ).value);
    await writeIndexesAtomically(
      { project_storage_root: this.project_storage_root },
      state,
      head,
      this.index_file_operations
    );
  }

  private async runFailpoint(name: LedgerFailpoint): Promise<void> {
    await this.failpoint?.(name);
  }

  async runRecoveryFailpoint(name: RecoveryFailpoint): Promise<void> {
    await this.runFailpoint(name);
  }

  async verifyCommittedChain(): Promise<LedgerVerificationResult> {
    return (await this.inspectCommittedSnapshot()).verification;
  }

  async readVerifiedCommittedSnapshot(): Promise<VerifiedCommittedSnapshot> {
    const snapshot = await this.inspectCommittedSnapshot();
    if (!snapshot.verification.valid) {
      const code = snapshot.verification.error?.code ?? "UNKNOWN";
      const detail = snapshot.verification.error?.message ?? "committed ledger verification failed";
      throw new Error(`RECOVERY_COMMITTED_CHAIN_INVALID:${code}:${detail}`);
    }
    return {
      head: snapshot.verification.head,
      events: snapshot.events
    };
  }

  private async inspectCommittedSnapshot(): Promise<{
    verification: LedgerVerificationResult;
    events: LedgerEvent[];
  }> {
    let head: LedgerHead | null;
    try {
      head = await this.readHead();
    } catch (error) {
      return {
        verification: invalidVerification(null, 0, "unknown", "HEAD_INVALID", messageFrom(error)),
        events: []
      };
    }

    if (!head) {
      const tailState = await this.inspectHeadlessTail();
      return {
        verification: {
          valid: true,
          head: null,
          committed_event_count: 0,
          tail_state: tailState,
          error: null
        },
        events: []
      };
    }

    let committedEventCount = 0;
    let previousHash: string | null = null;
    let finalEvent: LedgerEvent | undefined;
    let headRecord: SegmentRecord | undefined;
    const committedEvents: CommittedSegmentEvent[] = [];
    try {
      const headSegmentNumber = requiredHeadSegmentNumber(head);
      for (let segmentNumber = 1; segmentNumber <= headSegmentNumber; segmentNumber += 1) {
        const segment = segmentNameForNumber(segmentNumber);
        const firstSequence = committedEventCount + 1;
        const records = await this.readRequiredSegmentRecords(segment, firstSequence);
        const requiredRecordCount = segmentNumber === headSegmentNumber
          ? head.sequence - committedEventCount
          : LEDGER_SEGMENT_EVENT_LIMIT;
        const availableRecordCount = Math.min(records.length, requiredRecordCount);

        for (let index = 0; index < availableRecordCount; index += 1) {
          const record = records[index];
          const event = parseCommittedEventRecord(record, committedEventCount + 1);
          assertCommittedEventIntegrity(event, previousHash, this.project_id, record.segment);

          committedEventCount += 1;
          previousHash = event.event_hash;
          finalEvent = event;
          headRecord = record;
          committedEvents.push({ event, segment: record.segment });
        }

        assertRequiredRecordCount(records, requiredRecordCount, firstSequence, segment);
        if (segmentNumber < headSegmentNumber && records.length > requiredRecordCount) {
          parseCommittedEventRecord(records[requiredRecordCount], committedEventCount + 1);
        }
      }

      if (!finalEvent
        || finalEvent.event_id !== head.event_id
        || finalEvent.event_hash !== head.event_hash
        || finalEvent.sequence !== head.sequence) {
        throw new LedgerDataError(
          "HEAD_EVENT_MISMATCH",
          "Ledger head does not name the final committed event.",
          head.sequence,
          head.segment
        );
      }

      let erasureState;
      try {
        erasureState = await collectCommittedErasureState(
          this,
          committedEvents.map(({ event }) => event)
        );
      } catch (error) {
        const tombstone = committedEvents.find(({ event }) => (
          event.event_type === "mutation_erased"
        ));
        committedEventCount = Math.max(0, (tombstone?.event.sequence ?? 1) - 1);
        throw new LedgerDataError(
          "PAYLOAD_INVALID",
          `Committed erasure tombstone is unavailable or invalid: ${messageFrom(error)}`,
          tombstone?.event.sequence,
          tombstone?.segment
        );
      }

      const erased = new Set(erasureState.erased_payload_hashes);
      committedEventCount = 0;
      for (const { event, segment } of committedEvents) {
        try {
          await this.readPayload(event.payload_hash);
        } catch (error) {
          const erasedAndMissing = erased.has(event.payload_hash)
            && !erasureState.tombstone_payload_hashes.has(event.payload_hash)
            && isMissingErasedPayloadError(error, event.payload_hash);
          if (!erasedAndMissing) {
            throw new LedgerDataError(
              "PAYLOAD_INVALID",
              `Ledger sequence ${event.sequence} payload is unavailable or invalid: ${messageFrom(error)}`,
              event.sequence,
              segment
            );
          }
        }
        committedEventCount += 1;
      }
    } catch (error) {
      const ledgerError = asLedgerDataError(error);
      return {
        verification: invalidVerification(
          head,
          committedEventCount,
          "unknown",
          ledgerError.code,
          ledgerError.message,
          ledgerError.sequence,
          ledgerError.segment
        ),
        events: []
      };
    }

    if (!headRecord) {
      return {
        verification: invalidVerification(
          head,
          committedEventCount,
          "unknown",
          "HEAD_EVENT_MISMATCH",
          "Ledger head does not name the final committed event.",
          head.sequence,
          head.segment
        ),
        events: []
      };
    }
    const tailState = await this.inspectUncommittedTail(head, headRecord);

    return {
      verification: {
        valid: true,
        head,
        committed_event_count: committedEventCount,
        tail_state: tailState,
        error: null
      },
      events: committedEvents.map(({ event }) => event)
    };
  }

  private async removePayloadHashes(hashes: readonly string[]): Promise<string[]> {
    const removed: string[] = [];
    for (const hash of hashes) {
      assertPayloadHash(hash);
      const target = resolveContainedPath(this.paths.root, "payloads", `${hash}.json`);
      try {
        await this.file_operations.rm(target);
        removed.push(hash);
      } catch (error) {
        if (!isNodeError(error, "ENOENT")) {
          throw new Error(`Failed to remove committed payload ${hash}: ${messageFrom(error)}`, {
            cause: error
          });
        }
      }
    }
    if (removed.length > 0) await this.file_operations.sync_directory(this.paths.payloads);
    return removed;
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
    let operationError: unknown;
    let operationFailed = false;
    try {
      handle = await this.file_operations.open(temporary, "wx");
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = undefined;

      try {
        await this.file_operations.link(temporary, target);
      } catch (error) {
        if (!isNodeError(error, "EEXIST")) throw error;
        const existing = await readFile(target);
        if (!existing.equals(bytes)) throw new Error(`PAYLOAD_HASH_COLLISION:${hash}`);
      }
      await this.file_operations.sync_directory(this.paths.payloads);
    } catch (error) {
      operationError = error;
      operationFailed = true;
    }

    const cleanupErrors = await cleanupTemporary(
      handle,
      temporary,
      this.file_operations.rm
    );
    if (operationFailed) {
      throw errorWithCleanup(
        `Failed to publish payload ${hash}`,
        operationError,
        "payload temporary cleanup failed",
        cleanupErrors
      );
    }
    if (cleanupErrors.length > 0) {
      throw cleanupOnlyError(`Failed to publish payload ${hash}`, cleanupErrors);
    }
  }

  private async appendEvent(segment: string, event: LedgerEvent): Promise<void> {
    assertSafeSegmentName(segment);
    const target = resolveContainedPath(this.paths.root, "ledger", segment);
    let handle;
    let operationError: unknown;
    let operationFailed = false;
    try {
      handle = await this.file_operations.open(target, "a");
      await handle.writeFile(`${canonicalJson(event)}\n`, "utf8");
      await handle.sync();
      await handle.close();
      handle = undefined;
      await this.file_operations.sync_directory(this.paths.ledger);
    } catch (error) {
      operationError = error;
      operationFailed = true;
    }

    const cleanupErrors = await closeHandle(handle);
    if (operationFailed) {
      throw errorWithCleanup(
        `Failed to append ledger event ${event.sequence}`,
        operationError,
        "ledger handle cleanup failed",
        cleanupErrors
      );
    }
    if (cleanupErrors.length > 0) {
      throw cleanupOnlyError(`Failed to append ledger event ${event.sequence}`, cleanupErrors);
    }
  }

  private async commitHead(head: LedgerHead): Promise<boolean> {
    const bytes = Buffer.from(`${canonicalJson(head)}\n`, "utf8");
    const temporary = resolveContainedPath(
      this.paths.root,
      "ledger",
      `.${HEAD_FILENAME}.${process.pid}.${randomUUID()}.tmp`
    );
    let handle;
    let operationError: unknown;
    let operationFailed = false;
    let committed = false;
    try {
      handle = await this.file_operations.open(temporary, "wx");
      await handle.writeFile(bytes);
      await handle.sync();
      await handle.close();
      handle = undefined;
      await this.file_operations.rename(temporary, this.paths.head);
      committed = true;
    } catch (error) {
      operationError = error;
      operationFailed = true;
    }

    let metadataDegraded = false;
    if (committed) {
      try {
        await this.file_operations.sync_directory(this.paths.ledger);
      } catch {
        metadataDegraded = true;
      }
    }

    const cleanupErrors = await cleanupTemporary(
      handle,
      temporary,
      this.file_operations.rm
    );
    if (committed) return metadataDegraded || cleanupErrors.length > 0;
    if (operationFailed) {
      throw errorWithCleanup(
        `Failed to commit ledger head ${head.sequence}`,
        operationError,
        "head temporary cleanup failed",
        cleanupErrors
      );
    }
    throw cleanupOnlyError(`Failed to commit ledger head ${head.sequence}`, cleanupErrors);
  }

  private async scanCommittedSegments(head: LedgerHead): Promise<SegmentScan> {
    const committed: CommittedSegmentEvent[] = [];
    let headRecord: SegmentRecord | undefined;
    let previousHash: string | null = null;
    const headSegmentNumber = requiredHeadSegmentNumber(head);

    for (let segmentNumber = 1; segmentNumber <= headSegmentNumber; segmentNumber += 1) {
      const segment = segmentNameForNumber(segmentNumber);
      const firstSequence = committed.length + 1;
      const records = await this.readRequiredSegmentRecords(segment, firstSequence);
      const requiredRecordCount = segmentNumber === headSegmentNumber
        ? head.sequence - committed.length
        : LEDGER_SEGMENT_EVENT_LIMIT;
      const availableRecordCount = Math.min(records.length, requiredRecordCount);

      for (let index = 0; index < availableRecordCount; index += 1) {
        const record = records[index];
        const event = parseCommittedEventRecord(record, committed.length + 1);
        assertCommittedEventIntegrity(event, previousHash, this.project_id, record.segment);
        committed.push({ event, segment: record.segment });
        headRecord = record;
        previousHash = event.event_hash;
      }

      assertRequiredRecordCount(records, requiredRecordCount, firstSequence, segment);
      if (segmentNumber < headSegmentNumber && records.length > requiredRecordCount) {
        parseCommittedEventRecord(records[requiredRecordCount], committed.length + 1);
      }
    }

    const finalEvent = committed.at(-1)?.event;
    if (!finalEvent
      || finalEvent.event_id !== head.event_id
      || finalEvent.event_hash !== head.event_hash
      || finalEvent.sequence !== head.sequence
      || !headRecord) {
      throw new LedgerDataError(
        "HEAD_EVENT_MISMATCH",
        "Ledger head does not name the final committed event.",
        head.sequence,
        head.segment
      );
    }
    return { committed, head_record: headRecord };
  }

  private async readRequiredSegmentRecords(
    segment: string,
    firstSequence: number
  ): Promise<SegmentRecord[]> {
    const target = resolveContainedPath(this.paths.root, "ledger", segment);
    let raw: string;
    try {
      raw = await readFile(target, "utf8");
    } catch (error) {
      if (isNodeError(error, "ENOENT")) {
        throw new LedgerDataError(
          "MISSING_COMMITTED_SEGMENT",
          `Required committed ledger segment ${segment} is missing.`,
          firstSequence,
          segment
        );
      }
      throw new LedgerDataError(
        "COMMITTED_SEGMENT_READ_FAILED",
        `Failed to read required committed ledger segment ${segment}: ${messageFrom(error)}`,
        firstSequence,
        segment
      );
    }
    return segmentRecords(segment, raw);
  }

  private async inspectUncommittedTail(
    head: LedgerHead,
    headRecord: SegmentRecord
  ): Promise<Exclude<LedgerTailState, "unknown">> {
    const headSegmentNumber = safeSegmentNumber(head.segment);
    if (headSegmentNumber === null) return "corrupt_uncommitted_tail";

    let records: SegmentRecord[];
    try {
      records = await this.readSegmentRecords(undefined, headSegmentNumber);
    } catch {
      return "corrupt_uncommitted_tail";
    }
    const tailRecords = records.filter((record) => (
      record.segment !== headRecord.segment || record.line > headRecord.line
    ));
    if (tailRecords.length === 0) return "clean";

    let previousHash = head.event_hash;
    let sequence = head.sequence + 1;
    for (const record of tailRecords) {
      if (record.text.length === 0 || !record.terminated) return "corrupt_uncommitted_tail";
      try {
        const event = parseEventRecord(record, sequence);
        const { event_hash: eventHash, ...eventWithoutHash } = event;
        if (event.sequence !== sequence
          || event.previous_event_hash !== previousHash
          || event.project_id !== this.project_id
          || event.schema_version !== KERNEL_SCHEMA_VERSION
          || record.segment !== ledgerSegmentNameForSequence(event.sequence)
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
          || record.segment !== ledgerSegmentNameForSequence(event.sequence)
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

  private async readSegmentRecords(
    maxSegmentNumber?: number,
    minSegmentNumber?: number
  ): Promise<SegmentRecord[]> {
    let names: string[];
    try {
      names = (await readdir(this.paths.ledger))
        .filter((name) => {
          const number = safeSegmentNumber(name);
          return number !== null
            && (minSegmentNumber === undefined || number >= minSegmentNumber)
            && (maxSegmentNumber === undefined || number <= maxSegmentNumber);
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
      records.push(...segmentRecords(name, raw));
    }
    return records;
  }
}

export async function syncDirectory(path: string): Promise<void> {
  let handle;
  let operationError: unknown;
  let operationFailed = false;
  try {
    handle = await open(path, "r");
    await handle.sync();
  } catch (error) {
    if (!isUnsupportedWindowsDirectorySyncError(error)) {
      operationError = error;
      operationFailed = true;
    }
  }

  const cleanupErrors = await closeHandle(handle);
  if (operationFailed) {
    throw errorWithCleanup(
      `Failed to sync directory ${path}`,
      operationError,
      "directory handle cleanup failed",
      cleanupErrors
    );
  }
  if (cleanupErrors.length > 0) {
    throw cleanupOnlyError(`Failed to sync directory ${path}`, cleanupErrors);
  }
}

async function cleanupTemporary(
  handle: LedgerFileHandle | undefined,
  temporary: string,
  remove: LedgerFileOperations["rm"]
): Promise<unknown[]> {
  const cleanupErrors = await closeHandle(handle);
  try {
    await remove(temporary, { force: true });
  } catch (error) {
    cleanupErrors.push(error);
  }
  return cleanupErrors;
}

async function closeHandle(handle: LedgerFileHandle | undefined): Promise<unknown[]> {
  if (!handle) return [];
  try {
    await handle.close();
    return [];
  } catch (error) {
    return [error];
  }
}

function errorWithCleanup(
  prefix: string,
  primaryError: unknown,
  cleanupLabel: string,
  cleanupErrors: unknown[]
): Error {
  const cleanupSuffix = cleanupErrors.length === 0
    ? ""
    : `; ${cleanupLabel}: ${cleanupErrors.map(messageFrom).join("; ")}`;
  return new Error(`${prefix}: ${messageFrom(primaryError)}${cleanupSuffix}`, {
    cause: primaryError
  });
}

function cleanupOnlyError(prefix: string, cleanupErrors: unknown[]): Error {
  const details = cleanupErrors.length === 0
    ? "cleanup did not complete"
    : cleanupErrors.map(messageFrom).join("; ");
  return new Error(`${prefix}: cleanup failed: ${details}`, {
    cause: cleanupErrors[0]
  });
}

function recoveryEventInput(recovery: RecoveryResult): AppendEventInput {
  if (!recovery.pending_recovery) {
    throw new Error("Recovered ledger operation is missing its pending journal.");
  }
  return {
    event_type: "ledger_recovered",
    payload: recoveryEventPayload(recovery.pending_recovery),
    expected_head: recovery.restored_head?.event_hash ?? null,
    git_anchor: null
  };
}

function validatePayloadHashes(hashes: readonly string[]): string[] {
  if (!Array.isArray(hashes)) throw new Error("Payload hashes must be an array.");
  const unique = new Set<string>();
  for (const hash of hashes) {
    assertPayloadHash(hash);
    unique.add(hash);
  }
  return [...unique];
}

function staleLedgerHead(currentHead: LedgerHead | null): LedgerWriteError {
  return new LedgerWriteError(
    "STALE_LEDGER_HEAD",
    `STALE_LEDGER_HEAD:current_head=${headLabel(currentHead)}`,
    currentHead,
    false
  );
}

function committedFailpointError(
  name: "after_head_commit" | "after_erasure_commit" | "after_recovery_head_commit",
  head: LedgerHead,
  cause: unknown
): LedgerWriteError {
  return new LedgerWriteError(
    "INJECTED_FAILURE",
    `INJECTED_FAILURE:${name};LEDGER_COMMITTED;current_head=${head.event_hash};${messageFrom(cause)}`,
    head,
    true,
    { cause }
  );
}

function headLabel(head: LedgerHead | null): string {
  return head?.event_hash ?? "null";
}

export function ledgerSegmentNameForSequence(sequence: number): string {
  if (!Number.isSafeInteger(sequence) || sequence <= 0) {
    throw new Error("Ledger sequence must be a positive safe integer.");
  }
  const segmentNumber = Math.floor((sequence - 1) / LEDGER_SEGMENT_EVENT_LIMIT) + 1;
  return `events-${String(segmentNumber).padStart(6, "0")}.jsonl`;
}

function requiredHeadSegmentNumber(head: LedgerHead): number {
  const expectedSegment = ledgerSegmentNameForSequence(head.sequence);
  const segmentNumber = safeSegmentNumber(head.segment);
  if (segmentNumber === null || head.segment !== expectedSegment) {
    throw new LedgerDataError(
      "HEAD_SEGMENT_MISMATCH",
      `Ledger head segment ${head.segment} does not match sequence ${head.sequence}.`,
      head.sequence,
      head.segment
    );
  }
  return segmentNumber;
}

function segmentNameForNumber(segmentNumber: number): string {
  const firstSequence = ((segmentNumber - 1) * LEDGER_SEGMENT_EVENT_LIMIT) + 1;
  return ledgerSegmentNameForSequence(firstSequence);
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

function parseCommittedEventRecord(
  record: SegmentRecord,
  expectedSequence: number
): LedgerEvent {
  if (record.text.length === 0 || !record.terminated) {
    throw new LedgerDataError(
      "EVENT_INVALID",
      `Committed ledger record ${record.segment}:${record.line} is incomplete.`,
      expectedSequence,
      record.segment
    );
  }

  const event = parseEventRecord(record, expectedSequence);
  if (event.sequence !== expectedSequence) {
    throw new LedgerDataError(
      "EVENT_SEQUENCE_MISMATCH",
      `Expected ledger sequence ${expectedSequence}, received ${event.sequence}.`,
      event.sequence,
      record.segment
    );
  }

  const expectedSegment = ledgerSegmentNameForSequence(event.sequence);
  if (record.segment !== expectedSegment) {
    throw new LedgerDataError(
      "EVENT_SEGMENT_MISMATCH",
      `Ledger sequence ${event.sequence} is stored in ${record.segment}, expected ${expectedSegment}.`,
      event.sequence,
      record.segment
    );
  }
  return event;
}

function assertRequiredRecordCount(
  records: SegmentRecord[],
  requiredRecordCount: number,
  firstSequence: number,
  segment: string
): void {
  if (records.length >= requiredRecordCount) return;
  const missingSequence = firstSequence + records.length;
  throw new LedgerDataError(
    "MISSING_COMMITTED_RECORD",
    `Required committed ledger sequence ${missingSequence} is missing from ${segment}.`,
    missingSequence,
    segment
  );
}

function segmentRecords(segment: string, raw: string): SegmentRecord[] {
  const lines = raw.split("\n");
  const finalIndex = lines.length - 1;
  const records: SegmentRecord[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (index === finalIndex && lines[index] === "" && raw.endsWith("\n")) continue;
    records.push({
      text: lines[index],
      terminated: index < finalIndex,
      segment,
      line: index + 1
    });
  }
  return records;
}

function validateEvent(value: unknown): LedgerEvent {
  const hasDecisionBinding = !!value
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.hasOwn(value, "decision_binding");
  assertExactObjectKeys(
    value,
    hasDecisionBinding
      ? [...LEDGER_EVENT_KEYS, "decision_binding"]
      : [...LEDGER_EVENT_KEYS],
    "ledger event"
  );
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
  const decisionBinding = hasDecisionBinding
    ? validateDecisionBinding(event.decision_binding, event.event_type, event.event_id)
    : undefined;
  return {
    event_id: event.event_id,
    sequence: Number(event.sequence),
    event_type: event.event_type,
    project_id: event.project_id,
    previous_event_hash: event.previous_event_hash as string | null,
    payload_hash: event.payload_hash,
    ...(decisionBinding === undefined ? {} : { decision_binding: decisionBinding }),
    git_anchor: event.git_anchor as string | null,
    recorded_at: event.recorded_at,
    schema_version: KERNEL_SCHEMA_VERSION,
    event_hash: event.event_hash
  };
}

function validateDecisionBinding(
  value: unknown,
  eventType: unknown,
  eventId: unknown
): DecisionLifecycleBinding {
  const hasTargetBinding = !!value
    && typeof value === "object"
    && !Array.isArray(value)
    && (
      Object.hasOwn(value, "gene_id")
      || Object.hasOwn(value, "semantic_key")
    );
  assertExactObjectKeys(value, [
    "action",
    "decision_event_id",
    "outcome",
    "proposal_hash",
    "proposal_id",
    ...(hasTargetBinding ? ["gene_id", "semantic_key"] : [])
  ], "decision binding");
  const binding = value as Record<string, unknown>;
  const proposalId = requiredDecisionBindingString(binding.proposal_id, "proposal_id");
  const proposalHash = requiredDecisionBindingString(binding.proposal_hash, "proposal_hash");
  const action = requiredProposalAction(binding.action);
  const outcome = requiredDecisionOutcome(binding.outcome);
  if (typeof binding.decision_event_id !== "string" || !UUID_PATTERN.test(binding.decision_event_id)) {
    throw new Error("decision binding decision_event_id must be an RFC-style UUID");
  }
  if (binding.decision_event_id !== eventId) {
    throw new Error("decision binding decision_event_id must match event_id");
  }
  const eventOutcome = typeof eventType === "string"
    ? decisionOutcomeForEventType(eventType)
    : null;
  if (eventOutcome !== outcome) {
    throw new Error("decision binding outcome must match event_type");
  }
  const requiredAction = outcomeAction(outcome);
  if (requiredAction !== null && action !== requiredAction) {
    throw new Error("decision binding action must match outcome");
  }
  const geneId = hasTargetBinding
    ? requiredDecisionBindingString(binding.gene_id, "gene_id")
    : undefined;
  const semanticKey = hasTargetBinding
    ? requiredDecisionBindingString(binding.semantic_key, "semantic_key")
    : undefined;
  return {
    proposal_id: proposalId,
    proposal_hash: proposalHash,
    action,
    outcome,
    decision_event_id: binding.decision_event_id,
    ...(geneId === undefined ? {} : { gene_id: geneId }),
    ...(semanticKey === undefined ? {} : { semantic_key: semanticKey })
  };
}

function decisionProposalIdentity(
  value: unknown
): Pick<DecisionLifecycleBinding, "proposal_id" | "proposal_hash"> {
  const payload = asRecord(value, "decision payload");
  return {
    proposal_id: requiredDecisionBindingString(payload.proposal_id, "proposal_id"),
    proposal_hash: requiredDecisionBindingString(payload.proposal_hash, "proposal_hash")
  };
}

function mutationProposalRecord(value: unknown): Record<string, unknown> {
  const payload = asRecord(value, "mutation proposal payload");
  return asRecord(payload.proposal ?? value, "mutation proposal");
}

function decisionProposalTarget(
  proposal: Record<string, unknown>,
  action: ProposalAction
): { gene_id: string; semantic_key: string } {
  const semanticKey = requiredDecisionBindingString(proposal.semantic_key, "semantic_key");
  if (action === "introduce" || action === "supersede") {
    const candidate = asRecord(proposal.candidate_gene, "mutation proposal candidate_gene");
    const candidateSemanticKey = requiredDecisionBindingString(
      candidate.semantic_key,
      "candidate semantic_key"
    );
    if (candidateSemanticKey !== semanticKey) {
      throw new Error("decision binding candidate semantic_key must match proposal");
    }
    return {
      gene_id: requiredDecisionBindingString(candidate.gene_id, "gene_id"),
      semantic_key: semanticKey
    };
  }
  return {
    gene_id: requiredDecisionBindingString(proposal.target_gene_id, "gene_id"),
    semantic_key: semanticKey
  };
}

function requiredDecisionBindingString(value: unknown, label: string): string {
  if (
    typeof value !== "string"
    || value.length === 0
    || Buffer.byteLength(value, "utf8") > MAX_DECISION_BINDING_STRING_BYTES
  ) {
    throw new Error(
      `decision binding ${label} must be a nonempty string of at most `
      + `${MAX_DECISION_BINDING_STRING_BYTES} UTF-8 bytes`
    );
  }
  return value;
}

function requiredProposalAction(value: unknown): ProposalAction {
  if (typeof value !== "string" || !PROPOSAL_ACTIONS.has(value as ProposalAction)) {
    throw new Error("decision binding action is invalid");
  }
  return value as ProposalAction;
}

function requiredDecisionOutcome(value: unknown): DecisionLifecycleOutcome {
  if (
    typeof value !== "string"
    || !DECISION_OUTCOMES.has(value as DecisionLifecycleOutcome)
  ) {
    throw new Error("decision binding outcome is invalid");
  }
  return value as DecisionLifecycleOutcome;
}

function decisionOutcomeForEventType(eventType: string): DecisionLifecycleOutcome | null {
  switch (eventType) {
    case "mutation_accepted":
      return "accepted";
    case "mutation_rejected":
      return "rejected";
    case "mutation_superseded":
      return "superseded";
    case "mutation_revoked":
      return "revoked";
    default:
      return null;
  }
}

function outcomeAction(outcome: DecisionLifecycleOutcome): ProposalAction | null {
  switch (outcome) {
    case "accepted":
      return "introduce";
    case "superseded":
      return "supersede";
    case "revoked":
      return "revoke";
    case "rejected":
      return null;
  }
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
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

function isUnsupportedWindowsDirectorySyncError(error: unknown): boolean {
  return process.platform === "win32"
    && error instanceof Error
    && "code" in error
    && typeof error.code === "string"
    && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES.has(error.code);
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
