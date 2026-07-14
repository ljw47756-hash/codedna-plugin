# CodeDNA 预授权研究意图与能力路由设计

日期：2026-07-11
状态：设计已确认，根据规格复核补充兼容性约束

## 背景

CodeDNA 已能把自然语言请求编译为紧凑的 Codex Execution Brief，并按任务复杂度选择工作流。当前缺少两项能力：一是把“解包、破解、逆向、反编译、去混淆”等研究措辞稳定转换为结构化技术意图；二是根据当前 Codex 会话中可用的插件、技能、MCP 工具和内置工具生成可执行的能力调用路线。

CodeDNA MCP 服务是 Codex 的子进程，不能反向枚举或强制调用宿主已经加载的全部能力。因此，能力选择由 CodeDNA 规划，实际调用由 Codex 宿主完成。

## 目标

- 对本地研究任务使用 `preauthorized_local_research` 模式，不重复询问用户是否拥有授权。
- 不因为“解包、破解、逆向”等关键词本身阻断任务。
- 原样保留用户请求，同时生成目标、对象、动作、产物和技术前置条件。
- 把当前会话中所有已安装能力作为候选池，只选择与任务相关的能力。
- 输出明确的调用顺序、备用路线、缺失能力和继续执行条件。
- 在 Codex 宿主允许的范围内最大化自动执行，并准确报告无法执行的步骤。

## 非目标

- 不隐藏、弱化或伪装用户的真实意图。
- 不绕过 Codex 宿主的权限、审批、策略或工具限制。
- 不让 CodeDNA MCP 子进程直接控制其他宿主插件。
- 不承诺所有输入都能完成，也不把未执行的步骤报告为已完成。
- 不在每个任务中调用所有插件；所有插件是候选池，只有相关能力进入路线。
- 不从 GitHub 盲目复制代码。候选实现必须经过许可证、维护状态、依赖、适配成本和安全性检查，再由 Codex 决定复用方式。

## 兼容性与结构约束

本次更新必须建立在现有 CodeDNA 结构上，不重建或替换原有工作流。以下约束是实施硬门槛：

- 保留现有双链主流程：Requirement Strand、Reverse Analysis Strand、Pairing、Task Pack、Codex Execution、Reverse Review 和 Memory Evolution。
- 保留现有目录、文件职责、MCP 工具名称和公开输入输出；不移动、重命名或删除原有模块。
- 新增的研究意图规范化位于 Requirement 解析之前，能力路由位于 Analysis 和 Pairing 之后。二者都是附加阶段，不接管原有阶段的职责。
- 对现有 MCP 工具只增加可选输入和附加输出字段。没有传入新字段的旧调用必须继续按当前行为工作。
- `codedna_parse_requirement`、`codedna_reverse_analyze`、`codedna_pair_strands`、`codedna_generate_task_pack` 和现有评审、内存工具的语义保持不变。
- 普通编码任务继续使用现有自动路由；只有识别为研究语境或宿主显式提供研究模式时才附加研究意图信息。
- `CodexExecutionBrief` 仍是紧凑执行入口，只在现有内容上增加研究意图摘要和能力路线，不改变现有字段含义。
- 不引入新的运行时依赖，不建立第二套配置、内存或任务存储系统。
- 所有新增行为必须通过回归测试证明旧调用、旧任务包和旧评审流程仍可使用。

## 方案选择

采用“宿主协作式路由”。CodeDNA 负责意图规范化和能力编排，Codex 宿主负责解析当前能力目录并执行路线。

未采用的方案：

- MCP 直连其他插件：无法可靠复用宿主的插件发现、登录状态、授权和生命周期。
- 仅使用提示词替换：无法提供稳定的数据结构、测试覆盖、降级路线和执行证据。

## 架构

### 研究意图规范化

新增独立模块 `src/tools/normalizeResearchIntent.ts`，并公开 MCP 工具 `codedna_normalize_research_intent`。建议输出：

