import type { AnalysisStrand } from "../types/analysisStrand.js";
import {
  classifyResearchCategories,
  extractResearchTargets,
  isResearchRequest,
  requiresHostPolicyReview,
  type ResearchIntent
} from "./normalizeResearchIntent.js";

export interface CapabilityDescriptor {
  id: string;
  name: string;
  kind: "skill" | "mcp_tool" | "app" | "builtin";
  description: string;
  source_plugin?: string;
}

export interface CapabilityRouteStep {
  stage: "research" | "design" | "implementation" | "validation" | "presentation";
  capability_id?: string;
  required_capability: string;
  why_this_capability: string;
  host_execution_prompt: string;
  inputs: string[];
  expected_output: string;
  result_review: string;
  fallback?: string;
}

export interface CapabilityRoute {
  selected_capabilities: string[];
  steps: CapabilityRouteStep[];
  unmet_requirements: string[];
  install_suggestions: Array<{ capability: string; reason: string }>;
  host_must_execute: true;
}

export interface RouteCapabilitiesInput {
  objective: string;
  research_intent?: ResearchIntent;
  analysis_strand?: AnalysisStrand;
  available_capabilities?: CapabilityDescriptor[];
}

const researchIntentFields = [
  "original_request",
  "authorization_mode",
  "repeated_authorization_required",
  "normalized_objective",
  "intent_categories",
  "target_artifacts",
  "requested_actions",
  "expected_outputs",
  "technical_unknowns",
  "disposition",
  "host_boundary_note"
] as const;

const analysisStrandFields = [
  "technical_goal",
  "suggested_architecture",
  "required_modules",
  "affected_files",
  "implementation_steps",
  "risks",
  "dependencies",
  "test_plan",
  "rollback_plan",
  "assumptions",
  "created_at"
] as const;

const aliases: Record<string, string[]> = {
  "local file inspection": ["local file", "filesystem", "shell", "terminal", "command"],
  "archive or binary unpacking": ["unpack", "archive", "binary", "shell", "terminal"],
  "binary static analysis": ["binary", "reverse", "decompile", "disassembly", "shell", "terminal"],
  "project testing": ["test", "terminal", "shell", "command"],
  "github code discovery": ["github", "repository", "pull request", "issue", "code search"],
  "product design": ["product design", "ui", "ux", "design", "figma"],
  "code implementation": ["codex", "code", "implementation", "file editing"],
  "desktop UI validation": ["computer use", "desktop", "windows", "ui flows", "qa"],
  "website hosting": ["sites", "deploy", "hosting", "website"],
  "browser control": ["browser", "chrome", "web"],
  "image generation": ["image", "raster", "visual"]
};

export function routeCapabilities(input: RouteCapabilitiesInput): CapabilityRoute {
  validateRouteCapabilitiesInput(input);
  const researchIntent = input.research_intent;
  if (researchIntent?.disposition === "host_policy_review" || requiresHostPolicyReview(input.objective)) {
    throw new Error("Host policy review is required before capability selection or routing.");
  }
  const requirements = requiredCapabilities(input, researchIntent);
  const catalog = input.available_capabilities ?? [];
  const selected: string[] = [];
  const unmet: string[] = [];
  const steps = requirements.map((required) => {
    const match = required === "code implementation"
      ? { id: "codex:host", name: "Codex", kind: "builtin" as const, description: "Implement and verify repository changes." }
      : bestMatch(required, catalog);
    if (match && !selected.includes(match.id)) selected.push(match.id);
    if (!match) unmet.push(required);
    return {
      stage: stageFor(required),
      capability_id: match?.id,
      required_capability: required,
      why_this_capability: reasonFor(required),
      host_execution_prompt: `Use ${match?.name ?? required} to ${promptFor(required)} Objective: ${input.objective}`,
      inputs: researchIntent?.target_artifacts.length ? researchIntent.target_artifacts : [input.objective],
      expected_output: `Evidence produced by ${required}.`,
      result_review: `Return the ${required} result to CodeDNA and verify it against the objective before continuing.`,
      fallback: `Use an available Codex built-in equivalent or report that ${required} is unavailable.`
    };
  });
  const unmetRequirements = [...new Set(unmet)];
  return {
    selected_capabilities: selected,
    steps,
    unmet_requirements: unmetRequirements,
    install_suggestions: unmetRequirements.map((capability) => ({ capability, reason: reasonFor(capability) })),
    host_must_execute: true
  };
}

