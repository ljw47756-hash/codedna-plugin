import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  access,
  appendFile,
  mkdir,
  open as openFile,
  readFile,
  readdir,
  rm,
  writeFile
} from "node:fs/promises";
import test from "node:test";
import { join } from "node:path";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import {
  KERNEL_SCHEMA_VERSION,
  LEDGER_SEGMENT_EVENT_LIMIT,
  LOCK_LEASE_MS,
  MAX_EVENT_PAYLOAD_BYTES
} from "../src/kernel/constants.js";
import {
  LedgerStore,
  ledgerSegmentNameForSequence
} from "../src/kernel/ledger.js";
import { projectStorageRoot } from "../src/kernel/projectIdentity.js";
import { ProjectLock } from "../src/kernel/projectLock.js";
import type { LedgerEvent, PayloadEnvelope } from "../src/kernel/types.js";
import {
  createKernelFixture,
  initializedKernelFixture
} from "./helpers/kernelFixture.js";

interface LocalLedgerFixture {
  storage_root: string;
  store: LedgerStore;
  project_id: string;
  cleanup: () => Promise<void>;
}

async function localLedgerFixture(): Promise<LocalLedgerFixture> {
  const fixture = await initializedKernelFixture();
  const storageRoot = projectStorageRoot(fixture.data_root, fixture.marker.project_id);
  return {
    storage_root: storageRoot,
    project_id: fixture.marker.project_id,
    store: new LedgerStore({
      project_storage_root: storageRoot,
      project_id: fixture.marker.project_id
    }),
    cleanup: fixture.cleanup
  };
}

test("construction and every absent-storage read perform zero writes", async () => {
  const fixture = await localLedgerFixture();
  try {
    assert.equal(await fixture.store.readHead(), null);
    assert.deepEqual(await fixture.store.readCommittedEvents(), []);
    assert.deepEqual(await fixture.store.verifyCommittedChain(), {
      valid: true,
      head: null,
      committed_event_count: 0,
      tail_state: "clean",
      error: null
    });
    await assert.rejects(
      () => fixture.store.readPayload("0".repeat(64)),
      /PAYLOAD_NOT_FOUND/
    );
    await assert.rejects(() => access(fixture.storage_root), { code: "ENOENT" });
  } finally {
    await fixture.cleanup();
  }
});

test("project lock publishes a leased owner and removes only its own lock", async () => {
  const fixture = await createKernelFixture();
  const storageRoot = join(fixture.data_root, "projects", randomUUID());
  const lock = new ProjectLock(storageRoot);
  const lockPath = join(storageRoot, "project.lock");
  try {
    await lock.withLock(async () => {
      const owner = JSON.parse(await readFile(lockPath, "utf8")) as Record<string, unknown>;
      assert.equal(owner.pid, process.pid);
      assert.match(String(owner.nonce), /^[0-9a-f-]{36}$/i);
      const acquiredAt = Date.parse(String(owner.acquired_at));
      const expiresAt = Date.parse(String(owner.expires_at));
      assert.ok(Number.isFinite(acquiredAt));
      assert.equal(expiresAt - acquiredAt, LOCK_LEASE_MS);

      await writeFile(lockPath, JSON.stringify({
        pid: process.pid,
        nonce: "replacement-owner",
        acquired_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + LOCK_LEASE_MS).toISOString()
      }), "utf8");
    });

    const replacement = JSON.parse(await readFile(lockPath, "utf8")) as Record<string, unknown>;
    assert.equal(replacement.nonce, "replacement-owner");
  } finally {
    await rm(lockPath, { force: true });
    await fixture.cleanup();
  }
});

test("project lock reclaims an expired owner through same-root cleanup", async () => {
  const fixture = await createKernelFixture();
  const storageRoot = join(fixture.data_root, "projects", randomUUID());
  const lockPath = join(storageRoot, "project.lock");
  await mkdir(storageRoot, { recursive: true });
  await writeFile(lockPath, JSON.stringify({
    pid: 999_999_999,
    nonce: "expired-owner",
    acquired_at: new Date(Date.now() - LOCK_LEASE_MS * 2).toISOString(),
    expires_at: new Date(Date.now() - LOCK_LEASE_MS).toISOString()
  }), "utf8");

  try {
    await new ProjectLock(storageRoot).withLock(async () => {
      const owner = JSON.parse(await readFile(lockPath, "utf8")) as Record<string, unknown>;
      assert.notEqual(owner.nonce, "expired-owner");
    });
    assert.deepEqual(await readdir(storageRoot), []);
  } finally {
    await fixture.cleanup();
  }
});

