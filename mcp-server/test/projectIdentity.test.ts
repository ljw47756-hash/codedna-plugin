import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, symlink, utimes, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { KERNEL_SCHEMA_VERSION } from "../src/kernel/constants.js";
import {
  INHERITANCE_BLOCK,
  initializeProjectIdentity,
  projectStorageRoot,
  readProjectMarker,
  resolveKernelDataRoot,
  setContinuousInheritance
} from "../src/kernel/projectIdentity.js";
import { createKernelFixture, initializedKernelFixture } from "./helpers/kernelFixture.js";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const CREATED_AT = "2026-07-16T00:00:00.000Z";
const IDENTITY_LOCK_FILENAME = ".codedna-project-identity.lock";
const IDENTITY_RECOVERY_GATE_FILENAME = `${IDENTITY_LOCK_FILENAME}.recovery`;
const IDENTITY_RECOVERY_GATE_STAGING_PREFIX = `${IDENTITY_RECOVERY_GATE_FILENAME}.staging.`;

test("read-only marker lookup does not create project files", async () => {
  const fixture = await createKernelFixture();
  try {
    assert.equal(await readProjectMarker(fixture.project_root), null);
    assert.deepEqual(await readdir(fixture.project_root), []);
  } finally {
    await fixture.cleanup();
  }
});

test("read-only marker lookup returns null only for ENOENT", async () => {
  const fixture = await createKernelFixture();
  try {
    await mkdir(join(fixture.project_root, ".codedna"));
    await mkdir(join(fixture.project_root, ".codedna", "project.json"));

    await assert.rejects(readProjectMarker(fixture.project_root), /Failed to read project marker/);
  } finally {
    await fixture.cleanup();
  }
});

test("initialization creates a stable UUID marker and exact managed AGENTS block", async () => {
  const fixture = await createKernelFixture();
  try {
    await writeFile(join(fixture.project_root, "AGENTS.md"), "# Existing instructions\n", "utf8");
    const marker = await initializeProjectIdentity({
      project_root: fixture.project_root,
      continuous_inheritance: true
    }, { random_uuid: () => PROJECT_ID, now: () => CREATED_AT });

    assert.deepEqual(marker, {
      schema_version: KERNEL_SCHEMA_VERSION,
      project_id: PROJECT_ID,
      continuous_inheritance: true,
      created_at: CREATED_AT
    });
    assert.deepEqual(await readProjectMarker(fixture.project_root), marker);
    assert.equal(
      await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"),
      `# Existing instructions\n${INHERITANCE_BLOCK}`
    );
  } finally {
    await fixture.cleanup();
  }
});

test("initialization is opt-in and does not create AGENTS instructions by default", async () => {
  const fixture = await createKernelFixture();
  try {
    const marker = await initializeProjectIdentity({ project_root: fixture.project_root }, {
      random_uuid: () => PROJECT_ID,
      now: () => CREATED_AT
    });

    assert.equal(marker.continuous_inheritance, false);
    assert.deepEqual(await readdir(fixture.project_root), [".codedna"]);
  } finally {
    await fixture.cleanup();
  }
});

