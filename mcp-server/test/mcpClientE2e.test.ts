import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runCodeDnaMcpE2E } from "../scripts/e2e.js";

const expectedToolNames = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
] as const;

test("CodeDNA MCP server supports the four-tool genetic lifecycle over stdio", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-mcp-client-"));
  const projectRoot = join(workspace, "project");
  try {
    await mkdir(join(projectRoot, "src", "api"), { recursive: true });
    await writeFile(join(projectRoot, "src", "api", "auth.ts"), "export const auth = true;\n");
    const result = await runCodeDnaMcpE2E({
      scenario: "full_lifecycle",
      dataRoot: join(workspace, "data"),
      projectPath: projectRoot
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.tools_available, [...expectedToolNames]);
    assert.deepEqual(result.tools_called, [
      "codedna_observe_project",
      "codedna_propose_mutation",
      "codedna_decide_mutation",
      "codedna_express_genes"
    ]);
    assert.equal(result.expression?.status, "expressed");
    assert.equal(result.expression?.genes.length, 1);
    assert.equal(result.expression?.genes[0]?.semantic_key, "api.authentication.contract");
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
