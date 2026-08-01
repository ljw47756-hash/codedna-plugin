import assert from "node:assert/strict";
import {
  mkdir,
  readFile,
  readdir,
  stat,
  writeFile
} from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import test from "node:test";
import { LedgerStore } from "../src/kernel/ledger.js";
import { observeProject } from "../src/kernel/observer.js";
import { projectStorageRoot, readProjectMarker } from "../src/kernel/projectIdentity.js";
import { reduceKernelState } from "../src/kernel/reducers.js";
import type { EvidenceRef } from "../src/kernel/types.js";
import { createKernelFixture, type KernelFixture } from "./helpers/kernelFixture.js";

const PROJECT_ID = "88888888-8888-4888-8888-888888888888";

test("initial observation records phenotype but activates no genes", async () => {
  const fixture = await projectFixture({
    "package.json": JSON.stringify({
      packageManager: "npm@10",
      scripts: { test: "node --test" },
      dependencies: { typescript: "^5.8.3" }
    }),
    "src/index.ts": "export const value = 1;\n"
  });
  try {
    const result = await observe(fixture, { mode: "initialize" });
    assert.equal(result.status, "observed");
    assert.ok(result.observations.some((item) => item.fact_type === "package_manager"));
    assert.ok(result.mutation_candidates.some((item) => item.semantic_key === "test.command"));

    const state = await reducedState(fixture, result.project_id);
    assert.equal(state.genotype.genes.size, 0);
    assert.ok(state.phenotype.observations.size > 0);
    assert.ok(state.phenotype.candidates.size > 0);
  } finally {
    await fixture.cleanup();
  }
});

