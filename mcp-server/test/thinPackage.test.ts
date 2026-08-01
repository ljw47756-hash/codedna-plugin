import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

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
