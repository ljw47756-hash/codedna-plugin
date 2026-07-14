import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const skillUrl = new URL("../../skills/codedna-orchestrator/SKILL.md", import.meta.url);

type GuidanceCheck = readonly [field: string, pattern: RegExp];

async function readSkill(): Promise<string> {
  return readFile(skillUrl, "utf8");
}

function assertGuidance(skill: string, checks: readonly GuidanceCheck[]): void {
  const missing = checks
    .filter(([, pattern]) => !pattern.test(skill))
    .map(([field]) => field);
  assert.deepEqual(missing, [], `Missing orchestrator guidance: ${missing.join(", ")}`);
}

test("orchestrator frontmatter has only the approved narrow CodeDNA triggers", async () => {
  const skill = await readSkill();
  const frontmatter = skill.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";

  assertGuidance(frontmatter, [
    ["affirmative CodeDNA selection or request", /description:.*(?:affirmative|explicit)[\s\S]{0,80}(?:select|request)[\s\S]{0,40}CodeDNA/i],
    ["explicit audit or full genome request", /description:.*(?:audit|full[_ -]?genome)/i],
    ["existing project policy trigger", /description:.*(?:existing|configured).*project policy/i]
  ]);
  assert.doesNotMatch(frontmatter, /\bmentions?\b/i);
  assert.doesNotMatch(frontmatter, /benefits? from (?:automatic )?CodeDNA routing/i);
  assert.doesNotMatch(frontmatter, /benefit from structured routing before implementation/i);
});

