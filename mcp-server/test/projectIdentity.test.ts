import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";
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

test("changing inheritance requires an initialized project and performs no writes otherwise", async () => {
  const fixture = await createKernelFixture();
  try {
    await assert.rejects(setContinuousInheritance(fixture.project_root, true), /not initialized/);
    assert.deepEqual(await readdir(fixture.project_root), []);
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

test("project storage root is deterministic under the resolved data root", () => {
  const dataRoot = resolve("fixture-data");
  assert.equal(
    projectStorageRoot(dataRoot, PROJECT_ID),
    join(dataRoot, "projects", PROJECT_ID)
  );
  assert.equal(projectStorageRoot(dataRoot, PROJECT_ID), projectStorageRoot(dataRoot, PROJECT_ID));
});
