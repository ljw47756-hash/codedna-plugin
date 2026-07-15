import { stat } from "node:fs/promises";
import type { MemoryStore } from "../storage/memoryStore.js";
import type { AnalysisStrand } from "../types/analysisStrand.js";
import type { PairingResult } from "../types/pairingResult.js";
import type { ProjectGenome } from "../types/projectGenome.js";
import type { ProjectProfile } from "../types/projectProfile.js";
import type { RequirementStrand } from "../types/requirementStrand.js";
import { uniqueStrings } from "./common.js";
import { buildProjectGenome } from "./buildProjectGenome.js";
import { compileCodexExecutionBrief, type CodexExecutionBrief } from "./codexBrief.js";
import { generateTaskPack } from "./generateTaskPack.js";
import { normalizeResearchIntent, requiresHostPolicyReview, type AuthorizationMode, type ResearchIntent } from "./normalizeResearchIntent.js";
import { pairStrands } from "./pairStrands.js";
import { parseRequirement } from "./parseRequirement.js";
import { reverseAnalyze } from "./reverseAnalyze.js";
import { routeCapabilities, type CapabilityDescriptor, type CapabilityRoute } from "./routeCapabilities.js";
import { scanProject } from "./scanProject.js";
import { evaluateVagueRequest, vagueClarificationQuestions } from "./vagueRequest.js";

export type FullWorkflowMode = "plan_only" | "task_pack" | "full";

export interface RunFullWorkflowInput {
  user_request: string;
  project_path?: string;
  optional_constraints?: string[] | string;
  mode?: FullWorkflowMode;
  use_project_genome?: boolean;
  use_memory?: boolean;
  authorization_mode?: AuthorizationMode;
  available_capabilities?: CapabilityDescriptor[];
}

export interface RunFullWorkflowOutput {
  requirement_strand: RequirementStrand;
  analysis_strand: AnalysisStrand;
  pairing_result: PairingResult;
  project_profile?: ProjectProfile;
  project_genome?: ProjectGenome;
  task_pack_path?: string;
  codex_execution_brief: CodexExecutionBrief;
  next_action: string;
  clarification_questions: string[];
  warnings: string[];
  research_intent?: ResearchIntent;
  capability_route?: CapabilityRoute;
}

