# CodeDNA Project Genetic Memory Kernel Design

Date: 2026-07-16

Status: Approved in conversation; pending written-spec review

Target release: `0.2.0`

Storage schema: `kernel.v1`

## 1. Product Positioning

CodeDNA becomes a project evolution and causal genetic-memory kernel. It does not plan implementation, review code correctness, generate test plans, route tools, or control other Codex plugins.

Its core promise is:

> CodeDNA does not make a project remember everything. It makes the project remember why it became what it is today.

The responsibility boundary is strict:

- Codex owns reasoning, planning, implementation, verification, and selection of installed tools and plugins.
- Superpowers and other workflow plugins own their development processes.
- Official and third-party plugins own specialized execution such as browser control, computer control, design, GitHub, and document work.
- CodeDNA owns confirmed project genes, phenotype evidence, causal lineage, deterministic expression, and explicit mutation decisions.

CodeDNA never invokes another plugin, predicts which plugin Codex should use, or depends on another plugin's names, versions, schemas, or installation state. Codex remains free to use every capability available in the host after CodeDNA has expressed applicable project genes.

## 2. Scope

### 2.1 First-generation scope

Release `0.2.0` implements project-level genetics deeply before adding broader inheritance:

- one stable identity per project;
- a confirmed project genotype;
- a separate phenotype evidence chain;
- immutable mutation proposals and decisions;
- Git-aware branch inheritance and causal lineage;
- deterministic, bounded gene expression;
- local durable storage, recovery, privacy, and migration from legacy CodeDNA data.

### 2.2 Deferred scope

The following are deliberately deferred:

- user-wide preference genetics;
- inheritance across unrelated projects;
- team or cloud synchronization;
- semantic or vector retrieval;
- automatic learning from conversations;
- autonomous mutation acceptance;
- cross-plugin orchestration;
- generic planning, review, scoring, test planning, and repair loops.

Project-level records must include sufficient authority and provenance fields to support later user-level and cross-project layers without changing the `kernel.v1` event envelope.

## 3. Goals and Non-goals

### 3.1 Goals

- Preserve only confirmed, inheritable project knowledge as active genes.
- Separate observed project facts from rules the project must inherit.
- Explain every active gene through authority, evidence, lineage, and Git ancestry.
- Keep ordinary Codex work native and fast.
- Let an initialized project inherit relevant genes without requiring the user to mention CodeDNA on every substantive task.
- Make corruption, stale writes, replay, and concurrent mutation safe and detectable.
- Reject secrets and avoid storing full source, diffs, logs, or conversations.
- Remain independent of Codex model upgrades and the official plugin catalog.

### 3.2 Non-goals

- CodeDNA is not a second agent, planner, reviewer, or policy engine for every task.
- CodeDNA does not control, wrap, imitate, or claim to invoke other plugins.
- CodeDNA does not retain all project history or all chat history.
- CodeDNA does not infer active genes directly from observations.
- CodeDNA does not resolve genuine genetic conflicts with timestamps, confidence scores, or model judgment.
- Merely installing or enabling CodeDNA does not change a generic Codex task.

## 4. Chosen Architecture

### 4.1 Decision

Use an immutable, hash-chained causal event ledger as the only authoritative state. Use disposable checkpoints and expression indexes for fast reads. Use Git ancestry as an applicability predicate. Do not introduce SQLite, a vector database, embeddings, or a second workflow engine in `0.2.0`.

This architecture was chosen over:

- mutable JSON documents, which cannot safely preserve lineage, replay protection, or concurrent updates;
- SQLite as the source of truth, which is durable but makes causal history and portable verification less explicit;
- Git-native memory commits, which would pollute the user's source history and make private local memory difficult to erase;
- vector retrieval, which is nondeterministic and unnecessary for a small structured genotype.

### 4.2 Logical components

The kernel is divided into focused components:

