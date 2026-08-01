import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import {
  access,
  mkdir,
  readFile,
  symlink,
  utimes,
  writeFile
} from "node:fs/promises";
import { basename, join, relative } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import {
  KERNEL_SCHEMA_VERSION,
  LOCK_LEASE_MS,
  MAX_EVENT_PAYLOAD_BYTES
} from "../src/kernel/constants.js";
import { ProjectLock } from "../src/kernel/projectLock.js";
import type { LedgerEvent, LedgerHead } from "../src/kernel/types.js";
import {
  initializedGenomeFixture,
  initializedKernelFixture,
  type InitializedGenomeFixture
} from "./helpers/kernelFixture.js";

test("after_payload_sync leaves an orphan that the next write quarantines before recovery", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_payload_sync" });
  try {
    await assert.rejects(() => fixture.ledger().append({
      event_type: "project_initialized",
      payload: { private_marker: "orphan-me" },
      expected_head: null,
      git_anchor: null
    }), /INJECTED_FAILURE:after_payload_sync/);

    assert.equal(await fixture.ledger().readHead(), null);
    assert.equal((await fixture.payload_files()).length, 1);

    fixture.clear_failpoint();
    const committed = await fixture.ledger().append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const events = await fixture.ledger().readCommittedEvents();

    assert.equal(committed.head.sequence, 2);
    assert.deepEqual(events.map((event) => event.event_type), [
      "ledger_recovered",
      "project_initialized"
    ]);
    assert.equal((await fixture.quarantine_files()).length, 1);
    assert.equal((await fixture.payload_files()).length, 2);
  } finally {
    await fixture.cleanup();
  }
});

test("an event appended before a failed head replacement is quarantined exactly", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_event_sync" });
  try {
    await assert.rejects(() => fixture.ledger().append({
      event_type: "project_initialized",
      payload: { marker: "uncommitted" },
      expected_head: null,
      git_anchor: null
    }), /INJECTED_FAILURE:after_event_sync/);
    const uncommittedTail = await readFile(
      join(fixture.storage_root, "ledger", "events-000001.jsonl")
    );

    fixture.clear_failpoint();
    const committed = await fixture.ledger().append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const events = await fixture.ledger().readCommittedEvents();
    const quarantined = await readBuffers(await fixture.quarantine_files());

    assert.equal(committed.head.sequence, 2);
    assert.deepEqual(events.map((event) => event.event_type), [
      "ledger_recovered",
      "project_initialized"
    ]);
    assert.ok(quarantined.some((bytes) => bytes.equals(uncommittedTail)));
    assert.equal(quarantined.length, 2);
  } finally {
    await fixture.cleanup();
  }
});

test("after_head_commit exposes the committed head and an old-head retry cannot replay", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_head_commit" });
  try {
    const committedError = await fixture.ledger().append({
      event_type: "project_initialized",
      payload: { marker: "committed-once" },
      expected_head: null,
      git_anchor: null
    }).then(() => undefined, (error: unknown) => error);

    assert.equal(errorCode(committedError), "INJECTED_FAILURE");
    assert.equal(errorCommitted(committedError), true);
    assert.equal(errorCurrentHead(committedError)?.sequence, 1);
    assert.match(messageFrom(committedError), /after_head_commit/);
    assert.match(messageFrom(committedError), /current_head=[0-9a-f]{64}/);

    let replayEvaluated = false;
    await assert.rejects(() => fixture.ledger().append({
      event_type: "project_initialized",
      payload: () => {
        replayEvaluated = true;
        return { marker: "must-not-replay" };
      },
      expected_head: null,
      git_anchor: null
    }), (error: unknown) => {
      assert.equal(errorCode(error), "STALE_LEDGER_HEAD");
      assert.equal(errorCurrentHead(error)?.sequence, 1);
      return true;
    });

    assert.equal(replayEvaluated, false);
    assert.equal((await fixture.ledger().readCommittedEvents()).length, 1);
    assert.equal((await fixture.payload_files()).length, 1);
  } finally {
    await fixture.cleanup();
  }
});

test("read-only verification reports corruption without writing recovery files", async () => {
  const fixture = await initializedKernelFixture();
  try {
    await fixture.seed_one_event();
    await fixture.append_raw_ledger_text("{broken\n");
    const before = await fixture.storage_digest();

    assert.equal(
      (await fixture.ledger().verifyCommittedChain()).tail_state,
      "corrupt_uncommitted_tail"
    );
    assert.equal(await fixture.storage_digest(), before);
    assert.deepEqual(await fixture.quarantine_files(), []);
  } finally {
    await fixture.cleanup();
  }
});