test("project lock bounds contention on an unexpired owner", async () => {
  const fixture = await createKernelFixture();
  const storageRoot = join(fixture.data_root, "projects", randomUUID());
  let signalAcquired: (() => void) | undefined;
  let releaseOwner: (() => void) | undefined;
  const acquired = new Promise<void>((resolve) => {
    signalAcquired = resolve;
  });
  const holdOwner = new Promise<void>((resolve) => {
    releaseOwner = resolve;
  });
  const owner = new ProjectLock(storageRoot).withLock(async () => {
    signalAcquired?.();
    await holdOwner;
  });

  try {
    await acquired;
    const started = Date.now();
    await assert.rejects(
      () => new ProjectLock(storageRoot).withLock(async () => undefined),
      /Timed out waiting for project lock/
    );
    assert.ok(Date.now() - started < 5_000);
  } finally {
    releaseOwner?.();
    await owner;
    await fixture.cleanup();
  }
});

test("project lock close failure cleans up without entering the critical section", async () => {
  const fixture = await createKernelFixture();
  const storageRoot = join(fixture.data_root, "projects", randomUUID());
  const lockPath = join(storageRoot, "project.lock");
  let entered = false;
  const lock = new ProjectLock(storageRoot, {
    file_operations: {
      open: async (path, flags) => closeFailingHandle(
        await openFile(path, flags),
        "lock close cleanup failed"
      )
    }
  });

  try {
    await assert.rejects(
      () => lock.withLock(async () => {
        entered = true;
      }),
      /lock close cleanup failed/
    );
    assert.equal(entered, false);
    await assert.rejects(() => access(lockPath), { code: "ENOENT" });
  } finally {
    await fixture.cleanup();
  }
});

test("append writes a unique payload envelope and a verifiable hash chain", async () => {
  const fixture = await localLedgerFixture();
  try {
    const first = await fixture.store.append({
      event_type: "project_initialized",
      payload: { marker: "v1" },
      expected_head: null,
      git_anchor: null
    });
    const second = await fixture.store.append({
      event_type: "observation_recorded",
      payload: { summary: "TypeScript project" },
      expected_head: first.head.event_hash,
      git_anchor: "abc123"
    });

    const events = await fixture.store.readCommittedEvents();
    assert.equal(second.head.sequence, 2);
    assert.equal(events[1].previous_event_hash, first.head.event_hash);
    assert.equal((await fixture.store.verifyCommittedChain()).valid, true);
    assert.notEqual(first.payload_hash, second.payload_hash);
    assert.equal(first.event.project_id, fixture.project_id);
    assert.deepEqual((await readdir(fixture.storage_root)).sort(), [
      "backups",
      "checkpoints",
      "indexes",
      "ledger",
      "payloads",
      "quarantine"
    ]);
    assert.deepEqual((await readdir(join(fixture.storage_root, "ledger"))).sort(), [
      "events-000001.jsonl",
      "head.json"
    ]);
  } finally {
    await fixture.cleanup();
  }
});

test("functional payload receives the final event id before payload hashing", async () => {
  const fixture = await localLedgerFixture();
  let receivedEventId: string | null = null;
  try {
    const result = await fixture.store.append({
      event_type: "observation_recorded",
      payload: (eventId) => {
        receivedEventId = eventId;
        return { created_event_id: eventId };
      },
      expected_head: null,
      git_anchor: null
    });
    const envelope = await fixture.store.readPayload(result.payload_hash);
    assert.equal(receivedEventId, result.event.event_id);
    assert.deepEqual(envelope.value, { created_event_id: result.event.event_id });
  } finally {
    await fixture.cleanup();
  }
});