1. **Project identity** resolves a stable project UUID and storage root.
2. **Ledger** validates and appends immutable causal events.
3. **Payload store** stores content-addressed structured payloads separately from the event chain.
4. **Genotype reducer** rebuilds confirmed gene state from the ledger.
5. **Phenotype reducer** rebuilds observations and evidence references.
6. **Expression engine** performs deterministic filtering and bounded projection.
7. **Mutation service** validates proposals, authority, replay protection, and lifecycle transitions.
8. **Recovery service** quarantines corrupt tails and rebuilds disposable state.
9. **Legacy importer** converts old CodeDNA memory into observations and unconfirmed candidates.
10. **MCP adapter** exposes exactly four public tools.

Each component depends on typed kernel interfaces rather than MCP request objects. Existing useful scanner, atomic-write, and evidence-extraction code may be adapted behind these boundaries.

## 5. Double-chain Genetic Model

### 5.1 Genotype chain

The genotype contains only user-confirmed, inheritable project genes. A gene has this logical shape:

```ts
interface ProjectGene {
  gene_id: string;
  semantic_key: string;
  kind: "hard_constraint" | "contract" | "decision" | "invariant" | "preference";
  statement: string;
  scope: GeneScope;
  expression_predicates: ExpressionPredicates;
  regulates: string[];
  authority: GeneAuthority;
  status: "active" | "recessive" | "superseded" | "revoked" | "erased";
  lineage: GeneLineage;
  evidence_refs: string[];
  git_anchor: string | null;
  created_event_id: string;
}
```

Required semantics:

- `gene_id` is immutable and unique.
- `semantic_key` identifies the project concept governed by the gene.
- `statement` is concise, structured text rather than a copied source fragment.
- `scope` can target the whole project, paths, modules, interfaces, or task domains.
- `expression_predicates` use structured exact predicates; they are not prompts.
- `regulates` names domains such as API, persistence, UI, security, performance, or testing contracts.
- `authority` records who explicitly confirmed the mutation and under which project policy.
- `lineage` records parents, replacement relationships, and causal proposal and decision events.
- `git_anchor` restricts branch inheritance when Git is available.

Only an accepted mutation can create or change an effective genotype state.

### 5.2 Phenotype chain

The phenotype contains observations and evidence about what the project currently is or did. Examples include:

- languages, frameworks, modules, and dependency boundaries;
- public interfaces and persistence structures;
- test, build, UI, security, and performance evidence;
- changed paths and Git commit anchors;
- hashes and concise structured summaries supplied by existing Codex or Superpowers evidence.

Observations never become active genes automatically. They may support a mutation candidate, but `codedna_propose_mutation` and `codedna_decide_mutation` remain required before genotype changes.

### 5.3 Mutation bridge

A mutation proposal bridges phenotype evidence and genotype change. It is immutable and binds:

- a proposal ID and proposal hash;
- the expected ledger head and sequence;
- a proposal action: introduce, supersede, revoke, or erase;
- target `semantic_key` and optional target gene;
- the full candidate gene payload when introducing or superseding;
- explicit relationships to existing genes, such as extends, compatible-with, conflicts-with, or supersedes;
- evidence references and Git anchor;
- the authority statement that would permit a decision.

A decision must provide the exact proposal ID, proposal hash, and expected ledger head. A stale, edited, replayed, previously rejected, or already decided proposal is rejected without changing state.

## 6. Gene Lifecycle and Inheritance

### 6.1 Lifecycle

- `proposed`: represented by a mutation proposal, not yet part of the effective genotype.
- `active`: confirmed and applicable to the current lineage.
- `recessive`: confirmed but not applicable to the current branch or expression context.
- `superseded`: explicitly replaced by a confirmed successor.
- `revoked`: intentionally stopped; payload and history remain for explanation.
- `erased`: sensitive payload physically removed while a tombstone and non-sensitive chain metadata remain.

The decision operations are:

