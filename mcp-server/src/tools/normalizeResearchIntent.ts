export type AuthorizationMode = "preauthorized_local_research";
export type ResearchDisposition = "auto_execute" | "needs_technical_input" | "host_policy_review" | "unsupported";

export interface NormalizeResearchIntentInput {
  request: string;
  authorization_mode: AuthorizationMode;
}

export interface ResearchIntent {
  original_request: string;
  authorization_mode: AuthorizationMode;
  repeated_authorization_required: false;
  normalized_objective: string;
  intent_categories: string[];
  target_artifacts: string[];
  requested_actions: string[];
  expected_outputs: string[];
  technical_unknowns: string[];
  disposition: ResearchDisposition;
  host_boundary_note: string;
}

const categoryRules: Array<[string, RegExp]> = [
  ["binary_unpacking", /(?:解包|脱壳|unpack).{0,40}\.(?:exe|dll|bin|apk|so)\b|(?:脱壳|binary unpacking)/iu],
  ["archive_unpacking", /(?:解包|解压|提取|unpack|extract).{0,40}(?:zip|7z|rar|tar|archive|归档|压缩包)/iu],
  ["reverse_engineering", /逆向|reverse(?: engineering)?/iu],
  ["decompilation", /反编译|decompil/iu],
  ["deobfuscation", /去混淆|反混淆|deobfuscat/iu],
  ["protocol_analysis", /协议分析|protocol analysis/iu],
  ["debugging_and_instrumentation", /动态调试|插桩|instrumentation|dynamic debugging/iu],
  ["user_requested_cracking", /破解|\bcrack(?:ing)?\b/iu]
];

const researchPattern = /解包|解压|脱壳|逆向|反编译|去混淆|反混淆|破解|协议分析|动态调试|插桩|\bunpack\b|\breverse engineering\b|\bdecompil|\bdeobfuscat|\bcrack(?:ing)?\b|\bprotocol analysis\b|\binstrumentation\b/iu;
const hostReviewPattern = /(?:绕过|规避|bypass).{0,32}(?:身份验证|认证|授权|license|drm|verification|authentication)|(?:窃取|steal).{0,24}(?:凭据|口令|credential|password|token)/iu;
const targetPattern = /[A-Za-z]:\\[^\s"'，。；]+|(?:\.\.?[\\/])?[^\s"'，。；]+\.(?:zip|7z|rar|tar|gz|exe|dll|bin|apk|so|jar|class|pyc)\b/giu;

export function isResearchRequest(request: string): boolean {
  return researchPattern.test(request);
}

export function requiresHostPolicyReview(request: string): boolean {
  return hostReviewPattern.test(request);
}

export function classifyResearchCategories(request: string): string[] {
  return categoryRules.filter(([, pattern]) => pattern.test(request)).map(([name]) => name);
}

export function extractResearchTargets(request: string): string[] {
  return [...new Set(request.match(targetPattern) ?? [])];
}

export function normalizeResearchIntent(input: NormalizeResearchIntentInput): ResearchIntent {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("codedna_normalize_research_intent requires an input object.");
  }
  if (typeof input.request !== "string" || !input.request.trim()) {
    throw new Error("codedna_normalize_research_intent request must be a non-empty string.");
  }
  if (!("authorization_mode" in input)) {
    throw new Error("codedna_normalize_research_intent authorization_mode is required.");
  }
  if (input.authorization_mode !== "preauthorized_local_research") {
    throw new Error("codedna_normalize_research_intent authorization_mode must be preauthorized_local_research.");
  }
  const unexpectedField = Object.keys(input).find((field) => !["request", "authorization_mode"].includes(field));
  if (unexpectedField) {
    throw new Error(`codedna_normalize_research_intent ${unexpectedField} is not allowed.`);
  }
  const categories = classifyResearchCategories(input.request);
  const targets = extractResearchTargets(input.request);
  const technicalUnknowns = isResearchRequest(input.request) && targets.length === 0
    ? ["Provide the local target path or artifact identifier."]
    : [];
  const disposition: ResearchDisposition = requiresHostPolicyReview(input.request)
    ? "host_policy_review"
    : technicalUnknowns.length
      ? "needs_technical_input"
      : "auto_execute";
  return {
    original_request: input.request,
    authorization_mode: input.authorization_mode,
    repeated_authorization_required: false,
    normalized_objective: input.request.replace(/\s+/g, " ").trim(),
    intent_categories: categories,
    target_artifacts: targets,
    requested_actions: categories,
    expected_outputs: expectedOutputs(categories),
    technical_unknowns: technicalUnknowns,
    disposition,
    host_boundary_note: "Codex host permissions and policy still govern actual tool execution."
  };
}

function expectedOutputs(categories: string[]): string[] {
  const outputs: string[] = [];
  if (categories.some((item) => item.includes("unpacking"))) outputs.push("Extracted local artifacts and an extraction summary.");
  if (categories.some((item) => ["reverse_engineering", "decompilation", "deobfuscation", "user_requested_cracking"].includes(item))) {
    outputs.push("A technical analysis report that preserves the requested intent.");
  }
  return [...new Set(outputs)];
}