test("identical payload values produce independently erasable hashes", async () => {
  const fixture = await localLedgerFixture();
  try {
    const first = await fixture.store.append({
      event_type: "observation_recorded",
      payload: { summary: "same" },
      expected_head: null,
      git_anchor: null
    });
    const second = await fixture.store.append({
      event_type: "observation_recorded",
      payload: { summary: "same" },
      expected_head: first.head.event_hash,
      git_anchor: null
    });
    const firstEnvelope = await fixture.store.readPayload(first.payload_hash);
    const secondEnvelope = await fixture.store.readPayload(second.payload_hash);
    assert.notEqual(first.payload_hash, second.payload_hash);
    assert.notEqual(firstEnvelope.payload_id, secondEnvelope.payload_id);
    assert.deepEqual(firstEnvelope.value, secondEnvelope.value);
  } finally {
    await fixture.cleanup();
  }
});

test("a stale expected head cannot append or resolve its payload", async () => {
  const fixture = await localLedgerFixture();
  try {
    const first = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const beforeEvents = await fixture.store.readCommittedEvents();
    const beforePayloads = await readdir(join(fixture.storage_root, "payloads"));
    let payloadResolved = false;

    await assert.rejects(() => fixture.store.append({
      event_type: "observation_recorded",
      payload: () => {
        payloadResolved = true;
        return {};
      },
      expected_head: "stale",
      git_anchor: null
    }), /STALE_LEDGER_HEAD/);

    assert.equal(payloadResolved, false);
    assert.equal((await fixture.store.readHead())?.event_hash, first.head.event_hash);
    assert.deepEqual(await fixture.store.readCommittedEvents(), beforeEvents);
    assert.deepEqual(await readdir(join(fixture.storage_root, "payloads")), beforePayloads);
  } finally {
    await fixture.cleanup();
  }
});

test("a stale first append leaves project storage entirely absent", async () => {
  const fixture = await localLedgerFixture();
  let payloadResolved = false;
  try {
    await assert.rejects(() => fixture.store.append({
      event_type: "project_initialized",
      payload: () => {
        payloadResolved = true;
        return {};
      },
      expected_head: "0".repeat(64),
      git_anchor: null
    }), /STALE_LEDGER_HEAD/);

    assert.equal(payloadResolved, false);
    await assert.rejects(() => access(fixture.storage_root), { code: "ENOENT" });
  } finally {
    await fixture.cleanup();
  }
});

test("after_commit failure reports degradation without rolling back the head", async () => {
  const fixture = await localLedgerFixture();
  let callbackHead: string | null = null;
  try {
    const result = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null,
      after_commit: async (head) => {
        callbackHead = head.event_hash;
        throw new Error("index unavailable");
      }
    });
    assert.equal(result.post_commit_degraded, true);
    assert.equal(callbackHead, result.head.event_hash);
    assert.deepEqual(await fixture.store.readHead(), result.head);
    assert.deepEqual(await fixture.store.readCommittedEvents(), [result.event]);
  } finally {
    await fixture.cleanup();
  }
});

test("pre-commit directory sync failure rejects without publishing a head", async () => {
  const fixture = await localLedgerFixture();
  const payloadDirectory = join(fixture.storage_root, "payloads");
  const syncCalls: string[] = [];
  const store = new LedgerStore({
    project_storage_root: fixture.storage_root,
    project_id: fixture.project_id,
    file_operations: {
      sync_directory: async (path) => {
        syncCalls.push(path);
        if (path === payloadDirectory) throw new Error("payload directory sync failed");
      }
    }
  });

  try {
    await assert.rejects(() => store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    }), /payload directory sync failed/);
    assert.deepEqual(syncCalls, [payloadDirectory]);
    assert.equal(await store.readHead(), null);
  } finally {
    await fixture.cleanup();
  }
});

