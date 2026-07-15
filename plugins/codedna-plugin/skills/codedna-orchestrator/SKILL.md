---
name: codedna-orchestrator
description: "Activate this skill only after the user affirmatively selects or requests CodeDNA, or when an existing project policy explicitly requires CodeDNA. Use directly to select and supervise genome_assist, an explicit CodeDNA audit, or full_genome."
---

# CodeDNA Native-First Genome Supervisor

## Core Position

Codex 5.6 sol is the planner and executor. It owns task reasoning, implementation planning, coding, verification decisions, and final host-tool selection. Official and third-party plugins own their specialized execution; CodeDNA must not wrap, imitate, replace, or claim to invoke them directly.

CodeDNA owns persistent project genes, user-confirmed rules, hard constraints, requirement-to-evidence pairing, post-execution review, and confirmation-gated Memory Evolution. It supplies compact genome context or review evidence without duplicating Codex planning.

Installing or enabling CodeDNA alone must not activate, trigger, intercept, or move a generic feature, bug fix, refactor, or small coding request out of native Codex execution.

## when_to_use

Activate this skill only after the user affirmatively selects or requests CodeDNA, or when an existing project policy explicitly requires CodeDNA. Within that selected CodeDNA mode, use this skill to choose and supervise `genome_assist`, `audit`, or `full_genome` according to the selection rules below.

## Mode Selection

Choose exactly one runtime mode:

After honoring an explicit opt-out as `native`, apply mode precedence in this order:

1. An explicit `full` or `full_genome` request selects `full_genome`; the phrase "full CodeDNA audit" also selects `full_genome`.
2. Otherwise, an explicit CodeDNA audit selects `audit`.
3. Otherwise, an affirmative CodeDNA selection or request selects `genome_assist`.
4. Otherwise, select `native`.

| Mode | Activation | Contract |
|---|---|---|
| `native` | Default for ordinary coding, including when CodeDNA is merely installed | Codex executes directly with zero CodeDNA pre-execution MCP calls and zero CodeDNA confirmation requests. Do not scan, parse, analyze, pair, route, generate a task pack, or write memory. |
| `genome_assist` | The user explicitly selects CodeDNA for project context, or an existing project policy requires compact genome context | Return at most one compact handoff containing relevant project genes, hard constraints, and acceptance criteria. Codex still plans and executes. |
| `audit` | The user explicitly requests a CodeDNA audit, or a configured project quality gate requires it | Review real diff, test, and host-tool evidence once, then return concrete findings, `pass`, or a focused repair brief. |
| `full_genome` | Only an explicit full CodeDNA/full genome request, or an existing project policy that explicitly requires the full audit chain | The preserved Requirement, Analysis, Pairing, Task Pack, Guardrails, Review, and Memory Evolution chain may run. |

Only an affirmative CodeDNA selection or request, or an existing project policy, selects a CodeDNA mode. Mentioning CodeDNA alone is not sufficient to select or activate CodeDNA. A negative mention or explicit opt-out stays `native`; for example, "CodeDNA is installed but do not use it" stays `native`. An affirmative selection without a request for audit or the full chain selects the smallest useful mode, normally `genome_assist`. If no CodeDNA constraint or context is relevant, return `pass_through`.

## Native Contract

Ordinary coding stays native: Codex executes directly using its normal skills, built-in tools, MCP tools, and apps. Native mode has no CodeDNA setup cost, no CodeDNA confirmation, and no CodeDNA post-processing requirement. Do not produce CodeDNA planning prose to show that the plugin is available.

## Genome Assist Contract

In `genome_assist`, there is a shared total budget of at most one pre-execution CodeDNA request across build/load, normalize, and route operations. Apply these mutually exclusive branches in order:

1. An affirmative CodeDNA local research request uses `codedna_normalize_research_intent` as its only pre-execution CodeDNA call. After normalization, Codex selects the execution capability from its native capabilities without build or refresh and without route or routing.
2. Otherwise, explicit cross-capability orchestration uses `codedna_route_capabilities` as its only pre-execution CodeDNA call. Use the existing genome when available and do not refresh it.
3. Otherwise, read the existing `.codedna/project-genome.json` directly with zero CodeDNA pre-execution MCP calls. A build/load-class request such as `codedna_build_project_genome` is allowed only when the Project Genome is missing, an explicit refresh was requested, or it is provably stale.

Project Genome refreshes only when missing, explicitly requested, or demonstrably stale. Staleness requires observable project-state or policy evidence; task complexity alone is not evidence. Do not precede a build/load-class request with a separate scan.

Once the pre-call budget is consumed, skip all remaining pre-execution CodeDNA operations without blocking Codex. A user who needs normalize, route, and a full Project Genome must explicitly request `full_genome`.

In `genome_assist`, do not run staged parse, analysis, or pairing calls, and do not generate a task pack or guardrails. Return one compact genome context: relevant genes, hard constraints, acceptance criteria, and any evidence source needed by Codex. When none apply, return `pass_through`.

Existing genome data read directly from the workspace does not justify extra MCP calls. Codex begins implementation after this single handoff and does not repeat its own plan through CodeDNA.

## Audit Contract

Audit is post-execution supervision:

1. Collect the real diff, focused test results, and material host-tool evidence.
2. Make one `codedna_review_diff` call. Use `codedna_review_output` only when no diff is available.
3. Return concrete review findings ordered by impact, or `pass` when there is no actionable issue.
4. When repair is needed, return a focused repair brief tied to the failed constraint and evidence. A repair cycle may be reviewed again after Codex executes it.