test("same-segment corruption and every later segment are quarantined as exact bytes", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const seed = await fixture.seed_one_event();
    const segmentPath = join(fixture.storage_root, "ledger", "events-000001.jsonl");
    const committedPrefix = await readFile(segmentPath);
    const corruptTail = Buffer.from("{broken", "utf8");
    await fixture.append_raw_ledger_text(corruptTail.toString("utf8"));

    const laterWithoutHash: Omit<LedgerEvent, "event_hash"> = {
      event_id: randomUUID(),
      sequence: 10_001,
      event_type: "observation_recorded",
      project_id: fixture.marker.project_id,
      previous_event_hash: seed.head.event_hash,
      payload_hash: seed.payload_hash,
      git_anchor: null,
      recorded_at: "2026-07-18T00:00:00.000Z",
      schema_version: KERNEL_SCHEMA_VERSION
    };
    const laterEvent: LedgerEvent = {
      ...laterWithoutHash,
      event_hash: sha256Canonical(laterWithoutHash)
    };
    const laterBytes = Buffer.from(`${canonicalJson(laterEvent)}\n`, "utf8");
    await fixture.write_raw_ledger_segment(
      "events-000002.jsonl",
      laterBytes.toString("utf8")
    );

    const readOnlyDigest = await fixture.storage_digest();
    assert.equal(
      (await fixture.ledger().verifyCommittedChain()).tail_state,
      "corrupt_uncommitted_tail"
    );
    assert.equal(await fixture.storage_digest(), readOnlyDigest);

    const result = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "after repair" },
      expected_head: seed.head.event_hash,
      git_anchor: null
    });
    const quarantined = await readBuffers(await fixture.quarantine_files());
    const repairedSegment = await readFile(segmentPath);

    assert.equal(result.head.sequence, 3);
    assert.ok(quarantined.some((bytes) => bytes.equals(corruptTail)));
    assert.ok(quarantined.some((bytes) => bytes.equals(laterBytes)));
    assert.ok(repairedSegment.subarray(0, committedPrefix.length).equals(committedPrefix));
    assert.equal(repairedSegment.includes(corruptTail), false);
    await assert.rejects(
      () => access(join(fixture.storage_root, "ledger", "events-000002.jsonl")),
      { code: "ENOENT" }
    );
  } finally {
    await fixture.cleanup();
  }
});

test("two writers using one head produce one commit and one stale rejection", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const initial = await fixture.seed_one_event();
    const attempts = await Promise.allSettled(["a", "b"].map((summary) => (
      fixture.ledger().append({
        event_type: "observation_recorded",
        payload: { summary },
        expected_head: initial.head.event_hash,
        git_anchor: null
      })
    )));

    assert.equal(attempts.filter((item) => item.status === "fulfilled").length, 1);
    const rejected = attempts.filter((item) => item.status === "rejected");
    assert.equal(rejected.length, 1);
    assert.equal(errorCode(rejected[0].reason), "STALE_LEDGER_HEAD");
    assert.equal((await fixture.ledger().readCommittedEvents()).length, 2);
  } finally {
    await fixture.cleanup();
  }
});

test("an expired lock owned by a live PID is not stolen", async () => {
  const fixture = await initializedKernelFixture();
  const lockPath = join(fixture.storage_root, "project.lock");
  const owner = {
    pid: process.pid,
    nonce: "live-expired-owner",
    acquired_at: new Date(Date.now() - LOCK_LEASE_MS * 2).toISOString(),
    expires_at: new Date(Date.now() - LOCK_LEASE_MS).toISOString()
  };
  try {
    await mkdir(fixture.storage_root, { recursive: true });
    await writeFile(lockPath, JSON.stringify(owner), "utf8");

    await assert.rejects(
      () => new ProjectLock(fixture.storage_root).withLock(async () => undefined),
      /Timed out waiting for project lock/
    );
    assert.deepEqual(JSON.parse(await readFile(lockPath, "utf8")), owner);
    assert.deepEqual(await fixture.lock_artifacts(), ["project.lock"]);
  } finally {
    await fixture.cleanup();
  }
});

test("many waiters reclaim one abandoned lock without overlapping or leaving artifacts", async () => {
  const fixture = await initializedKernelFixture();
  const lockPath = join(fixture.storage_root, "project.lock");
  let active = 0;
  let maximumActive = 0;
  let entries = 0;
  try {
    await mkdir(fixture.storage_root, { recursive: true });
    await writeFile(lockPath, JSON.stringify({
      pid: 999_999_999,
      nonce: "abandoned-owner",
      acquired_at: new Date(Date.now() - LOCK_LEASE_MS * 2).toISOString(),
      expires_at: new Date(Date.now() - LOCK_LEASE_MS).toISOString()
    }), "utf8");

    await Promise.all(Array.from({ length: 24 }, async () => {
      await new ProjectLock(fixture.storage_root).withLock(async () => {
        active += 1;
        entries += 1;
        maximumActive = Math.max(maximumActive, active);
        await delay(3);
        active -= 1;
      });
    }));

    assert.equal(entries, 24);
    assert.equal(maximumActive, 1);
    assert.deepEqual(await fixture.lock_artifacts(), []);
  } finally {
    await fixture.cleanup();
  }
});

