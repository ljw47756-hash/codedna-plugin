import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  access, copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, unlink, writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  LEGACY_PUBLIC_TOOL_NAMES,
  observeFilesystemWrites
} from "../scripts/releaseCheck.js";
import { syncPluginMirror } from "../../scripts/sync-plugin-mirror.mjs";
import { verifyPluginMirror } from "../../scripts/verify-plugin-mirror.mjs";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const mirrorRoot = join(packageRoot, "plugins", "codedna-plugin");
const EXPECTED_TOOLS = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
];
const RETIRED_TOOLS = [
  "codedna_normalize_research_intent",
  "codedna_parse_requirement",
  "codedna_reverse_analyze",
  "codedna_pair_strands",
  "codedna_scan_project",
  "codedna_generate_task_pack",
  "codedna_review_output",
  "codedna_update_memory",
  "codedna_load_memory",
  "codedna_run_full_workflow",
  "codedna_route_capabilities",
  "codedna_build_project_genome",
  "codedna_review_diff",
  "codedna_generate_guardrails",
  "codedna_validate_changes",
  "codedna_generate_repair_task",
  "codedna_propose_memory_update",
  "codedna_confirm_memory_update",
  "codedna_generate_test_plan",
  "codedna_score_outcome"
];
const EXPECTED_MIRROR_FILES = [
  ".codex-plugin/plugin.json",
  ".mcp.json",
  ".mirror-sha256.json",
  "CHANGELOG.md",
  "LICENSE",
  "README.md",
  "RELEASE_CHECKLIST.md",
  "assets/icon.png",
  "docs/INSTALL_WINDOWS.md",
  "docs/TROUBLESHOOTING.md",
  "docs/WORKFLOW_EXAMPLES.md",
  "mcp-server/dist/server.js",
  "mcp-server/package.json",
  "skills/codedna-project-genetics/SKILL.md"
];

test("legacy workflow directories and public artifacts are absent", async () => {
  for (const path of [
    "case-library",
    "examples",
    "hooks",
    "mcp-server/src/benchmark",
    "mcp-server/src/caseLibrary",
    "mcp-server/src/language",
    "mcp-server/src/storage",
    "mcp-server/src/types",
    "mcp-server/test-inputs",
    "mcp-server/scripts/benchmarkEvolve.ts",
    "mcp-server/scripts/realProjectWorkflow.ts",
    "scripts/generate-case-library.mjs",
    "scripts/install-codedna-mcp.ps1",
    "assets/docs/codedna-app-visibility.svg",
    "assets/docs/codedna-install.svg",
    "assets/docs/codedna-workflow.svg"
  ]) {
    await assert.rejects(() => access(join(packageRoot, path)), path);
  }
});

test("package exposes only the genetic-kernel commands", async () => {
  const packageJson = JSON.parse(
    await readFile(join(packageRoot, "mcp-server", "package.json"), "utf8")
  ) as { scripts?: Record<string, string> };

  assert.deepEqual(packageJson.scripts, {
    build: "tsc -p tsconfig.json --noEmit && node scripts/buildBundle.mjs",
    pretest: "npm run build",
    test: "node --import tsx --test test/**/*.test.ts",
    smoke: "tsx scripts/e2e.ts",
    "test:host-blackbox": "tsx scripts/blackBoxCodex.ts",
    "benchmark:kernel": "tsx scripts/benchmarkKernel.ts",
    "release:check": "tsx scripts/releaseCheck.ts",
    start: "node dist/server.js",
    dev: "tsx src/server.ts"
  });
});

test("build output contains only the runnable bundle", async () => {
  assert.deepEqual(await listRelativeFiles(join(packageRoot, "mcp-server", "dist")), ["server.js"]);
});

test("tool source contains only the four adapters and literal catalog", async () => {
  assert.deepEqual(await listRelativeFiles(join(packageRoot, "mcp-server", "src", "tools")), [
    "decideMutation.ts",
    "expressGenes.ts",
    "observeProject.ts",
    "proposeMutation.ts",
    "toolCatalog.ts"
  ]);
});

test("test inventory contains only the genetic kernel suite", async () => {
  assert.deepEqual(await listRelativeFiles(join(packageRoot, "mcp-server", "test")), [
    "geneExpression.test.ts",
    "genomeReducers.test.ts",
    "helpers/kernelFixture.ts",
    "kernelContracts.test.ts",
    "ledgerDurability.test.ts",
    "ledgerRecovery.test.ts",
    "mcpKernelE2e.test.ts",
    "mutationLifecycle.test.ts",
    "nativeZeroInterference.test.ts",
    "observationMigration.test.ts",
    "pluginSurface.test.ts",
    "projectIdentity.test.ts",
    "thinPackage.test.ts"
  ]);
});

test("marketplace mirror is minimal and hash-verified", async () => {
  assert.deepEqual(await listRelativeFiles(mirrorRoot), EXPECTED_MIRROR_FILES);
  assert.equal(await verifyMirrorManifest(mirrorRoot), true);
});

test("marketplace mirror bundle exposes exactly four genetic tools", async () => {
  assert.deepEqual(await mcpToolNamesFromBundle(mirrorRoot), EXPECTED_TOOLS);
});

test("release check covers the complete retired tool inventory", () => {
  assert.deepEqual([...LEGACY_PUBLIC_TOOL_NAMES], RETIRED_TOOLS);
});