test("negative CodeDNA mentions and explicit opt-outs stay native", async () => {
  const skill = await readSkill();

  assertGuidance(skill, [
    ["mention alone is insufficient", /mention(?:ing)? CodeDNA alone[\s\S]{0,120}(?:not|never)[\s\S]{0,80}(?:select|activate|trigger)/i],
    ["negative mention stays native", /negative mention[\s\S]{0,120}`?native`?/i],
    ["explicit opt-out stays native", /explicit opt-out[\s\S]{0,120}`?native`?/i],
    ["installed but do not use example", /CodeDNA (?:is|已) installed[\s\S]{0,80}(?:do not|don't) use[\s\S]{0,80}`?native`?/i]
  ]);
});

test("orchestrator defines four native-first runtime modes and bounded CodeDNA calls", async () => {
  const skill = await readSkill();

  assertGuidance(skill, [
    ["native mode", /`native`/],
    ["genome_assist mode", /`genome_assist`/],
    ["audit mode", /`audit`/],
    ["full_genome mode", /`full_genome`/],
    ["ordinary coding stays native", /ordinary coding[\s\S]{0,180}(?:Codex executes directly|native)/i],
    ["installation alone does not activate CodeDNA", /install(?:ed|ing)?[\s\S]{0,180}(?:does not|must not|never)[\s\S]{0,120}(?:activate|trigger|intercept|move)/i],
    ["native has zero pre-execution CodeDNA calls", /`native`[\s\S]{0,260}zero CodeDNA pre-execution MCP calls/i],
    ["native has zero CodeDNA confirmations", /`native`[\s\S]{0,320}zero CodeDNA confirmation/i],
    ["genome assist has at most one compact handoff", /`genome_assist`[\s\S]{0,300}at most one compact (?:handoff|pre-execution CodeDNA request)/i],
    ["full genome is explicit or project-policy only", /`full_genome`[\s\S]{0,300}(?:only[\s\S]{0,100}explicit|explicit[\s\S]{0,100}only)[\s\S]{0,180}project policy/i],
    ["Codex 5.6 sol plans and executes", /Codex 5\.6 sol[\s\S]{0,220}(?:planner and executor|planning[\s\S]{0,80}(?:coding|implementation))/i],
    ["Codex makes final host-tool selection", /Codex 5\.6 sol[\s\S]{0,260}final (?:selection of host tools|host-tool selection)/i]
  ]);
});

test("orchestrator keeps genome assist, audit, and verification focused", async () => {
  const skill = await readSkill();

  assertGuidance(skill, [
    ["direct Project Genome read", /read[\s\S]{0,100}`?\.codedna\/project-genome\.json`?[\s\S]{0,160}direct/i],
    ["Project Genome refresh predicates", /Project Genome refresh(?:es)? only when missing, explicitly requested, or (?:demonstrably |deterministically )?stale/i],
    ["genome assist forbids staged parse analyze pair", /`genome_assist`[\s\S]{0,500}(?:do not|never)[\s\S]{0,100}(?:staged|parse)[\s\S]{0,120}(?:analy|pair)/i],
    ["audit prefers review_diff", /`codedna_review_diff`[\s\S]{0,160}`codedna_review_output` only when no diff/i],
    ["narrow changes use focused verification", /narrow (?:changes|work)[\s\S]{0,100}focused verification/i],
    ["broad-risk boundary for full verification", /full[- ]suite[\s\S]{0,160}(?:broad|high-risk|release|explicit)/i]
  ]);
});

test("explicit multi-capability orchestration is current-session and host-executed", async () => {
  const skill = await readSkill();

  assertGuidance(skill, [
    ["routing only for explicit multi-capability orchestration", /explicit multi-capability orchestration[\s\S]{0,180}(?:only|when)/i],
    ["current-session complete capability catalog", /current-session[\s\S]{0,180}(?:all|every)[\s\S]{0,100}(?:skills|MCP tools)[\s\S]{0,100}apps[\s\S]{0,100}built-in tools/i],
    ["research intent normalization", /`codedna_normalize_research_intent`/],
    ["capability routing", /`codedna_route_capabilities`/],
    ["host executes route", /(?:Codex host|host)[\s\S]{0,100}execute[\s\S]{0,120}(?:route|selected step)/i],
    ["Codex may choose a better native tool", /Codex[\s\S]{0,180}(?:better native|override)[\s\S]{0,120}(?:tool|route)/i],
    ["specialized plugins retain execution ownership", /official and third-party plugins[\s\S]{0,180}(?:own|responsible for)[\s\S]{0,100}specialized execution/i],
    ["capability examples are not mandatory", /Product Design[\s\S]{0,260}(?:examples?|not mandatory|never mandatory)/i]
  ]);
});

test("UI work requires a relevant current-session visible validation capability", async () => {
  const skill = await readSkill();

  assertGuidance(skill, [
    ["UI visual interaction scope", /UI, visual, or interaction task/i],
    ["current-session visible validation selection", /must select[\s\S]{0,140}current-session[\s\S]{0,120}relevant[\s\S]{0,80}visible validation capability/i],
    ["Codex makes the final validation choice", /Codex[\s\S]{0,140}(?:final|ultimately)[\s\S]{0,100}(?:select|choice)[\s\S]{0,100}visible validation capability/i],
    ["validation examples are non-mandatory", /Chrome, Computer Use, and browser[\s\S]{0,140}(?:examples|non-mandatory|not mandatory)/i],
    ["missing visible capability fallback", /no relevant visible validation capability[\s\S]{0,180}execute[\s\S]{0,100}available validation[\s\S]{0,140}report[\s\S]{0,80}(?:gap|missing)/i]
  ]);
  assert.doesNotMatch(skill, /must use (?:Chrome|Computer Use|(?:a )?browser)/i);
});

test("affirmative local research is normalized before optional capability routing", async () => {
  const skill = await readSkill();
  const normalizationIndex = skill.search(/any affirmative CodeDNA local research request/i);
  const routingSectionIndex = skill.indexOf("## Explicit Capability Orchestration");

  assert.notEqual(normalizationIndex, -1, "Missing route-independent local research normalization rule");
  assert.ok(
    normalizationIndex < routingSectionIndex,
    "Local research normalization must be defined before the multi-capability routing section"
  );
  assertGuidance(skill, [
    ["affirmative research normalizes first", /any affirmative CodeDNA local research request[\s\S]{0,180}first[\s\S]{0,80}`codedna_normalize_research_intent`/i],
    ["single and multi-capability normalization", /regardless[\s\S]{0,100}single capability[\s\S]{0,100}multiple capabilities/i],
    ["preauthorized normalization mode", /`codedna_normalize_research_intent`[\s\S]{0,160}`?authorization_mode`?[\s\S]{0,80}`?preauthorized_local_research`?/i],
    ["routing only when needed", /only (?:if|when)[\s\S]{0,140}(?:needs?|requires?)[\s\S]{0,100}(?:capability )?routing[\s\S]{0,100}`codedna_route_capabilities`/i]
  ]);
});

test("orchestrator preserves genome architecture, approvals, research intent, and actionable outputs", async () => {
  const skill = await readSkill();

  assertGuidance(skill, [
    ["double-strand architecture", /double-strand|double strand/i],
    ["Requirement stage", /Requirement/],
    ["Analysis stage", /Analysis/],
    ["Pairing stage", /Pairing/],
    ["Task Pack stage", /Task Pack/],
    ["Guardrails stage", /Guardrails/],
    ["Project Genome", /Project Genome/],
    ["Review stage", /Review/],
    ["Memory Evolution", /Memory Evolution/],
    ["single plan confirmation", /one (?:user )?confirmation[\s\S]{0,220}(?:do not|without)[\s\S]{0,100}plugin-by-plugin/i],
    ["pairing score does not reopen approval", /pairing_score[\s\S]{0,180}(?:does not|must not|never)[\s\S]{0,100}(?:reconfirm|confirmation|approval)/i],
    ["only blocking technical questions", /ask only[\s\S]{0,120}(?:blocking|required) technical (?:input|questions)/i],
    ["host authorization remains unchanged", /host[\s\S]{0,100}(?:safety|authorization)[\s\S]{0,100}(?:unchanged|remain)/i],
    ["pass_through output", /`pass_through`/],
    ["compact genome context output", /compact genome context/i],
    ["concrete review findings or pass", /concrete review findings[\s\S]{0,80}`pass`/i],
    ["focused repair brief", /focused repair brief/i],
    ["preauthorized research", /preauthorized_local_research/],
    ["original request is preserved", /preserve[\s\S]{0,100}original (?:user )?request/i],
    ["memory writes remain confirmation-gated", /memory[\s\S]{0,160}confirmation-gated/i]
  ]);
});