test("a stale recovery-gate junction never touches its target outside project storage", async () => {
  const fixture = await initializedKernelFixture();
  const deadPid = 999_999_999;
  const staleDate = new Date(Date.now() - LOCK_LEASE_MS * 2);
  const gatePath = join(fixture.storage_root, "project.lock.recovery");
  const externalGate = join(fixture.workspace_root, "external-recovery-gate");
  const token = randomUUID();
  const externalOwner = join(externalGate, `.owner.${token}`);
  const ownerRaw = JSON.stringify({
    token,
    pid: deadPid,
    acquired_at: staleDate.toISOString()
  });

  try {
    await mkdir(fixture.storage_root, { recursive: true });
    await mkdir(externalGate);
    await writeFile(externalOwner, ownerRaw, "utf8");
    await symlink(externalGate, gatePath, "junction");
    await utimes(gatePath, staleDate, staleDate);
    await writeExpiredProjectLock(fixture.storage_root, deadPid);

    const outcome = await new ProjectLock(fixture.storage_root).withLock(
      async () => undefined
    ).then(
      () => ({ status: "fulfilled" as const, error: null }),
      (error: unknown) => ({ status: "rejected" as const, error })
    );
    const externalOwnerAfter = await readFile(externalOwner, "utf8").then(
      (raw) => raw,
      (error: unknown) => errorCode(error) === "ENOENT" ? null : Promise.reject(error)
    );

    assert.equal(externalOwnerAfter, ownerRaw);
    assert.equal(outcome.status, "rejected");
    assert.match(messageFrom(outcome.error), /symbolic link|junction|unsafe/i);
  } finally {
    await fixture.cleanup();
  }
});

test("stale internal recovery-gate staging is reclaimed without artifacts", async () => {
  const fixture = await initializedKernelFixture();
  const deadPid = 999_999_999;
  const staleDate = new Date(Date.now() - LOCK_LEASE_MS * 2);
  const stagedToken = randomUUID();
  const stagedWithOwner = join(
    fixture.storage_root,
    `project.lock.recovery.staging.${deadPid}.${randomUUID()}`
  );
  const stagedEmpty = join(
    fixture.storage_root,
    `project.lock.recovery.staging.${deadPid}.${randomUUID()}`
  );
  try {
    await mkdir(stagedWithOwner, { recursive: true });
    await writeFile(
      join(stagedWithOwner, `.owner.${stagedToken}`),
      JSON.stringify({
        token: stagedToken,
        pid: deadPid,
        acquired_at: staleDate.toISOString()
      }),
      "utf8"
    );
    await mkdir(stagedEmpty);
    await utimes(stagedWithOwner, staleDate, staleDate);
    await utimes(stagedEmpty, staleDate, staleDate);
    await writeExpiredProjectLock(fixture.storage_root, deadPid);

    await new ProjectLock(fixture.storage_root).withLock(async () => undefined);

    assert.deepEqual(await fixture.lock_artifacts(), []);
  } finally {
    await fixture.cleanup();
  }
});

test("stale internal recovery-gate staging is reclaimed in bounded batches", async () => {
  const fixture = await initializedKernelFixture();
  const deadPid = 999_999_999;
  const staleDate = new Date(Date.now() - LOCK_LEASE_MS * 2);
  try {
    for (let index = 0; index < 129; index += 1) {
      const staging = join(
        fixture.storage_root,
        `project.lock.recovery.staging.${deadPid}.${randomUUID()}`
      );
      await mkdir(staging, { recursive: index === 0 });
      await utimes(staging, staleDate, staleDate);
    }
    await writeExpiredProjectLock(fixture.storage_root, deadPid);

    await new ProjectLock(fixture.storage_root).withLock(async () => undefined);

    assert.deepEqual(await fixture.lock_artifacts(), []);
  } finally {
    await fixture.cleanup();
  }
});

test("live or unrecognized recovery-gate staging is preserved", async () => {
  const fixture = await initializedKernelFixture();
  const staleDate = new Date(Date.now() - LOCK_LEASE_MS * 2);
  const liveToken = randomUUID();
  const liveName = `project.lock.recovery.staging.${process.pid}.${randomUUID()}`;
  const liveStaging = join(fixture.storage_root, liveName);
  const unknownName = `project.lock.recovery.staging.999999999.${randomUUID()}`;
  const unknownStaging = join(fixture.storage_root, unknownName);
  try {
    await mkdir(liveStaging, { recursive: true });
    await writeFile(join(liveStaging, `.owner.${liveToken}`), JSON.stringify({
      token: liveToken,
      pid: process.pid,
      acquired_at: staleDate.toISOString()
    }), "utf8");
    await mkdir(unknownStaging);
    await writeFile(join(unknownStaging, "unrecognized"), "preserve", "utf8");
    await utimes(liveStaging, staleDate, staleDate);
    await utimes(unknownStaging, staleDate, staleDate);
    await writeExpiredProjectLock(fixture.storage_root, 999_999_999);

    await new ProjectLock(fixture.storage_root).withLock(async () => undefined);

    assert.deepEqual(await fixture.lock_artifacts(), [liveName, unknownName].sort());
  } finally {
    await fixture.cleanup();
  }
});