test("head directory sync failure returns the committed result as degraded", async () => {
  const fixture = await localLedgerFixture();
  const ledgerDirectory = join(fixture.storage_root, "ledger");
  let ledgerSyncs = 0;
  let afterCommitCalls = 0;
  const store = new LedgerStore({
    project_storage_root: fixture.storage_root,
    project_id: fixture.project_id,
    file_operations: {
      sync_directory: async (path) => {
        if (path !== ledgerDirectory) return;
        ledgerSyncs += 1;
        if (ledgerSyncs === 2) throw new Error("head directory sync failed");
      }
    }
  });

  try {
    const result = await store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null,
      after_commit: async () => {
        afterCommitCalls += 1;
      }
    });

    assert.equal(result.post_commit_degraded, true);
    assert.equal(ledgerSyncs, 2);
    assert.equal(afterCommitCalls, 1);
    assert.deepEqual(await store.readHead(), result.head);
    assert.deepEqual(await store.readCommittedEvents(), [result.event]);
  } finally {
    await fixture.cleanup();
  }
});

test("syncDirectory handles the current platform directory semantics", async () => {
  const fixture = await createKernelFixture();
  try {
    const ledgerModule = await import("../src/kernel/ledger.js") as unknown as {
      syncDirectory?: (path: string) => Promise<void>;
    };
    assert.equal(typeof ledgerModule.syncDirectory, "function");
    await ledgerModule.syncDirectory?.(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("payload cleanup preserves the primary failure and still removes its temporary", async () => {
  const fixture = await localLedgerFixture();
  const payloadDirectory = join(fixture.storage_root, "payloads");
  const store = new LedgerStore({
    project_storage_root: fixture.storage_root,
    project_id: fixture.project_id,
    file_operations: {
      open: async (path, flags) => {
        const handle = await openFile(path, flags);
        if (!path.startsWith(payloadDirectory) || !path.endsWith(".tmp")) return handle;
        return closeFailingHandle(handle, "payload close cleanup failed", new Error("payload write failed"));
      }
    }
  });

  try {
    await assert.rejects(
      () => store.append({
        event_type: "project_initialized",
        payload: {},
        expected_head: null,
        git_anchor: null
      }),
      (error: unknown) => {
        assert.match(messageFrom(error), /payload write failed/);
        assert.match(messageFrom(error), /payload close cleanup failed/);
        return true;
      }
    );
    assert.deepEqual(await recursiveFiles(fixture.storage_root), []);
  } finally {
    await fixture.cleanup();
  }
});

test("committed readers ignore a valid event beyond the committed head", async () => {
  const fixture = await localLedgerFixture();
  try {
    const committed = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const tailWithoutHash: Omit<LedgerEvent, "event_hash"> = {
      event_id: randomUUID(),
      sequence: 2,
      event_type: "observation_recorded",
      project_id: fixture.project_id,
      previous_event_hash: committed.head.event_hash,
      payload_hash: committed.payload_hash,
      git_anchor: null,
      recorded_at: new Date().toISOString(),
      schema_version: KERNEL_SCHEMA_VERSION
    };
    const tail: LedgerEvent = {
      ...tailWithoutHash,
      event_hash: sha256Canonical(tailWithoutHash)
    };
    await appendFile(
      join(fixture.storage_root, "ledger", "events-000001.jsonl"),
      `${canonicalJson(tail)}\n`,
      "utf8"
    );

    assert.deepEqual(await fixture.store.readCommittedEvents(), [committed.event]);
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, true);
    assert.equal(verification.tail_state, "uncommitted_tail");
  } finally {
    await fixture.cleanup();
  }
});

test("committed readers do not open segment entries after the head segment", async () => {
  const fixture = await localLedgerFixture();
  try {
    const committed = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    await mkdir(join(
      fixture.storage_root,
      "ledger",
      "events-000002.jsonl"
    ));

    assert.deepEqual(await fixture.store.readCommittedEvents(), [committed.event]);
  } finally {
    await fixture.cleanup();
  }
});

test("unreadable segment after the committed head is reported only as corrupt tail", async () => {
  const fixture = await localLedgerFixture();
  try {
    const committed = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    await mkdir(join(fixture.storage_root, "ledger", "events-000002.jsonl"));

    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, true);
    assert.equal(verification.committed_event_count, 1);
    assert.equal(verification.tail_state, "corrupt_uncommitted_tail");
    assert.equal(verification.error, null);
    assert.deepEqual(await fixture.store.readCommittedEvents(), [committed.event]);
  } finally {
    await fixture.cleanup();
  }
});

test("a segment-2 head requires the missing first committed segment", async () => {
  const fixture = await localLedgerFixture();
  try {
    const first = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const sequence = LEDGER_SEGMENT_EVENT_LIMIT + 1;
    const eventWithoutHash: Omit<LedgerEvent, "event_hash"> = {
      event_id: randomUUID(),
      sequence,
      event_type: "observation_recorded",
      project_id: fixture.project_id,
      previous_event_hash: first.event.event_hash,
      payload_hash: first.payload_hash,
      git_anchor: null,
      recorded_at: new Date().toISOString(),
      schema_version: KERNEL_SCHEMA_VERSION
    };
    const event: LedgerEvent = {
      ...eventWithoutHash,
      event_hash: sha256Canonical(eventWithoutHash)
    };
    const ledgerDirectory = join(fixture.storage_root, "ledger");
    await rm(join(ledgerDirectory, "events-000001.jsonl"));
    await writeFile(
      join(ledgerDirectory, "events-000002.jsonl"),
      `${canonicalJson(event)}\n`,
      "utf8"
    );
    await writeFile(
      join(ledgerDirectory, "head.json"),
      `${canonicalJson({
        sequence,
        event_id: event.event_id,
        event_hash: event.event_hash,
        segment: "events-000002.jsonl"
      })}\n`,
      "utf8"
    );

    await assert.rejects(
      () => fixture.store.readCommittedEvents(),
      (error: unknown) => {
        assert.equal(errorCode(error), "MISSING_COMMITTED_SEGMENT");
        assert.equal(errorSegment(error), "events-000001.jsonl");
        assert.match(messageFrom(error), /events-000001\.jsonl/);
        return true;
      }
    );
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.committed_event_count, 0);
    assert.equal(verification.error?.code, "MISSING_COMMITTED_SEGMENT");
    assert.equal(verification.error?.sequence, 1);
    assert.equal(verification.error?.segment, "events-000001.jsonl");
    assert.match(verification.error?.message ?? "", /events-000001\.jsonl/);
  } finally {
    await fixture.cleanup();
  }
});

test("verification preserves its verified prefix when the next committed segment is unreadable", async () => {
  const fixture = await localLedgerFixture();
  try {
    const first = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const events = extendEventChain(first.event, LEDGER_SEGMENT_EVENT_LIMIT + 1);
    const headEvent = events.at(-1) as LedgerEvent;
    const ledgerDirectory = join(fixture.storage_root, "ledger");
    await writeFile(
      join(ledgerDirectory, "events-000001.jsonl"),
      `${events.slice(0, LEDGER_SEGMENT_EVENT_LIMIT).map(canonicalJson).join("\n")}\n`,
      "utf8"
    );
    await mkdir(join(ledgerDirectory, "events-000002.jsonl"));
    await writeFile(
      join(ledgerDirectory, "head.json"),
      `${canonicalJson({
        sequence: headEvent.sequence,
        event_id: headEvent.event_id,
        event_hash: headEvent.event_hash,
        segment: "events-000002.jsonl"
      })}\n`,
      "utf8"
    );

    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.committed_event_count, LEDGER_SEGMENT_EVENT_LIMIT);
    assert.equal(verification.error?.code, "COMMITTED_SEGMENT_READ_FAILED");
    assert.equal(verification.error?.sequence, LEDGER_SEGMENT_EVENT_LIMIT + 1);
    assert.equal(verification.error?.segment, "events-000002.jsonl");
    assert.match(verification.error?.message ?? "", /events-000002\.jsonl/);
  } finally {
    await fixture.cleanup();
  }
});