test("startup write observer detects a create-delete cycle", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-startup-writes-"));
  try {
    const writes = await observeFilesystemWrites(workspace, async () => {
      const transient = join(workspace, "transient.lock");
      await writeFile(transient, "temporary\n", "utf8");
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 25));
      await rm(transient);
    });
    assert.ok(writes > 0);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("mirror verifier rejects changed, extra, and missing files", async (context) => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-mirror-verifier-"));
  const fixtureRoot = join(workspace, "package");
  const fixtureMirror = join(fixtureRoot, "plugins", "codedna-plugin");
  try {
    for (const path of EXPECTED_MIRROR_FILES) {
      const sourceRoot = path === ".mirror-sha256.json" ? mirrorRoot : packageRoot;
      const source = join(sourceRoot, ...path.split("/"));
      const destination = join(fixtureMirror, ...path.split("/"));
      await mkdir(dirname(destination), { recursive: true });
      await copyFile(source, destination);
      if (path !== ".mirror-sha256.json") {
        const authoritative = join(fixtureRoot, ...path.split("/"));
        await mkdir(dirname(authoritative), { recursive: true });
        await copyFile(source, authoritative);
      }
    }
    await verifyPluginMirror(fixtureRoot, fixtureMirror);

    await context.test("changed content", async () => {
      const target = join(fixtureMirror, "README.md");
      await writeFile(target, `${await readFile(target, "utf8")}tampered\n`, "utf8");
      await assert.rejects(() => verifyPluginMirror(fixtureRoot, fixtureMirror), /manifest mismatch/i);
      await copyFile(join(fixtureRoot, "README.md"), target);
    });

    await context.test("extra file", async () => {
      const extra = join(fixtureMirror, "unexpected.txt");
      await writeFile(extra, "unexpected\n", "utf8");
      await assert.rejects(() => verifyPluginMirror(fixtureRoot, fixtureMirror), /missing, unexpected/i);
      await rm(extra);
    });

    await context.test("missing file", async () => {
      await rm(join(fixtureMirror, "README.md"));
      await assert.rejects(() => verifyPluginMirror(fixtureRoot, fixtureMirror), /missing, unexpected/i);
      await copyFile(join(fixtureRoot, "README.md"), join(fixtureMirror, "README.md"));
    });

    await context.test("junction mirror root", async () => {
      const backing = join(workspace, "mirror-backing");
      await rename(fixtureMirror, backing);
      await symlink(backing, fixtureMirror, "junction");
      try {
        await assert.rejects(
          () => verifyPluginMirror(fixtureRoot, fixtureMirror),
          /Mirror root must be an ordinary directory/i
        );
      } finally {
        await unlink(fixtureMirror);
        await rename(backing, fixtureMirror);
      }
    });

    await context.test("junction source ancestor", async () => {
      const sourceDocs = join(fixtureRoot, "docs");
      const backing = join(workspace, "source-docs-backing");
      await rename(sourceDocs, backing);
      await symlink(backing, sourceDocs, "junction");
      try {
        await assert.rejects(
          () => verifyPluginMirror(fixtureRoot, fixtureMirror),
          /source path contains a link/i
        );
      } finally {
        await unlink(sourceDocs);
        await rename(backing, sourceDocs);
      }
    });
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("mirror sync refuses a junction deletion target", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-sync-target-"));
  const fixtureRoot = join(workspace, "package");
  const external = join(workspace, "external");
  const target = join(fixtureRoot, "plugins", "codedna-plugin");
  try {
    await mkdir(join(fixtureRoot, "plugins"), { recursive: true });
    await mkdir(external);
    await writeFile(join(external, "sentinel.txt"), "keep\n", "utf8");
    await symlink(external, target, "junction");
    await assert.rejects(() => syncPluginMirror(fixtureRoot), /ordinary directory/i);
    assert.equal(await readFile(join(external, "sentinel.txt"), "utf8"), "keep\n");
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

async function listRelativeFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.push(relative(root, path).replaceAll("\\", "/"));
    }
  };
  await visit(root);
  return files.sort();
}

async function verifyMirrorManifest(root: string): Promise<boolean> {
  type Entry = { path: string; bytes: number; sha256: string };
  const manifest = JSON.parse(
    await readFile(join(root, ".mirror-sha256.json"), "utf8")
  ) as { schema?: string; files?: Entry[] };
  if (manifest.schema !== "mirror.v1" || !Array.isArray(manifest.files)) return false;
  const listed = manifest.files.map((entry) => entry.path);
  if ([...listed].sort().join("\n") !== listed.join("\n")) return false;
  const actual = (await listRelativeFiles(root)).filter((path) => path !== ".mirror-sha256.json");
  if (actual.join("\n") !== listed.join("\n")) return false;
  for (const entry of manifest.files) {
    const bytes = await readFile(join(root, ...entry.path.split("/")));
    if (entry.bytes !== bytes.byteLength) return false;
    if (entry.sha256 !== createHash("sha256").update(bytes).digest("hex")) return false;
  }
  return true;
}

async function mcpToolNamesFromBundle(root: string): Promise<string[]> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, "mcp-server", "dist", "server.js")],
    cwd: root,
    env: { ...stringEnvironment(), CODEDNA_DATA_DIR: join(tmpdir(), "codedna-mirror-list-only") },
    stderr: "pipe"
  });
  const client = new Client({ name: "codedna-mirror-test", version: "0.2.0" }, { capabilities: {} });
  try {
    await client.connect(transport);
    return (await client.listTools()).tools.map((tool) => tool.name);
  } finally {
    await client.close().catch(() => undefined);
  }
}

function stringEnvironment(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  ));
}
