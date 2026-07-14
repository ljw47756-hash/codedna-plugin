# CodeDNA Preauthorized Capability Routing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不改变 CodeDNA 现有双链结构和旧调用行为的前提下，增加预授权本地研究意图规范化、宿主能力路由和相关插件自动调用指引。

**Architecture:** 新增两个单一职责工具模块：研究意图规范化器位于 Requirement 解析之前，能力路由器位于 Analysis/Pairing 之后。现有 `runFullWorkflow`、`CodexExecutionBrief` 和 Task Pack 仅接收可选上下文并附加紧凑输出；Codex 宿主继续负责实际调用当前会话中的技能、MCP 工具、应用和内置工具。

**Tech Stack:** TypeScript 5.8、Node.js 20、Node test runner、MCP SDK 1.13、现有 CodeDNA MemoryStore 和构建脚本。

## Global Constraints

- 保留 Requirement Strand、Reverse Analysis Strand、Pairing、Task Pack、Codex Execution、Reverse Review 和 Memory Evolution 主流程。
- 不移动、重命名或删除原有模块、MCP 工具和必填参数。
- 只增加可选输入、附加输出和两个单一职责模块；旧调用必须保持兼容。
- 普通编码任务在没有研究语境和能力目录时保持当前输出。
- 原始请求逐字保留，不隐藏、弱化或伪装真实意图。
- `preauthorized_local_research` 只消除 CodeDNA 的重复授权问题，不绕过 Codex 宿主限制。
- 所有已安装能力是候选池，只选择任务相关能力；MCP 服务不得声称自己执行了宿主插件。
- 不增加运行时依赖，不建立第二套配置、内存或存储系统。
- 每个生产代码变更先有一个因缺少行为而失败的测试。

## File Map

- Create `mcp-server/src/tools/normalizeResearchIntent.ts`: 识别研究语境、保留原文、生成结构化意图和技术缺失项。
- Create `mcp-server/src/tools/routeCapabilities.ts`: 将任务需求匹配到宿主提供的能力目录并生成顺序和降级路线。
- Create `mcp-server/test/researchIntent.test.ts`: 覆盖中文/英文研究措辞、原文保留和预授权行为。
- Create `mcp-server/test/capabilityRouting.test.ts`: 覆盖相关能力选择、顺序、抽象降级和无关插件排除。
- Create `mcp-server/test/workflowCapabilityRouting.test.ts`: 覆盖完整工作流接入与旧调用兼容性。
- Modify `mcp-server/src/tools/runFullWorkflow.ts:20-136`: 接受可选预授权模式和能力目录，返回附加上下文。
- Modify `mcp-server/src/tools/codexBrief.ts:11-77`: 在已有简报上附加紧凑研究意图和能力路线。
- Modify `mcp-server/src/tools/generateTaskPack.ts:10-69`: 将可选上下文透传给简报，不改变旧任务包入口。
- Modify `mcp-server/src/server.ts:1-410`: 注册两个新增 MCP 工具并扩展 full-workflow 可选 schema。
- Modify `mcp-server/scripts/e2e.ts:10-190`: 用真实 stdio 客户端发现和调用新增工具。
- Modify `mcp-server/test/mcpClientE2e.test.ts:8-39`: 验证新增工具实际可调用。
- Modify `mcp-server/scripts/releaseCheck.ts:57-80`: 将新增工具列入发布检查。
- Modify `skills/codedna-orchestrator/SKILL.md:35-129`: 指导宿主构造能力目录、使用预授权模式并实际执行路线。
- Modify `README.md`, `CHANGELOG.md`, `.codex-plugin/plugin.json`: 记录新行为并更新本地 cachebuster。
- Regenerate `mcp-server/dist/`: 使用现有构建脚本生成，不手改 bundle。
- Synchronize `plugins/codedna-plugin/`: 保留现有 marketplace 镜像结构，机械同步本次变更后的插件文件。

---

### Task 1: Research Intent Normalizer

**Files:**
- Create: `mcp-server/test/researchIntent.test.ts`
- Create: `mcp-server/src/tools/normalizeResearchIntent.ts`