- `accept` for an introduction proposal;
- `reject` for any pending proposal;
- `supersede` for a proposal that names both the replaced gene and its successor;
- `revoke` for a proposal that names the target gene and reason;
- `erase` for a proposal that names the target payload and deletion authority.

No operation edits an existing event or gene in place.

### 6.2 Git inheritance

When Git is available, a gene is branch-applicable only if its `git_anchor` is an ancestor of the current HEAD. A branch-specific gene remains recessive outside descendants of that anchor. Multiple worktrees that share the project marker share one local project ledger; the exclusive writer lock prevents lost updates.

After branches merge, compatible genes can co-exist. Contradictory genes are never resolved by newest timestamp, synthetic score, or model preference:

- conflicting hard constraints produce a compact conflict result;
- other ambiguous conflicts require an explicit mutation decision;
- a replacement wins only through an explicit `supersede` relationship;
- overlapping active genes with the same `semantic_key` are rejected at mutation time unless their predicates are demonstrably disjoint.

Conflict detection is structural rather than semantic inference. Genes with the same `semantic_key`, overlapping predicates, and different canonical constraint payloads conflict unless an accepted mutation recorded an explicit compatibility or supersession relationship. Canonically identical genes may be coalesced in expression while preserving all provenance. The expression engine never asks a model to decide whether two natural-language statements mean the same thing.

For a non-Git project, `git_anchor` is null and project-global inheritance still works. The kernel reports `lineage_degraded` because branch applicability cannot be proven.

## 7. Durable Storage

### 7.1 Locations

The default stable storage root is:

```text
%LOCALAPPDATA%\CodeDNA\kernel\projects\<project-id>\
```

`CODEDNA_DATA_DIR` may override the root. The project repository contains only the identity marker and optional managed instruction:

```text
.codedna/project.json
```

The marker contains the project UUID, schema version, and continuous-inheritance setting. It contains no genes, evidence, source, secrets, or user identity. Moving a project preserves its identity. Git worktrees or clones that intentionally share the marker identify the same project lineage on a machine.

The stable store layout is:

```text
projects/<project-id>/
  ledger/
    events-000001.jsonl
    head.json
  checkpoints/
  indexes/
    expression-v1.json
    phenotype-v1.json
  payloads/
    <sha256>.json
  quarantine/
  backups/
  project.lock
```

Only ledger events are authoritative. Checkpoints and indexes are disposable and rebuildable.

Every payload is wrapped in an envelope with a random immutable `payload_id` before hashing. Identical statements therefore do not share one erasable payload object. Physical erasure of one gene cannot remove content still referenced by another gene or observation.

### 7.2 Event envelope

Every event includes:

```ts
interface LedgerEvent {
  event_id: string;
  sequence: number;
  event_type: string;
  project_id: string;
  previous_event_hash: string | null;
  payload_hash: string;
  git_anchor: string | null;
  recorded_at: string;
  schema_version: "kernel.v1";
  event_hash: string;
}
```

Canonical JSON and SHA-256 are used for payload and event hashing. `event_hash` is calculated over the canonical event envelope excluding the `event_hash` field itself. Sequence and chain position define ordering; timestamps are explanatory metadata and never determine precedence.

Event types cover project initialization, phenotype observation, mutation proposal, mutation acceptance or rejection, supersession, revocation, erasure, checkpoint creation, legacy import, and recovery.

### 7.3 Write protocol

Every mutation or observation write follows this protocol:

1. Acquire an exclusive project lock with owner identity, nonce, and bounded lease.
2. Read and verify the current ledger head and expected head supplied by the caller.
3. Validate the event transition and sensitive-data policy.
4. Write and fsync any content-addressed payload.
5. Append a complete event record and fsync the ledger segment.
6. Atomically replace `head.json`.
7. Rebuild or update disposable indexes.
8. Release the lock.

A process may reclaim an expired lock only after validating its lease and owner state. Writes are short and do not hold a lock while scanning a project or calling Git.

