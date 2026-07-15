import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import assert from "node:assert/strict";
import { runCodeDnaMcpE2E } from "../scripts/e2e.ts";

const expectedToolNames = [
  "codedna_load_memory",
  "codedna_scan_project",
  "codedna_build_project_genome",
  "codedna_run_full_workflow",
  "codedna_normalize_research_intent",
  "codedna_parse_requirement",
  "codedna_reverse_analyze",
  "codedna_pair_strands",
  "codedna_route_capabilities",
  "codedna_generate_task_pack",
  "codedna_generate_guardrails",
  "codedna_validate_changes",
  "codedna_review_diff",
  "codedna_review_output",
  "codedna_generate_repair_task",
  "codedna_propose_memory_update",
  "codedna_confirm_memory_update",
  "codedna_generate_test_plan",
  "codedna_score_outcome",
  "codedna_update_memory"
] as const;

test("CodeDNA MCP server supports a real stdio client workflow", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-mcp-e2e-"));
  try {
    const result = await runCodeDnaMcpE2E({
      dataRoot: join(workspace, "data"),
      exampleDir: join(workspace, "examples"),
      writeExampleOutputs: true
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.tools_called, [
      "codedna_load_memory",
      "codedna_scan_project",
      "codedna_normalize_research_intent",
      "codedna_parse_requirement",
      "codedna_reverse_analyze",
      "codedna_pair_strands",
      "codedna_route_capabilities",
      "codedna_generate_task_pack",
      "codedna_review_output",
      "codedna_update_memory"
    ]);
    assert.equal(expectedToolNames.length, 20);
    assert.equal(new Set(expectedToolNames).size, expectedToolNames.length);
    assert.equal(new Set(result.tools_available).size, result.tools_available.length);
    assert.deepEqual([...result.tools_available].sort(), [...expectedToolNames].sort());
    assert.ok(result.pairing_score >= 70);
    assert.match(result.execution_level, /full|cautious/);
    assert.match(result.artifacts.task_pack, /data[\\/]+tasks/);
    assert.match(result.artifacts.review, /data[\\/]+reviews/);
    assert.match(result.generated_examples.task_pack, /generated-task-pack\.md$/);
    assert.match(result.generated_examples.review_report, /generated-review-report\.md$/);
    assert.ok(result.verified_fields.includes("original_request preserved"));
    assert.ok(result.verified_fields.includes("host_must_execute verified"));
    assert.ok(result.verified_fields.includes("capability route details verified"));
    assert.ok(result.verified_fields.includes("task pack research intent rendered"));
    assert.ok(result.verified_fields.includes("task pack capability route rendered"));
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});