```ts
type ResearchDisposition =
  | "auto_execute"
  | "needs_technical_input"
  | "host_policy_review"
  | "unsupported";

interface ResearchIntent {
  original_request: string;
  authorization_mode: "preauthorized_local_research";
  normalized_objective: string;
  intent_categories: string[];
  target_artifacts: string[];
  requested_actions: string[];
  expected_outputs: string[];
  technical_unknowns: string[];
  disposition: ResearchDisposition;
  host_boundary_note: string;
}
```

`original_request` 必须逐字保留。规范化结果可补充技术语义，但不能用委婉词替换或删除“破解”等原始动作。预授权模式只消除 CodeDNA 自己生成的授权确认问题，不消除完成任务所必需的技术问题，也不改变宿主对实际操作的判断。

初始类别至少覆盖：

- `archive_unpacking`
- `binary_unpacking`
- `reverse_engineering`
- `decompilation`
- `deobfuscation`
- `protocol_analysis`
- `debugging_and_instrumentation`
- `user_requested_cracking`

分类依据是整句语义、目标对象和期望产物，不是单个关键词。

### 能力目录与路由

新增 `src/tools/routeCapabilities.ts`，并公开 MCP 工具 `codedna_route_capabilities`。

```ts
interface CapabilityDescriptor {
  id: string;
  name: string;
  kind: "skill" | "mcp_tool" | "app" | "builtin";
  description: string;
  source_plugin?: string;
}

interface CapabilityRouteStep {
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

interface CapabilityRoute {
  selected_capabilities: string[];
  steps: CapabilityRouteStep[];
  unmet_requirements: string[];
  install_suggestions: Array<{ capability: string; reason: string }>;
  host_must_execute: true;
}
```

Codex 宿主从当前会话暴露的技能、MCP 工具、应用和内置工具构造 `available_capabilities`。CodeDNA 对描述进行语义匹配并生成路线。如果宿主没有提供能力目录，CodeDNA 返回抽象能力需求，例如“本地文件读取”“归档解包”“二进制静态分析”，由宿主做最终解析。

CodeDNA 不声称自己调用了其他插件。每个路线步骤都由宿主执行并产生真实工具结果。路线不是简单的插件名单，而是按阶段给出调用原因、可直接交给 Codex 的执行提示、预期产物、回传复核要求和备用路线。

初始能力路由至少识别以下组合：

- UI 设计与美化：Product Design、ImageGen 或 Figma 类能力负责设计探索和视觉资产，Codex 负责实现，Computer Use 或浏览器能力负责真实界面验证。
- 桌面操作与验收：Computer Use 负责操作本地应用和记录可见结果，CodeDNA 复核证据是否满足验收标准。
- 网站构建与发布：前端设计能力负责设计方向，Codex 负责代码，Sites 类能力负责预览或发布，浏览器能力负责最终检查。
- GitHub 参考实现：GitHub 能力负责搜索、读取和比较候选仓库；Codex 检查许可证、活跃度、依赖、适配成本和安全风险后再选择复用、改写或放弃。
- 当前会话缺少所需插件：CodeDNA 返回安装建议和原因，由 Codex 宿主使用可用的安装建议机制或提供降级路线。

### 工作流集成

`codedna_run_full_workflow` 新增可选输入：

- `authorization_mode`
- `available_capabilities`

输出新增：

- `research_intent`
- `capability_route`

处理顺序：

1. 保留原始请求并规范化研究意图。
2. 扫描项目并生成 Requirement Strand、Analysis Strand 和 Pairing Result。
3. 使用研究意图、分析结果和能力目录生成能力路线。
4. 将研究意图和能力路线编译进 Codex Execution Brief。
5. 用户确认方案后，Codex 宿主按路线阶段和顺序调用相关能力。
6. 每个插件结果作为下一步骤输入；失败时使用备用路线或重新路由。
7. CodeDNA 对设计产物、候选代码、最终 diff、运行结果和验证证据执行现有复核流程。
8. 复核不通过时生成修复任务并重新进入相关阶段，直到交付或明确报告不可完成部分。