test("erasure recovery completes tombstone-authorized deletion idempotently", async () => {
  const fixture = await initializedGenomeFixture({ fail_once: "after_erasure_commit" });
  try {
    const prepared = await prepareAuthorizedErasure(fixture, "erase-me-secret");
    const { erasedHashes, tombstoneHead } = prepared;
    assert.equal(prepared.result.index_degraded, true);
    assert.equal(tombstoneHead.sequence, 5);
    for (const hash of erasedHashes) {
      assert.equal(typeof (await fixture.ledger().readPayload(hash)).payload_id, "string");
    }
    assert.equal((await fixture.ledger().verifyCommittedChain()).valid, true);

    const recovered = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "post erasure" },
      expected_head: tombstoneHead.event_hash,
      git_anchor: null
    });
    const events = await fixture.ledger().readCommittedEvents();
    const tombstoneEvent = events.find((event) => event.event_type === "mutation_erased");
    assert.ok(tombstoneEvent);
    const tombstoneEnvelope = await fixture.ledger().readPayload(tombstoneEvent.payload_hash);

    assert.equal(recovered.head.sequence, 7);
    for (const hash of erasedHashes) {
      await assert.rejects(() => fixture.ledger().readPayload(hash), /PAYLOAD_NOT_FOUND/);
    }
    assert.equal(JSON.stringify(tombstoneEnvelope).includes("erase-me-secret"), false);
    assert.equal((await fixture.ledger().verifyCommittedChain()).valid, true);
    assert.deepEqual(
      await fixture.ledger().removeCommittedPayloads(erasedHashes),
      []
    );
    await assert.rejects(
      () => fixture.ledger().removeCommittedPayloads(["../outside"]),
      /Invalid payload hash/
    );
    assert.equal((await fixture.ledger().verifyCommittedChain()).valid, true);
  } finally {
    await fixture.cleanup();
  }
});

test("a forged tombstone in an invalid committed chain cannot authorize payload deletion", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const target = await fixture.seed_one_event();
    await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { erased_payload_hashes: [target.payload_hash] },
      expected_head: target.head.event_hash,
      git_anchor: null
    });
    const segmentPath = join(fixture.storage_root, "ledger", "events-000001.jsonl");
    const events = (await readFile(segmentPath, "utf8"))
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line) as LedgerEvent);
    events[1].event_type = "mutation_erased";
    await writeFile(
      segmentPath,
      `${events.map((event) => canonicalJson(event)).join("\n")}\n`,
      "utf8"
    );

    const verification = await fixture.ledger().verifyCommittedChain();
    assert.equal(verification.valid, false);
    assert.equal(verification.error?.code, "EVENT_HASH_MISMATCH");
    await assert.rejects(
      () => fixture.ledger().removeCommittedPayloads([target.payload_hash]),
      /EVENT_HASH_MISMATCH/
    );
    assert.equal(typeof (await fixture.ledger().readPayload(target.payload_hash)).payload_id, "string");
  } finally {
    await fixture.cleanup();
  }
});

test("pending recovery metadata cannot authorize retirement outside the verified snapshot", async (t) => {
  for (const field of ["orphan_files", "erased_payload_hashes"] as const) {
    await t.test(field, async () => {
      const fixture = await initializedKernelFixture({ fail_once: "after_recovery_pending_sync" });
      const pendingPath = join(fixture.storage_root, "ledger", "recovery.pending.json");
      try {
        const target = await fixture.seed_one_event();
        const targetPath = join(
          fixture.storage_root,
          "payloads",
          `${target.payload_hash}.json`
        );
        const targetBytes = await readFile(targetPath);
        await fixture.write_orphan_payload();

        await assert.rejects(() => fixture.ledger().append({
          event_type: "observation_recorded",
          payload: { summary: "arm pending recovery" },
          expected_head: target.head.event_hash,
          git_anchor: null
        }), /INJECTED_FAILURE:after_recovery_pending_sync/);

        const pending = JSON.parse(await readFile(pendingPath, "utf8")) as Record<string, unknown>;
        if (field === "orphan_files") {
          (pending.orphan_files as unknown[]).push({
            source_basename: `${target.payload_hash}.json`,
            quarantine_basename: `q-${randomUUID()}.bin`,
            content_hash: createHash("sha256").update(targetBytes).digest("hex")
          });
        } else {
          (pending.erased_payload_hashes as unknown[]).push(target.payload_hash);
        }
        await writeFile(pendingPath, `${canonicalJson(pending)}\n`, "utf8");
        fixture.clear_failpoint();

        await assert.rejects(() => fixture.ledger().append({
          event_type: "observation_recorded",
          payload: { summary: "must reject forged authority" },
          expected_head: target.head.event_hash,
          git_anchor: null
        }), /PENDING_RECOVERY_UNAUTHORIZED/);
        assert.equal(typeof (await fixture.ledger().readPayload(target.payload_hash)).payload_id, "string");
        assert.equal((await fixture.ledger().readCommittedEvents()).length, 1);
        assert.equal(typeof (await readFile(pendingPath, "utf8")), "string");
      } finally {
        await fixture.cleanup();
      }
    });
  }
});