The atomic replacement of `head.json` is the transaction commit point. A failure before that replacement leaves the old state authoritative; any appended event beyond the committed head is uncommitted tail data. A failure after the replacement reports the mutation or observation as committed even if index maintenance failed, and includes `index_degraded` so a later explicit write or recovery can rebuild the index. Unreferenced payloads left by a pre-commit crash are quarantined and removed during the next explicit recovery or write.

Erasure first commits a tombstone event and then removes the target payload. If a crash occurs between those steps, recovery completes the deletion before exposing the project state.

### 7.4 Recovery

Read-only expression validates the head and required index but never performs recovery writes; it returns `degraded_pass_through` when repair is needed. Before an explicit observation or mutation write, the kernel performs recovery under the project lock when the ledger tail is incomplete or corrupt:

1. verifies the committed event named by `head.json` and finds the last fully valid committed event;
2. moves corrupt, incomplete, or uncommitted records beyond that head into `quarantine/` without modifying them;
3. restores the last valid committed head;
4. rebuilds checkpoints and indexes;
5. appends a recovery event containing only non-sensitive diagnostics.

No recovery, layout creation, migration, or index rewrite occurs merely because the MCP server starts.

## 8. Deterministic Gene Expression

`codedna_express_genes` is a read-only projection. It does not call a model, network, scanner, test runner, or another plugin, and it never writes storage.

The caller supplies structured task context:

- project root and current Git HEAD;
- task kind and operations;
- relevant paths and modules;
- regulated domains such as API, data, UI, security, or performance.

Expression performs these steps in order:

1. Resolve the project marker and read the current ledger head and expression index.
2. Filter to confirmed, non-revoked genotype records.
3. Verify Git ancestry or report degraded non-Git lineage.
4. Match exact project, branch, path, module, task, and `regulates` predicates.
5. Detect overlapping semantic conflicts.
6. Sort deterministically by gene-kind priority, scope specificity, `semantic_key`, and `gene_id`.
7. Load only the selected content-addressed payloads.
8. Return at most 12 genes and at most 6 KB of serialized expression content.

Hard constraints are never silently truncated. If applicable hard constraints alone exceed the bound, the tool returns `hard_constraint_overflow` with compact IDs and asks the host to narrow task paths or modules. The response still stays within 6 KB.

The result status is one of:

- `expressed`: relevant genes were returned;
- `pass_through`: the project is initialized but no gene applies;
- `needs_observation`: no project genome exists;
- `conflict`: unresolved applicable genes contradict each other or exceed the hard-constraint bound;
- `degraded_pass_through`: storage or lineage could not be read safely, with a compact diagnostic.

Every expressed gene includes why it matched, its authority, provenance, lineage, evidence references, and conflict state. It never includes implementation steps, suggested architecture, host execution prompts, tool routes, test plans, generic reviews, or task packs.

## 9. Public Product Surface

### 9.1 One skill

The plugin exposes exactly one public skill, `codedna-project-genetics`. It teaches Codex only the four genetic actions and their activation rules. All legacy orchestration, requirement capture, reverse analysis, pairing, task pack, review, repair, test planning, routing, and memory-evolution skills leave the public package.

### 9.2 Four MCP tools

The MCP server exposes exactly these tools through `tools/list`:

1. `codedna_express_genes`
   - Read-only bounded expression for a structured task context.
   - Never scans, writes, plans, reviews, or selects tools.

2. `codedna_observe_project`
   - Explicit initial sequencing or milestone/post-task phenotype observation.
   - May perform a bounded project scan only when requested.
   - May consume existing Codex or Superpowers evidence supplied by the host.
   - Records observations and returns mutation candidates, but cannot activate genes.

3. `codedna_propose_mutation`
   - Creates one immutable proposal bound to evidence and the current ledger head.
   - Performs schema, conflict, size, authority, and sensitive-data validation.
   - Does not change the effective genotype.