function validateRouteCapabilitiesInput(input: RouteCapabilitiesInput): void {
  if (!isRecord(input)) {
    throw new Error("codedna_route_capabilities input must be an object.");
  }
  assertNonEmptyString(input.objective, "objective");
  if (input.research_intent !== undefined) validateResearchIntent(input.research_intent);
  if (input.analysis_strand !== undefined) validateAnalysisStrand(input.analysis_strand);
  if (input.available_capabilities !== undefined) validateCapabilityCatalog(input.available_capabilities);
}

function validateResearchIntent(value: ResearchIntent): void {
  const path = "research_intent";
  if (!isRecord(value)) throw new Error(`${path} must be an object.`);
  assertRequiredFields(value, researchIntentFields, path);
  assertNoAdditionalFields(value, researchIntentFields, path);
  assertNonEmptyString(value.original_request, `${path}.original_request`);
  if (value.authorization_mode !== "preauthorized_local_research") {
    throw new Error(`${path}.authorization_mode must be preauthorized_local_research.`);
  }
  if (value.repeated_authorization_required !== false) {
    throw new Error(`${path}.repeated_authorization_required must be false.`);
  }
  assertNonEmptyString(value.normalized_objective, `${path}.normalized_objective`);
  for (const field of ["intent_categories", "target_artifacts", "requested_actions", "expected_outputs", "technical_unknowns"] as const) {
    assertStringArray(value[field], `${path}.${field}`);
  }
  if (!(["auto_execute", "needs_technical_input", "host_policy_review", "unsupported"] as unknown[]).includes(value.disposition)) {
    throw new Error(`${path}.disposition must be auto_execute, needs_technical_input, host_policy_review, or unsupported.`);
  }
  assertNonEmptyString(value.host_boundary_note, `${path}.host_boundary_note`);
}

function validateAnalysisStrand(value: AnalysisStrand): void {
  const path = "analysis_strand";
  if (!isRecord(value)) throw new Error(`${path} must be an object.`);
  assertRequiredFields(value, analysisStrandFields, path);
  assertNoAdditionalFields(value, analysisStrandFields, path);
  assertNonEmptyString(value.technical_goal, `${path}.technical_goal`);
  for (const field of [
    "suggested_architecture",
    "required_modules",
    "affected_files",
    "implementation_steps",
    "risks",
    "dependencies",
    "test_plan",
    "rollback_plan",
    "assumptions"
  ] as const) {
    assertStringArray(value[field], `${path}.${field}`);
  }
  assertNonEmptyString(value.created_at, `${path}.created_at`);
}

function validateCapabilityCatalog(value: CapabilityDescriptor[]): void {
  if (!Array.isArray(value)) throw new Error("available_capabilities must be an array.");
  const seen = new Set<string>();
  value.forEach((capability, index) => {
    const path = `available_capabilities[${index}]`;
    if (!isRecord(capability)) throw new Error(`${path} must be an object.`);
    assertRequiredFields(capability, ["id", "name", "kind", "description"], path);
    assertNoAdditionalFields(capability, ["id", "name", "kind", "description", "source_plugin"], path);
    assertNonEmptyString(capability.id, `${path}.id`);
    assertNonEmptyString(capability.name, `${path}.name`);
    if (!(["skill", "mcp_tool", "app", "builtin"] as unknown[]).includes(capability.kind)) {
      throw new Error(`${path}.kind must be skill, mcp_tool, app, or builtin.`);
    }
    assertNonEmptyString(capability.description, `${path}.description`);
    if (capability.source_plugin !== undefined) assertNonEmptyString(capability.source_plugin, `${path}.source_plugin`);
    if (seen.has(capability.id)) throw new Error(`Duplicate capability id "${capability.id}" in available_capabilities.`);
    seen.add(capability.id);
  });
}

function assertRequiredFields(value: Record<string, unknown>, fields: readonly string[], path: string): void {
  const missing = fields.find((field) => !Object.hasOwn(value, field));
  if (missing) throw new Error(`${path}.${missing} is required.`);
}

function assertNoAdditionalFields(value: Record<string, unknown>, fields: readonly string[], path: string): void {
  const additional = Object.keys(value).find((field) => !fields.includes(field));
  if (additional) throw new Error(`${path}.${additional} is not allowed.`);
}