test("a short required segment preserves each valid available committed record", async () => {
  const fixture = await localLedgerFixture();
  try {
    const { availableEvent } = await writeShortSecondSegment(fixture, false);

    const readError = await fixture.store.readCommittedEvents().then(
      () => undefined,
      (error: unknown) => error
    );
    const verification = await fixture.store.verifyCommittedChain();

    assert.equal(errorCode(readError), "MISSING_COMMITTED_RECORD");
    assert.equal(errorSequence(readError), LEDGER_SEGMENT_EVENT_LIMIT + 2);
    assert.equal(availableEvent.sequence, LEDGER_SEGMENT_EVENT_LIMIT + 1);
    assert.equal(verification.valid, false);
    assert.equal(
      verification.committed_event_count,
      LEDGER_SEGMENT_EVENT_LIMIT + 1
    );
    assert.equal(verification.error?.code, "MISSING_COMMITTED_RECORD");
    assert.equal(verification.error?.sequence, LEDGER_SEGMENT_EVENT_LIMIT + 2);
    assert.equal(verification.error?.segment, "events-000002.jsonl");
  } finally {
    await fixture.cleanup();
  }
});

test("a malformed record in a short required segment precedes the missing-record error", async () => {
  const fixture = await localLedgerFixture();
  try {
    await writeShortSecondSegment(fixture, true);

    const readError = await fixture.store.readCommittedEvents().then(
      () => undefined,
      (error: unknown) => error
    );
    const verification = await fixture.store.verifyCommittedChain();

    assert.equal(errorCode(readError), "EVENT_INVALID");
    assert.equal(errorSequence(readError), LEDGER_SEGMENT_EVENT_LIMIT + 1);
    assert.equal(errorSegment(readError), "events-000002.jsonl");
    assert.equal(verification.valid, false);
    assert.equal(verification.committed_event_count, LEDGER_SEGMENT_EVENT_LIMIT);
    assert.equal(verification.error?.code, "EVENT_INVALID");
    assert.equal(verification.error?.sequence, LEDGER_SEGMENT_EVENT_LIMIT + 1);
    assert.equal(verification.error?.segment, "events-000002.jsonl");
  } finally {
    await fixture.cleanup();
  }
});