test("concurrent first initialization returns only the persisted project identity", async () => {
  const fixture = await createKernelFixture();
  const candidates = [
    "11111111-1111-4111-8111-111111111111",
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
    "44444444-4444-4444-8444-444444444444",
    "55555555-5555-4555-8555-555555555555",
    "66666666-6666-4666-8666-666666666666"
  ];
  try {
    const markers = await Promise.all(candidates.map((candidate, index) => initializeProjectIdentity({
      project_root: fixture.project_root
    }, {
      random_uuid: () => candidate,
      now: () => `2026-07-16T00:00:0${index}.000Z`
    })));
    const persisted = await readProjectMarker(fixture.project_root);

    assert.ok(persisted);
    assert.equal(new Set(markers.map((marker) => marker.project_id)).size, 1);
    assert.ok(markers.every((marker) => marker.project_id === persisted.project_id));
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("set waits for initialization to publish its marker before applying the requested setting", async () => {
  const fixture = await createKernelFixture();
  const agentsPath = join(fixture.project_root, "AGENTS.md");
  const markerPath = join(fixture.project_root, ".codedna", "project.json");
  const markerPublicationReached = deferred<void>();
  const allowMarkerPublication = deferred<void>();
  let initialization: Promise<Awaited<ReturnType<typeof initializeProjectIdentity>>> | undefined;
  let setOutcome: Promise<
    | { status: "fulfilled"; value: Awaited<ReturnType<typeof setContinuousInheritance>> }
    | { status: "rejected"; reason: unknown }
  > | undefined;

  try {
    await writeFile(agentsPath, "# Existing instructions\n", "utf8");
    initialization = initializeProjectIdentity({
      project_root: fixture.project_root,
      continuous_inheritance: true
    }, {
      random_uuid: () => PROJECT_ID,
      now: () => CREATED_AT,
      file_operations: {
        rename: async (source, target) => {
          if (target === markerPath) {
            markerPublicationReached.resolve();
            await allowMarkerPublication.promise;
          }
          await rename(source, target);
        }
      }
    });

    await markerPublicationReached.promise;
    let setSettled = false;
    setOutcome = setContinuousInheritance(fixture.project_root, false).then(
      (value) => {
        setSettled = true;
        return { status: "fulfilled" as const, value };
      },
      (reason: unknown) => {
        setSettled = true;
        return { status: "rejected" as const, reason };
      }
    );

    await delay(50);
    assert.equal(setSettled, false);

    allowMarkerPublication.resolve();
    const initialized = await initialization;
    const outcome = await setOutcome;
    if (outcome.status === "rejected") throw outcome.reason;

    assert.equal(initialized.continuous_inheritance, true);
    assert.deepEqual(outcome.value, {
      ...initialized,
      continuous_inheritance: false
    });
    assert.deepEqual(await readProjectMarker(fixture.project_root), outcome.value);
    assert.equal(await readFile(agentsPath, "utf8"), "# Existing instructions\n");
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    allowMarkerPublication.resolve();
    await Promise.allSettled([initialization, setOutcome].filter((value) => value !== undefined));
    await fixture.cleanup();
  }
});

test("repeated initialization preserves the existing project identity", async () => {
  const fixture = await initializedKernelFixture({ continuous_inheritance: true });
  try {
    const agentsBefore = await readFile(join(fixture.project_root, "AGENTS.md"), "utf8");
    const explicitMarker = await initializeProjectIdentity({
      project_root: fixture.project_root,
      continuous_inheritance: true
    }, {
      random_uuid: () => { throw new Error("must not replace project identity"); },
      now: () => { throw new Error("must not replace creation time"); }
    });
    const implicitMarker = await initializeProjectIdentity({
      project_root: fixture.project_root
    }, {
      random_uuid: () => { throw new Error("must not replace project identity"); },
      now: () => { throw new Error("must not replace creation time"); }
    });

    assert.deepEqual(explicitMarker, fixture.marker);
    assert.deepEqual(implicitMarker, fixture.marker);
    assert.equal(await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"), agentsBefore);
    assert.equal(agentsBefore.split("codedna:inheritance:start").length - 1, 1);
  } finally {
    await fixture.cleanup();
  }
});

test("marker lookup rejects unsupported schemas and non-RFC UUIDs", async () => {
  const fixture = await createKernelFixture();
  try {
    const markerPath = join(fixture.project_root, ".codedna", "project.json");
    await mkdir(join(fixture.project_root, ".codedna"));
    await writeFile(markerPath, JSON.stringify({
      schema_version: "kernel.v2",
      project_id: PROJECT_ID,
      continuous_inheritance: false,
      created_at: CREATED_AT
    }), "utf8");
    await assert.rejects(readProjectMarker(fixture.project_root), /schema_version/);

    await writeFile(markerPath, JSON.stringify({
      schema_version: KERNEL_SCHEMA_VERSION,
      project_id: "not-a-uuid",
      continuous_inheritance: false,
      created_at: CREATED_AT
    }), "utf8");
    await assert.rejects(readProjectMarker(fixture.project_root), /project_id/);
  } finally {
    await fixture.cleanup();
  }
});

test("initialization rejects an invalid generated UUID without writing", async () => {
  const fixture = await createKernelFixture();
  try {
    await assert.rejects(initializeProjectIdentity({ project_root: fixture.project_root }, {
      random_uuid: () => "invalid",
      now: () => CREATED_AT
    }), /project_id/);
    assert.deepEqual(await readdir(fixture.project_root), []);
  } finally {
    await fixture.cleanup();
  }
});

test("marker temporary files are cleaned up when atomic rename fails", async () => {
  const fixture = await createKernelFixture();
  try {
    await assert.rejects(initializeProjectIdentity({ project_root: fixture.project_root }, {
      random_uuid: () => {
        mkdirSync(join(fixture.project_root, ".codedna", "project.json"), { recursive: true });
        return PROJECT_ID;
      },
      now: () => CREATED_AT
    }), /Failed to write project marker/);

    assert.deepEqual(await readdir(join(fixture.project_root, ".codedna")), ["project.json"]);
  } finally {
    await fixture.cleanup();
  }
});

test("AGENTS write failure leaves the marker and original AGENTS bytes unchanged", async () => {
  const originalAgents = Buffer.from("# Existing instructions\r\nKeep this byte-for-byte.\r\n");
  const fixture = await initializedKernelFixture({
    continuous_inheritance: false,
    agents_content: originalAgents.toString("utf8")
  });
  const agentsPath = join(fixture.project_root, "AGENTS.md");
  const markerPath = join(fixture.project_root, ".codedna", "project.json");
  try {
    const originalMarker = await readFile(markerPath);
    await assert.rejects(setContinuousInheritance(fixture.project_root, true, {
      file_operations: {
        rename: async (source, target) => {
          if (target === agentsPath) throw new Error("forced AGENTS rename failure");
          await rename(source, target);
        }
      }
    }), /Failed to write .*AGENTS\.md.*forced AGENTS rename failure/);

    assert.deepEqual(await readFile(agentsPath), originalAgents);
    assert.deepEqual(await readFile(markerPath), originalMarker);
    assert.equal((await readProjectMarker(fixture.project_root))?.continuous_inheritance, false);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("marker write failure after AGENTS update restores exact prior bytes", async () => {
  const originalAgents = Buffer.from("# Existing instructions\r\nKeep this byte-for-byte.\r\n");
  const fixture = await initializedKernelFixture({
    continuous_inheritance: false,
    agents_content: originalAgents.toString("utf8")
  });
  const agentsPath = join(fixture.project_root, "AGENTS.md");
  const markerPath = join(fixture.project_root, ".codedna", "project.json");
  let observedAgentsUpdate = false;
  try {
    const originalMarker = await readFile(markerPath);
    await assert.rejects(setContinuousInheritance(fixture.project_root, true, {
      file_operations: {
        rename: async (source, target) => {
          if (target === markerPath) {
            observedAgentsUpdate = (await readFile(agentsPath, "utf8"))
              === `${originalAgents.toString("utf8")}${INHERITANCE_BLOCK}`;
            throw new Error("forced marker rename failure");
          }
          await rename(source, target);
        }
      }
    }), /Failed to write project marker.*forced marker rename failure/);

    assert.equal(observedAgentsUpdate, true);
    assert.deepEqual(await readFile(agentsPath), originalAgents);
    assert.deepEqual(await readFile(markerPath), originalMarker);
    assert.equal((await readProjectMarker(fixture.project_root))?.continuous_inheritance, false);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("marker write failure removes an AGENTS file created by the transaction", async () => {
  const fixture = await initializedKernelFixture({
    continuous_inheritance: false,
    agents_content: null
  });
  const agentsPath = join(fixture.project_root, "AGENTS.md");
  const markerPath = join(fixture.project_root, ".codedna", "project.json");
  try {
    const originalMarker = await readFile(markerPath);
    await assert.rejects(setContinuousInheritance(fixture.project_root, true, {
      file_operations: {
        rename: async (source, target) => {
          if (target === markerPath) throw new Error("forced marker rename failure");
          await rename(source, target);
        }
      }
    }), /Failed to write project marker/);

    await assert.rejects(readFile(agentsPath), { code: "ENOENT" });
    assert.deepEqual(await readFile(markerPath), originalMarker);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("marker and rollback failures are surfaced together without temporary artifacts", async () => {
  const fixture = await initializedKernelFixture({
    continuous_inheritance: false,
    agents_content: "# Existing instructions\n"
  });
  const agentsPath = join(fixture.project_root, "AGENTS.md");
  const markerPath = join(fixture.project_root, ".codedna", "project.json");
  let agentsRenames = 0;
  try {
    await assert.rejects(setContinuousInheritance(fixture.project_root, true, {
      file_operations: {
        rename: async (source, target) => {
          if (target === agentsPath && ++agentsRenames === 2) {
            throw new Error("forced AGENTS rollback failure");
          }
          if (target === markerPath) throw new Error("forced marker rename failure");
          await rename(source, target);
        }
      }
    }), /forced marker rename failure.*AGENTS rollback failed.*forced AGENTS rollback failure/);

    assert.equal((await readProjectMarker(fixture.project_root))?.continuous_inheritance, false);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("stale identity lock is recovered and cleaned up", async () => {
  const fixture = await initializedKernelFixture({ continuous_inheritance: false });
  const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
  try {
    await writeFile(lockPath, "abandoned lock", "utf8");
    const staleTime = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(lockPath, staleTime, staleTime);

    const marker = await setContinuousInheritance(fixture.project_root, true);

    assert.equal(marker.continuous_inheritance, true);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("a stale identity recovery-gate junction never touches its external target", async () => {
  const fixture = await initializedKernelFixture({ continuous_inheritance: false });
  const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
  const gatePath = join(fixture.project_root, IDENTITY_RECOVERY_GATE_FILENAME);
  const externalGate = join(fixture.workspace_root, "external-identity-recovery-gate");
  const token = "12345678-1234-4123-8123-123456789abc";
  const externalOwner = join(externalGate, `.owner.${token}`);
  const staleTime = new Date(Date.now() - 60 * 60 * 1000);
  const ownerRaw = JSON.stringify({
    token,
    pid: 999_999_999,
    acquired_at: staleTime.toISOString()
  });

  try {
    await writeFile(lockPath, "abandoned lock", "utf8");
    await mkdir(externalGate);
    await writeFile(externalOwner, ownerRaw, "utf8");
    await symlink(externalGate, gatePath, "junction");
    await utimes(lockPath, staleTime, staleTime);
    await utimes(gatePath, staleTime, staleTime);

    const outcome = await setContinuousInheritance(fixture.project_root, true).then(
      () => ({ status: "fulfilled" as const, error: null }),
      (error: unknown) => ({ status: "rejected" as const, error })
    );
    const externalOwnerAfter = await readFile(externalOwner, "utf8").then(
      (raw) => raw,
      (error: unknown) => error instanceof Error && "code" in error && error.code === "ENOENT"
        ? null
        : Promise.reject(error)
    );

    assert.equal(externalOwnerAfter, ownerRaw);
    assert.equal(outcome.status, "rejected");
    assert.match(
      outcome.error instanceof Error ? outcome.error.message : String(outcome.error),
      /symbolic link|junction|unsafe/i
    );
  } finally {
    await fixture.cleanup();
  }
});

test("concurrent stale-lock recovery preserves one identity across repeated rounds", async () => {
  const rounds = 12;
  const waitersPerRound = 16;

  for (let round = 0; round < rounds; round += 1) {
    const fixture = await createKernelFixture();
    const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
    try {
      await writeFile(lockPath, "abandoned lock", "utf8");
      const staleTime = new Date(Date.now() - 60 * 60 * 1000);
      await utimes(lockPath, staleTime, staleTime);

      const markers = await Promise.all(Array.from({ length: waitersPerRound }, (_, index) => {
        const sequence = round * waitersPerRound + index + 1;
        const candidate = `12345678-1234-4123-8123-${sequence.toString(16).padStart(12, "0")}`;
        return initializeProjectIdentity({ project_root: fixture.project_root }, {
          random_uuid: () => candidate,
          now: () => `2026-07-16T00:${round.toString().padStart(2, "0")}:${index.toString().padStart(2, "0")}.000Z`
        });
      }));
      const persisted = await readProjectMarker(fixture.project_root);

      assert.ok(persisted);
      assert.ok(markers.every((marker) => marker.project_id === persisted.project_id));
      await assertNoIdentityArtifacts(fixture.project_root);
    } finally {
      await fixture.cleanup();
    }
  }
});

test("concurrent stale empty recovery-gate recovery preserves one identity across repeated rounds", async () => {
  const rounds = 12;
  const waitersPerRound = 16;

  for (let round = 0; round < rounds; round += 1) {
    const fixture = await createKernelFixture();
    const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
    const gatePath = join(fixture.project_root, IDENTITY_RECOVERY_GATE_FILENAME);
    try {
      await writeFile(lockPath, "abandoned lock", "utf8");
      await mkdir(gatePath);
      const staleTime = new Date(Date.now() - 60 * 60 * 1000);
      await utimes(lockPath, staleTime, staleTime);
      await utimes(gatePath, staleTime, staleTime);

      const markers = await Promise.all(Array.from({ length: waitersPerRound }, (_, index) => {
        const sequence = round * waitersPerRound + index + 1;
        const candidate = `abcdef12-3456-4789-8abc-${sequence.toString(16).padStart(12, "0")}`;
        return initializeProjectIdentity({ project_root: fixture.project_root }, {
          random_uuid: () => candidate,
          now: () => `2026-07-16T01:${round.toString().padStart(2, "0")}:${index.toString().padStart(2, "0")}.000Z`
        });
      }));
      const persisted = await readProjectMarker(fixture.project_root);

      assert.ok(persisted);
      assert.ok(markers.every((marker) => marker.project_id === persisted.project_id));
      await assertNoIdentityArtifacts(fixture.project_root);
    } finally {
      await fixture.cleanup();
    }
  }
});

test("recovery gate publication atomically moves a complete owner into the canonical path", async () => {
  const fixture = await createKernelFixture();
  const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
  const gatePath = join(fixture.project_root, IDENTITY_RECOVERY_GATE_FILENAME);
  const publicationReached = deferred<void>();
  const allowPublication = deferred<void>();
  let operation: Promise<
    | { status: "fulfilled"; value: Awaited<ReturnType<typeof initializeProjectIdentity>> }
    | { status: "rejected"; reason: unknown }
  > | undefined;

  try {
    await writeFile(lockPath, "abandoned lock", "utf8");
    const staleTime = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(lockPath, staleTime, staleTime);

    operation = initializeProjectIdentity({ project_root: fixture.project_root }, {
      random_uuid: () => PROJECT_ID,
      now: () => CREATED_AT,
      file_operations: {
        rename: async (source, target) => {
          if (target === gatePath) {
            const stagingEntries = await readdir(source);
            assert.equal(stagingEntries.length, 1);
            assert.match(stagingEntries[0], /^\.owner\./);
            const owner = JSON.parse(await readFile(join(source, stagingEntries[0]), "utf8"));
            assert.equal(owner.token, stagingEntries[0].slice(".owner.".length));
            assert.equal(owner.pid, process.pid);
            assert.equal(typeof owner.acquired_at, "string");
            await assert.rejects(readdir(gatePath), { code: "ENOENT" });
            publicationReached.resolve();
            await allowPublication.promise;
            await rename(source, target);
            assert.deepEqual(await readdir(target), stagingEntries);
            return;
          }
          await rename(source, target);
        }
      }
    }).then(
      (value) => ({ status: "fulfilled" as const, value }),
      (reason: unknown) => ({ status: "rejected" as const, reason })
    );

    const firstEvent = await Promise.race([
      publicationReached.promise.then(() => "publication" as const),
      operation.then(() => "operation" as const)
    ]);
    assert.equal(firstEvent, "publication");
    await assert.rejects(readdir(gatePath), { code: "ENOENT" });

    allowPublication.resolve();
    const outcome = await operation;
    if (outcome.status === "rejected") throw outcome.reason;
    assert.equal(outcome.value.project_id, PROJECT_ID);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    allowPublication.resolve();
    await Promise.allSettled([operation].filter((value) => value !== undefined));
    await fixture.cleanup();
  }
});

test("recovery gate publication failure cleans only its unique staging directory", async () => {
  const fixture = await createKernelFixture();
  const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
  const gatePath = join(fixture.project_root, IDENTITY_RECOVERY_GATE_FILENAME);
  let stagingPath: string | undefined;
  try {
    await writeFile(lockPath, "abandoned lock", "utf8");
    const staleTime = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(lockPath, staleTime, staleTime);

    await assert.rejects(initializeProjectIdentity({ project_root: fixture.project_root }, {
      random_uuid: () => PROJECT_ID,
      now: () => CREATED_AT,
      file_operations: {
        rename: async (source, target) => {
          if (target === gatePath) {
            stagingPath = source;
            assert.ok(source.startsWith(join(fixture.project_root, IDENTITY_RECOVERY_GATE_STAGING_PREFIX)));
            assert.equal((await readdir(source)).length, 1);
            await mkdir(gatePath);
            throw new Error("forced recovery gate publication failure");
          }
          await rename(source, target);
        }
      }
    }), /forced recovery gate publication failure/);

    assert.ok(stagingPath);
    await assert.rejects(readdir(stagingPath), { code: "ENOENT" });
    assert.deepEqual(await readdir(gatePath), []);
    assert.deepEqual(
      (await readdir(fixture.project_root)).filter((entry) => entry.startsWith(IDENTITY_RECOVERY_GATE_STAGING_PREFIX)),
      []
    );

    await rm(gatePath, { recursive: true, force: true });
    await rm(lockPath, { force: true });
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("a live fresh identity lock is never stolen by concurrent waiters", async () => {
  const fixture = await createKernelFixture();
  const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
  const owner = JSON.stringify({
    token: "external-live-owner",
    pid: process.pid,
    acquired_at: new Date().toISOString()
  });
  let waiters: Array<Promise<Awaited<ReturnType<typeof initializeProjectIdentity>>>> = [];
  try {
    await writeFile(lockPath, owner, { encoding: "utf8", flag: "wx" });
    let settled = 0;
    waiters = Array.from({ length: 8 }, (_, index) => initializeProjectIdentity({
      project_root: fixture.project_root
    }, {
      random_uuid: () => `87654321-4321-4321-8321-${(index + 1).toString(16).padStart(12, "0")}`,
      now: () => CREATED_AT
    }).finally(() => {
      settled += 1;
    }));

    await delay(50);
    assert.equal(settled, 0);
    assert.equal(await readFile(lockPath, "utf8"), owner);

    await rm(lockPath);
    const markers = await Promise.all(waiters);
    const persisted = await readProjectMarker(fixture.project_root);
    assert.ok(persisted);
    assert.ok(markers.every((marker) => marker.project_id === persisted.project_id));
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await rm(lockPath, { force: true });
    await Promise.allSettled(waiters);
    await fixture.cleanup();
  }
});

test("an abandoned stale recovery gate is recovered and cleaned up", async () => {
  const fixture = await initializedKernelFixture({ continuous_inheritance: false });
  const lockPath = join(fixture.project_root, IDENTITY_LOCK_FILENAME);
  const gatePath = join(fixture.project_root, IDENTITY_RECOVERY_GATE_FILENAME);
  try {
    await writeFile(lockPath, "abandoned lock", "utf8");
    await mkdir(gatePath);
    await writeFile(join(gatePath, ".owner.abandoned"), "abandoned gate", "utf8");
    const staleTime = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(lockPath, staleTime, staleTime);
    await utimes(gatePath, staleTime, staleTime);

    const marker = await setContinuousInheritance(fixture.project_root, true);

    assert.equal(marker.continuous_inheritance, true);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("disabling inheritance removes only the managed block", async () => {
  const prefix = "# Existing instructions\r\nKeep this byte-for-byte.";
  const suffix = "\r\n# Trailing instructions\r\n";
  const fixture = await initializedKernelFixture({
    continuous_inheritance: true,
    agents_content: `${prefix}${suffix}`
  });
  try {
    const enabledContent = await readFile(join(fixture.project_root, "AGENTS.md"), "utf8");
    assert.equal(enabledContent, `${prefix}${suffix}${INHERITANCE_BLOCK}`);

    const marker = await setContinuousInheritance(fixture.project_root, false);

    assert.equal(await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"), `${prefix}${suffix}`);
    assert.equal(marker.continuous_inheritance, false);
    assert.equal((await readProjectMarker(fixture.project_root))?.continuous_inheritance, false);
  } finally {
    await fixture.cleanup();
  }
});

test("enabling inheritance repairs one unambiguous managed block and preserves surrounding bytes", async () => {
  const prefix = "first\r\n";
  const suffix = "\r\nlast";
  const oldBlock = "<!-- codedna:inheritance:start -->\r\nold text\r\n<!-- codedna:inheritance:end -->";
  const fixture = await initializedKernelFixture({
    continuous_inheritance: false,
    agents_content: `${prefix}${suffix}`
  });
  try {
    await writeFile(join(fixture.project_root, "AGENTS.md"), `${prefix}${oldBlock}${suffix}`, "utf8");
    const marker = await setContinuousInheritance(fixture.project_root, true);

    assert.equal(
      await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"),
      `${prefix}${INHERITANCE_BLOCK}${suffix}`
    );
    assert.equal(marker.continuous_inheritance, true);
  } finally {
    await fixture.cleanup();
  }
});

for (const [label, content] of [
  ["malformed", `before<!-- codedna:inheritance:start -->after`],
  ["duplicate", `${INHERITANCE_BLOCK}\n${INHERITANCE_BLOCK}`]
] as const) {
  test(`${label} managed delimiters fail without changing AGENTS or marker`, async () => {
    const fixture = await initializedKernelFixture({
      continuous_inheritance: true,
      agents_content: "# Existing instructions\n"
    });
    const agentsPath = join(fixture.project_root, "AGENTS.md");
    try {
      await writeFile(agentsPath, content, "utf8");

      await assert.rejects(setContinuousInheritance(fixture.project_root, false), /managed inheritance delimiters/);
      assert.equal(await readFile(agentsPath, "utf8"), content);
      assert.equal((await readProjectMarker(fixture.project_root))?.continuous_inheritance, true);
    } finally {
      await fixture.cleanup();
    }
  });
}

test("changing inheritance requires an initialized project and leaves it byte-for-byte empty", async () => {
  const fixture = await createKernelFixture();
  try {
    const before = await readdir(fixture.project_root);
    await assert.rejects(setContinuousInheritance(fixture.project_root, true), /not initialized/);
    assert.deepEqual(await readdir(fixture.project_root), before);
    assert.deepEqual(before, []);
    await assertNoIdentityArtifacts(fixture.project_root);
  } finally {
    await fixture.cleanup();
  }
});

test("disabling inheritance without AGENTS updates only the existing marker", async () => {
  const fixture = await initializedKernelFixture({ continuous_inheritance: true, agents_content: null });
  try {
    await rm(join(fixture.project_root, "AGENTS.md"));
    const marker = await setContinuousInheritance(fixture.project_root, false);

    assert.equal(marker.continuous_inheritance, false);
    assert.deepEqual(await readdir(fixture.project_root), [".codedna"]);
  } finally {
    await fixture.cleanup();
  }
});

test("kernel data root honors override, LOCALAPPDATA, and home fallback", () => {
  const home = resolve("fixture-home");
  const local = resolve("fixture-local");
  const override = resolve("fixture-override");

  assert.equal(resolveKernelDataRoot({ CODEDNA_DATA_DIR: override, LOCALAPPDATA: local }, home), override);
  assert.equal(resolveKernelDataRoot({ LOCALAPPDATA: local }, home), join(local, "CodeDNA", "kernel"));
  assert.equal(resolveKernelDataRoot({}, home), join(home, "AppData", "Local", "CodeDNA", "kernel"));
});

test("kernel data root joins relative LOCALAPPDATA and home without pre-resolving", () => {
  const local = join("relative-local", "nested");
  const home = join("relative-home", "nested");

  assert.equal(resolveKernelDataRoot({ LOCALAPPDATA: local }, home), join(local, "CodeDNA", "kernel"));
  assert.equal(
    resolveKernelDataRoot({}, home),
    join(home, "AppData", "Local", "CodeDNA", "kernel")
  );
});

test("project storage root is deterministic under the resolved data root", () => {
  const dataRoot = resolve("fixture-data");
  assert.equal(
    projectStorageRoot(dataRoot, PROJECT_ID),
    join(dataRoot, "projects", PROJECT_ID)
  );
  assert.equal(projectStorageRoot(dataRoot, PROJECT_ID), projectStorageRoot(dataRoot, PROJECT_ID));
});

async function assertNoIdentityArtifacts(projectRoot: string): Promise<void> {
  const artifacts: string[] = [];

  async function visit(directory: string): Promise<void> {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (
        entry.name === IDENTITY_LOCK_FILENAME
        || entry.name === IDENTITY_RECOVERY_GATE_FILENAME
        || entry.name.startsWith(IDENTITY_RECOVERY_GATE_STAGING_PREFIX)
        || entry.name.endsWith(".tmp")
      ) {
        artifacts.push(path);
      }
      if (entry.isDirectory()) {
        await visit(path);
      }
    }
  }

  await visit(projectRoot);
  assert.deepEqual(artifacts, []);
}

function deferred<T>() {
  let resolvePromise!: (value: T | PromiseLike<T>) => void;
  let rejectPromise!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });
  return { promise, resolve: resolvePromise, reject: rejectPromise };
}
