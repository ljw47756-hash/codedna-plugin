import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runCodeDnaMcpE2E } from "../scripts/e2e.js";

const EXPECTED_TOOLS = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
] as const;

test("MCP exposes exactly four genetic tools", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-kernel-list-"));
  try {
    const result = await runCodeDnaMcpE2E({
      scenario: "list_only",
      dataRoot: join(workspace, "data")
    });
    assert.deepEqual(result.tools_available, [...EXPECTED_TOOLS]);
    assert.equal(result.tools_available.includes("codedna_run_full_workflow"), false);
    assert.deepEqual(result.tools_called, []);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("MCP completes observe, propose, decide, and express", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-kernel-lifecycle-"));
  const projectRoot = join(workspace, "project");
  try {
    await mkdir(join(projectRoot, "src", "api"), { recursive: true });
    await writeFile(join(projectRoot, "src", "api", "auth.ts"), "export const auth = true;\n");
    const result = await runCodeDnaMcpE2E({
      scenario: "full_lifecycle",
      dataRoot: join(workspace, "data"),
      projectPath: projectRoot
    });
    assert.deepEqual(result.tools_called, [
      "codedna_observe_project",
      "codedna_propose_mutation",
      "codedna_decide_mutation",
      "codedna_express_genes"
    ]);
    assert.equal(result.expression?.status, "expressed");
    assert.equal(result.expression?.genes[0]?.semantic_key, "api.authentication.contract");
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