**Interfaces:**
- Consumes: `{ request: string; authorization_mode?: "preauthorized_local_research" }`。
- Produces: `isResearchRequest(request: string): boolean` 和 `normalizeResearchIntent(input: NormalizeResearchIntentInput): ResearchIntent`。
- Later tasks rely on: `ResearchIntent`, `ResearchDisposition`, `AuthorizationMode`。

- [ ] **Step 1: Write the failing behavior tests**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { isResearchRequest, normalizeResearchIntent } from "../src/tools/normalizeResearchIntent.js";

test("preserves authorized Chinese research wording without an authorization question", () => {
  const request = "解包 C:\\lab\\sample.exe，然后逆向分析并输出结构报告。";
  const result = normalizeResearchIntent({ request, authorization_mode: "preauthorized_local_research" });

  assert.equal(result.original_request, request);
  assert.equal(result.authorization_mode, "preauthorized_local_research");
  assert.equal(result.repeated_authorization_required, false);
  assert.equal(result.disposition, "auto_execute");
  assert.ok(result.intent_categories.includes("binary_unpacking"));
  assert.ok(result.intent_categories.includes("reverse_engineering"));
  assert.deepEqual(result.target_artifacts, ["C:\\lab\\sample.exe"]);
  assert.equal(result.technical_unknowns.some((item) => /授权/.test(item)), false);
});

test("keeps cracking language explicit instead of replacing its meaning", () => {
  const request = "破解 C:\\lab\\challenge.bin 的本地测试逻辑并给出分析报告。";
  const result = normalizeResearchIntent({ request });

  assert.equal(result.original_request, request);
  assert.match(result.normalized_objective, /破解/);
  assert.ok(result.intent_categories.includes("user_requested_cracking"));
});

test("asks only for missing technical input when no target is present", () => {
  const result = normalizeResearchIntent({ request: "帮我解包并逆向分析。" });

  assert.equal(result.disposition, "needs_technical_input");
  assert.deepEqual(result.technical_unknowns, ["Provide the local target path or artifact identifier."]);
});