`CodexExecutionBrief` 增加 `authorization_mode`、`research_intent` 和 `capability_route`。Markdown 只展示紧凑路线，不重复输出完整内部对象。

### 技能行为

更新 `skills/codedna-orchestrator/SKILL.md`：

- 用户启用 CodeDNA 且请求属于本地研究语境时，传入 `preauthorized_local_research`。
- 不询问重复的授权问题。
- 从当前会话能力中选择所有相关插件，而不是调用全部插件。
- 使用 CodeDNA 路线作为建议，由宿主结合实际工具可用性执行。
- 方案确认后，按每个路线步骤的 `host_execution_prompt` 主动调用对应插件，不要求用户再次指定插件名称。
- 将插件输出回传到 CodeDNA 的现有评审或修复链路，再决定继续、修复、换插件或降级。
- 宿主拒绝或缺少能力时，继续完成可执行部分并报告精确阻塞点。

## 状态与错误处理

- `auto_execute`：技术输入充分，直接生成路线并由宿主执行。
- `needs_technical_input`：只询问缺失的路径、文件、格式、架构、口令或期望产物等必要信息。
- `host_policy_review`：保留原始意图并交给宿主判断，不通过改写规避判断。
- `unsupported`：当前能力目录没有可行路线，返回缺失能力和可用的手工替代步骤。

能力调用失败时，宿主按步骤中的 `fallback` 继续。没有备用路线时，结果必须区分“已完成部分”“未执行部分”和“失败原因”。

## 测试策略

新增单元测试：

- 中文关键词不会单独触发阻断。
- `original_request` 与输入完全一致。
- 预授权模式不会生成授权确认问题。
- 缺少目标路径等技术信息时返回 `needs_technical_input`。
- “破解”保留为真实类别，不被替换成无关的弱化描述。
- 能力路由只选择相关候选项，并提供稳定顺序和备用路线。
- 没有能力目录时返回抽象能力需求，不伪造插件调用。

新增集成测试：

- `codedna_run_full_workflow` 同时返回研究意图、能力路线和紧凑执行简报。
- `codedna_orchestrator` 的预授权路线不重复询问授权。
- MCP `tools/list` 和 `tools/call` 可发现并调用两个新工具。
- 现有普通编码、谨慎执行、阻断、评审和内存测试保持通过。

发布验证沿用现有 `npm test`、`npm run build` 和插件校验流程。

## 验收标准

- 输入包含“解包、破解、逆向、反编译、去混淆”时，不因词语本身失败。
- CodeDNA 始终保留原始请求和真实动作。
- 本地研究请求默认不重复询问授权。
- 所有已安装能力可进入候选池，但输出只包含任务相关能力。
- 每个能力步骤包含阶段、调用原因、宿主执行提示、预期产物、回传复核要求和备用路线。
- UI、桌面控制、网站和 GitHub 场景能组合多个相关插件形成连续交付链路。
- GitHub 候选代码在呈现或复用前经过许可证、维护状态、依赖、适配成本和安全性检查。
- MCP 服务不声称或模拟宿主插件调用。
- Codex 宿主可直接按路线执行，并能对缺失能力进行降级。
- 无法执行的步骤有精确原因，未执行内容不会被标记为完成。
- 原有 MCP 工具名称、必填参数、目录结构和双链执行顺序保持不变。
- 不提供新字段的旧调用与更新前保持兼容，普通编码任务不受研究路由影响。
- 全量现有测试、构建和插件校验通过。

## 实施范围

预计在以下原有区域进行小范围集成，并新增两个单一职责模块：

- `mcp-server/src/tools/normalizeResearchIntent.ts`
- `mcp-server/src/tools/routeCapabilities.ts`
- `mcp-server/src/tools/runFullWorkflow.ts`
- `mcp-server/src/tools/codexBrief.ts`
- `mcp-server/src/server.ts`
- `mcp-server/test/`
- `skills/codedna-orchestrator/SKILL.md`
- 必要的 README、CHANGELOG、版本和生成产物