test("a pending recovery event hash must identify its matching ledger_recovered event", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_recovery_pending_sync" });
  const pendingPath = join(fixture.storage_root, "ledger", "recovery.pending.json");
  try {
    const target = await fixture.seed_one_event();
    const orphan = await fixture.write_orphan_payload();
    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "arm pending recovery" },
      expected_head: target.head.event_hash,
      git_anchor: null
    }), /INJECTED_FAILURE:after_recovery_pending_sync/);

    const pending = JSON.parse(await readFile(pendingPath, "utf8")) as Record<string, unknown>;
    pending.recovery_event_hash = target.head.event_hash;
    await writeFile(pendingPath, `${canonicalJson(pending)}\n`, "utf8");
    fixture.clear_failpoint();

    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "must not accept unrelated head" },
      expected_head: target.head.event_hash,
      git_anchor: null
    }), /PENDING_RECOVERY_EVENT_MISMATCH/);
    assert.equal(await readFile(orphan.path, "utf8").then(() => true), true);
    assert.equal((await fixture.ledger().readCommittedEvents()).length, 1);
    assert.equal(typeof (await readFile(pendingPath, "utf8")), "string");
  } finally {
    await fixture.cleanup();
  }
});

test("direct committed-payload removal completes pending recovery first", async () => {
  const fixture = await initializedGenomeFixture({ fail_once: "after_recovery_pending_sync" });
  const pendingPath = join(fixture.storage_root, "ledger", "recovery.pending.json");
  try {
    const prepared = await prepareAuthorizedErasure(fixture, "direct-recovery-secret");
    const targetHash = prepared.erasedHashes[0];
    const targetPath = join(
      fixture.storage_root,
      "payloads",
      `${targetHash}.json`
    );
    await writeFile(targetPath, prepared.payloadBytes.get(targetHash) as Buffer);

    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "arm erasure recovery" },
      expected_head: prepared.tombstoneHead.event_hash,
      git_anchor: null
    }), /INJECTED_FAILURE:after_recovery_pending_sync/);
    fixture.clear_failpoint();

    assert.deepEqual(
      await fixture.ledger().removeCommittedPayloads([targetHash]),
      []
    );
    assert.deepEqual(
      (await fixture.ledger().readCommittedEvents()).map((event) => event.event_type),
      [
        "project_initialized",
        "mutation_proposed",
        "mutation_accepted",
        "mutation_proposed",
        "mutation_erased",
        "ledger_recovered"
      ]
    );
    await assert.rejects(() => access(targetPath), { code: "ENOENT" });
    await assert.rejects(() => access(pendingPath), { code: "ENOENT" });
  } finally {
    await fixture.cleanup();
  }
});

test("quarantine names stay contained and recovery diagnostics are opaque and bounded", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const seed = await fixture.seed_one_event();
    for (let segment = 2; segment <= 72; segment += 1) {
      await fixture.write_raw_ledger_segment(
        `events-${String(segment).padStart(6, "0")}.jsonl`,
        `private-tail-${segment}\n`
      );
    }

    await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "bounded diagnostics" },
      expected_head: seed.head.event_hash,
      git_anchor: null
    });

    const quarantineFiles = await fixture.quarantine_files();
    assert.equal(quarantineFiles.length, 71);
    for (const path of quarantineFiles) {
      assert.equal(relative(join(fixture.storage_root, "quarantine"), path).startsWith(".."), false);
      assert.match(basename(path), /^q-[0-9a-f]{8}-[0-9a-f-]{27}\.bin$/i);
    }

    const recoveryEvent = (await fixture.ledger().readCommittedEvents())
      .find((event) => event.event_type === "ledger_recovered");
    assert.ok(recoveryEvent);
    const envelope = await fixture.ledger().readPayload<{
      quarantined_count: number;
      quarantined_files: string[];
      quarantined_files_truncated: boolean;
      removed_orphan_payload_count: number;
      completed_erasure_count: number;
    }>(recoveryEvent.payload_hash);
    const serialized = canonicalJson(envelope);

    assert.equal(envelope.value.quarantined_count, 71);
    assert.equal(envelope.value.quarantined_files.length, 64);
    assert.equal(envelope.value.quarantined_files_truncated, true);
    assert.equal(serialized.includes("private-tail"), false);
    assert.ok(Buffer.byteLength(serialized, "utf8") <= MAX_EVENT_PAYLOAD_BYTES);
    assert.deepEqual(Object.keys(envelope.value).sort(), [
      "completed_erasure_count",
      "quarantined_count",
      "quarantined_files",
      "quarantined_files_truncated",
      "removed_orphan_payload_count"
    ]);
  } finally {
    await fixture.cleanup();
  }
});