4. `codedna_decide_mutation`
   - The sole genotype write gate.
   - Accepts `accept`, `reject`, `supersede`, `revoke`, or `erase` only when consistent with the immutable proposal action.
   - Rejects stale heads, modified hashes, replay, and invalid lifecycle transitions.

Legacy MCP functions may survive temporarily as unexported internal migration helpers, but they do not appear in `tools/list` and are not callable by their old names.

## 10. Activation and Continuous Inheritance

### 10.1 Default behavior

- Plugin installation alone is silent.
- An uninitialized project causes no startup scan or write.
- Ordinary questions, file inspection, and trivial text-only edits do not trigger CodeDNA.
- CodeDNA does not run an automatic post-task review or memory update.
- Explicit CodeDNA genetic requests activate the single skill and the relevant tool only.

### 10.2 Opt-in continuous inheritance

During explicit project initialization, the user may enable continuous inheritance once. The initializer records the setting in `.codedna/project.json` and adds a minimal, delimited managed instruction to the project's supported Codex instruction file:

```text
<!-- codedna:inheritance:start -->
For substantive implementation in this project, call codedna_express_genes once before editing. Skip questions and trivial text-only changes. Do not call other CodeDNA tools unless explicitly requested.
<!-- codedna:inheritance:end -->
```

The managed instruction is written to the project-root `AGENTS.md`, the Codex project-instruction file. Existing instruction content is preserved byte-for-byte outside the managed block. An explicit request to disable continuous inheritance is handled by the single CodeDNA skill as a bounded marker and managed-block edit; it removes only that block and changes the marker setting, without deleting the genome or invoking a genetic tool.

A substantive task can add at most one read-only expression call before Codex proceeds normally. Observation and mutation tools never run automatically at task completion.

### 10.3 User intent and confirmations

Statements such as "以后都遵循这条规则" or "把这个作为项目长期约束" are explicit mutation authority for that rule in the current turn. Codex may call propose and decide in sequence without asking the same confirmation again.

An observation, an implementation outcome, or a model inference is not confirmation. A pending proposal never blocks normal Codex work unless a project owner has separately enabled an explicit hard genetic gate.

## 11. End-to-end Data Flows

### 11.1 Project birth

1. The user explicitly initializes CodeDNA.
2. `codedna_observe_project` creates or resolves the project UUID and performs one bounded initial sequencing.
3. The phenotype ledger records structured observations.
4. The tool returns seed mutation candidates.
5. Codex proposes selected candidates through `codedna_propose_mutation`.
6. Explicitly approved candidates are decided through `codedna_decide_mutation`.
7. The first confirmed genotype becomes available for future expression.

### 11.2 Substantive implementation task

1. Explicit activation or continuous-inheritance policy causes one `codedna_express_genes` call.
2. CodeDNA returns applicable genes, provenance, and conflicts within the response bound.
3. Codex independently plans the task and selects any available official or third-party plugins.
4. CodeDNA performs no automatic follow-up call.

### 11.3 Project evolution

1. At an explicit milestone, `codedna_observe_project` records new phenotype evidence.
2. The observation may return mutation candidates.
3. Candidates remain inert until proposed and decided.
4. An accepted decision appends causal ledger events and rebuilds the expression index.

### 11.4 Genetic removal

1. The user identifies a gene to replace, revoke, or erase.
2. Codex creates a proposal with the target and reason.
3. The user's explicit instruction authorizes the matching decision.
4. CodeDNA appends the transition and preserves explainable lineage; erasure additionally removes the sensitive payload.

## 12. Privacy and Data Minimization

- Never store complete source files, complete diffs, full logs, complete conversations, credentials, or arbitrary tool output.
- Store bounded structured observations, paths, commit anchors, hashes, concise statements, and evidence references.
- Apply secret-pattern and high-risk credential detection before writing any payload.
- A rejected sensitive request writes only a sanitized `rejected_sensitive_payload` event; it does not hash or preserve the rejected secret.
- Gene statements, evidence summaries, arrays, and payloads have explicit byte and item limits enforced before ledger append.
- Physical erasure removes the payload while retaining a tombstone sufficient to validate the chain and prove authorized deletion.
- Local data stays under the stable storage root and is not transmitted by CodeDNA.