test("legacy project genome becomes inert candidates with a hash-only rollback manifest", async () => {
  const originalLegacyText = JSON.stringify({
    forbidden_zones: [".env"],
    explicit_project_rules: ["Keep the public API backward compatible"],
    recommended_codex_rules: ["Run full workflow"]
  });
  const fixture = await projectFixture({
    ".codedna/project-genome.json": originalLegacyText
  });
  try {
    const result = await observe(fixture, { mode: "initialize" });
    assert.ok(result.mutation_candidates.some((item) => (
      item.semantic_key === "legacy.forbidden_zone..env"
    )));
    assert.ok(result.mutation_candidates.some((item) => (
      item.semantic_key.startsWith("legacy.project_rule.")
    )));
    assert.equal(
      result.mutation_candidates.some((item) => /full workflow/i.test(item.statement)),
      false
    );

    const manifest = await readRollbackManifest(fixture, result.project_id);
    assert.equal(manifest.schema_version, "kernel.legacy-rollback.v1");
    assert.equal(Array.isArray(manifest.files), true);
    const first = (manifest.files as Array<Record<string, unknown>>)[0];
    assert.deepEqual(Object.keys(first).sort(), ["path", "schema", "sha256", "size_bytes"]);
    assert.match(String(first.sha256), /^[0-9a-f]{64}$/);
    assert.equal(JSON.stringify(manifest).includes("Keep the public API"), false);
    assert.equal(
      await readFile(join(fixture.project_root, ".codedna", "project-genome.json"), "utf8"),
      originalLegacyText
    );
    assert.equal((await reducedState(fixture, result.project_id)).genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("bounded scans report exact scanned counts and truncation", async () => {
  const files: Record<string, string> = {};
  for (let index = 0; index < 120; index += 1) {
    files[`src/generated-${String(index).padStart(3, "0")}.ts`] = `export const n = ${index};\n`;
  }
  const fixture = await projectFixture(files);
  try {
    const result = await observe(fixture, { mode: "milestone", max_files: 50, max_depth: 4 });
    assert.equal(result.scan.scanned_files, 50);
    assert.equal(result.scan.truncated, true);
    assert.ok(result.scan.skipped_files >= 70);
  } finally {
    await fixture.cleanup();
  }
});

test("credential-bearing host evidence is rejected before project or ledger writes", async () => {
  const fixture = await projectFixture({ "src/index.ts": "export {};\n" });
  const evidence: EvidenceRef = {
    evidence_id: "host-secret",
    kind: "host",
    summary: "token=ghp_1234567890abcdefghijklmnop",
    paths: ["src/index.ts"],
    sha256: null,
    git_anchor: null
  };
  try {
    await assert.rejects(
      () => observe(fixture, { mode: "initialize", host_evidence: [evidence] }),
      /SENSITIVE_PAYLOAD_REJECTED/
    );
    assert.equal(await readProjectMarker(fixture.project_root), null);
    await assert.rejects(() => stat(projectStorageRoot(fixture.data_root, PROJECT_ID)), /ENOENT/);
  } finally {
    await fixture.cleanup();
  }
});

test("source contents are never copied into phenotype storage", async () => {
  const sourceSecret = "ghp_1234567890abcdefghijklmnop";
  const fixture = await projectFixture({
    "package.json": JSON.stringify({ scripts: { test: "node --test" } }),
    "src/private.ts": `export const fixture = "${sourceSecret}";\n`
  });
  try {
    const result = await observe(fixture, { mode: "initialize" });
    const storageText = await allStorageText(fixture, result.project_id);
    assert.equal(storageText.includes(sourceSecret), false);
    assert.ok(result.observations.some((item) => item.fact_type === "source_inventory"));
  } finally {
    await fixture.cleanup();
  }
});

test("generated legacy workflow artifacts never become mutation candidates", async () => {
  const fixture = await projectFixture({
    ".codedna/project-genome.json": JSON.stringify({
      routing_scores: [{ score: 99, route: "browser" }],
      project_rules: ["Unconfirmed generated project rule"],
      requirement_strands: [{ text: "must route" }],
      analysis_strands: [{ text: "must analyze" }],
      task_packs: [{ text: "must execute" }],
      review_summaries: [{ text: "must review" }],
      generated_test_plans: [{ text: "must test" }],
      case_library: [{ text: "must recall" }],
      recommended_codex_rules: ["Run full workflow"]
    })
  });
  try {
    const result = await observe(fixture, { mode: "initialize" });
    assert.deepEqual(result.mutation_candidates, []);
  } finally {
    await fixture.cleanup();
  }
});

test("repeated observation keeps candidates inert and does not duplicate candidate identity", async () => {
  const fixture = await projectFixture({
    "package.json": JSON.stringify({ scripts: { test: "node --test" } })
  });
  try {
    const first = await observe(fixture, { mode: "initialize" });
    const second = await observe(fixture, { mode: "milestone" });
    assert.equal(first.mutation_candidates.length, 1);
    assert.deepEqual(second.mutation_candidates, []);
    const state = await reducedState(fixture, first.project_id);
    assert.equal(state.phenotype.candidates.size, 1);
    assert.equal(state.genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("bounded non-sensitive host evidence becomes phenotype only", async () => {
  const fixture = await projectFixture({ "src/index.ts": "export {};\n" });
  const evidence: EvidenceRef = {
    evidence_id: "host-ui-check",
    kind: "ui",
    summary: "Primary settings flow passed visible validation.",
    paths: ["src/settings.ts"],
    sha256: "c".repeat(64),
    git_anchor: null
  };
  try {
    const result = await observe(fixture, { mode: "milestone", host_evidence: [evidence] });
    assert.ok(result.observations.some((item) => (
      item.fact_type === "host_evidence" && item.summary === evidence.summary
    )));
    assert.equal((await reducedState(fixture, result.project_id)).genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("package manager inference uses recognized lockfile metadata", async () => {
  const fixture = await projectFixture({
    "package.json": JSON.stringify({ scripts: {} }),
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n"
  });
  try {
    const result = await observe(fixture, { mode: "initialize" });
    const packageManager = result.observations.find((item) => (
      item.fact_type === "package_manager"
    ));
    assert.match(packageManager?.summary ?? "", /pnpm/);
  } finally {
    await fixture.cleanup();
  }
});

interface ObserveOverrides {
  mode: "initialize" | "milestone" | "post_task";
  max_files?: number;
  max_depth?: number;
  host_evidence?: EvidenceRef[];
}

async function observe(fixture: KernelFixture, overrides: ObserveOverrides) {
  return observeProject({
    project_root: fixture.project_root,
    continuous_inheritance: false,
    legacy_roots: [],
    git_anchor: null,
    ...overrides
  }, {
    data_root: fixture.data_root,
    identity: {
      random_uuid: () => PROJECT_ID,
      now: () => "2026-07-16T00:00:00.000Z"
    },
    now: () => "2026-07-16T00:00:00.000Z"
  });
}

async function projectFixture(files: Record<string, string>): Promise<KernelFixture> {
  const fixture = await createKernelFixture();
  try {
    for (const [path, content] of Object.entries(files)) {
      const target = join(fixture.project_root, ...path.split("/"));
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content, "utf8");
    }
    return fixture;
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }
}

async function reducedState(fixture: KernelFixture, projectId: string) {
  const ledger = new LedgerStore({
    project_storage_root: projectStorageRoot(fixture.data_root, projectId),
    project_id: projectId
  });
  const events = await ledger.readCommittedEvents();
  return reduceKernelState(events, async (hash) => (await ledger.readPayload(hash)).value);
}

async function readRollbackManifest(
  fixture: KernelFixture,
  projectId: string
): Promise<Record<string, unknown>> {
  const directory = join(projectStorageRoot(fixture.data_root, projectId), "backups");
  const names = (await readdir(directory)).filter((name) => name.startsWith("legacy-rollback-"));
  assert.equal(names.length, 1);
  return JSON.parse(await readFile(join(directory, names[0]), "utf8")) as Record<string, unknown>;
}

async function allStorageText(fixture: KernelFixture, projectId: string): Promise<string> {
  const root = projectStorageRoot(fixture.data_root, projectId);
  const files = await recursiveFiles(root);
  return (await Promise.all(files.map((path) => readFile(path, "utf8")))).join("\n");
}

async function recursiveFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) files.push(...await recursiveFiles(path));
    else files.push(path);
  }
  return files.sort((left, right) => (
    relative(root, left).localeCompare(relative(root, right))
    || basename(left).localeCompare(basename(right))
  ));
}