test("a failed recovery event never evaluates the caller functional payload", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_payload_sync" });
  try {
    const seed = await fixture.seed_one_event();
    await fixture.append_raw_ledger_text("{damaged-tail");
    let callerEvaluated = false;

    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: () => {
        callerEvaluated = true;
        return { summary: "must wait" };
      },
      expected_head: seed.head.event_hash,
      git_anchor: null
    }), /INJECTED_FAILURE:after_payload_sync/);

    assert.equal(callerEvaluated, false);
    assert.equal((await fixture.ledger().readHead())?.event_hash, seed.head.event_hash);

    fixture.clear_failpoint();
    const committed = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "fresh call" },
      expected_head: seed.head.event_hash,
      git_anchor: null
    });
    assert.equal(committed.head.sequence, 3);
  } finally {
    await fixture.cleanup();
  }
});

test("a committed recovery head makes caller failure require a fresh expected head", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const seed = await fixture.seed_one_event();
    await fixture.append_raw_ledger_text("{damaged-tail");
    let failedCallerEvaluations = 0;
    const retryError = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: () => {
        failedCallerEvaluations += 1;
        throw new Error("caller payload failed");
      },
      expected_head: seed.head.event_hash,
      git_anchor: null
    }).then(() => undefined, (error: unknown) => error);

    assert.equal(errorCode(retryError), "LEDGER_RETRY_REQUIRED");
    assert.equal(errorCommitted(retryError), false);
    assert.equal(errorCurrentHead(retryError)?.sequence, 2);
    assert.match(messageFrom(retryError), /caller payload failed/);
    assert.equal(failedCallerEvaluations, 1);
    assert.deepEqual(
      (await fixture.ledger().readCommittedEvents()).map((event) => event.event_type),
      ["project_initialized", "ledger_recovered"]
    );

    let staleRetryEvaluated = false;
    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: () => {
        staleRetryEvaluated = true;
        return { summary: "unsafe replay" };
      },
      expected_head: seed.head.event_hash,
      git_anchor: null
    }), (error: unknown) => {
      assert.equal(errorCode(error), "STALE_LEDGER_HEAD");
      assert.equal(errorCurrentHead(error)?.sequence, 2);
      return true;
    });
    assert.equal(staleRetryEvaluated, false);

    const current = await fixture.ledger().readHead();
    const committed = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "explicit fresh call" },
      expected_head: current?.event_hash ?? null,
      git_anchor: null
    });
    assert.equal(committed.head.sequence, 3);
  } finally {
    await fixture.cleanup();
  }
});