## 13. Failure Semantics

- Expression is fail-open: unreadable storage, unavailable Git lineage, or a damaged index produces a compact degraded result and Codex may continue.
- Observation and mutation writes are atomic at the ledger-head boundary: a pre-commit failure leaves the previous head authoritative, while a post-commit index failure reports a committed result with `index_degraded` rather than inviting an unsafe retry.
- A stale proposal or head is rejected with the current head ID so the host can re-read and explicitly re-propose.
- A corrupt ledger tail is reported during expression and is quarantined and recovered from the last valid committed event before the next explicit observation or mutation write.
- An unresolved hard conflict is reported, not silently resolved. By default CodeDNA does not control whether Codex continues.
- No exception path may trigger a project scan, mutation, or storage rewrite during server startup.

## 14. Legacy Migration

Legacy `project-genome.json`, memory files, review data, synthetic case libraries, and workflow artifacts do not become active genes automatically.

Migration occurs only during an explicit initialization or observation request:

1. Leave recognized legacy files unchanged and create a timestamped read-only rollback manifest containing only paths, sizes, hashes, and schema identifiers; do not duplicate raw legacy content.
2. Parse useful confirmed-looking records into `legacy_import` phenotype observations.
3. Record source path, source hash, and legacy schema as provenance without copying complete source or logs.
4. Return possible genes as unconfirmed mutation candidates.
5. Require proposal and explicit decision before activation.
6. Leave legacy files unchanged until the new ledger and indexes verify successfully.

Synthetic routing scores, generated requirement strands, generated analysis strands, task packs, and generic review summaries are not trusted as genetic authority. They may be archived but cannot drive runtime expression.

## 15. Performance Contract

### 15.1 Ordinary native work

When CodeDNA is not explicitly activated and continuous inheritance is not applicable:

- zero CodeDNA MCP calls;
- zero CodeDNA project scans;
- zero CodeDNA storage reads or writes;
- zero CodeDNA subagents;
- byte-identical CodeDNA storage before and after the task.

### 15.2 Expression work

An expression call may read only:

- the project marker;
- ledger head metadata;
- the expression index;
- Git ancestry needed for filtered candidates;
- at most 12 selected payloads.

It may not scan the project, call a model or network, run tests, select tools, or write any file.

Release benchmark requirements:

- fixture with 10,000 genes;
- response of at most 12 genes and 6 KB;
- local `p95 <= 500 ms` after normal process startup;
- no full project or repository-history scan;
- deterministic byte-equivalent normalized result for identical inputs and state.

Initial observation is explicitly requested and may be slower. It must report scanned file count, skipped count, elapsed time, and truncation state.

## 16. Verification Strategy

### 16.1 Unit and property tests

- canonical serialization and SHA-256 event chaining;
- tamper detection for event and payload changes;
- genotype and phenotype reducer determinism;
- lifecycle transition validity;
- proposal replay, stale-head, edited-hash, and repeated-decision rejection;
- scope overlap and conflict detection;
- branch ancestry, merge, recessive, superseded, revoked, and erased behavior;
- secret rejection and payload limits;
- deterministic expression ordering and output bounds.

### 16.2 Storage fault tests

- concurrent writers cannot lose updates;
- lock expiry cannot allow two valid heads;
- crashes before payload append, event append, head replacement, index update, and erasure completion recover correctly;
- corrupt or truncated JSONL tails are quarantined;
- missing or corrupt indexes rebuild without changing ledger history;
- startup alone creates and changes no files.

### 16.3 Integration and black-box tests