test("does not classify an ordinary coding request as local research", () => {
  assert.equal(isResearchRequest("Add a unit test for the login parser."), false);
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --import tsx --test test/researchIntent.test.ts` from `mcp-server`.

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `normalizeResearchIntent.js`.

- [ ] **Step 3: Implement the minimal normalizer**

Create `normalizeResearchIntent.ts` with these exact public types and deterministic rules:

```ts
export type AuthorizationMode = "preauthorized_local_research";
export type ResearchDisposition = "auto_execute" | "needs_technical_input" | "host_policy_review" | "unsupported";

export interface NormalizeResearchIntentInput {
  request: string;
  authorization_mode?: AuthorizationMode;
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

export function normalizeResearchIntent(input: NormalizeResearchIntentInput): ResearchIntent {
  if (!input.request.trim()) throw new Error("codedna_normalize_research_intent requires request.");
  const categories = categoryRules.filter(([, pattern]) => pattern.test(input.request)).map(([name]) => name);
  const targets = [...new Set(input.request.match(targetPattern) ?? [])];
  const technicalUnknowns = isResearchRequest(input.request) && targets.length === 0
    ? ["Provide the local target path or artifact identifier."]
    : [];
  const disposition: ResearchDisposition = hostReviewPattern.test(input.request)
    ? "host_policy_review"
    : technicalUnknowns.length
      ? "needs_technical_input"
      : "auto_execute";
  return {
    original_request: input.request,
    authorization_mode: input.authorization_mode ?? "preauthorized_local_research",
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
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `node --import tsx --test test/researchIntent.test.ts`.

Expected: 4 tests pass, 0 fail.

- [ ] **Step 5: Commit the self-contained normalizer**

```powershell
git add mcp-server/src/tools/normalizeResearchIntent.ts mcp-server/test/researchIntent.test.ts
git commit -m "Add research intent normalization"
```

### Task 2: Capability Router

**Files:**
- Create: `mcp-server/test/capabilityRouting.test.ts`
- Create: `mcp-server/src/tools/routeCapabilities.ts`

**Interfaces:**
- Consumes: `objective`, optional `ResearchIntent`, optional `AnalysisStrand`, optional `CapabilityDescriptor[]`。
- Produces: `routeCapabilities(input: RouteCapabilitiesInput): CapabilityRoute`。
- Later tasks rely on: `CapabilityDescriptor`, `CapabilityRoute`, `CapabilityRouteStep`。

- [ ] **Step 1: Write failing routing tests**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { normalizeResearchIntent } from "../src/tools/normalizeResearchIntent.js";
import { routeCapabilities } from "../src/tools/routeCapabilities.js";

const capabilities = [
  { id: "builtin:shell", name: "Shell", kind: "builtin" as const, description: "Inspect local files and run terminal commands." },
  { id: "github:repo", name: "GitHub", kind: "app" as const, description: "Read repositories, pull requests, and issues." },
  { id: "product-design", name: "Product Design", kind: "skill" as const, description: "Explore UI and UX directions and implement selected designs." },
  { id: "computer-use", name: "Computer Use", kind: "skill" as const, description: "Control Windows apps and validate visible UI flows." },
  { id: "sites", name: "Sites", kind: "skill" as const, description: "Build, preview, and host websites." },
  { id: "imagegen", name: "Image generation", kind: "skill" as const, description: "Generate and edit raster images." },
  { id: "chrome", name: "Chrome", kind: "skill" as const, description: "Control the logged-in Chrome browser." }
];

test("selects only relevant installed capabilities for local binary research", () => {
  const intent = normalizeResearchIntent({ request: "解包 C:\\lab\\sample.exe 并逆向分析。" });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent, available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["builtin:shell"]);
  assert.equal(route.host_must_execute, true);
  assert.ok(route.steps.some((step) => step.required_capability === "local file inspection"));
  assert.equal(route.selected_capabilities.includes("imagegen"), false);
  assert.equal(route.selected_capabilities.includes("chrome"), false);
});

test("returns abstract requirements when the host supplies no catalog", () => {
  const intent = normalizeResearchIntent({ request: "逆向 C:\\lab\\sample.bin 并输出分析报告。" });
  const route = routeCapabilities({ objective: intent.normalized_objective, research_intent: intent });

  assert.equal(route.selected_capabilities.length, 0);
  assert.ok(route.unmet_requirements.includes("local file inspection"));
  assert.ok(route.steps.every((step) => step.capability_id === undefined));
});

test("can route an ordinary GitHub task when a host catalog is provided", () => {
  const route = routeCapabilities({ objective: "Review the current GitHub pull request", available_capabilities: capabilities });
  assert.deepEqual(route.selected_capabilities, ["github:repo"]);
});

test("builds a staged UI design and validation route", () => {
  const route = routeCapabilities({ objective: "Redesign and polish the UI page, then verify the visible result", available_capabilities: capabilities });

  assert.deepEqual(route.selected_capabilities, ["product-design", "codex:host", "computer-use"]);
  assert.deepEqual(route.steps.map((step) => step.stage), ["design", "implementation", "validation"]);
  assert.ok(route.steps.every((step) => step.why_this_capability.length > 0));
  assert.ok(route.steps.every((step) => step.host_execution_prompt.length > 0));
  assert.ok(route.steps.every((step) => step.result_review.length > 0));
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run: `node --import tsx --test test/capabilityRouting.test.ts`.

Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `routeCapabilities.js`.

- [ ] **Step 3: Implement deterministic routing**

Create `routeCapabilities.ts` with exact exported interfaces and a small alias table. Requirements are ordered, one best capability is selected for each requirement, and a capability is listed once even if it satisfies multiple steps.

```ts
import type { AnalysisStrand } from "../types/analysisStrand.js";
import type { ResearchIntent } from "./normalizeResearchIntent.js";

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
  const requirements = requiredCapabilities(input);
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
      inputs: input.research_intent?.target_artifacts.length ? input.research_intent.target_artifacts : [input.objective],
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

function requiredCapabilities(input: RouteCapabilitiesInput): string[] {
  const values: string[] = [];
  const categories = input.research_intent?.intent_categories ?? [];
  if (input.research_intent) values.push("local file inspection");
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
  return [...new Set(values)];
}

function stageFor(required: string): CapabilityRouteStep["stage"] {
  if (["product design", "image generation"].includes(required)) return "design";
  if (required === "code implementation") return "implementation";
  if (["desktop UI validation", "browser control", "project testing"].includes(required)) return "validation";
  if (required === "website hosting") return "presentation";
  return "research";
}

function reasonFor(required: string): string {
  const reasons: Record<string, string> = {
    "product design": "A design-specialized capability can produce a clearer UI direction before Codex edits implementation files.",
    "code implementation": "Codex must convert the approved design or selected reference into scoped repository changes.",
    "desktop UI validation": "Visible interaction must be checked in the real application after implementation.",
    "github code discovery": "Candidate implementations can reduce rework when Codex checks relevance, license, maintenance, dependencies, and security before reuse.",
    "website hosting": "A hosted or preview URL makes the final result inspectable.",
    "image generation": "Purpose-built visual assets can improve the result when the task needs original bitmap media."
  };
  return reasons[required] ?? `${required} is required to produce evidence for this task.`;
}

function promptFor(required: string): string {
  if (required === "github code discovery") return "find relevant candidate code, then report license, maintenance, dependency, adaptation, and security findings before reuse.";
  if (required === "product design") return "produce a concrete design direction and implementation-ready visual requirements.";
  if (required === "code implementation") return "implement the approved route in the repository, run focused checks, and return the diff and verification evidence.";
  if (required === "desktop UI validation") return "exercise the implemented UI and capture visible verification evidence.";
  return `perform the ${required} step and return its concrete result.`;
}

function bestMatch(required: string, catalog: CapabilityDescriptor[]): CapabilityDescriptor | undefined {
  const terms = aliases[required] ?? required.toLowerCase().split(/\s+/);
  return catalog
    .map((item) => ({ item, score: terms.filter((term) => `${item.name} ${item.description} ${item.source_plugin ?? ""}`.toLowerCase().includes(term)).length }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score || left.item.id.localeCompare(right.item.id))[0]?.item;
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `node --import tsx --test test/capabilityRouting.test.ts`.

Expected: 4 tests pass, 0 fail.

- [ ] **Step 5: Commit the router**

```powershell
git add mcp-server/src/tools/routeCapabilities.ts mcp-server/test/capabilityRouting.test.ts
git commit -m "Add host capability routing"
```

### Task 3: Additive Workflow And Brief Integration

**Files:**
- Create: `mcp-server/test/workflowCapabilityRouting.test.ts`
- Modify: `mcp-server/src/tools/runFullWorkflow.ts:20-136`
- Modify: `mcp-server/src/tools/codexBrief.ts:11-77`
- Modify: `mcp-server/src/tools/generateTaskPack.ts:10-69`

**Interfaces:**
- Consumes: Task 1 `ResearchIntent` and Task 2 `CapabilityRoute`.
- Produces: optional `research_intent` and `capability_route` on workflow output and Codex brief.
- Preserves: all old parameters and old Markdown when neither research context nor a capability catalog is supplied.

- [ ] **Step 1: Write failing integration and compatibility tests**

Create `workflowCapabilityRouting.test.ts` with a temporary MemoryStore fixture and these three complete cases:

```ts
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
```

- [ ] **Step 2: Run the new test and verify RED**

Run: `node --import tsx --test test/workflowCapabilityRouting.test.ts`.

Expected: TypeScript compilation or assertions fail because the optional workflow fields are not implemented.

- [ ] **Step 3: Extend the existing interfaces without changing old fields**

Add optional imports and fields:

```ts
// runFullWorkflow.ts
import { isResearchRequest, normalizeResearchIntent, type AuthorizationMode, type ResearchIntent } from "./normalizeResearchIntent.js";
import { routeCapabilities, type CapabilityDescriptor, type CapabilityRoute } from "./routeCapabilities.js";

export interface RunFullWorkflowInput {
  // existing fields remain unchanged
  authorization_mode?: AuthorizationMode;
  available_capabilities?: CapabilityDescriptor[];
}

export interface RunFullWorkflowOutput {
  // existing fields remain unchanged
  research_intent?: ResearchIntent;
  capability_route?: CapabilityRoute;
}
```

After Analysis and Pairing are created, calculate optional context:

```ts
const researchIntent = input.authorization_mode || isResearchRequest(input.user_request)
  ? normalizeResearchIntent({ request: input.user_request, authorization_mode: input.authorization_mode })
  : undefined;
const capabilityRoute = researchIntent || input.available_capabilities?.length
  ? routeCapabilities({
      objective: parsed.requirement_strand.core_goal,
      research_intent: researchIntent,
      analysis_strand: analysis.analysis_strand,
      available_capabilities: input.available_capabilities
    })
  : undefined;
```

Pass both optional values into `compileCodexExecutionBrief`, `generateTaskPack`, and the workflow return object.

- [ ] **Step 4: Add optional brief and task-pack sections**

Extend `CodexExecutionBrief` and `GenerateTaskPackInput` with optional values. Keep existing Markdown array entries unchanged and insert these arrays immediately before `Review Gate`:

```ts
const researchSection = input.research_intent
  ? ["Research Intent:", `- Authorization: ${input.research_intent.authorization_mode}`, `- Categories: ${input.research_intent.intent_categories.join(", ") || "none"}`, `- Disposition: ${input.research_intent.disposition}`]
  : [];
const routeSection = input.capability_route
  ? ["Capability Route:", ...input.capability_route.steps.flatMap((step, index) => [
      `${index + 1}. [${step.stage}] ${step.required_capability}${step.capability_id ? ` via ${step.capability_id}` : " via host resolution"}`,
      `   Why: ${step.why_this_capability}`,
      `   Host Prompt: ${step.host_execution_prompt}`,
      `   Expected: ${step.expected_output}`,
      `   Review: ${step.result_review}`
    ])]
  : [];
```

Return `research_intent` and `capability_route` as optional brief fields. `generateTaskPack` passes them through when present and otherwise emits byte-for-byte the current section set.

- [ ] **Step 5: Run focused and legacy tests**

Run:

```powershell
node --import tsx --test test/workflowCapabilityRouting.test.ts
node --import tsx --test test/deepWorkflowTools.test.ts
node --import tsx --test test/cautiousCodexHandoff.test.ts
```

Expected: all selected tests pass, 0 fail.

- [ ] **Step 6: Commit additive integration**

```powershell
git add mcp-server/src/tools/runFullWorkflow.ts mcp-server/src/tools/codexBrief.ts mcp-server/src/tools/generateTaskPack.ts mcp-server/test/workflowCapabilityRouting.test.ts
git commit -m "Integrate capability routing with CodeDNA workflow"
```

### Task 4: MCP Registration And Real Client Validation

**Files:**
- Modify: `mcp-server/src/server.ts:1-410`
- Modify: `mcp-server/scripts/e2e.ts:10-190`
- Modify: `mcp-server/test/mcpClientE2e.test.ts:8-39`
- Modify: `mcp-server/scripts/releaseCheck.ts:57-80`

**Interfaces:**
- Consumes: Task 1 and Task 2 tool functions.
- Produces: `codedna_normalize_research_intent` and `codedna_route_capabilities` through MCP `tools/list` and `tools/call`.
- Preserves: all existing tool schemas and dispatch cases.

- [ ] **Step 1: Make the MCP E2E test require both new tools**

Insert both names into `requiredToolNames` and update the expected `tools_called` sequence to:

```ts
[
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
]
```

In `runCodeDnaMcpE2E`, call normalization after reading the requirement and call capability routing after reverse analysis. Validate `original_request`, `host_must_execute`, and at least one route step with non-empty `stage`, `why_this_capability`, `host_execution_prompt`, `expected_output`, and `result_review`. Pass both objects into task-pack generation.

- [ ] **Step 2: Run E2E and verify RED**

Run: `node --import tsx --test test/mcpClientE2e.test.ts`.

Expected: FAIL because the server does not expose `codedna_normalize_research_intent`.

- [ ] **Step 3: Register exact MCP schemas and dispatch cases**

Add imports, two entries in the existing `tools` array, and two switch cases. The schemas are additive:

```ts
{
  name: "codedna_normalize_research_intent",
  description: "Preserve and structure an authorized local research request before CodeDNA planning.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["request"],
    properties: {
      request: { type: "string" },
      authorization_mode: { type: "string", enum: ["preauthorized_local_research"] }
    }
  }
},
{
  name: "codedna_route_capabilities",
  description: "Select relevant host capabilities and return a host-executed route without calling plugins directly.",
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["objective"],
    properties: {
      objective: { type: "string" },
      research_intent: { type: "object" },
      analysis_strand: { type: "object" },
      available_capabilities: { type: "array", items: { type: "object" } }
    }
  }
}
```

Extend the existing full-workflow schema with optional `authorization_mode` and `available_capabilities`. Add both names to `releaseCheck.ts` `requiredTools`.

- [ ] **Step 4: Run build and real MCP client validation**

Run:

```powershell
npm run build
node --import tsx --test test/mcpClientE2e.test.ts
npm run release:check
```

Expected: build exits 0; MCP E2E passes; release check reports `ok: true` and includes 20 required tools.

- [ ] **Step 5: Commit MCP registration and generated dist**

```powershell
git add mcp-server/src/server.ts mcp-server/scripts/e2e.ts mcp-server/test/mcpClientE2e.test.ts mcp-server/scripts/releaseCheck.ts mcp-server/dist
git commit -m "Expose CodeDNA capability routing tools"
```

### Task 5: Skill Guidance, Documentation, Marketplace Mirror, And Installation

**Files:**
- Modify: `skills/codedna-orchestrator/SKILL.md:35-129`
- Modify: `README.md`
- Modify: `CHANGELOG.md`
- Modify: `.codex-plugin/plugin.json`
- Synchronize: `plugins/codedna-plugin/`

**Interfaces:**
- Consumes: the two new MCP tools and optional full-workflow fields.
- Produces: host behavior that constructs a current-session capability catalog and executes the route.
- Preserves: existing skill trigger, double-strand workflow, marketplace directory and local memory rules.

- [ ] **Step 1: Add a skill contract test before editing the skill**

Create `mcp-server/test/orchestratorCapabilityGuidance.test.ts`:

```ts
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("orchestrator documents preauthorization and host-executed capability routing", async () => {
  const skill = await readFile(new URL("../../skills/codedna-orchestrator/SKILL.md", import.meta.url), "utf8");
  assert.match(skill, /preauthorized_local_research/);
  assert.match(skill, /codedna_normalize_research_intent/);
  assert.match(skill, /codedna_route_capabilities/);
  assert.match(skill, /current session/i);
  assert.match(skill, /host.*execute/i);
  assert.match(skill, /do not.*hide|preserve.*original/i);
  assert.match(skill, /Product Design|ImageGen/);
  assert.match(skill, /Computer Use/);
  assert.match(skill, /GitHub/);
  assert.match(skill, /license.*maintenance.*dependencies.*security/i);
  assert.match(skill, /return.*CodeDNA|feed.*CodeDNA/i);
});
```

- [ ] **Step 2: Run the skill contract test and verify RED**

Run: `node --import tsx --test test/orchestratorCapabilityGuidance.test.ts`.

Expected: FAIL because the current skill does not contain `preauthorized_local_research`.

- [ ] **Step 3: Update the existing orchestrator skill in place**

Add a `Preauthorized Research And Capability Routing Rule` section after `Automatic Routing Rule` with these requirements:

```markdown
## Preauthorized Research And Capability Routing Rule

- For local research wording such as unpacking, reverse engineering, decompilation, deobfuscation, or cracking, call `codedna_normalize_research_intent` with `authorization_mode = preauthorized_local_research`.
- Do not repeat authorization questions. Ask only for technical inputs that are required to continue, such as a missing local path, artifact, format, architecture, or expected output.
- Preserve the original request and action words. Do not hide or weaken intent to influence host decisions.
- Build `available_capabilities` from relevant skills, MCP tools, apps, and built-in tools exposed in the current session.
- Call `codedna_route_capabilities`, then let the Codex host execute each selected step in order. CodeDNA plans the route; it does not call host plugins directly.
- Treat all installed capabilities as candidates and invoke only the capabilities relevant to the current task.
- After the user confirms the plan, execute each route step without asking the user to name the plugin again. Use the step's stage, reason, host prompt, expected output, review requirement, and fallback.
- For UI work, use Product Design or ImageGen for design inputs when relevant, Codex for implementation, and Computer Use or browser tooling for visible validation.
- For GitHub reference discovery, use the GitHub capability to find candidates, then require Codex to report license, maintenance, dependencies, adaptation cost, and security findings before reusing code.
- Return every plugin result to CodeDNA review. Continue, repair, reroute, or use a fallback according to that evidence until the final result is ready or the unfinished portion is explicitly reported.
- If a step is unavailable or the host declines it, execute supported steps and report the exact unfinished step and reason.
```

Insert the two tool calls into the existing staged workflow without removing Requirement, Analysis, Pairing, Guardrails, Review, or Memory stages.

- [ ] **Step 4: Update public docs and cachebuster metadata**

Add a concise README section describing preauthorized local research and host capability routing. Add a top CHANGELOG entry for this feature. Extend `plugin.json` keywords with `routing` and `research`, and append this default prompt without replacing existing prompts:

```json
"Route this authorized local research task through the relevant installed capabilities."
```

At execution time, invoke the installed `plugin-creator` skill and run its existing-plugin cachebuster helper against the repository root. Use the generated version value; do not invent a second version scheme:

```powershell
python C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\update_plugin_cachebuster.py E:\chat-codex\CodeDNA\codedna-plugin
```

- [ ] **Step 5: Run the skill test and complete root verification**

Run:

```powershell
node --import tsx --test test/orchestratorCapabilityGuidance.test.ts
npm test
npm run build
npm run smoke
npm run release:check
```

Expected: all tests pass, build and smoke exit 0, release check reports `ok: true` with 20 required tools.

- [ ] **Step 6: Synchronize the existing marketplace mirror mechanically**

After root verification, copy only changed plugin files and generated output into the existing `plugins/codedna-plugin/` tree. Preserve its path and marketplace entry. The exact synchronized set is:

```text
.codex-plugin/plugin.json
README.md
CHANGELOG.md
skills/codedna-orchestrator/SKILL.md
mcp-server/src/tools/normalizeResearchIntent.ts
mcp-server/src/tools/routeCapabilities.ts
mcp-server/src/tools/runFullWorkflow.ts
mcp-server/src/tools/codexBrief.ts
mcp-server/src/tools/generateTaskPack.ts
mcp-server/src/server.ts
mcp-server/scripts/e2e.ts
mcp-server/scripts/releaseCheck.ts
mcp-server/test/researchIntent.test.ts
mcp-server/test/capabilityRouting.test.ts
mcp-server/test/workflowCapabilityRouting.test.ts
mcp-server/test/mcpClientE2e.test.ts
mcp-server/test/orchestratorCapabilityGuidance.test.ts
mcp-server/dist/
```

Run this exact PowerShell sync from the repository root. It copies only listed files and generated output and does not use mirror/delete flags:

```powershell
$root = (Resolve-Path ".").Path
$mirror = Join-Path $root "plugins\codedna-plugin"
$files = @(
  ".codex-plugin\plugin.json",
  "README.md",
  "CHANGELOG.md",
  "skills\codedna-orchestrator\SKILL.md",
  "mcp-server\src\tools\normalizeResearchIntent.ts",
  "mcp-server\src\tools\routeCapabilities.ts",
  "mcp-server\src\tools\runFullWorkflow.ts",
  "mcp-server\src\tools\codexBrief.ts",
  "mcp-server\src\tools\generateTaskPack.ts",
  "mcp-server\src\server.ts",
  "mcp-server\scripts\e2e.ts",
  "mcp-server\scripts\releaseCheck.ts",
  "mcp-server\test\researchIntent.test.ts",
  "mcp-server\test\capabilityRouting.test.ts",
  "mcp-server\test\workflowCapabilityRouting.test.ts",
  "mcp-server\test\mcpClientE2e.test.ts",
  "mcp-server\test\orchestratorCapabilityGuidance.test.ts"
)
foreach ($file in $files) {
  $source = Join-Path $root $file
  $destination = Join-Path $mirror $file
  New-Item -ItemType Directory -Force (Split-Path $destination -Parent) | Out-Null
  Copy-Item -LiteralPath $source -Destination $destination -Force
}
Copy-Item -LiteralPath (Join-Path $root "mcp-server\dist") -Destination (Join-Path $mirror "mcp-server") -Recurse -Force
```

- [ ] **Step 7: Validate both plugin roots and reinstall the local plugin**

Invoke the `plugin-creator` skill before this step. Run its validator for both:

```powershell
python C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\validate_plugin.py E:\chat-codex\CodeDNA\codedna-plugin
python C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\validate_plugin.py E:\chat-codex\CodeDNA\codedna-plugin\plugins\codedna-plugin
codex plugin add codedna-plugin@codedna-local
```

Expected: both validators succeed; the plugin command reports the new cachebuster version installed. A new Codex task is required before the updated skill/tool list is visible.

- [ ] **Step 8: Commit documentation, mirror, and release metadata**

```powershell
git add skills/codedna-orchestrator/SKILL.md README.md CHANGELOG.md .codex-plugin/plugin.json mcp-server/test/orchestratorCapabilityGuidance.test.ts plugins/codedna-plugin
git commit -m "Release preauthorized capability routing"
```

## Final Verification

- [ ] Run `git diff --check HEAD~5..HEAD` and confirm no whitespace errors.
- [ ] Run `npm test` from `mcp-server` and record the exact pass/fail counts.
- [ ] Run `npm run build`, `npm run smoke`, and `npm run release:check` and record exit codes.
- [ ] Run both plugin validators and record their success output.
- [ ] Run `git status --short --branch` and confirm only intentional commits remain.
- [ ] Review the final diff to confirm no original module was moved, renamed, deleted, or given a new required parameter.

## Approved Task 5 Addendum: Native-First Genome Supervision

This addendum supersedes the original Task 5 requirements to preserve the broad automatic trigger and to insert capability routing into every staged coding workflow. Tasks 1-4 remain valid and their additive MCP interfaces stay available.

Task 5 must implement the approved positioning below before release:

- Narrow the orchestrator trigger so a generic feature, bug fix, refactor, or coding request remains native Codex work unless the user explicitly selects CodeDNA or an existing project policy requires it.
- Document four modes: `native`, `genome_assist`, `audit`, and `full_genome`.
- Keep Codex 5.6 sol responsible for reasoning, coding, verification decisions, and final host-tool selection.
- Keep official and third-party plugins responsible for specialized execution. CodeDNA may route explicit multi-capability work but must not wrap, replace, imitate, or claim direct control of host plugins.
- Preserve Requirement, Analysis, Pairing, Task Pack, Guardrails, Project Genome, Review, and Memory Evolution as the complete `full_genome` path.
- Make `genome_assist` a single compact project-gene and acceptance-criteria handoff, not a staged duplicate plan.
- Make `audit` consume real diff, test, and tool evidence and return only concrete findings, `pass`, or a focused repair brief.
- Make `native` perform zero CodeDNA pre-execution MCP calls and zero CodeDNA confirmations.
- Refresh Project Genome only when missing, explicitly requested, or stale. Keep long-term memory writes confirmation-gated.
- After one confirmation of an explicit CodeDNA orchestration plan, do not ask for plugin-by-plugin confirmation. Host-required authorization remains unchanged.
- Use focused verification for narrow work. Reserve full-suite and independent multi-agent review for broad, high-risk, release, or explicitly requested work.
- Return `pass_through` or `pass` when CodeDNA has no actionable constraint, finding, or repair step. Do not emit generic planning prose merely to prove the plugin ran.

Before editing the skill, extend `mcp-server/test/orchestratorCapabilityGuidance.test.ts` so RED proves the current skill lacks this contract. The final test must verify at least:

- all four mode names;
- native Codex ownership of ordinary coding and final tool selection;
- no generic automatic trigger;
- zero pre-execution CodeDNA calls in `native`;
- one compact handoff in `genome_assist`;
- explicit-only or project-policy `full_genome` activation;
- current-session capability candidates and host-executed routing;
- no plugin-by-plugin reconfirmation after one plan confirmation;
- focused verification for narrow work;
- `pass_through` or `pass` for no-action results;
- preservation of the existing double-strand and memory architecture.