test("pending recovery survives every repair and recovery-record crash window", async (t) => {
  const failpoints = [
    "after_recovery_pending_sync",
    "after_recovery_quarantine_sync",
    "after_recovery_tail_repair",
    "after_recovery_orphan_removal",
    "after_recovery_erasure",
    "before_recovery_event",
    "after_recovery_payload_sync",
    "after_recovery_event_sync",
    "before_recovery_head_commit",
    "after_recovery_head_commit"
  ] as const;

  for (const failpoint of failpoints) {
    await t.test(failpoint, async () => {
      const fixture = await initializedGenomeFixture({ fail_once: failpoint as never });
      const pendingPath = join(fixture.storage_root, "ledger", "recovery.pending.json");
      try {
        const prepared = await prepareAuthorizedErasure(
          fixture,
          `recovery-window-${failpoint}`
        );
        const targetHash = prepared.erasedHashes[0];
        const targetPath = join(
          fixture.storage_root,
          "payloads",
          `${targetHash}.json`
        );
        await writeFile(targetPath, prepared.payloadBytes.get(targetHash) as Buffer);
        await fixture.write_orphan_payload({ private_marker: "orphan-private-value" });
        await fixture.append_raw_ledger_text("damaged-tail-private-value");
        let originalCallerEvaluated = false;

        await assert.rejects(() => fixture.ledger().append({
          event_type: "observation_recorded",
          payload: () => {
            originalCallerEvaluated = true;
            return { private_marker: "caller-never-run" };
          },
          expected_head: prepared.tombstoneHead.event_hash,
          git_anchor: null
        }), new RegExp(`INJECTED_FAILURE:${failpoint}`));

        assert.equal(originalCallerEvaluated, false);
        const pendingRaw = await readFile(pendingPath, "utf8");
        assert.ok(Buffer.byteLength(pendingRaw, "utf8") <= 32_768);
        assert.equal(pendingRaw.includes("orphan-private-value"), false);
        assert.equal(pendingRaw.includes("damaged-tail-private-value"), false);
        assert.equal(pendingRaw.includes("caller-never-run"), false);
        assert.equal(pendingRaw.includes(fixture.storage_root), false);

        fixture.clear_failpoint();
        const current = await fixture.ledger().readHead();
        const committed = await fixture.ledger().append({
          event_type: "observation_recorded",
          payload: { summary: `fresh-${failpoint}` },
          expected_head: current?.event_hash ?? null,
          git_anchor: null
        });
        const events = await fixture.ledger().readCommittedEvents();
        const recoveryEvents = events.filter((event) => event.event_type === "ledger_recovered");

        assert.equal(committed.head.sequence, 7);
        assert.equal(recoveryEvents.length, 1);
        assert.deepEqual(events.map((event) => event.event_type), [
          "project_initialized",
          "mutation_proposed",
          "mutation_accepted",
          "mutation_proposed",
          "mutation_erased",
          "ledger_recovered",
          "observation_recorded"
        ]);
        await assert.rejects(() => access(targetPath), { code: "ENOENT" });
        await assert.rejects(() => access(pendingPath), { code: "ENOENT" });
        assert.equal((await fixture.ledger().verifyCommittedChain()).valid, true);
        const recoveryPayload = await fixture.ledger().readPayload(recoveryEvents[0].payload_hash);
        const recoveryJson = canonicalJson(recoveryPayload);
        assert.equal(recoveryJson.includes("orphan-private-value"), false);
        assert.equal(recoveryJson.includes("damaged-tail-private-value"), false);
        assert.equal(recoveryJson.includes("caller-never-run"), false);
      } finally {
        await fixture.cleanup();
      }
    });
  }
});

test("internal atomic temporaries are synchronously quarantined without leaking contents", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const seed = await fixture.seed_one_event();
    const payloadDirectory = join(fixture.storage_root, "payloads");
    const ledgerDirectory = join(fixture.storage_root, "ledger");
    const pid = 999_999_999;
    const residuals = [
      {
        path: join(
          payloadDirectory,
          `.${"a".repeat(64)}.json.${pid}.${randomUUID()}.tmp`
        ),
        bytes: Buffer.from("payload-temp-private-value", "utf8")
      },
      {
        path: join(ledgerDirectory, `.head.json.${pid}.${randomUUID()}.tmp`),
        bytes: Buffer.from("head-temp-private-value", "utf8")
      },
      {
        path: join(ledgerDirectory, `.recovery-${pid}-${randomUUID()}.tmp`),
        bytes: Buffer.from("prefix-temp-private-value", "utf8")
      },
      {
        path: join(
          ledgerDirectory,
          `.recovery.pending.json.${pid}.${randomUUID()}.tmp`
        ),
        bytes: Buffer.from("pending-temp-private-value", "utf8")
      }
    ];
    const unknownTemporary = join(payloadDirectory, "user-owned.tmp");
    const caseVariantTemporary = join(
      payloadDirectory,
      `.${"A".repeat(64)}.json.${pid}.${randomUUID()}.tmp`
    );
    for (const residual of residuals) await writeFile(residual.path, residual.bytes);
    await writeFile(unknownTemporary, "preserve-me", "utf8");
    await writeFile(caseVariantTemporary, "preserve-case-variant", "utf8");

    const result = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "after hard exit" },
      expected_head: seed.head.event_hash,
      git_anchor: null
    });
    const events = await fixture.ledger().readCommittedEvents();
    const recoveryEvent = events.find((event) => event.event_type === "ledger_recovered");
    assert.ok(recoveryEvent);
    const quarantined = await readBuffers(await fixture.quarantine_files());

    assert.equal(result.head.sequence, 3);
    for (const residual of residuals) {
      await assert.rejects(() => access(residual.path), { code: "ENOENT" });
      assert.ok(quarantined.some((bytes) => bytes.equals(residual.bytes)));
    }
    assert.equal(await readFile(unknownTemporary, "utf8"), "preserve-me");
    assert.equal(await readFile(caseVariantTemporary, "utf8"), "preserve-case-variant");
    const diagnostic = canonicalJson(await fixture.ledger().readPayload(recoveryEvent.payload_hash));
    for (const residual of residuals) {
      assert.equal(diagnostic.includes(residual.bytes.toString("utf8")), false);
    }
  } finally {
    await fixture.cleanup();
  }
});