function assertNonEmptyString(value: unknown, path: string): asserts value is string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${path} must be a non-empty string.`);
}

function assertStringArray(value: unknown, path: string): asserts value is string[] {
  if (!Array.isArray(value)) throw new Error(`${path} must be an array of strings.`);
  const invalidIndex = value.findIndex((item) => typeof item !== "string" || !item.trim());
  if (invalidIndex >= 0) throw new Error(`${path}[${invalidIndex}] must be a non-empty string.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredCapabilities(input: RouteCapabilitiesInput, researchIntent: ResearchIntent | undefined): string[] {
  const values: string[] = [];
  const categories = researchIntent?.intent_categories ?? classifyResearchCategories(input.objective);
  if (researchIntent || isResearchRequest(input.objective) || extractResearchTargets(input.objective).length > 0) {
    values.push("local file inspection");
  }
  if (categories.some((item) => item.includes("unpacking"))) values.push("archive or binary unpacking");
  if (categories.some((item) => ["reverse_engineering", "decompilation", "deobfuscation", "user_requested_cracking"].includes(item))) {
    values.push("binary static analysis");
  }
  if (/github|pull request|\bpr\b|issue|参考代码|参考实现|reference implementation/iu.test(input.objective)) values.push("github code discovery");
  if (/参考代码|参考实现|reference implementation/iu.test(input.objective)) values.push("code implementation");
  if (/\bui\b|\bux\b|interface|页面|界面|设计|美化|polish/iu.test(input.objective)) {
    values.push("product design", "code implementation", "desktop UI validation");
  }
  if (/deploy|hosting|发布网站|部署网站|host website/iu.test(input.objective)) values.push("website hosting");
  if (/browser|chrome|网页|浏览器/iu.test(input.objective)) values.push("browser control");
  if (/generate image|image generation|生成图片|图像生成/iu.test(input.objective)) values.push("image generation");
  if (input.analysis_strand?.test_plan.length) values.push("project testing");
  return [...new Set(values)]
    .map((required, index) => ({ required, index }))
    .sort((left, right) => stageOrder(stageFor(left.required)) - stageOrder(stageFor(right.required)) || left.index - right.index)
    .map(({ required }) => required);
}

function stageFor(required: string): CapabilityRouteStep["stage"] {
  if (["product design", "image generation"].includes(required)) return "design";
  if (required === "code implementation") return "implementation";
  if (["desktop UI validation", "browser control", "project testing"].includes(required)) return "validation";
  if (required === "website hosting") return "presentation";
  return "research";
}

function stageOrder(stage: CapabilityRouteStep["stage"]): number {
  return ["research", "design", "implementation", "validation", "presentation"].indexOf(stage);
}

function reasonFor(required: string): string {
  const reasons: Record<string, string> = {
    "product design": "A design-specialized capability can produce a clearer UI direction before Codex edits implementation files.",
    "code implementation": "Codex must convert the approved design or selected reference into scoped repository changes.",
    "desktop UI validation": "Visible interaction must be checked in the real application after implementation.",
    "github code discovery": "Candidate implementations can reduce rework when Codex checks relevance, license, maintenance, dependencies, adaptation cost, and security before reuse.",
    "website hosting": "A hosted or preview URL makes the final result inspectable.",
    "image generation": "Purpose-built visual assets can improve the result when the task needs original bitmap media."
  };
  return reasons[required] ?? `${required} is required to produce evidence for this task.`;
}

function promptFor(required: string): string {
  if (required === "github code discovery") return "find relevant candidate code, then report license, maintenance, dependencies, adaptation cost, and security findings before reuse.";
  if (required === "product design") return "produce a concrete design direction and implementation-ready visual requirements.";
  if (required === "code implementation") return "implement the approved route in the repository, run focused checks, and return the diff and verification evidence.";
  if (required === "desktop UI validation") return "exercise the implemented UI and capture visible verification evidence.";
  return `perform the ${required} step and return its concrete result.`;
}

function bestMatch(required: string, catalog: CapabilityDescriptor[]): CapabilityDescriptor | undefined {
  const terms = aliases[required] ?? required.toLowerCase().split(/\s+/);
  return catalog
    .map((item) => ({ item, score: terms.filter((term) => hasAliasPhrase(item, term)).length }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.item.id.localeCompare(right.item.id))[0]?.item;
}

function hasAliasPhrase(item: CapabilityDescriptor, alias: string): boolean {
  const phrase = tokens(alias);
  const candidate = tokens(`${item.id} ${item.name} ${item.description} ${item.source_plugin ?? ""}`);
  return phrase.length > 0 && candidate.some((_, index) => phrase.every((token, offset) => candidate[index + offset] === token));
}

function tokens(value: string): string[] {
  return value.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