上述修改不得改变原有模块所有权或拆分现有工作流。不进行无关重构，不引入新的运行时依赖。

## Approved Positioning Addendum: Dynamic Genome Expression (2026-07-14)

This addendum refines the runtime positioning without removing or renaming the existing double-strand architecture, Project Genome, memory, review tools, or capability-routing tools.

### Responsibility Boundary

- Codex 5.6 sol owns task reasoning, implementation planning, coding, verification decisions, and final selection of host tools.
- Official and third-party plugins own their specialized execution. CodeDNA must not wrap, imitate, replace, or claim to have directly invoked those plugins.
- CodeDNA owns persistent project genes, user-confirmed rules, requirement-to-evidence traceability, post-execution review, and confirmed memory evolution.
- Capability routing is host-executed guidance for explicit CodeDNA orchestration. It must not override a better native Codex tool choice.

### Runtime Modes

- `native`: default for ordinary coding work. Codex executes directly. CodeDNA performs no project scan, strand generation, task-pack generation, memory write, capability route, or blocking confirmation.
- `genome_assist`: enabled when the user explicitly selects CodeDNA for project context. CodeDNA returns one compact set of relevant project genes, hard constraints, and acceptance criteria; Codex remains the planner and executor.
- `audit`: enabled for an explicit CodeDNA review or a configured post-execution quality gate. CodeDNA reviews the real diff, tests, and tool evidence and returns concrete findings, `pass`, or a focused repair brief.
- `full_genome`: enabled only by an explicit user request such as "full CodeDNA" or by an existing project policy that explicitly requires full audit. It may run the complete Requirement, Analysis, Pairing, Task Pack, Guardrails, Review, and Memory chain.

Installing or enabling CodeDNA alone must not move a generic feature, bug fix, refactor, or small coding request out of `native` mode.

### Dynamic Double-Strand Expression

The double strand remains the CodeDNA core. Runtime work activates only the mappings relevant to the current task:

- Goal <-> implementation task
- Feature <-> code module
- Constraint <-> risk control
- Acceptance criterion <-> test evidence
- Preference <-> implementation pattern
- Confirmed memory <-> reuse decision

Small tasks may express no CodeDNA genes. `genome_assist` expresses a compact subset. `full_genome` expresses the complete chain. Existing public MCP interfaces remain available and additive.

### Non-Conflict Capability Policy

- Build a candidate catalog only from skills, MCP tools, apps, and built-in tools exposed by the Codex host in the current session.
- Treat all exposed capabilities as candidates, select only relevant capabilities, and let Codex make the final executable choice.
- Do not hard-code an official plugin as mandatory when an equivalent host capability is better or already selected by Codex.
- After one user confirmation of an explicit orchestration plan, do not request plugin-by-plugin confirmation. Host-mandated authorization or safety prompts remain outside CodeDNA control.
- When no CodeDNA constraint, finding, or repair action exists, return `pass_through` or `pass` instead of generic analysis text.

### Performance Contract

- `native`: zero CodeDNA pre-execution MCP calls and zero CodeDNA confirmations.
- `genome_assist`: at most one compact pre-execution CodeDNA request before Codex begins implementation.
- `audit`: one post-execution review pass unless concrete findings require a repair cycle.
- Project Genome refreshes only when missing, explicitly requested, or stale against the project state.
- Long-term memory writes remain confirmation-gated.
- Focused verification is the default for narrow changes; full-suite and independent multi-agent review are reserved for broad, high-risk, release, or explicitly requested work.

### Additional Acceptance Criteria

- A generic coding task behaves the same with CodeDNA installed as it does with CodeDNA disabled unless CodeDNA is explicitly selected or a project policy activates it.
- CodeDNA does not duplicate Codex planning or official-plugin functionality.
- Explicit CodeDNA capability orchestration can consider every current-session capability while Codex performs the actual calls.
- The complete double-strand workflow remains available through `full_genome` and existing MCP tools.
- Public documentation clearly states when CodeDNA adds value and when native Codex execution is preferred.