test("segment names rotate only after each exact committed-event boundary", () => {
  assert.equal(ledgerSegmentNameForSequence(1), "events-000001.jsonl");
  assert.equal(
    ledgerSegmentNameForSequence(LEDGER_SEGMENT_EVENT_LIMIT),
    "events-000001.jsonl"
  );
  assert.equal(
    ledgerSegmentNameForSequence(LEDGER_SEGMENT_EVENT_LIMIT + 1),
    "events-000002.jsonl"
  );
  assert.equal(
    ledgerSegmentNameForSequence(LEDGER_SEGMENT_EVENT_LIMIT * 2),
    "events-000002.jsonl"
  );
  assert.equal(
    ledgerSegmentNameForSequence(LEDGER_SEGMENT_EVENT_LIMIT * 2 + 1),
    "events-000003.jsonl"
  );
  assert.throws(() => ledgerSegmentNameForSequence(0), /positive safe integer/);
});

test("oversized payload envelope is rejected before any committed write", async () => {
  const fixture = await localLedgerFixture();
  try {
    await assert.rejects(() => fixture.store.append({
      event_type: "observation_recorded",
      payload: { content: "x".repeat(MAX_EVENT_PAYLOAD_BYTES) },
      expected_head: null,
      git_anchor: null
    }), /event payload exceeds 65536 bytes/);
    assert.equal(await fixture.store.readHead(), null);
    assert.deepEqual(await fixture.store.readCommittedEvents(), []);
    assert.deepEqual(await recursiveFiles(fixture.storage_root), []);
  } finally {
    await fixture.cleanup();
  }
});

test("readPayload rejects traversal and validates envelope hashes", async () => {
  const fixture = await localLedgerFixture();
  try {
    await assert.rejects(() => fixture.store.readPayload("../outside"), /Invalid payload hash/);
    const result = await fixture.store.append({
      event_type: "project_initialized",
      payload: { marker: "v1" },
      expected_head: null,
      git_anchor: null
    });
    const payloadPath = join(fixture.storage_root, "payloads", `${result.payload_hash}.json`);
    const changed: PayloadEnvelope<unknown> = {
      payload_id: randomUUID(),
      schema_version: KERNEL_SCHEMA_VERSION,
      value: { marker: "tampered" }
    };
    await writeFile(payloadPath, `${canonicalJson(changed)}\n`, "utf8");

    await assert.rejects(() => fixture.store.readPayload(result.payload_hash), /PAYLOAD_HASH_MISMATCH/);
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.error?.code, "PAYLOAD_INVALID");
  } finally {
    await fixture.cleanup();
  }
});

