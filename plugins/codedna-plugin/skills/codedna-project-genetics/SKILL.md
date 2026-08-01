---
name: codedna-project-genetics
description: Use when the user explicitly asks to initialize, express, observe, remember, replace, revoke, or erase CodeDNA project genetics, or when a project AGENTS.md continuous-inheritance block requires one pre-edit gene expression call. Do not use for ordinary questions, trivial text edits, generic planning, generic review, testing, or tool selection.
---

# CodeDNA Project Genetics

Treat CodeDNA as durable project genetic memory, not as a planner or executor. Use exactly one genetic action at a time unless an explicit current-turn statement such as "remember this rule for this project" authorizes proposing and deciding the same mutation in sequence.

| Intent | Action |
| --- | --- |
| A substantive implementation is covered by continuous inheritance | Call `codedna_express_genes` once before editing. Apply returned genes as constraints, then let Codex plan, select tools, implement, and verify normally. |
| The user asks to initialize, capture a milestone, import legacy memory, or repair storage | Call `codedna_observe_project` once with the matching mode. |
| The user states a concrete long-term project rule or lifecycle change | Call `codedna_propose_mutation`. A proposal is inert. |
| The user explicitly accepts, rejects, supersedes, revokes, or erases the exact pending proposal | Call `codedna_decide_mutation` with its exact ID, hash, head, and current authority. |

For an explicit request to disable continuous inheritance, remove only the delimited CodeDNA block in the root `AGENTS.md` and set `.codedna/project.json` `continuous_inheritance` to `false`. Do not call a genetic tool and do not delete the genome.

Do not call observation or mutation tools automatically after a task. Do not duplicate Codex planning, generic correctness checks, testing strategy, or host capability selection. Do not invoke or recommend other plugins on CodeDNA's behalf.

Reject requests for ongoing or automatic observation, including "observe everything" or "observe after every task." A valid observation is one bounded, current-turn `initialize`, `milestone`, `post_task`, or `recover` action with explicit scope.

Handle expression results narrowly:

- `expressed`: apply only the returned genes relevant to the current task.
- `pass_through` or `degraded_pass_through`: continue with native Codex behavior.
- `needs_observation`: continue natively unless the user explicitly asks to initialize.
- `conflict`: present the compact conflict, stop before editing and await user resolution; do not select a winner or call another CodeDNA tool automatically.

Never treat observations, imported records, or proposals as active genes. Only an exact accepted decision may change effective project genetics.