test("temporary recovery rejects matching links without following them", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const seed = await fixture.seed_one_event();
    const externalMarker = join(fixture.project_root, "outside-private-marker.txt");
    await writeFile(externalMarker, "outside-private-value", "utf8");
    const linkedTemporary = join(
      fixture.storage_root,
      "payloads",
      `.${"b".repeat(64)}.json.999999999.${randomUUID()}.tmp`
    );
    await symlink(fixture.project_root, linkedTemporary, "junction");

    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { summary: "must not follow" },
      expected_head: seed.head.event_hash,
      git_anchor: null
    }), /RECOVERY_TEMP_NOT_REGULAR/);
    assert.equal(await readFile(externalMarker, "utf8"), "outside-private-value");
    assert.deepEqual(await fixture.quarantine_files(), []);
  } finally {
    await fixture.cleanup();
  }
});

async function readBuffers(paths: string[]): Promise<Buffer[]> {
  return Promise.all(paths.map((path) => readFile(path)));
}

async function prepareAuthorizedErasure(
  fixture: InitializedGenomeFixture,
  statement: string
): Promise<{
  erasedHashes: string[];
  payloadBytes: Map<string, Buffer>;
  tombstoneHead: LedgerHead;
  result: Awaited<ReturnType<ReturnType<InitializedGenomeFixture["mutations"]>["decide"]>>;
}> {
  const mutations = fixture.mutations();
  const geneId = "77777777-7777-4777-8777-777777777777";
  const semanticKey = "testing.recovery-erasure";
  const authority = {
    type: "explicit_user" as const,
    actor_ref: "project-owner",
    confirmation_ref: "recovery-test"
  };
  const introduced = await mutations.propose({
    expected_head: await fixture.head_hash(),
    action: "introduce",
    semantic_key: semanticKey,
    candidate_gene: {
      gene_id: geneId,
      semantic_key: semanticKey,
      kind: "hard_constraint",
      statement,
      scope: { paths: ["src/**"], modules: ["kernel"] },
      expression_predicates: { task_kinds: ["implementation"], operations: ["edit"] },
      regulates: ["testing"],
      relationships: [],
      evidence_refs: ["recovery-test"],
      git_anchor: null
    },
    target_gene_id: null,
    relationships: [],
    evidence_refs: ["recovery-test"],
    git_anchor: null,
    authority
  });
  assert.ok(introduced.proposal_id);
  assert.ok(introduced.proposal_hash);
  const accepted = await mutations.decide({
    proposal_id: introduced.proposal_id,
    proposal_hash: introduced.proposal_hash,
    expected_head: introduced.ledger_head,
    decision: "accept",
    authority
  });
  const erasedHashes = [
    ...(await fixture.state()).genotype.genes.get(geneId)?.lineage.payload_hashes ?? []
  ];
  const payloadBytes = new Map<string, Buffer>();
  for (const hash of erasedHashes) {
    payloadBytes.set(
      hash,
      await readFile(join(fixture.storage_root, "payloads", `${hash}.json`))
    );
  }
  const erase = await mutations.propose({
    expected_head: accepted.ledger_head,
    action: "erase",
    semantic_key: semanticKey,
    candidate_gene: null,
    target_gene_id: geneId,
    relationships: [],
    evidence_refs: [],
    git_anchor: null,
    authority
  });
  assert.ok(erase.proposal_id);
  assert.ok(erase.proposal_hash);
  const result = await mutations.decide({
    proposal_id: erase.proposal_id,
    proposal_hash: erase.proposal_hash,
    expected_head: erase.ledger_head,
    decision: "erase",
    authority
  });
  const tombstoneHead = await fixture.ledger().readHead();
  assert.ok(tombstoneHead);
  return { erasedHashes, payloadBytes, tombstoneHead, result };
}

async function writeExpiredProjectLock(storageRoot: string, pid: number): Promise<void> {
  const acquiredAt = new Date(Date.now() - LOCK_LEASE_MS * 2);
  await writeFile(join(storageRoot, "project.lock"), JSON.stringify({
    pid,
    nonce: randomUUID(),
    acquired_at: acquiredAt.toISOString(),
    expires_at: new Date(acquiredAt.getTime() + LOCK_LEASE_MS).toISOString()
  }), "utf8");
}

function errorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

function errorCommitted(error: unknown): unknown {
  return error instanceof Error && "committed" in error ? error.committed : undefined;
}

function errorCurrentHead(error: unknown): LedgerHead | null | undefined {
  return error instanceof Error && "current_head" in error
    ? error.current_head as LedgerHead | null
    : undefined;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