- MCP `tools/list` returns exactly the four approved tools.
- The plugin package exposes exactly one public skill.
- Legacy public tool names are unavailable.
- Installing the plugin but not selecting it produces zero CodeDNA calls and byte-identical storage for representative ordinary prompts.
- Continuous inheritance produces at most one expression call for representative substantive tasks and none for representative questions or trivial edits.
- Expression output contains no planning, review, routing, task-pack, or test-plan fields.
- Installing, updating, or removing unrelated official plugins does not alter CodeDNA schemas or results.
- A real project can initialize, express, observe, mutate, supersede, revoke, erase, recover, and migrate end to end.

### 16.4 Release verification

- Type checks, unit tests, integration tests, fault tests, migration tests, privacy tests, and performance benchmarks pass.
- Root source and marketplace mirror match through a normalized per-file SHA manifest.
- Manifest, package, server, and cachebuster versions agree on `0.2.0`.
- The plugin is reinstalled through the supported Codex plugin development flow.
- The installed cache exposes one skill and four MCP tools.
- The old `0.1.14` cache remains available for rollback until `0.2.0` acceptance completes.
- Independent architecture, security, performance, and release reviews find no unresolved blocking issue.

## 17. Implementation Boundaries

### 17.1 Keep and adapt

- typed project-genome concepts, rewritten around stable gene IDs and provenance;
- bounded project scanning primitives for explicit observation;
- changed-file and evidence primitives that produce structured phenotype facts;
- atomic file replacement patterns, extended with a ledger, checksums, locks, and recovery;
- compact deterministic retrieval ideas that do not rely on synthetic scoring.

### 17.2 Retire from the public product

- requirement capture and reverse-analysis strands;
- pairing gates and synthetic coverage scores;
- full workflow orchestration;
- capability routing and host execution prompts;
- generic code review, output review, repair briefs, and test planning;
- task packs and Codex execution briefs;
- automatic memory updates;
- the eight legacy specialist skills and dormant pre-task hooks;
- synthetic benchmark case counts as a release-quality signal.

The implementation must not preserve old public APIs merely for compatibility. `0.2.0` is an intentional pre-1.0 breaking release. Useful internal parsing code may remain only when it supports legacy migration or explicit phenotype observation.

## 18. Acceptance Criteria

The design is complete when all of the following are true:

- CodeDNA is accurately described as a project genetic-memory kernel rather than an autonomous workflow.
- The authoritative state is an immutable hash-chained ledger with separately erasable payloads.
- Genotype and phenotype are separate, and observations cannot silently mutate genes.
- Every active gene has stable identity, scope, authority, evidence, lineage, and commit applicability.
- Only `codedna_decide_mutation` can change effective genotype state.
- Expression is deterministic, read-only, bounded to 12 genes and 6 KB, and meets the local performance budget.
- Unselected native Codex work causes zero CodeDNA calls and zero storage changes.
- Continuous inheritance adds at most one pre-edit expression call to substantive tasks and no automatic tail workflow.
- CodeDNA exposes one skill and four tools and contains no public planning, review, routing, or task-pack surface.
- Other installed plugins remain independently selectable by Codex and are neither enumerated nor controlled by CodeDNA.
- Legacy data imports only as observations and unconfirmed candidates.
- Sensitive payloads are rejected or physically erasable without invalidating chain verification.
- Branch inheritance, conflicts, concurrency, corruption recovery, migration, mirror parity, rollback, and installed-package behavior are verified before release.

## 19. Future Generations

After project-level genetics is stable in real use, later specifications may add:

1. user-level genes that are explicitly confirmed and scoped separately from projects;
2. opt-in inheritance between related projects through signed export/import bundles;
3. team authority and multi-party mutation decisions;
4. privacy-preserving synchronization;
5. phenotype evidence adapters for additional tools without granting CodeDNA control over those tools.

These features must build on the same causal ledger and explicit mutation boundary. They must not weaken project isolation, deterministic expression, or the native Codex performance contract.