test("malformed or unsafe committed head produces invalid verification", async () => {
  const fixture = await localLedgerFixture();
  const ledgerDirectory = join(fixture.storage_root, "ledger");
  try {
    await mkdir(ledgerDirectory, { recursive: true });
    await writeFile(join(ledgerDirectory, "head.json"), "{broken\n", "utf8");
    await assert.rejects(() => fixture.store.readHead(), /Invalid ledger head/);
    const malformedVerification = await fixture.store.verifyCommittedChain();
    assert.equal(malformedVerification.valid, false);
    assert.equal(malformedVerification.error?.code, "HEAD_INVALID");

    await writeFile(join(ledgerDirectory, "head.json"), JSON.stringify({
      sequence: 1,
      event_id: randomUUID(),
      event_hash: "0".repeat(64),
      segment: "../events-000001.jsonl"
    }), "utf8");

    await assert.rejects(() => fixture.store.readHead(), /Invalid ledger head/);
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.tail_state, "unknown");
    assert.equal(verification.error?.code, "HEAD_INVALID");
  } finally {
    await fixture.cleanup();
  }
});

test("readHead rejects noncanonical aliases for a numeric segment", async () => {
  const fixture = await localLedgerFixture();
  const ledgerDirectory = join(fixture.storage_root, "ledger");
  try {
    await mkdir(ledgerDirectory, { recursive: true });
    await writeFile(join(ledgerDirectory, "head.json"), JSON.stringify({
      sequence: 1,
      event_id: randomUUID(),
      event_hash: "0".repeat(64),
      segment: "events-0000001.jsonl"
    }), "utf8");

    await assert.rejects(() => fixture.store.readHead(), /Invalid ledger head/);
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.error?.code, "HEAD_INVALID");
  } finally {
    await fixture.cleanup();
  }
});

test("malformed committed event produces invalid verification", async () => {
  const fixture = await localLedgerFixture();
  try {
    await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    await writeFile(
      join(fixture.storage_root, "ledger", "events-000001.jsonl"),
      "{broken\n",
      "utf8"
    );
    await assert.rejects(
      () => fixture.store.readCommittedEvents(),
      (error: unknown) => {
        assert.equal(errorCode(error), "EVENT_INVALID");
        assert.equal(errorSegment(error), "events-000001.jsonl");
        assert.match(messageFrom(error), /events-000001\.jsonl:1/);
        return true;
      }
    );
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.committed_event_count, 0);
    assert.equal(verification.error?.code, "EVENT_INVALID");
    assert.equal(verification.error?.segment, "events-000001.jsonl");
    assert.match(verification.error?.message ?? "", /events-000001\.jsonl:1/);
  } finally {
    await fixture.cleanup();
  }
});

test("changed committed event hash produces invalid verification", async () => {
  const fixture = await localLedgerFixture();
  try {
    await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const segmentPath = join(fixture.storage_root, "ledger", "events-000001.jsonl");
    const event = JSON.parse((await readFile(segmentPath, "utf8")).trim()) as LedgerEvent;
    event.event_type = "tampered";
    await writeFile(segmentPath, `${canonicalJson(event)}\n`, "utf8");

    await assert.rejects(
      () => fixture.store.readCommittedEvents(),
      (error: unknown) => {
        assert.equal(errorCode(error), "EVENT_HASH_MISMATCH");
        assert.equal(errorSegment(error), "events-000001.jsonl");
        return true;
      }
    );
    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.error?.code, "EVENT_HASH_MISMATCH");
  } finally {
    await fixture.cleanup();
  }
});