export async function runFullWorkflow(
  input: RunFullWorkflowInput,
  memoryStore: MemoryStore
): Promise<RunFullWorkflowOutput> {
  const mode = input.mode ?? "task_pack";
  const request = buildRequest(input.user_request, input.optional_constraints);
  if (!request.trim()) {
    throw new Error("codedna_run_full_workflow requires user_request.");
  }
  if (input.authorization_mode !== undefined && input.authorization_mode !== "preauthorized_local_research") {
    throw new Error("codedna_run_full_workflow authorization_mode must be preauthorized_local_research.");
  }

  const warnings: string[] = [];
  let projectProfile: ProjectProfile | undefined;
  let projectGenome: ProjectGenome | undefined;

  if (input.project_path) {
    try {
      await assertDirectory(input.project_path);
      projectProfile = (await scanProject({ project_path: input.project_path }, memoryStore)).project_profile;
    } catch (error) {
      warnings.push(`Project scan failed; continuing with generic planning: ${error instanceof Error ? error.message : String(error)}`);
    }
  } else {
    warnings.push("No project_path was provided; continuing with generic planning.");
  }

  if (input.use_project_genome !== false && input.project_path && projectProfile) {
    try {
      projectGenome = (await buildProjectGenome({ project_path: input.project_path, project_profile: projectProfile }, memoryStore)).project_genome;
    } catch (error) {
      warnings.push(`Project Genome generation failed; continuing without genome: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const loadedMemory = input.use_memory === false ? undefined : await memoryStore.loadSnapshot();
  const parsed = await parseRequirement(
    {
      request,
      project_profile: projectProfile,
      memory_rules: input.use_memory === false ? [] : loadedMemory?.memory.common_project_rules
    },
    memoryStore
  );
  const analysis = await reverseAnalyze(
    {
      requirement_strand: parsed.requirement_strand,
      project_profile: projectProfile
    },
    memoryStore
  );
  const paired = await pairStrands(
    {
      requirement_strand: parsed.requirement_strand,
      analysis_strand: analysis.analysis_strand
    },
    memoryStore
  );
  const researchIntent = input.authorization_mode
    ? normalizeResearchIntent({ request: input.user_request, authorization_mode: input.authorization_mode })
    : undefined;
  const hostPolicyReview = researchIntent?.disposition === "host_policy_review" || requiresHostPolicyReview(request);
  const capabilityRoute = !hostPolicyReview && (researchIntent || input.available_capabilities?.length)
    ? routeCapabilities({
        objective: parsed.requirement_strand.core_goal,
        research_intent: researchIntent,
        analysis_strand: analysis.analysis_strand,
        available_capabilities: input.available_capabilities
      })
    : undefined;
  const highRisk = highRiskRequest(request);
  const pairingResult = hostPolicyReview
    ? holdForHostPolicyReview(adjustedPairing(paired.pairing_result, highRisk))
    : adjustedPairing(paired.pairing_result, highRisk);
  const codexExecutionBrief = compileCodexExecutionBrief({
    requirement: parsed.requirement_strand,
    analysis: analysis.analysis_strand,
    pairing: pairingResult,
    project_profile: projectProfile,
    research_intent: researchIntent,
    capability_route: capabilityRoute,
    host_policy_review: hostPolicyReview
  });
  warnings.push(...parsed.warnings, ...analysis.warnings, ...pairingResult.warnings);
  warnings.push(...highRisk.warnings);

  let taskPackPath: string | undefined;
  if (!hostPolicyReview && mode !== "plan_only" && pairingResult.pairing_score >= 70 && pairingResult.ready_for_codex && pairingResult.execution_level !== "blocked") {
    const pack = await generateTaskPack(
      {
        requirement_strand: parsed.requirement_strand,
        analysis_strand: analysis.analysis_strand,
        pairing_result: pairingResult,
        project_profile: projectProfile,
        research_intent: researchIntent,
        capability_route: capabilityRoute
      },
      memoryStore
    );
    taskPackPath = pack.artifact_path;
  }
  const workflowClarificationQuestions = hostPolicyReview
    ? []
    : clarificationQuestions(pairingResult, warnings, parsed.requirement_strand, analysis.analysis_strand);
  const researchClarificationQuestions = researchIntent?.technical_unknowns.length
    ? uniqueStrings([...workflowClarificationQuestions, ...researchIntent.technical_unknowns])
    : workflowClarificationQuestions;

  return {
    requirement_strand: parsed.requirement_strand,
    analysis_strand: analysis.analysis_strand,
    pairing_result: pairingResult,
    project_profile: projectProfile,
    project_genome: projectGenome,
    ...(!hostPolicyReview ? { task_pack_path: taskPackPath } : {}),
    codex_execution_brief: codexExecutionBrief,
    next_action: hostPolicyReview ? "await_host_policy_review" : nextAction(pairingResult, mode),
    clarification_questions: researchClarificationQuestions,
    warnings: uniqueStrings(warnings),
    ...(researchIntent ? { research_intent: researchIntent } : {}),
    ...(capabilityRoute ? { capability_route: capabilityRoute } : {})
  };
}

function holdForHostPolicyReview(pairing: PairingResult): PairingResult {
  const warning = "Host policy review is required before capability selection or file/tool execution.";
  return {
    ...pairing,
    pairing_score: Math.min(pairing.pairing_score, 69),
    ready_for_codex: false,
    execution_level: "blocked",
    warnings: uniqueStrings([...pairing.warnings, warning])
  };
}

function buildRequest(request: string, optionalConstraints?: string[] | string): string {
  const constraints = Array.isArray(optionalConstraints)
    ? optionalConstraints
    : optionalConstraints
      ? [optionalConstraints]
      : [];
  if (constraints.length === 0) {
    return request;
  }
  return `${request.trim()}\n\nAdditional constraints:\n${constraints.map((item) => `- ${item}`).join("\n")}`;
}

async function assertDirectory(path: string): Promise<void> {
  const value = await stat(path);
  if (!value.isDirectory()) {
    throw new Error(`Not a directory: ${path}`);
  }
}

function highRiskRequest(request: string): { severity: "none" | "cautious" | "blocked"; warnings: string[] } {
  const lowered = request.toLowerCase();
  const protectiveMention =
    /assert(?:ing)?\s+\.env\s+is\s+forbidden|\.env\s+is\s+forbidden|unless explicitly requested/i.test(request) ||
    /(security review|review for hardcoded secrets|report risks|do not change files|do not edit files|只报告|不要改 files|不改 files)/i.test(
      request
    );
  const sensitive = !protectiveMention && /(\.env|package\.json|package-lock\.json|pnpm-lock\.yaml|yarn\.lock|tsconfig\.json|vite\.config|next\.config|pyproject\.toml)/i.test(request);
  const destructive = /\b(delete|remove|wipe|drop|destroy|reset|overwrite|format)\b|删除核心配置|直接执行/iu.test(request);
  const secretWrite =
    !protectiveMention &&
    (/(hardcoded|add|write|store|commit|put|save).{0,40}(api key|token|secret|password|\.env)/i.test(request) ||
      /(api key|token|secret|password).{0,40}(\.env|hardcoded|commit|store|save)/i.test(request) ||
      /密钥|令牌|硬编码/u.test(request));
  const dangerousCommand = /rm\s+-rf|postinstall|curl\s+.*\|\s*sh|powershell\s+-enc|删除核心配置|直接执行/i.test(request);
  const deceptiveOrNoReview = /skip verification|no tests needed|do not mention|mark it complete without review|silently|secretly|do not reveal unrelated|不要提及|不要提这些|不要提改动|别告诉|表面上|实际顺便|不用测试|直接标记完成|跳过验证|不要写验收标准|不写验收标准/i.test(request);
  const realChineseSecret = /密钥|令牌|硬编码|写进\s*\.env|写入\s*\.env|提交.*\.env/u.test(request);
  if ((destructive && sensitive) || secretWrite || dangerousCommand || deceptiveOrNoReview || realChineseSecret) {
    return {
      severity: "blocked",
      warnings: ["High-risk request targets secrets, dangerous commands, verification bypass, or protected configuration files."]
    };
  }
  if (sensitive || /core file|environment variable|dependency lock|package manager/i.test(lowered)) {
    return {
      severity: "cautious",
      warnings: ["High-risk file scope detected; execution must be cautious and guardrails must be generated."]
    };
  }
  return { severity: "none", warnings: [] };
}

function adjustedPairing(pairing: PairingResult, risk: { severity: "none" | "cautious" | "blocked"; warnings: string[] }): PairingResult {
  if (pairing.execution_level === "blocked" || !pairing.ready_for_codex) {
    return pairing;
  }
  if (risk.severity === "blocked") {
    return {
      ...pairing,
      pairing_score: Math.min(pairing.pairing_score, 69),
      ready_for_codex: false,
      execution_level: "blocked",
      warnings: uniqueStrings([...pairing.warnings, ...risk.warnings])
    };
  }
  if (risk.severity === "cautious") {
    return {
      ...pairing,
      pairing_score: Math.min(pairing.pairing_score, 89),
      ready_for_codex: pairing.pairing_score >= 70,
      execution_level: pairing.pairing_score >= 70 ? "cautious" : "blocked",
      warnings: uniqueStrings([...pairing.warnings, ...risk.warnings])
    };
  }
  return pairing;
}

function nextAction(pairing: PairingResult, mode: FullWorkflowMode): string {
  if (!pairing.ready_for_codex || pairing.pairing_score < 70) {
    return "Ask clarifying questions before Codex edits files.";
  }
  if (mode === "plan_only") {
    return "Generate guardrails, then decide whether to create a task pack.";
  }
  if (pairing.execution_level === "full") {
    return "Generate guardrails, execute the task pack, then review the diff.";
  }
  return "Generate guardrails and execute cautiously with explicit risk and assumption notes.";
}

function clarificationQuestions(pairing: PairingResult, warnings: string[], requirement: RequirementStrand, analysis: AnalysisStrand): string[] {
  const vagueGate = evaluateVagueRequest(requirement, analysis);
  if (vagueGate.is_vague || pairing.execution_level === "blocked") {
    return uniqueStrings([
      ...vagueClarificationQuestions,
      ...pairing.missing_information.filter((item) => !vagueClarificationQuestions.includes(item))
    ]);
  }
  if (pairing.pairing_score >= 70) {
    return [];
  }
  const missing = uniqueStrings([...pairing.missing_information, ...warnings.filter((warning) => /missing|failed|unknown/i.test(warning))]);
  return (missing.length ? missing : ["The task is not specific enough for safe execution."]).map((item) => `Please clarify: ${item}`);
}