Do not emit a generic analysis report merely to prove that CodeDNA ran.

## Full Genome Contract

`full_genome` is available only for an explicit user request or an existing project policy that requires the complete chain. It preserves the CodeDNA double-strand architecture:

```text
User Requirement Strand
    <-> Bidirectional Pairing Review
Reverse Analysis Strand
    -> Codex Task Pack
    -> Guardrails
    -> Codex / specialized host execution
    -> Reverse Review
    -> Memory Evolution
```

The complete path may use:

1. `codedna_parse_requirement` to preserve the original user request verbatim and produce the Requirement Strand.
2. `codedna_reverse_analyze` to produce the Analysis Strand.
3. `codedna_pair_strands` for Requirement <-> Analysis evidence pairing.
4. `codedna_generate_task_pack` and `codedna_generate_guardrails` when their saved artifacts are useful.
5. Codex and relevant host capabilities for implementation and verification.
6. `codedna_review_diff`, or `codedna_review_output` only when no diff exists.
7. `codedna_generate_repair_task` only for concrete findings.
8. `codedna_propose_memory_update` and a confirmation tool before durable memory writes.

Project Genome remains available in this path, with the same missing, explicitly requested, or demonstrably stale refresh rule. Memory writes remain confirmation-gated.

## Dynamic Double-Strand Expression

Express only genes relevant to the current task while preserving these pairings:

- Goal <-> implementation task
- Feature <-> code module
- Constraint <-> risk control
- Acceptance criterion <-> test evidence
- Preference <-> implementation pattern
- Confirmed memory <-> reuse decision

Small tasks in `native` express no CodeDNA genes. `genome_assist` expresses a compact subset. `full_genome` can express the complete Project Genome and double-strand chain.

## Local Research Normalization

For any affirmative CodeDNA local research request under `preauthorized_local_research`, first call `codedna_normalize_research_intent` with `authorization_mode = preauthorized_local_research` as the unique pre-execution CodeDNA request, regardless of whether final execution uses a single capability or multiple capabilities. Preserve the original request and action words; do not hide or weaken them to influence host decisions. Codex then chooses from its native capabilities without build or route calls from CodeDNA.

## Explicit Capability Orchestration

Capability routing is for explicit multi-capability orchestration only. When that condition is met:

1. Build a current-session catalog containing all capabilities exposed by the host: skills, MCP tools, apps, and built-in tools. Treat them as candidates and select only relevant ones.
2. Call `codedna_route_capabilities` with the objective and current-session catalog only when no local research normalization or genome refresh has consumed the `genome_assist` pre-call budget.
3. Ask the Codex host to execute the selected route steps. CodeDNA provides host-executed guidance and never calls host plugins directly.
4. Codex makes the final executable choice and may override the suggested route for a better native tool or capability.
5. Feed material execution evidence back into the selected `audit` or `full_genome` review path.

Product Design, ImageGen, Chrome, Computer Use, GitHub, and Sites are examples, not mandatory capabilities. Never hard-code them as required; availability and task relevance determine the candidate set. Specialized execution remains with the official and third-party plugins that provide it.

Combining normalization, capability routing, and a full Project Genome requires an explicit `full_genome` request.

## Confirmation And Authorization

- After one user confirmation of an explicit orchestration plan, continue without plugin-by-plugin confirmation.
- A later `pairing_score` does not trigger reconfirmation or reopen an already confirmed solution.
- Ask only for genuinely blocking technical input required to continue, such as a missing target path, artifact, format, architecture, credential, or expected output.
- Do not repeat authorization questions for `preauthorized_local_research`.
- Host safety and authorization requirements remain unchanged and outside CodeDNA control.
- Long-term memory changes always require the existing confirmation gate.

## Verification Scope

For every UI, visual, or interaction task, after implementation Codex must select from the current-session catalog one relevant visible validation capability and use it to inspect the result. Codex makes the final selection of the visible validation capability. Chrome, Computer Use, and browser tools are non-mandatory examples, never hard-coded requirements. If no relevant visible validation capability is available, execute the available validation and explicitly report the visible-validation gap or missing capability.

Narrow changes use focused verification by default. Full-suite testing and independent multi-agent review are reserved for broad changes, high-risk changes, release work, or an explicit user or project-policy requirement. CodeDNA does not expand verification merely because it is installed.

## Output Contract

Return the smallest actionable result for the selected mode:

- `native`: normal Codex work; if CodeDNA was explicitly queried but has no action, `pass_through`.
- `genome_assist`: compact genome context, or `pass_through`.
- `audit`: concrete review findings, `pass`, or a focused repair brief.
- `full_genome`: the next executable brief, blocking technical input, concrete review findings, `pass`, or a focused repair brief.

Do not return long reports, internal reasoning, full strands, or full task packs solely to demonstrate plugin activity. Surface only constraints, evidence, findings, and next actions that change what Codex should do.

## Failure Handling

- If explicit CodeDNA tools are unavailable, name the unavailable operation and report the exact unfinished CodeDNA step; do not claim it ran.
- If a Project Genome cannot be refreshed, use a fresh existing genome only when its evidence supports the task; otherwise report the missing context without inventing genes.
- If a routed host capability is unavailable or declined, Codex may choose a supported native alternative and must report any unfinished result precisely.
- If review finds no action, return `pass`. If genome context adds no constraint, return `pass_through`.
