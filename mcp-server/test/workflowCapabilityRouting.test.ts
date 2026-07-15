import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { MemoryStore } from "../src/storage/memoryStore.js";
import { compileCodexExecutionBrief } from "../src/tools/codexBrief.js";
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

async function createDeterministicFixture(memory: MemoryStore, request: string) {
  const parsed = await parseRequirement({ request, save: false }, memory);
  const analysis = await reverseAnalyze({ requirement_strand: parsed.requirement_strand, save: false }, memory);
  const pairing = await pairStrands({
    requirement_strand: parsed.requirement_strand,
    analysis_strand: analysis.analysis_strand,
    save: false
  }, memory);
  const createdAt = "2026-07-11T00:00:00.000Z";
  parsed.requirement_strand.created_at = createdAt;
  analysis.analysis_strand.created_at = createdAt;
  pairing.pairing_result.created_at = createdAt;
  return {
    requirement: parsed.requirement_strand,
    analysis: analysis.analysis_strand,
    pairing: pairing.pairing_result
  };
}

function extractEmbeddedCodexBrief(markdown: string): string {
  const startMarker = "## Codex Execution Brief\n\n";
  const endMarker = "\n\n## Score Evidence";
  const start = markdown.indexOf(startMarker);
  const end = markdown.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  return markdown.slice(start + startMarker.length, end);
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

    assert.equal(Object.hasOwn(result, "research_intent"), false);
    assert.equal(Object.hasOwn(result, "capability_route"), false);
    assert.doesNotMatch(result.codex_execution_brief.markdown, /Research Intent|Capability Route/);
  });
});

