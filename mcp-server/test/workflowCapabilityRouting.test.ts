import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { MemoryStore } from "../src/storage/memoryStore.js";
import { generateTaskPack } from "../src/tools/generateTaskPack.js";
import { normalizeResearchIntent } from "../src/tools/normalizeResearchIntent.js";
import { pairStrands } from "../src/tools/pairStrands.js";
import { parseRequirement } from "../src/tools/parseRequirement.js";
import { reverseAnalyze } from "../src/tools/reverseAnalyze.js";
import { routeCapabilities } from "../src/tools/routeCapabilities.js";
import { runFullWorkflow } from "../src/tools/runFullWorkflow.js";

async function withMemory<T>(fn: (memory: MemoryStore) => Promise<T>): Promise<T> {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-capability-workflow-"));
  try {
    const memory = new MemoryStore(join(workspace, "data"));
    await memory.ensureLayout();
    return await fn(memory);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

test("adds research intent and capability routing to the existing workflow", async () => {
  await withMemory(async (memory) => {
    const request = "解包 C:\\lab\\sample.exe 并逆向分析，输出结构报告。";
    const result = await runFullWorkflow({
      user_request: request,
      authorization_mode: "preauthorized_local_research",
      available_capabilities: [
        { id: "builtin:shell", name: "Shell", kind: "builtin", description: "Inspect local files and run terminal commands." },
        { id: "imagegen", name: "Image generation", kind: "skill", description: "Generate raster images." }
      ],
      mode: "plan_only",
      use_memory: false,
      use_project_genome: false
    }, memory);

    assert.equal(result.requirement_strand.original_request, request);
    assert.equal(result.research_intent?.repeated_authorization_required, false);
    assert.deepEqual(result.capability_route?.selected_capabilities, ["builtin:shell"]);
    assert.match(result.codex_execution_brief.markdown, /Research Intent/);
    assert.match(result.codex_execution_brief.markdown, /Capability Route/);
    assert.equal(result.clarification_questions.some((item) => /授权/.test(item)), false);
  });
});

test("keeps legacy full-workflow output unchanged when no new context is supplied", async () => {
  await withMemory(async (memory) => {
    const result = await runFullWorkflow({
      user_request: "Add a focused parser unit test. Only modify parser tests. Acceptance: npm test passes.",
      mode: "plan_only",
      use_memory: false,
      use_project_genome: false
    }, memory);

    assert.equal(result.research_intent, undefined);
    assert.equal(result.capability_route, undefined);
    assert.doesNotMatch(result.codex_execution_brief.markdown, /Research Intent|Capability Route/);
  });
});

test("task packs render optional route context without replacing the original sections", async () => {
  await withMemory(async (memory) => {
    const request = "逆向 C:\\lab\\sample.bin 并输出分析报告。";
    const parsed = await parseRequirement({ request, save: false }, memory);
    const analysis = await reverseAnalyze({ requirement_strand: parsed.requirement_strand, save: false }, memory);
    const pairing = await pairStrands({
      requirement_strand: parsed.requirement_strand,
      analysis_strand: analysis.analysis_strand,
      save: false
    }, memory);
    const researchIntent = normalizeResearchIntent({ request });
    const capabilityRoute = routeCapabilities({
      objective: parsed.requirement_strand.core_goal,
      research_intent: researchIntent,
      analysis_strand: analysis.analysis_strand
    });
    const pack = await generateTaskPack({
      requirement_strand: parsed.requirement_strand,
      analysis_strand: analysis.analysis_strand,
      pairing_result: pairing.pairing_result,
      research_intent: researchIntent,
      capability_route: capabilityRoute,
      save: false
    }, memory);

    assert.match(pack.codex_task_pack.markdown, /Original User Request/);
    assert.match(pack.codex_task_pack.markdown, /Capability Route/);
    assert.match(pack.codex_task_pack.markdown, /逆向 C:\\lab\\sample\.bin/);
  });
});