test("committed event in the wrong canonical segment is invalid", async () => {
  const fixture = await localLedgerFixture();
  try {
    const first = await fixture.store.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const events = extendEventChain(first.event, LEDGER_SEGMENT_EVENT_LIMIT + 1);

    const misplaced = events.at(-1) as LedgerEvent;
    await writeFile(
      join(fixture.storage_root, "ledger", "events-000001.jsonl"),
      `${events.map((event) => canonicalJson(event)).join("\n")}\n`,
      "utf8"
    );
    await writeFile(
      join(fixture.storage_root, "ledger", "head.json"),
      `${canonicalJson({
        sequence: misplaced.sequence,
        event_id: misplaced.event_id,
        event_hash: misplaced.event_hash,
        segment: ledgerSegmentNameForSequence(misplaced.sequence)
      })}\n`,
      "utf8"
    );

    const verification = await fixture.store.verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.committed_event_count, LEDGER_SEGMENT_EVENT_LIMIT);
    assert.equal(verification.error?.code, "EVENT_SEGMENT_MISMATCH");
    assert.equal(verification.error?.sequence, misplaced.sequence);
    assert.equal(verification.error?.segment, "events-000001.jsonl");
  } finally {
    await fixture.cleanup();
  }
});

async function recursiveFiles(root: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return [];
    throw error;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      files.push(...await recursiveFiles(path));
    } else {
      files.push(path);
    }
  }
  return files.sort();
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function extendEventChain(first: LedgerEvent, count: number): LedgerEvent[] {
  const events = [first];
  let previousHash = first.event_hash;
  const recordedAt = new Date().toISOString();
  for (let sequence = 2; sequence <= count; sequence += 1) {
    const eventWithoutHash: Omit<LedgerEvent, "event_hash"> = {
      event_id: randomUUID(),
      sequence,
      event_type: "observation_recorded",
      project_id: first.project_id,
      previous_event_hash: previousHash,
      payload_hash: first.payload_hash,
      git_anchor: null,
      recorded_at: recordedAt,
      schema_version: KERNEL_SCHEMA_VERSION
    };
    const event: LedgerEvent = {
      ...eventWithoutHash,
      event_hash: sha256Canonical(eventWithoutHash)
    };
    events.push(event);
    previousHash = event.event_hash;
  }
  return events;
}

async function writeShortSecondSegment(
  fixture: LocalLedgerFixture,
  malformed: boolean
): Promise<{ availableEvent: LedgerEvent }> {
  const first = await fixture.store.append({
    event_type: "project_initialized",
    payload: {},
    expected_head: null,
    git_anchor: null
  });
  const events = extendEventChain(first.event, LEDGER_SEGMENT_EVENT_LIMIT + 2);
  const availableEvent = events[LEDGER_SEGMENT_EVENT_LIMIT];
  const headEvent = events[LEDGER_SEGMENT_EVENT_LIMIT + 1];
  const ledgerDirectory = join(fixture.storage_root, "ledger");
  await writeFile(
    join(ledgerDirectory, "events-000001.jsonl"),
    `${events.slice(0, LEDGER_SEGMENT_EVENT_LIMIT).map(canonicalJson).join("\n")}\n`,
    "utf8"
  );
  await writeFile(
    join(ledgerDirectory, "events-000002.jsonl"),
    malformed ? "{broken\n" : `${canonicalJson(availableEvent)}\n`,
    "utf8"
  );
  await writeFile(
    join(ledgerDirectory, "head.json"),
    `${canonicalJson({
      sequence: headEvent.sequence,
      event_id: headEvent.event_id,
      event_hash: headEvent.event_hash,
      segment: "events-000002.jsonl"
    })}\n`,
    "utf8"
  );
  return { availableEvent };
}

function errorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

function errorSequence(error: unknown): unknown {
  return error instanceof Error && "sequence" in error ? error.sequence : undefined;
}

function errorSegment(error: unknown): unknown {
  return error instanceof Error && "segment" in error ? error.segment : undefined;
}

function closeFailingHandle<T extends {
  close: () => Promise<void>;
  sync: () => Promise<void>;
  writeFile: (...args: never[]) => Promise<void>;
}>(handle: T, closeMessage: string, writeError?: Error): T {
  let closed = false;
  return {
    ...handle,
    writeFile: writeError
      ? async () => { throw writeError; }
      : handle.writeFile.bind(handle),
    sync: handle.sync.bind(handle),
    close: async () => {
      if (!closed) {
        closed = true;
        await handle.close();
      }
      throw new Error(closeMessage);
    }
  };
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