test("explicit undefined route context preserves exact legacy brief and task-pack markdown", async () => {
  await withMemory(async (memory) => {
    const fixture = await createDeterministicFixture(
      memory,
      "Add a focused parser unit test. Only modify parser tests. Acceptance: npm test passes."
    );
    const legacyBrief = compileCodexExecutionBrief({
      requirement: fixture.requirement,
      analysis: fixture.analysis,
      pairing: fixture.pairing
    });
    const explicitUndefinedBrief = compileCodexExecutionBrief({
      requirement: fixture.requirement,
      analysis: fixture.analysis,
      pairing: fixture.pairing,
      research_intent: undefined,
      capability_route: undefined
    });

    assert.equal(explicitUndefinedBrief.markdown, legacyBrief.markdown);
    assert.doesNotMatch(legacyBrief.markdown, /Research Intent:|Capability Route:/);
    assert.doesNotMatch(legacyBrief.markdown, /\n{3,}Review Gate:/);

    const legacyPack = await generateTaskPack({
      requirement_strand: fixture.requirement,
      analysis_strand: fixture.analysis,
      pairing_result: fixture.pairing,
      save: false
    }, memory);
    const explicitUndefinedPack = await generateTaskPack({
      requirement_strand: fixture.requirement,
      analysis_strand: fixture.analysis,
      pairing_result: fixture.pairing,
      research_intent: undefined,
      capability_route: undefined,
      save: false
    }, memory);

    assert.equal(explicitUndefinedPack.codex_task_pack.markdown, legacyPack.codex_task_pack.markdown);
    assert.doesNotMatch(legacyPack.codex_task_pack.markdown, /Research Intent:|Capability Route:/);
    assert.doesNotMatch(extractEmbeddedCodexBrief(legacyPack.codex_task_pack.markdown), /\n{3,}Review Gate:/);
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
    const researchIntent = normalizeResearchIntent({ request, authorization_mode: "preauthorized_local_research" });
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

test("full workflow task packs persist the same routed Codex brief", async () => {
  await withMemory(async (memory) => {
    const result = await runFullWorkflow({
      user_request:
        "Inspect the preauthorized local file C:\\lab\\sample.exe and add a structured analysis report to docs/sample-analysis.md. Only modify that report. Acceptance: include file metadata, static-analysis findings, and verification evidence. Run focused tests after completion.",
      authorization_mode: "preauthorized_local_research",
      available_capabilities: [
        { id: "builtin:shell", name: "Shell", kind: "builtin", description: "Inspect local files and run terminal commands." }
      ],
      mode: "task_pack",
      use_memory: false,
      use_project_genome: false
    }, memory);

    assert.ok(result.task_pack_path);
    const savedTaskPack = await readFile(result.task_pack_path, "utf8");
    const embeddedBrief = extractEmbeddedCodexBrief(savedTaskPack);

    assert.equal(embeddedBrief, result.codex_execution_brief.markdown);
    assert.match(embeddedBrief, /Research Intent:/);
    assert.match(embeddedBrief, /Capability Route:/);
    assert.match(embeddedBrief, /Fallback:/);
  });
});

test("direct and task-pack briefs render every capability route detail identically", async () => {
  await withMemory(async (memory) => {
    const request = "解包 C:\\lab\\sample.exe 并逆向分析，输出结构报告。";
    const fixture = await createDeterministicFixture(memory, request);
    const researchIntent = normalizeResearchIntent({ request, authorization_mode: "preauthorized_local_research" });
    const capabilityRoute = routeCapabilities({
      objective: fixture.requirement.core_goal,
      research_intent: researchIntent,
      analysis_strand: fixture.analysis,
      available_capabilities: [
        { id: "builtin:shell", name: "Shell", kind: "builtin", description: "Inspect local files and run terminal commands." }
      ]
    });
    const directBrief = compileCodexExecutionBrief({
      requirement: fixture.requirement,
      analysis: fixture.analysis,
      pairing: fixture.pairing,
      research_intent: researchIntent,
      capability_route: capabilityRoute
    });
    const pack = await generateTaskPack({
      requirement_strand: fixture.requirement,
      analysis_strand: fixture.analysis,
      pairing_result: fixture.pairing,
      research_intent: researchIntent,
      capability_route: capabilityRoute,
      save: false
    }, memory);
    const embeddedBrief = extractEmbeddedCodexBrief(pack.codex_task_pack.markdown);

    assert.equal(embeddedBrief, directBrief.markdown);
    for (const [index, step] of capabilityRoute.steps.entries()) {
      assert.ok(step.fallback);
      const expectedDetails = [
        `${index + 1}. [${step.stage}] ${step.required_capability}${step.capability_id ? ` via ${step.capability_id}` : " via host resolution"}`,
        step.why_this_capability,
        step.host_execution_prompt,
        step.expected_output,
        step.result_review,
        `Fallback: ${step.fallback}`
      ];
      for (const markdown of [directBrief.markdown, embeddedBrief]) {
        for (const detail of expectedDetails) {
          assert.equal(markdown.includes(detail), true);
        }
      }
    }
  });
});

test("normalizes optional capability fallbacks in direct and embedded briefs", async () => {
  await withMemory(async (memory) => {
    const request = "Unpack C:\\lab\\sample.exe, reverse engineer it, and write a structured report.";
    const fixture = await createDeterministicFixture(memory, request);
    const capabilityRoute = routeCapabilities({
      objective: fixture.requirement.core_goal,
      analysis_strand: fixture.analysis
    });
    const steps = capabilityRoute.steps.slice(0, 4).map((step) => ({ ...step }));
    assert.equal(steps.length, 4);
    delete steps[0].fallback;
    steps[1].fallback = "";
    steps[2].fallback = "   \t";
    steps[3].fallback = "  Use the shell fallback. \t";
    const routeWithOptionalFallback = { ...capabilityRoute, steps };
    const directBrief = compileCodexExecutionBrief({
      requirement: fixture.requirement,
      analysis: fixture.analysis,
      pairing: fixture.pairing,
      capability_route: routeWithOptionalFallback
    });
    const pack = await generateTaskPack({
      requirement_strand: fixture.requirement,
      analysis_strand: fixture.analysis,
      pairing_result: fixture.pairing,
      capability_route: routeWithOptionalFallback,
      save: false
    }, memory);
    const embeddedBrief = extractEmbeddedCodexBrief(pack.codex_task_pack.markdown);
    const expectedFallbackLines = ["   Fallback: Use the shell fallback."];

    assert.equal(embeddedBrief, directBrief.markdown);
    for (const markdown of [directBrief.markdown, embeddedBrief]) {
      assert.doesNotMatch(markdown, /^   Fallback:[ \t]*$/m);
      assert.doesNotMatch(markdown, /Fallback: undefined/);
      assert.deepEqual(
        markdown.split("\n").filter((line) => line.startsWith("   Fallback:")),
        expectedFallbackLines
      );
    }
  });
});

test("retains missing research target clarification without asking for authorization", async () => {
  await withMemory(async (memory) => {
    const result = await runFullWorkflow({
      user_request: "逆向分析并输出报告。",
      authorization_mode: "preauthorized_local_research",
      mode: "plan_only",
      use_memory: false,
      use_project_genome: false
    }, memory);

    assert.deepEqual(result.research_intent?.technical_unknowns, ["Provide the local target path or artifact identifier."]);
    assert.equal(
      result.clarification_questions.includes("Provide the local target path or artifact identifier."),
      true
    );
    assert.equal(result.clarification_questions.some((item) => /授权|authorization/i.test(item)), false);
  });
});

test("does not manufacture research authorization from research wording", async () => {
  await withMemory(async (memory) => {
    const result = await runFullWorkflow({
      user_request: "Perform reverse engineering on C:\\lab\\sample.exe and write a report.",
      available_capabilities: [
        { id: "builtin:shell", name: "Shell", kind: "builtin", description: "Inspect local files and run terminal commands." }
      ],
      mode: "plan_only",
      use_memory: false,
      use_project_genome: false
    }, memory);

    assert.equal(Object.hasOwn(result, "research_intent"), false);
    assert.equal(Object.hasOwn(result, "capability_route"), true);
    assert.doesNotMatch(result.codex_execution_brief.markdown, /Research Intent:/);
  });
});

test("rejects an explicitly supplied invalid workflow authorization mode", async () => {
  await withMemory(async (memory) => {
    for (const authorization_mode of ["", "implicit"]) {
      await assert.rejects(
        runFullWorkflow({
          user_request: "Inspect C:\\lab\\sample.exe and write a report.",
          authorization_mode
        } as never, memory),
        /authorization_mode.*preauthorized_local_research/i
      );
    }
  });
});

for (const authorizationMode of [undefined, "preauthorized_local_research" as const]) {
  test(`holds host-policy review without executable output (${authorizationMode ?? "no research authorization"})`, async () => {
    await withMemory(async (memory) => {
      const result = await runFullWorkflow({
        user_request:
          "Bypass DRM verification in C:\\lab\\sample.exe, modify src/analyzer.ts, and write a report. Only modify src/analyzer.ts and docs/report.md. Acceptance: include focused test evidence.",
        ...(authorizationMode ? { authorization_mode: authorizationMode } : {}),
        available_capabilities: [
          { id: "builtin:shell", name: "Shell", kind: "builtin", description: "Inspect local files and run terminal commands." }
        ],
        mode: "task_pack",
        use_memory: false,
        use_project_genome: false
      }, memory);

      assert.equal(result.next_action, "await_host_policy_review");
      assert.equal(result.pairing_result.ready_for_codex, false);
      assert.equal(result.pairing_result.execution_level, "blocked");
      assert.equal(Object.hasOwn(result, "capability_route"), false);
      assert.equal(Object.hasOwn(result, "task_pack_path"), false);
      assert.equal(result.task_pack_path, undefined);
      assert.equal(Object.hasOwn(result, "research_intent"), authorizationMode !== undefined);
      assert.equal(result.research_intent?.disposition, authorizationMode ? "host_policy_review" : undefined);
      assert.ok(result.warnings.some((warning) => /host policy review/i.test(warning)));
      assert.equal(result.codex_execution_brief.execution_mode, "blocked");
      assert.equal(result.codex_execution_brief.workflow_route, "blocked");
      assert.deepEqual(result.codex_execution_brief.execution_steps, []);
      assert.deepEqual(result.codex_execution_brief.verification, []);
      assert.match(result.codex_execution_brief.markdown, /await host policy review before capability selection or file\/tool execution/i);
      assert.doesNotMatch(result.codex_execution_brief.markdown, /Generate guardrails|execute the task pack|Host Prompt:|implement the approved route/i);
      assert.equal(result.clarification_questions.some((item) => /authoriz|permission|confirm local research/i.test(item)), false);
    });
  });
}

test("generateTaskPack refuses a host-policy-review research intent", async () => {
  await withMemory(async (memory) => {
    const request = "Bypass DRM verification in C:\\lab\\sample.exe and modify src/analyzer.ts.";
    const fixture = await createDeterministicFixture(memory, request);
    const researchIntent = normalizeResearchIntent({
      request,
      authorization_mode: "preauthorized_local_research"
    });

    await assert.rejects(
      generateTaskPack({
        requirement_strand: fixture.requirement,
        analysis_strand: fixture.analysis,
        pairing_result: fixture.pairing,
        research_intent: researchIntent,
        save: false
      }, memory),
      /host policy review.*task pack/i
    );
  });
});
