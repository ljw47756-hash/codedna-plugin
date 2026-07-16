# CodeDNA Project Genetic Memory Kernel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace CodeDNA's orchestration and review workflow with a thin, durable, deterministic project genetic-memory kernel that exposes one skill and four MCP tools without slowing native Codex work.

**Architecture:** The authoritative state is an immutable SHA-256 event ledger with separately erasable content-addressed payloads. Reducers build disposable genotype, phenotype, and expression indexes; four small tool adapters expose explicit observe, propose, decide, and read-only expression operations. The repository root remains the development source, while `plugins/codedna-plugin` becomes a generated minimal marketplace package verified by per-file hashes.

**Tech Stack:** Node.js 20+, TypeScript 5.8 strict ESM, Node built-in `node:test`, MCP SDK 1.13, esbuild, Git CLI, JSONL, SHA-256, Codex plugin CLI, Python plugin-creator validation helpers.

## Global Constraints

- Implement the approved design in `docs/superpowers/specs/2026-07-16-project-genetic-memory-kernel-design.md` without restoring retired workflow behavior.
- Project-level genetics only; user-wide, cross-project, team, cloud, vector, embedding, and semantic-model memory are out of scope.
- Expose exactly one public skill: `codedna-project-genetics`.
- Expose exactly four MCP tools: `codedna_express_genes`, `codedna_observe_project`, `codedna_propose_mutation`, and `codedna_decide_mutation`.
- CodeDNA must never plan implementation, review generic code correctness, generate tests or task packs, route host capabilities, invoke another plugin, or depend on another plugin's catalog.
- Server startup performs zero filesystem writes, zero project scans, and zero migration work.
- Unselected native Codex work performs zero CodeDNA calls and leaves CodeDNA storage byte-identical.
- Expression is read-only, model-free, network-free, scan-free, deterministic, at most 12 genes, at most 6,144 serialized bytes, and local `p95 <= 500 ms` against 10,000 indexed genes.
- Default stable root is `%LOCALAPPDATA%\CodeDNA\kernel\projects\<project-id>\`; `CODEDNA_DATA_DIR` overrides the `CodeDNA\kernel` root.
- `.codedna/project.json` contains identity and inheritance settings only; stable genes and evidence never live in the repository.
- Only `codedna_decide_mutation` changes effective genotype state.
- Observations and legacy records remain phenotype evidence or mutation candidates until explicitly proposed and decided.
- Use canonical JSON plus SHA-256. Sequence and hash-chain order are authoritative; timestamps never resolve precedence.
- Do not add runtime dependencies beyond `@modelcontextprotocol/sdk`; use Node built-ins for hashing, locking, Git processes, and atomic I/O.
- Keep the tracked runtime bundle to `mcp-server/dist/server.js`; remove stale compiled modules before every build.
- Treat `0.2.0` as an intentional breaking release and preserve installed `0.1.14` cache for rollback until final acceptance.
- One writer at a time. Parallel agents may inspect or review, but only the active implementation agent edits the worktree.
- Every implementation task follows red-green-refactor, runs its focused tests, and commits before the next task starts.

## Locked File Structure

Create these focused kernel files:

```text
mcp-server/src/kernel/
  constants.ts          Fixed schema, byte, item, and timing limits.
  types.ts              Ledger, gene, observation, mutation, index, and result contracts.
  canonicalJson.ts      Stable JSON serialization and SHA-256 helpers.
  sensitiveData.ts      Credential detection and bounded-payload validation.
  projectIdentity.ts    Project marker, stable data root, and managed AGENTS.md block.
  projectLock.ts        Exclusive lock file, lease validation, and stale-lock reclaim.
  ledger.ts             Payload envelopes, event append, head commit, read, and verification.
  recovery.ts           Tail quarantine, orphan cleanup, and pending erasure completion.
  reducers.ts           Two-pass genotype and phenotype event reduction.
  indexes.ts            Disposable expression/phenotype index build, read, and write.
  gitLineage.ts         Injected ancestry contract and Git CLI implementation.
  expression.ts         Exact predicate filtering, structural conflicts, ordering, and bounds.
  mutationService.ts    Immutable proposal and sole decision-state transition service.
  observer.ts           Explicit bounded project sequencing and evidence normalization.
  legacyImport.ts       Read-only legacy manifest and candidate conversion.
mcp-server/src/tools/
  expressGenes.ts       MCP input validation and expression adapter.
  observeProject.ts     MCP input validation and observation adapter.
  proposeMutation.ts    MCP input validation and proposal adapter.
  decideMutation.ts     MCP input validation and decision adapter.
  toolCatalog.ts        Four literal MCP definitions and dispatch map.
```

Create these focused tests and scripts:

```text
mcp-server/test/helpers/kernelFixture.ts
mcp-server/test/kernelContracts.test.ts
mcp-server/test/projectIdentity.test.ts
mcp-server/test/ledgerDurability.test.ts
mcp-server/test/ledgerRecovery.test.ts
mcp-server/test/genomeReducers.test.ts
mcp-server/test/mutationLifecycle.test.ts
mcp-server/test/geneExpression.test.ts
mcp-server/test/observationMigration.test.ts
mcp-server/test/mcpKernelE2e.test.ts
mcp-server/test/pluginSurface.test.ts
mcp-server/test/nativeZeroInterference.test.ts
mcp-server/test/thinPackage.test.ts
mcp-server/scripts/benchmarkKernel.ts
mcp-server/scripts/blackBoxCodex.ts
scripts/sync-plugin-mirror.mjs
scripts/verify-plugin-mirror.mjs
skills/codedna-project-genetics/SKILL.md
```

The new files above replace the legacy workflow source, tests, skills, hooks, case corpus, examples, and multi-file compiled output listed in Task 11.

---

### Task 1: Lock Kernel Contracts, Canonical Hashing, and Privacy Limits

**Files:**
- Create: `mcp-server/src/kernel/constants.ts`
- Create: `mcp-server/src/kernel/types.ts`
- Create: `mcp-server/src/kernel/canonicalJson.ts`
- Create: `mcp-server/src/kernel/sensitiveData.ts`
- Create: `mcp-server/test/kernelContracts.test.ts`

**Interfaces:**
- Produces: `KERNEL_SCHEMA_VERSION`, fixed payload limits, `canonicalJson(value)`, `sha256Canonical(value)`, `detectSensitiveData(value)`, `assertPayloadBounds(value, limits)`, and all shared kernel types.
- Consumes: Node built-in `crypto` and UTF-8 byte measurement only.

- [ ] **Step 1: Write failing contract tests**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import { detectSensitiveData, assertPayloadBounds } from "../src/kernel/sensitiveData.js";
import { MAX_GENE_STATEMENT_BYTES } from "../src/kernel/constants.js";

test("canonical JSON sorts object keys and preserves array order", () => {
  assert.equal(canonicalJson({ z: 1, nested: { b: 2, a: 1 }, items: [2, 1] }),
    '{"items":[2,1],"nested":{"a":1,"b":2},"z":1}');
  assert.equal(sha256Canonical({ b: 2, a: 1 }), sha256Canonical({ a: 1, b: 2 }));
});

test("sensitive detection reports classes without echoing secret text", () => {
  const input = "Authorization: Bearer ghp_1234567890abcdefghijklmnop";
  const matches = detectSensitiveData(input);
  assert.deepEqual(matches.map((item) => item.kind), ["github_token"]);
  assert.doesNotMatch(JSON.stringify(matches), /ghp_1234567890/);
});

test("gene statements enforce an exact UTF-8 byte limit", () => {
  assert.doesNotThrow(() => assertPayloadBounds("x".repeat(MAX_GENE_STATEMENT_BYTES), {
    label: "gene.statement",
    max_bytes: MAX_GENE_STATEMENT_BYTES
  }));
  assert.throws(() => assertPayloadBounds("x".repeat(MAX_GENE_STATEMENT_BYTES + 1), {
    label: "gene.statement",
    max_bytes: MAX_GENE_STATEMENT_BYTES
  }), /gene\.statement exceeds 512 bytes/);
});
```

- [ ] **Step 2: Run the test and confirm the missing-module failure**

Run: `node --import tsx --test test/kernelContracts.test.ts` from `mcp-server`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `src/kernel/canonicalJson.js`.

- [ ] **Step 3: Add exact constants and shared contracts**

```ts
export const KERNEL_SCHEMA_VERSION = "kernel.v1" as const;
export const MAX_EXPRESSED_GENES = 12;
export const MAX_EXPRESSION_BYTES = 6_144;
export const MAX_GENE_STATEMENT_BYTES = 512;
export const MAX_SEMANTIC_KEY_BYTES = 128;
export const MAX_OBSERVATION_SUMMARY_BYTES = 1_024;
export const MAX_EVENT_PAYLOAD_BYTES = 65_536;
export const MAX_ARRAY_ITEMS = 64;
export const LOCK_LEASE_MS = 15_000;
export const LEDGER_SEGMENT_EVENT_LIMIT = 10_000;

export type GeneKind = "hard_constraint" | "contract" | "decision" | "invariant" | "preference";
export type GeneStatus = "active" | "recessive" | "superseded" | "revoked" | "erased";
export type ProposalAction = "introduce" | "supersede" | "revoke" | "erase";
export type MutationDecision = "accept" | "reject" | "supersede" | "revoke" | "erase";
export type GeneRelationshipType = "extends" | "compatible_with" | "conflicts_with" | "supersedes";

export interface LedgerHead {
  sequence: number;
  event_id: string;
  event_hash: string;
  segment: string;
}

export interface LedgerEvent {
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

export interface GeneScope {
  paths: string[];
  modules: string[];
}

export interface ExpressionPredicates {
  task_kinds: string[];
  operations: string[];
}

export interface GeneRelationship {
  gene_id: string;
  type: GeneRelationshipType;
}

export interface ProjectGene {
  gene_id: string;
  semantic_key: string;
  kind: GeneKind;
  statement: string;
  scope: GeneScope;
  expression_predicates: ExpressionPredicates;
  regulates: string[];
  authority: { type: "explicit_user" | "project_policy"; actor_ref: string; confirmation_ref: string };
  status: GeneStatus;
  lineage: { parent_gene_ids: string[]; relationships: GeneRelationship[]; payload_hashes: string[] };
  evidence_refs: string[];
  git_anchor: string | null;
  created_event_id: string;
}
```

Add these remaining interfaces in `types.ts`. Use snake_case fields at the MCP boundary and the same names internally to eliminate conversion drift.

```ts
export interface ProjectMarker {
  schema_version: "kernel.v1";
  project_id: string;
  continuous_inheritance: boolean;
  created_at: string;
}

export interface PayloadEnvelope<T> {
  payload_id: string;
  schema_version: "kernel.v1";
  value: T;
}

export interface EvidenceRef {
  evidence_id: string;
  kind: "project_scan" | "git" | "test" | "build" | "ui" | "performance" | "host" | "legacy";
  summary: string;
  paths: string[];
  sha256: string | null;
  git_anchor: string | null;
}

export interface Observation {
  observation_id: string;
  fact_type: string;
  summary: string;
  paths: string[];
  evidence_refs: EvidenceRef[];
  git_anchor: string | null;
  created_event_id: string;
}

export interface GeneDraft {
  gene_id: string;
  semantic_key: string;
  kind: GeneKind;
  statement: string;
  scope: GeneScope;
  expression_predicates: ExpressionPredicates;
  regulates: string[];
  relationships: GeneRelationship[];
  evidence_refs: string[];
  git_anchor: string | null;
}

export interface MutationCandidate extends GeneDraft {
  source: "observation" | "legacy_import" | "explicit_user";
}

export interface MutationProposal {
  proposal_id: string;
  proposal_hash: string;
  project_id: string;
  expected_head: string;
  action: ProposalAction;
  semantic_key: string;
  candidate_gene: GeneDraft | null;
  target_gene_id: string | null;
  relationships: GeneRelationship[];
  evidence_refs: string[];
  git_anchor: string | null;
  created_event_id: string;
}

export interface GeneIndexRecord {
  gene_id: string;
  semantic_key: string;
  kind: GeneKind;
  status: GeneStatus;
  scope: GeneScope;
  expression_predicates: ExpressionPredicates;
  regulates: string[];
  relationships: GeneRelationship[];
  git_anchor: string | null;
  payload_hash: string;
  constraint_hash: string;
}

export interface ExpressionIndex {
  schema_version: "kernel.v1";
  project_id: string;
  source_head_hash: string;
  genes: GeneIndexRecord[];
}

export interface PhenotypeIndex {
  schema_version: "kernel.v1";
  project_id: string;
  source_head_hash: string;
  observations: Array<Pick<Observation, "observation_id" | "fact_type" | "paths" | "git_anchor">>;
}

export interface TaskContext {
  task_kind: string;
  operations: string[];
  paths: string[];
  modules: string[];
  regulates: string[];
}

export interface ExpressedGene {
  gene_id: string;
  semantic_key: string;
  kind: GeneKind;
  statement: string;
  match_reasons: string[];
  authority: ProjectGene["authority"];
  lineage: ProjectGene["lineage"];
  evidence_refs: string[];
  git_anchor: string | null;
  conflict_state: "clear" | "coalesced";
}

export interface ExpressGenesResult {
  status: "expressed" | "pass_through" | "needs_observation" | "conflict" | "degraded_pass_through";
  code: string | null;
  project_id: string | null;
  ledger_head: string | null;
  genes: ExpressedGene[];
  conflicts: Array<{ semantic_key: string; gene_ids: string[]; total: number; ids_sha256: string }>;
  diagnostics: string[];
}

export interface ObserveProjectResult {
  status: "observed" | "recovered" | "rejected_sensitive_payload";
  project_id: string;
  ledger_head: string;
  observations: Observation[];
  mutation_candidates: MutationCandidate[];
  scan: { scanned_files: number; skipped_files: number; truncated: boolean; elapsed_ms: number };
  recovery: { recovered: boolean; quarantined_count: number; completed_erasure_count: number } | null;
}

export interface ProposeMutationResult {
  status: "proposed" | "rejected_sensitive_payload";
  proposal_id: string | null;
  proposal_hash: string | null;
  ledger_head: string;
  diagnostics: string[];
}

export interface DecideMutationResult {
  status: "accepted" | "rejected" | "superseded" | "revoked" | "erased";
  proposal_id: string;
  affected_gene_ids: string[];
  ledger_head: string;
  index_degraded: boolean;
}
```

- [ ] **Step 4: Implement canonical hashing and sanitized sensitivity detection**

```ts
import { createHash } from "node:crypto";

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("Canonical JSON rejects non-finite numbers.");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  throw new Error(`Canonical JSON rejects ${typeof value}.`);
}

export function sha256Canonical(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}
```

In `sensitiveData.ts`, detect private-key headers, OpenAI-style keys, GitHub tokens, Slack tokens, Google keys, bearer tokens, database URLs with passwords, and credential assignments. Return only `{ kind, field_path }`; never return the matched value. Validate strings, arrays, object depth, item count, and UTF-8 bytes before any payload write.

- [ ] **Step 5: Run focused tests and commit**

Run: `node --import tsx --test test/kernelContracts.test.ts`
Expected: 3 tests PASS.

```powershell
git add mcp-server/src/kernel mcp-server/test/kernelContracts.test.ts
git commit -m "feat: define genetic kernel contracts"
```

---

### Task 2: Add Stable Project Identity and Opt-in Continuous Inheritance

**Files:**
- Create: `mcp-server/src/kernel/projectIdentity.ts`
- Create: `mcp-server/test/projectIdentity.test.ts`
- Create: `mcp-server/test/helpers/kernelFixture.ts`

**Interfaces:**
- Consumes: `ProjectMarker`, `KERNEL_SCHEMA_VERSION`.
- Produces: `resolveKernelDataRoot(env, home)`, `readProjectMarker(project_root)`, `initializeProjectIdentity(input, deps)`, `setContinuousInheritance(project_root, enabled)`, `projectStorageRoot(data_root, project_id)`.

- [ ] **Step 1: Write failing identity and managed-block tests**

```ts
test("read-only marker lookup does not create project files", async () => {
  const fixture = await createKernelFixture();
  assert.equal(await readProjectMarker(fixture.project_root), null);
  assert.deepEqual(await readdir(fixture.project_root), []);
  await fixture.cleanup();
});

test("initialization creates a stable UUID marker and managed AGENTS block", async () => {
  const fixture = await createKernelFixture();
  await writeFile(join(fixture.project_root, "AGENTS.md"), "# Existing instructions\n", "utf8");
  const marker = await initializeProjectIdentity({
    project_root: fixture.project_root,
    continuous_inheritance: true
  }, { random_uuid: () => "11111111-1111-4111-8111-111111111111", now: () => "2026-07-16T00:00:00.000Z" });
  assert.equal(marker.project_id, "11111111-1111-4111-8111-111111111111");
  assert.match(await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"), /codedna:inheritance:start/);
  assert.match(await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"), /^# Existing instructions/);
  await fixture.cleanup();
});

test("disabling inheritance removes only the managed block", async () => {
  const fixture = await initializedKernelFixture({ continuous_inheritance: true });
  await setContinuousInheritance(fixture.project_root, false);
  assert.equal(await readFile(join(fixture.project_root, "AGENTS.md"), "utf8"), "# Existing instructions\n");
  assert.equal((await readProjectMarker(fixture.project_root))?.continuous_inheritance, false);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm missing exports**

Run: `node --import tsx --test test/projectIdentity.test.ts`
Expected: FAIL because `projectIdentity.ts` and fixture helpers do not exist.

- [ ] **Step 3: Implement stable identity and byte-preserving managed instructions**

```ts
export const INHERITANCE_BLOCK = `<!-- codedna:inheritance:start -->
For substantive implementation in this project, call codedna_express_genes once before editing. Skip questions and trivial text-only changes. Do not call other CodeDNA tools unless explicitly requested.
<!-- codedna:inheritance:end -->`;

export function resolveKernelDataRoot(env: NodeJS.ProcessEnv, home: string): string {
  if (env.CODEDNA_DATA_DIR) return resolve(env.CODEDNA_DATA_DIR);
  const local = env.LOCALAPPDATA || join(home, "AppData", "Local");
  return join(local, "CodeDNA", "kernel");
}

export function projectStorageRoot(dataRoot: string, projectId: string): string {
  return join(resolve(dataRoot), "projects", projectId);
}
```

Implement marker writes through a same-directory temporary file plus atomic rename. Reject a marker whose schema is not `kernel.v1` or whose `project_id` is not a UUID. Add and remove the exact delimited block by string indexes, preserving all bytes outside the block. Initialization is the only operation allowed to create `.codedna/project.json`; read-only lookup returns `null` on `ENOENT`.

- [ ] **Step 4: Run focused tests and commit**

Run: `node --import tsx --test test/projectIdentity.test.ts`
Expected: 3 tests PASS.

```powershell
git add mcp-server/src/kernel/projectIdentity.ts mcp-server/test/projectIdentity.test.ts mcp-server/test/helpers/kernelFixture.ts
git commit -m "feat: add stable project identity"
```

---

### Task 3: Implement Locked Ledger Appends and the Head Commit Boundary

**Files:**
- Create: `mcp-server/src/kernel/projectLock.ts`
- Create: `mcp-server/src/kernel/ledger.ts`
- Create: `mcp-server/test/ledgerDurability.test.ts`

**Interfaces:**
- Consumes: project storage root, canonical hashing, `LedgerEvent`, `LedgerHead`, payload bounds.
- Produces: `ProjectLock.withLock(fn)`, `LedgerStore.readHead()`, `LedgerStore.readCommittedEvents()`, `LedgerStore.readPayload(hash)`, `LedgerStore.append(input)`, and `LedgerStore.verifyCommittedChain()`.

- [ ] **Step 1: Write failing durability tests**

```ts
test("append writes a unique payload envelope and a verifiable hash chain", async () => {
  const fixture = await initializedKernelFixture();
  const store = fixture.ledger();
  const first = await store.append({ event_type: "project_initialized", payload: { marker: "v1" }, expected_head: null, git_anchor: null });
  const second = await store.append({ event_type: "observation_recorded", payload: { summary: "TypeScript project" }, expected_head: first.head.event_hash, git_anchor: "abc123" });
  assert.equal(second.head.sequence, 2);
  assert.equal((await store.readCommittedEvents())[1].previous_event_hash, first.head.event_hash);
  assert.equal((await store.verifyCommittedChain()).valid, true);
  assert.notEqual(first.payload_hash, second.payload_hash);
  await fixture.cleanup();
});

test("a stale expected head cannot append", async () => {
  const fixture = await initializedKernelFixture();
  const store = fixture.ledger();
  const first = await store.append({ event_type: "project_initialized", payload: {}, expected_head: null, git_anchor: null });
  await assert.rejects(() => store.append({ event_type: "observation_recorded", payload: {}, expected_head: "stale", git_anchor: null }), /STALE_LEDGER_HEAD/);
  assert.equal((await store.readHead())?.event_hash, first.head.event_hash);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm the missing ledger failure**

Run: `node --import tsx --test test/ledgerDurability.test.ts`
Expected: FAIL with missing `projectLock.ts` or `ledger.ts`.

- [ ] **Step 3: Implement exclusive locking and durable append order**

```ts
export interface AppendEventInput {
  event_type: string;
  payload: unknown | ((event_id: string) => unknown);
  expected_head: string | null;
  git_anchor: string | null;
  after_commit?: (head: LedgerHead) => Promise<void>;
}

export interface AppendEventResult {
  event: LedgerEvent;
  head: LedgerHead;
  payload_hash: string;
  post_commit_degraded: boolean;
}

export class LedgerStore {
  async append(input: AppendEventInput): Promise<AppendEventResult> {
    return this.lock.withLock(async () => {
      const current = await this.readHead();
      if ((current?.event_hash ?? null) !== input.expected_head) throw new Error("STALE_LEDGER_HEAD");
      const eventId = this.random_uuid();
      const payloadValue = typeof input.payload === "function" ? input.payload(eventId) : input.payload;
      const payloadEnvelope = { payload_id: this.random_uuid(), schema_version: KERNEL_SCHEMA_VERSION, value: payloadValue };
      const payloadHash = sha256Canonical(payloadEnvelope);
      await this.write_payload_and_fsync(payloadHash, payloadEnvelope);
      const eventWithoutHash = this.next_event(current, input, payloadHash, eventId);
      const event = { ...eventWithoutHash, event_hash: sha256Canonical(eventWithoutHash) };
      await this.append_event_and_fsync(event);
      const head = { sequence: event.sequence, event_id: event.event_id, event_hash: event.event_hash, segment: this.segment_for(event.sequence) };
      await this.atomic_write_head(head);
      let postCommitDegraded = false;
      try { await input.after_commit?.(head); } catch { postCommitDegraded = true; }
      return { event, head, payload_hash: payloadHash, post_commit_degraded: postCommitDegraded };
    });
  }
}
```

Implement `ProjectLock` with `open(lockPath, "wx")`, `{ pid, nonce, acquired_at, expires_at }`, a 15-second lease, and atomic stale-lock reclaim through rename. Use `FileHandle.sync()` for payloads and JSONL segments. `head.json` replacement is the only commit point. The event hash excludes `event_hash`; the payload hash covers a random `payload_id`, so identical content is independently erasable.

Create storage layout only inside the first explicit writer lock: `ledger/`, `checkpoints/`, `indexes/`, `payloads/`, `quarantine/`, and `backups/`. Start with `ledger/events-000001.jsonl`, rotate after exactly 10,000 committed events, and read sorted segment numbers. Keep `head.json` under `ledger/` and `project.lock` at the project storage root. Assert after the first append that all paths stay under the UUID project root and that server construction alone creates none of them.

- [ ] **Step 4: Run focused tests and commit**

Run: `node --import tsx --test test/ledgerDurability.test.ts`
Expected: 2 tests PASS.

```powershell
git add mcp-server/src/kernel/projectLock.ts mcp-server/src/kernel/ledger.ts mcp-server/test/ledgerDurability.test.ts
git commit -m "feat: add durable genetic ledger"
```

---

### Task 4: Add Recovery, Quarantine, Concurrency, and Erasure Primitives

**Files:**
- Create: `mcp-server/src/kernel/recovery.ts`
- Create: `mcp-server/test/ledgerRecovery.test.ts`
- Modify: `mcp-server/src/kernel/ledger.ts`
- Modify: `mcp-server/src/kernel/projectLock.ts`
- Modify: `mcp-server/test/helpers/kernelFixture.ts`

**Interfaces:**
- Consumes: committed head, sorted ledger segments, payload directory, lock.
- Produces: `recoverLedgerForWrite(store)`, `removeCommittedPayloads(hashes)`, fault injection names `after_payload_sync`, `after_event_sync`, `after_head_commit`, and `after_erasure_commit`.

- [ ] **Step 1: Write crash, corruption, and concurrency tests**

```ts
test("an event appended before a failed head replacement is quarantined", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_event_sync" });
  await assert.rejects(() => fixture.ledger().append({ event_type: "project_initialized", payload: {}, expected_head: null, git_anchor: null }), /INJECTED_FAILURE/);
  fixture.clear_failpoint();
  const committed = await fixture.ledger().append({ event_type: "project_initialized", payload: {}, expected_head: null, git_anchor: null });
  assert.equal(committed.head.sequence, 1);
  assert.equal((await fixture.quarantine_files()).length, 1);
  await fixture.cleanup();
});

test("two writers using one head produce one commit and one stale rejection", async () => {
  const fixture = await initializedKernelFixture();
  const initial = await fixture.ledger().append({ event_type: "project_initialized", payload: {}, expected_head: null, git_anchor: null });
  const attempts = await Promise.allSettled(["a", "b"].map((summary) => fixture.ledger().append({
    event_type: "observation_recorded", payload: { summary }, expected_head: initial.head.event_hash, git_anchor: null
  })));
  assert.equal(attempts.filter((item) => item.status === "fulfilled").length, 1);
  assert.equal(attempts.filter((item) => item.status === "rejected").length, 1);
  await fixture.cleanup();
});

test("read-only verification reports corruption without writing recovery files", async () => {
  const fixture = await initializedKernelFixture();
  await fixture.seed_one_event();
  await fixture.append_raw_ledger_text("{broken\n");
  const before = await fixture.storage_digest();
  assert.equal((await fixture.ledger().verifyCommittedChain()).tail_state, "corrupt_uncommitted_tail");
  assert.equal(await fixture.storage_digest(), before);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm recovery failures**

Run: `node --import tsx --test test/ledgerRecovery.test.ts`
Expected: FAIL because fault injection and recovery are not implemented.

- [ ] **Step 3: Implement recovery under the writer lock**

```ts
export interface RecoveryResult {
  recovered: boolean;
  restored_head: LedgerHead | null;
  quarantined_paths: string[];
  removed_orphan_payloads: string[];
  completed_erasure_hashes: string[];
}

export async function recoverLedgerForWrite(store: RecoveryStore): Promise<RecoveryResult> {
  const head = await store.read_head();
  const scan = await store.scan_segments_to_head(head);
  const quarantined = await store.quarantine_and_truncate_tail(scan.tail_records);
  const referenced = new Set(scan.committed_events.map((event) => event.payload_hash));
  const orphaned = (await store.list_payload_hashes()).filter((hash) => !referenced.has(hash));
  await store.quarantine_orphan_payloads(orphaned);
  const pendingErasure = await store.pending_erasure_hashes(scan.committed_events);
  await store.remove_payload_hashes(pendingErasure);
  return {
    recovered: quarantined.length > 0 || orphaned.length > 0 || pendingErasure.length > 0,
    restored_head: head,
    quarantined_paths: quarantined,
    removed_orphan_payloads: orphaned,
    completed_erasure_hashes: pendingErasure
  };
}
```

Recovery must trust only the event named by atomic `head.json`; complete records after that event are uncommitted. Copy tail bytes to a uniquely named quarantine file, fsync it, then atomically replace the segment with the committed prefix. Never run this path from a read-only expression call or server startup.

Modify `LedgerStore.append` so it checks `expected_head` against the committed head visible before recovery while holding the lock. If recovery changes storage, append a sanitized `ledger_recovered` event first and use its head as the previous hash for the caller's event. This makes recovery causal without treating an uncommitted tail as state. If a crash commits the recovery event but not the caller's event, return the current head in the error and require a fresh call; never replay the caller's payload automatically.

- [ ] **Step 4: Run focused tests and commit**

Run: `node --import tsx --test test/ledgerDurability.test.ts test/ledgerRecovery.test.ts`
Expected: all durability and recovery tests PASS.

```powershell
git add mcp-server/src/kernel mcp-server/test/ledgerRecovery.test.ts mcp-server/test/helpers/kernelFixture.ts
git commit -m "feat: recover genetic ledger writes"
```

---

### Task 5: Build Deterministic Reducers and Disposable Indexes

**Files:**
- Create: `mcp-server/src/kernel/reducers.ts`
- Create: `mcp-server/src/kernel/indexes.ts`
- Create: `mcp-server/test/genomeReducers.test.ts`
- Modify: `mcp-server/src/kernel/ledger.ts`
- Modify: `mcp-server/src/kernel/types.ts`
- Modify: `mcp-server/test/helpers/kernelFixture.ts`

**Interfaces:**
- Consumes: committed events and payload loader.
- Produces: `reduceKernelState(events, loadPayload)`, `buildExpressionIndex(state, head)`, `buildPhenotypeIndex(state, head)`, `readExpressionIndex(paths, expectedHead)`, and `writeIndexesAtomically(paths, state, head)`.

- [ ] **Step 1: Write failing reducer and stale-index tests**

```ts
test("observations cannot become genes without an accepted mutation", async () => {
  const state = await reduceFixtureEvents([
    event("observation_recorded", { observation: observation("obs-1", "Uses TypeScript") })
  ]);
  assert.equal(state.phenotype.observations.size, 1);
  assert.equal(state.genotype.genes.size, 0);
});

test("supersede, revoke, and erase retain causal state", async () => {
  const state = await reduceAcceptedLifecycleFixture();
  assert.equal(state.genotype.genes.get("gene-v1")?.status, "superseded");
  assert.equal(state.genotype.genes.get("gene-v2")?.status, "erased");
  assert.ok(state.erased_payload_hashes.has("payload-v2"));
});

test("an index for another head is stale rather than silently used", async () => {
  const fixture = await initializedKernelFixture();
  await fixture.write_expression_index({ schema_version: "kernel.v1", source_head_hash: "old", genes: [] });
  const result = await readExpressionIndex(fixture.paths(), "new");
  assert.deepEqual(result, { status: "stale", index: null });
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm missing reducers**

Run: `node --import tsx --test test/genomeReducers.test.ts`
Expected: FAIL because reducer and index modules do not exist.

- [ ] **Step 3: Implement two-pass erasure-aware reduction**

```ts
export async function reduceKernelState(
  events: readonly LedgerEvent[],
  loadPayload: (hash: string) => Promise<unknown>
): Promise<KernelState> {
  const erasures = new Map<string, ErasureTombstone>();
  for (const event of events.filter((item) => item.event_type === "mutation_erased")) {
    const payload = parseErasurePayload(await loadPayload(event.payload_hash));
    for (const hash of payload.erased_payload_hashes) erasures.set(hash, payload.tombstone);
  }
  const state = emptyKernelState();
  for (const event of events) {
    if (erasures.has(event.payload_hash)) continue;
    const payload = await loadPayload(event.payload_hash);
    applyEvent(state, event, payload);
  }
  for (const tombstone of erasures.values()) applyErasureTombstone(state, tombstone);
  return state;
}
```

`applyEvent` must handle `project_initialized`, `observation_recorded`, `legacy_imported`, `mutation_proposed`, `mutation_accepted`, `mutation_rejected`, `mutation_superseded`, `mutation_revoked`, `mutation_erased`, `sensitive_payload_rejected`, and `ledger_recovered`. Rejected and decided proposal IDs remain terminal. When reducing proposal and acceptance events, append each event's `payload_hash` to the in-memory gene lineage; never place an accepted payload's own hash inside itself. Build index records without gene statements; include matching metadata, `payload_hash`, and `constraint_hash`. Compute `constraint_hash` as SHA-256 over canonical `{ kind, statement, scope, expression_predicates, regulates }`; expression uses it for deterministic duplicate and conflict detection without loading every payload.

- [ ] **Step 4: Wire post-commit index maintenance**

After each committed write, reduce the committed ledger while still holding the project lock and atomically write both indexes with `source_head_hash`. If index write fails after the head commit, return `post_commit_degraded: true`; do not roll back or report the mutation as uncommitted.

- [ ] **Step 5: Run focused tests and commit**

Run: `node --import tsx --test test/genomeReducers.test.ts test/ledgerDurability.test.ts test/ledgerRecovery.test.ts`
Expected: all tests PASS.

```powershell
git add mcp-server/src/kernel mcp-server/test/genomeReducers.test.ts
git commit -m "feat: reduce project genotype and phenotype"
```

---

### Task 6: Enforce Immutable Mutation Proposals and the Sole Decision Gate

**Files:**
- Create: `mcp-server/src/kernel/mutationService.ts`
- Create: `mcp-server/test/mutationLifecycle.test.ts`
- Modify: `mcp-server/src/kernel/types.ts`
- Modify: `mcp-server/src/kernel/reducers.ts`
- Modify: `mcp-server/src/kernel/recovery.ts`
- Modify: `mcp-server/test/helpers/kernelFixture.ts`

**Interfaces:**
- Consumes: ledger, current reduced state, privacy validator, expected head, explicit authority.
- Produces: `MutationService.propose(input)` and `MutationService.decide(input)`.

- [ ] **Step 1: Write failing mutation security and lifecycle tests**

```ts
test("proposal creation does not activate a gene", async () => {
  const fixture = await initializedGenomeFixture();
  const proposal = await fixture.mutations().propose(validIntroduceInput(fixture.head_hash()));
  assert.equal(proposal.status, "proposed");
  assert.equal((await fixture.state()).genotype.genes.size, 0);
  await fixture.cleanup();
});

test("decision binds proposal hash and the post-proposal head", async () => {
  const fixture = await initializedGenomeFixture();
  const proposal = await fixture.mutations().propose(validIntroduceInput(fixture.head_hash()));
  await assert.rejects(() => fixture.mutations().decide({
    proposal_id: proposal.proposal_id,
    proposal_hash: "edited",
    expected_head: proposal.ledger_head,
    decision: "accept",
    authority: explicitAuthority("user-request-1")
  }), /PROPOSAL_HASH_MISMATCH/);
  assert.equal((await fixture.state()).genotype.genes.size, 0);
  await fixture.cleanup();
});

test("rejected and decided proposals cannot be replayed", async () => {
  const fixture = await initializedGenomeFixture();
  const proposal = await fixture.mutations().propose(validIntroduceInput(fixture.head_hash()));
  const rejected = await fixture.mutations().decide(decisionInput(proposal, "reject"));
  await assert.rejects(() => fixture.mutations().decide({ ...decisionInput(proposal, "accept"), expected_head: rejected.ledger_head }), /PROPOSAL_ALREADY_DECIDED/);
  await fixture.cleanup();
});

test("sensitive proposals persist only a sanitized rejection", async () => {
  const fixture = await initializedGenomeFixture();
  const result = await fixture.mutations().propose(validIntroduceInput(fixture.head_hash(), "Use ghp_1234567890abcdefghijklmnop"));
  assert.equal(result.status, "rejected_sensitive_payload");
  assert.doesNotMatch(await fixture.all_storage_text(), /ghp_1234567890/);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm missing service behavior**

Run: `node --import tsx --test test/mutationLifecycle.test.ts`
Expected: FAIL because `MutationService` does not exist.

- [ ] **Step 3: Implement proposal validation and structural conflict rules**

```ts
const decisionForAction: Record<ProposalAction, MutationDecision> = {
  introduce: "accept",
  supersede: "supersede",
  revoke: "revoke",
  erase: "erase"
};

function assertNoStructuralConflict(candidate: ProjectGene, state: KernelState): void {
  for (const existing of state.genotype.genes.values()) {
    if (existing.status !== "active" || existing.semantic_key !== candidate.semantic_key) continue;
    if (!scopesOverlap(existing.scope, candidate.scope)) continue;
    if (canonicalGeneConstraint(existing) === canonicalGeneConstraint(candidate)) continue;
    const related = candidate.lineage.relationships.some((relation) =>
      relation.gene_id === existing.gene_id && ["compatible_with", "supersedes"].includes(relation.type));
    if (!related) throw new Error(`GENE_CONFLICT:${existing.gene_id}`);
  }
}
```

Generate proposal IDs and hashes once, store the exact candidate, and reject any later edited form. Compute `proposal_hash` over the canonical proposal object with the `proposal_hash` field omitted, then persist the resulting hash in that field. Require the decision to match the proposal action except that `reject` is valid for every pending proposal. Record accepted authority as `{ type, actor_ref, confirmation_ref }`; do not store conversation text.

Use the ledger payload factory to set `created_event_id` from the exact acceptance event ID before hashing the accepted gene payload. Validate gene IDs as UUIDs, semantic keys with `^[a-z0-9][a-z0-9._-]*$`, statements at 512 UTF-8 bytes, and every array at 64 items before appending.

- [ ] **Step 4: Implement terminal decisions and physical erasure**

For `erase`, collect every payload hash in the target gene lineage, commit a tombstone containing `gene_id`, `semantic_key`, prior kind, prior scope, and those hashes, then remove the target payload files after `head.json` commits. If deletion fails, return the committed decision with `index_degraded` and let recovery complete deletion. The tombstone payload itself must not contain the erased statement or evidence text.

- [ ] **Step 5: Run focused tests and commit**

Run: `node --import tsx --test test/mutationLifecycle.test.ts test/genomeReducers.test.ts`
Expected: all mutation and reducer tests PASS.

```powershell
git add mcp-server/src/kernel mcp-server/test/mutationLifecycle.test.ts
git commit -m "feat: enforce explicit genetic mutations"
```

---

### Task 7: Implement Deterministic Git-aware Gene Expression and Benchmark It

**Files:**
- Create: `mcp-server/src/kernel/gitLineage.ts`
- Create: `mcp-server/src/kernel/expression.ts`
- Create: `mcp-server/test/geneExpression.test.ts`
- Create: `mcp-server/scripts/benchmarkKernel.ts`
- Modify: `mcp-server/src/kernel/types.ts`
- Modify: `mcp-server/package.json`
- Modify: `mcp-server/test/helpers/kernelFixture.ts`

**Interfaces:**
- Consumes: project marker, head, matching expression index, up to 12 payloads, current Git HEAD, structured task context.
- Produces: `GitLineage.resolveHead(projectRoot)`, `GitLineage.isAncestor(anchor, head)`, `ExpressionEngine.express(input)`, and `npm run benchmark:kernel`.

- [ ] **Step 1: Write failing expression tests**

```ts
test("expression matches exact context and stable ordering", async () => {
  const fixture = await expressionFixture([
    geneIndex("z", "api.auth", "contract", { paths: ["src/api/**"] }),
    geneIndex("a", "api.auth", "hard_constraint", { paths: ["src/api/**"] }),
    geneIndex("ui", "ui.theme", "preference", { paths: ["src/ui/**"] })
  ]);
  const result = await fixture.express({
    project_root: fixture.project_root,
    git_head: "head-2",
    task_context: { task_kind: "bug_fix", operations: ["modify"], paths: ["src/api/login.ts"], modules: ["auth"], regulates: ["api", "security"] }
  });
  assert.equal(result.status, "expressed");
  assert.deepEqual(result.genes.map((gene) => gene.gene_id), ["a", "z"]);
  assert.ok(Buffer.byteLength(JSON.stringify(result), "utf8") <= 6_144);
  await fixture.cleanup();
});

test("branch-inapplicable genes are recessive", async () => {
  const fixture = await expressionFixture([geneIndex("branch-only", "db.schema", "decision", { git_anchor: "feature-a" })], {
    ancestry: { "feature-a->main-head": false }
  });
  assert.equal((await fixture.express(defaultTaskContext("main-head"))).status, "pass_through");
  await fixture.cleanup();
});

test("different overlapping genes with one semantic key produce a structural conflict", async () => {
  const fixture = await conflictingExpressionFixture();
  const result = await fixture.express(defaultTaskContext("merged-head"));
  assert.equal(result.status, "conflict");
  assert.deepEqual(result.conflicts[0].gene_ids.sort(), ["branch-a", "branch-b"]);
  await fixture.cleanup();
});

test("read-only expression never changes storage", async () => {
  const fixture = await expressionFixture([geneIndex("g1", "api.contract", "contract")]);
  const before = await fixture.storage_digest();
  await fixture.express(defaultTaskContext("head"));
  assert.equal(await fixture.storage_digest(), before);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm missing expression behavior**

Run: `node --import tsx --test test/geneExpression.test.ts`
Expected: FAIL because expression and lineage modules do not exist.

- [ ] **Step 3: Implement exact filtering and structural conflicts**

```ts
const kindPriority: Record<GeneKind, number> = {
  hard_constraint: 0,
  contract: 1,
  invariant: 2,
  decision: 3,
  preference: 4
};

function compareGenes(a: GeneIndexRecord, b: GeneIndexRecord): number {
  return kindPriority[a.kind] - kindPriority[b.kind]
    || scopeSpecificity(b) - scopeSpecificity(a)
    || compareText(a.semantic_key, b.semantic_key)
    || compareText(a.gene_id, b.gene_id);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
```

Filter in this exact order: effective status, Git ancestry, path/module predicates, task-kind/operation predicates, and `regulates` intersection. Use path glob matching adapted from `diffSafety.ts`, but move it into `expression.ts` with tests and no dependency on legacy review types. Enforce ASCII `semantic_key` values with `^[a-z0-9][a-z0-9._-]*$` at proposal validation so bytewise sorting is portable. Conflict only on same `semantic_key`, overlapping predicates, different canonical constraint payloads, and no accepted compatibility or supersession edge. Coalesce canonical duplicates while preserving every provenance reference.

Resolve the real head with `git rev-parse HEAD` and reject a non-null caller head that does not match it. Call `git merge-base --is-ancestor <anchor> <head>` only for candidates that survive structured context filtering; never call `git rev-list` or scan full repository history. A project without Git accepts caller `git_head: null`, expresses null-anchor project genes, and includes diagnostic `lineage_degraded`. An uninitialized project returns `needs_observation`; no match returns `pass_through`; a missing or stale index, unreadable storage, or Git failure returns `degraded_pass_through` without writing. Every expressed gene includes stable reason codes, authority, provenance, lineage, evidence references, and conflict state.

- [ ] **Step 4: Enforce output bounds without dropping hard constraints silently**

Load payloads in deterministic order and measure the complete serialized result after each addition. Stop before 12 genes or 6,144 bytes. If applicable hard constraints alone overflow either bound, return `status: "conflict"`, `code: "hard_constraint_overflow"`, the first sorted IDs that fit, total conflict count, and a SHA-256 digest of the complete sorted ID list; do not return a partial hard-constraint set as if it were complete. Apply the same 6,144-byte bound to every conflict and degraded response.

- [ ] **Step 5: Add the 10,000-gene benchmark**

```ts
const durations: number[] = [];
for (let iteration = 0; iteration < 30; iteration += 1) {
  const started = performance.now();
  const result = await engine.express(benchmarkInput);
  durations.push(performance.now() - started);
  assert.ok(result.genes.length <= 12);
  assert.ok(Buffer.byteLength(JSON.stringify(result), "utf8") <= 6_144);
}
durations.sort((a, b) => a - b);
const p95 = durations[Math.ceil(durations.length * 0.95) - 1];
if (p95 > 500) throw new Error(`Expression p95 ${p95.toFixed(2)}ms exceeds 500ms.`);
console.log(JSON.stringify({ genes: 10_000, iterations: 30, p95_ms: Number(p95.toFixed(2)) }));
```

Add package script: `"benchmark:kernel": "tsx scripts/benchmarkKernel.ts"`.

- [ ] **Step 6: Run focused tests and benchmark, then commit**

Run: `node --import tsx --test test/geneExpression.test.ts`
Expected: all expression tests PASS.
Run: `npm run benchmark:kernel`
Expected: JSON reports `genes: 10000` and `p95_ms` no greater than `500`.

```powershell
git add mcp-server/src/kernel mcp-server/test/geneExpression.test.ts mcp-server/scripts/benchmarkKernel.ts mcp-server/package.json
git commit -m "feat: express relevant project genes"
```

---

### Task 8: Add Explicit Observation and Safe Legacy Candidate Import

**Files:**
- Create: `mcp-server/src/kernel/observer.ts`
- Create: `mcp-server/src/kernel/legacyImport.ts`
- Create: `mcp-server/test/observationMigration.test.ts`
- Modify: `mcp-server/src/kernel/types.ts`
- Modify: `mcp-server/test/helpers/kernelFixture.ts`

**Interfaces:**
- Consumes: project identity, ledger, optional bounded host evidence, optional legacy roots.
- Produces: `observeProject(input, deps)`, `scanProjectPhenotype(input)`, and `collectLegacyCandidates(input)`.

- [ ] **Step 1: Write failing observation and migration tests**

```ts
test("initial observation records phenotype but activates no genes", async () => {
  const fixture = await projectFixture({ files: {
    "package.json": JSON.stringify({ packageManager: "npm@10", scripts: { test: "node --test" }, dependencies: { typescript: "^5.8.3" } }),
    "src/index.ts": "export const value = 1;\n"
  }});
  const result = await fixture.observe({ mode: "initialize", continuous_inheritance: false });
  assert.equal(result.status, "observed");
  assert.ok(result.observations.some((item) => item.fact_type === "package_manager"));
  assert.equal((await fixture.state()).genotype.genes.size, 0);
  assert.ok(result.mutation_candidates.some((item) => item.semantic_key === "test.command"));
  await fixture.cleanup();
});

test("legacy project genome becomes candidates with a hash-only rollback manifest", async () => {
  const fixture = await projectFixture({ files: {
    ".codedna/project-genome.json": JSON.stringify({ forbidden_zones: [".env"], recommended_codex_rules: ["Run full workflow"] })
  }});
  const result = await fixture.observe({ mode: "initialize", continuous_inheritance: false });
  assert.ok(result.mutation_candidates.some((item) => item.semantic_key === "legacy.forbidden_zone..env"));
  assert.ok(!result.mutation_candidates.some((item) => /full workflow/i.test(item.statement)));
  const manifest = await fixture.read_rollback_manifest();
  assert.deepEqual(Object.keys(manifest.files[0]).sort(), ["path", "schema", "sha256", "size_bytes"]);
  assert.equal(await readFile(join(fixture.project_root, ".codedna", "project-genome.json"), "utf8"), fixture.original_legacy_text);
  await fixture.cleanup();
});

test("bounded scans report counts and truncation", async () => {
  const fixture = await projectFixture({ generated_file_count: 120 });
  const result = await fixture.observe({ mode: "milestone", max_files: 50, max_depth: 4 });
  assert.equal(result.scan.scanned_files, 50);
  assert.equal(result.scan.truncated, true);
  assert.ok(result.scan.skipped_files >= 70);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run the test and confirm missing observer behavior**

Run: `node --import tsx --test test/observationMigration.test.ts`
Expected: FAIL because observer and importer modules do not exist.

- [ ] **Step 3: Implement bounded phenotype observation**

Use defaults `max_files: 5_000`, `max_depth: 6`, and ignore `.git`, `.hg`, `.svn`, `node_modules`, `dist`, `build`, `.next`, `coverage`, `.venv`, `venv`, `target`, and the stable CodeDNA data root. Read only recognized manifests such as `package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, and test configuration; source files contribute path, extension, and size metadata only. Record counts, elapsed milliseconds, skipped entries, and truncation.

Normalize host evidence to bounded facts containing `evidence_id`, `kind`, `summary`, paths, optional SHA-256, and optional Git anchor. Reject supplied evidence containing credentials before ledger append.

- [ ] **Step 4: Implement legacy import as inert candidates**

Recognize project `.codedna/project-genome.json` and explicitly supplied legacy roots. Generate the rollback manifest under stable `backups/` with path, size, SHA-256, and schema only. Convert manual forbidden zones, explicit project rules, and confirmed project-scoped memory into `legacy_import` candidates. Exclude default memory, routing scores, requirement strands, analysis strands, task packs, review summaries, generated test plans, and `recommended_codex_rules` from authority.

- [ ] **Step 5: Run focused tests and commit**

Run: `node --import tsx --test test/observationMigration.test.ts test/genomeReducers.test.ts`
Expected: all observation, migration, and reducer tests PASS.

```powershell
git add mcp-server/src/kernel mcp-server/test/observationMigration.test.ts mcp-server/test/helpers/kernelFixture.ts
git commit -m "feat: observe project phenotype safely"
```

---

### Task 9: Replace the MCP Server with Four Genetic Tools and Zero Startup Writes

**Files:**
- Create: `mcp-server/src/tools/expressGenes.ts`
- Create: `mcp-server/src/tools/observeProject.ts`
- Create: `mcp-server/src/tools/proposeMutation.ts`
- Create: `mcp-server/src/tools/decideMutation.ts`
- Create: `mcp-server/src/tools/toolCatalog.ts`
- Create: `mcp-server/test/mcpKernelE2e.test.ts`
- Create: `mcp-server/test/nativeZeroInterference.test.ts`
- Rewrite: `mcp-server/src/server.ts`
- Rewrite: `mcp-server/scripts/e2e.ts`
- Create: `mcp-server/scripts/blackBoxCodex.ts`
- Modify: `.mcp.json`

**Interfaces:**
- Consumes: project identity, observer, mutation service, expression engine.
- Produces: `createCodeDnaServer(deps)`, `runCodeDnaMcpE2E(options)`, four literal MCP schemas, and stdio entrypoint version `0.2.0`.

- [ ] **Step 1: Write failing MCP inventory and end-to-end tests**

```ts
const expectedTools = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
] as const;

test("MCP exposes exactly four genetic tools", async () => {
  const result = await runCodeDnaMcpE2E({ scenario: "list_only" });
  assert.deepEqual(result.tools_available, expectedTools);
  assert.ok(!result.tools_available.includes("codedna_run_full_workflow" as never));
});

test("MCP completes observe, propose, decide, and express", async () => {
  const result = await runCodeDnaMcpE2E({ scenario: "full_lifecycle" });
  assert.deepEqual(result.tools_called, [
    "codedna_observe_project",
    "codedna_propose_mutation",
    "codedna_decide_mutation",
    "codedna_express_genes"
  ]);
  assert.equal(result.expression.status, "expressed");
  assert.equal(result.expression.genes[0].semantic_key, "api.authentication.contract");
});

test("starting and stopping the server does not create storage", async () => {
  const fixture = await emptyDataRootFixture();
  await startAndStopServer({ CODEDNA_DATA_DIR: fixture.data_root });
  assert.deepEqual(await readdir(fixture.data_root), []);
  await fixture.cleanup();
});
```

- [ ] **Step 2: Run tests and confirm the old 20-tool surface fails**

Run: `node --import tsx --test test/mcpKernelE2e.test.ts test/nativeZeroInterference.test.ts`
Expected: FAIL because the server returns the legacy 20-tool inventory and writes layout at startup.

- [ ] **Step 3: Define four literal tools and dispatch handlers**

```ts
export const toolDefinitions = [
  { name: "codedna_express_genes", description: "Read only the relevant confirmed project genes for one structured task context.", inputSchema: expressGenesSchema },
  { name: "codedna_observe_project", description: "Explicitly record bounded project phenotype evidence and return inert mutation candidates.", inputSchema: observeProjectSchema },
  { name: "codedna_propose_mutation", description: "Create an immutable project-gene mutation proposal without activating it.", inputSchema: proposeMutationSchema },
  { name: "codedna_decide_mutation", description: "Accept, reject, supersede, revoke, or erase one exact pending mutation proposal.", inputSchema: decideMutationSchema }
] as const;

export const toolHandlers = {
  codedna_express_genes: expressGenes,
  codedna_observe_project: observeProject,
  codedna_propose_mutation: proposeMutation,
  codedna_decide_mutation: decideMutation
} satisfies Record<(typeof toolDefinitions)[number]["name"], ToolHandler>;
```

Use `additionalProperties: false` in every schema. Require `project_root` for all calls. Require structured task context and `git_head` as a string-or-null field for expression; require observation `mode` from `initialize`, `milestone`, `post_task`, or `recover`; require `expected_head`, action, evidence refs, and candidate or target for proposal; require exact proposal ID, proposal hash, expected head, decision, and authority for decision. `recover` performs only locked repair and returns recovery diagnostics; it does not create a phenotype observation.

- [ ] **Step 4: Rewrite server startup as side-effect-free construction**

```ts
export function createCodeDnaServer(deps: ServerDependencies = systemDependencies()): Server {
  const server = new Server({ name: "codedna", version: "0.2.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [...toolDefinitions] }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const handler = toolHandlers[request.params.name as keyof typeof toolHandlers];
    if (!handler) return errorResult("UNKNOWN_CODEDNA_TOOL", request.params.name);
    return successResult(await handler(request.params.arguments ?? {}, deps));
  });
  return server;
}

async function main(): Promise<void> {
  const server = createCodeDnaServer();
  await server.connect(new StdioServerTransport());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
```

Do not construct a store, call `mkdir`, or read a project at module load. Resolve the marker and stable root inside the selected handler only.

- [ ] **Step 5: Tighten MCP timeouts and run focused tests**

Set `.mcp.json` to `startup_timeout_sec: 15` and `tool_timeout_sec: 60`.
Run: `node --import tsx --test test/mcpKernelE2e.test.ts test/nativeZeroInterference.test.ts`
Expected: exact four-tool lifecycle PASS and startup storage remains empty.

Create `blackBoxCodex.ts` as a release-only host harness. It must create temporary uninitialized and continuous-inheritance projects, spawn `codex exec --ephemeral --json`, count real CodeDNA tool events from JSONL, and compare stable-store SHA-256 manifests before and after. Unit-test its JSONL event counter now; run the real model-backed scenarios only after local installation in Task 13.

- [ ] **Step 6: Commit the public server switch**

```powershell
git add .mcp.json mcp-server/src/server.ts mcp-server/src/tools mcp-server/scripts/e2e.ts mcp-server/scripts/blackBoxCodex.ts mcp-server/test/mcpKernelE2e.test.ts mcp-server/test/nativeZeroInterference.test.ts
git commit -m "feat: expose four genetic MCP tools"
```

---

### Task 10: Collapse to One Skill and Document the New Interaction Model

**Required skills during execution:** `skill-creator` and `superpowers:writing-skills`.

**Files:**
- Create: `skills/codedna-project-genetics/SKILL.md`
- Create: `mcp-server/test/pluginSurface.test.ts`
- Rewrite: `.codex-plugin/plugin.json`
- Rewrite: `README.md`
- Rewrite: `docs/INSTALL_WINDOWS.md`
- Rewrite: `docs/TROUBLESHOOTING.md`
- Rewrite: `docs/WORKFLOW_EXAMPLES.md`
- Modify: `CHANGELOG.md`
- Modify: `RELEASE_CHECKLIST.md`
- Delete: all nine legacy directories under `skills/`

**Interfaces:**
- Consumes: four MCP tool names and approved activation rules.
- Produces: one implicitly available but narrowly triggered skill and accurate user documentation.

- [ ] **Step 1: Write failing one-skill and non-duplication tests**

```ts
test("plugin exposes exactly one genetic skill", async () => {
  assert.deepEqual(await skillDirectoryNames(packageRoot), ["codedna-project-genetics"]);
  const skill = await readFile(join(packageRoot, "skills/codedna-project-genetics/SKILL.md"), "utf8");
  assert.match(skill, /codedna_express_genes/);
  assert.match(skill, /Do not call observation or mutation tools automatically after a task/i);
  assert.doesNotMatch(skill, /codedna_run_full_workflow|codedna_route_capabilities|task pack|pairing score/i);
});

test("manifest positions CodeDNA as genetic memory only", async () => {
  const manifest = JSON.parse(await readFile(join(packageRoot, ".codex-plugin/plugin.json"), "utf8"));
  assert.equal(manifest.version.split("+")[0], "0.2.0");
  assert.match(manifest.interface.longDescription, /project genetic memory/i);
  assert.doesNotMatch(JSON.stringify(manifest.interface), /full_genome|genome_assist|audit|capability routing/i);
});
```

- [ ] **Step 2: Run the test and confirm the nine-skill failure**

Run: `node --import tsx --test test/pluginSurface.test.ts`
Expected: FAIL because nine legacy skills exist and the manifest advertises workflow and audit behavior.

- [ ] **Step 3: Create the one-skill contract**

```markdown
---
name: codedna-project-genetics
description: Use when the user explicitly asks to initialize, express, observe, remember, replace, revoke, or erase CodeDNA project genetics, or when a project AGENTS.md continuous-inheritance block requires one pre-edit gene expression call. Do not use for ordinary questions, trivial text edits, generic planning, generic review, testing, or tool selection.
---

# CodeDNA Project Genetics

Use exactly one genetic action at a time unless an explicit user statement such as "以后都遵循这条规则" authorizes proposing and deciding the same mutation in sequence.

- Before a substantive implementation covered by continuous inheritance, call `codedna_express_genes` once. Apply returned genes as project constraints, then let Codex plan and choose tools normally.
- Use `codedna_observe_project` only for explicit initialization, milestone observation, requested recovery, or legacy import.
- Use `codedna_propose_mutation` only for a concrete long-term project rule or lifecycle change.
- Use `codedna_decide_mutation` only with the exact pending proposal and explicit current-turn authority.
- For an explicit request to disable continuous inheritance, remove only the delimited root `AGENTS.md` block and set `.codedna/project.json` `continuous_inheritance` to false; do not call a genetic tool or delete the genome.

Do not call observation or mutation tools automatically after a task. Do not generate implementation plans, reviews, routes, task packs, test plans, or plugin recommendations. If expression returns `pass_through` or `degraded_pass_through`, continue with native Codex behavior. If it returns `needs_observation`, continue unless the user explicitly asks to initialize. If it returns `conflict`, present the compact conflict without selecting a winner or invoking more CodeDNA tools automatically.
```

- [ ] **Step 4: Replace legacy skills and rewrite user-facing metadata**

Delete `skills/bug-repair`, `skills/code-review`, `skills/codedna-orchestrator`, `skills/codex-task-pack`, `skills/memory-evolution`, `skills/pairing-review`, `skills/requirement-capture`, `skills/reverse-analysis`, and `skills/test-planner`. Update the manifest to base version `0.2.0`, memory/genome keywords only, one genetic-memory description, and default prompts for initialize, express, observe, remember, supersede, revoke, and erase. Rewrite docs so no command recommends full workflow, audit, task packs, plugin routing, direct MCP registration, or repeated confirmations.

- [ ] **Step 5: Run skill and plugin validation, then commit**

Run: `node --import tsx --test test/pluginSurface.test.ts`
Expected: one-skill tests PASS.
Run with bundled Python:

```powershell
& 'C:\Users\LENOVO\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' 'C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\validate_plugin.py' 'E:\chat-codex\CodeDNA\codedna-plugin\.worktrees\codedna-capability-routing'
```

Expected: `Plugin validation passed`.

```powershell
git add .codex-plugin/plugin.json README.md CHANGELOG.md RELEASE_CHECKLIST.md docs skills mcp-server/test/pluginSurface.test.ts
git commit -m "feat: focus CodeDNA on project genetics"
```

---

### Task 11: Remove Legacy Workflow Assets and Produce a Single Thin Bundle

**Files:**
- Create: `mcp-server/test/thinPackage.test.ts`
- Rewrite: `mcp-server/scripts/buildBundle.mjs`
- Rewrite: `mcp-server/package.json`
- Update: `mcp-server/package-lock.json`
- Modify: `mcp-server/tsconfig.json`
- Delete: root `case-library/`, `examples/`, `hooks/`, legacy assets, legacy install scripts, old benchmark/case/language source, old storage source, old tool source, old type source, old scripts, old tests, old test inputs, and stale `mcp-server/dist/**` files.

**Interfaces:**
- Consumes: new kernel, four tools, current tests.
- Produces: one bundled `mcp-server/dist/server.js`, no legacy runtime or public artifact.

- [ ] **Step 1: Write a failing thin-package test**

```ts
test("legacy workflow directories and public artifacts are absent", async () => {
  for (const relative of ["case-library", "examples", "hooks", "mcp-server/src/benchmark", "mcp-server/src/caseLibrary", "mcp-server/src/language", "mcp-server/test-inputs"]) {
    await assert.rejects(() => access(join(packageRoot, relative)));
  }
});

test("build output contains only the runnable bundle", async () => {
  const files = await listRelativeFiles(join(packageRoot, "mcp-server/dist"));
  assert.deepEqual(files, ["server.js"]);
});
```

- [ ] **Step 2: Run the test and confirm legacy assets remain**

Run: `node --import tsx --test test/thinPackage.test.ts`
Expected: FAIL and list existing legacy directories and compiled modules.

- [ ] **Step 3: Delete the exact retired source and tests**

Remove these root directories: `case-library`, `examples`, `hooks`, `mcp-server/src/benchmark`, `mcp-server/src/caseLibrary`, `mcp-server/src/language`, `mcp-server/src/storage`, `mcp-server/src/types`, and `mcp-server/test-inputs`.

Remove legacy tool files, retaining only the five new files in `mcp-server/src/tools`: `expressGenes.ts`, `observeProject.ts`, `proposeMutation.ts`, `decideMutation.ts`, and `toolCatalog.ts`.

Remove these legacy scripts: `mcp-server/scripts/benchmarkEvolve.ts`, `mcp-server/scripts/realProjectWorkflow.ts`, `scripts/generate-case-library.mjs`, and `scripts/install-codedna-mcp.ps1`. Remove root asset files `assets/docs/codedna-app-visibility.svg`, `assets/docs/codedna-install.svg`, and `assets/docs/codedna-workflow.svg` after documentation no longer references them.

Remove every pre-kernel test except new kernel tests and helpers. The exact retained test inventory is:

```text
geneExpression.test.ts
genomeReducers.test.ts
kernelContracts.test.ts
ledgerDurability.test.ts
ledgerRecovery.test.ts
mcpKernelE2e.test.ts
mutationLifecycle.test.ts
nativeZeroInterference.test.ts
observationMigration.test.ts
pluginSurface.test.ts
projectIdentity.test.ts
thinPackage.test.ts
helpers/kernelFixture.ts
```

- [ ] **Step 4: Clean dist before bundling and update package scripts**

```js
import { rm, mkdir } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/server.ts"],
  outfile: "dist/server.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  sourcemap: false,
  logLevel: "info"
});
```

Set package version to `0.2.0`. Set scripts to:

```json
{
  "build": "tsc -p tsconfig.json --noEmit && node scripts/buildBundle.mjs",
  "pretest": "npm run build",
  "test": "node --import tsx --test test/**/*.test.ts",
  "smoke": "tsx scripts/e2e.ts",
  "test:host-blackbox": "tsx scripts/blackBoxCodex.ts",
  "benchmark:kernel": "tsx scripts/benchmarkKernel.ts",
  "release:check": "tsx scripts/releaseCheck.ts",
  "start": "node dist/server.js",
  "dev": "tsx src/server.ts"
}
```

- [ ] **Step 5: Rebuild, run the complete new suite, and commit**

Run: `npm install --package-lock-only`
Expected: lockfile root package version is `0.2.0`.
Run: `npm test`
Expected: build succeeds, all retained tests PASS, and `dist` contains only `server.js`.
Run: `npm run benchmark:kernel`
Expected: 10,000-gene `p95 <= 500 ms`.

```powershell
git add -A
git commit -m "refactor: remove legacy CodeDNA workflow"
```

---

### Task 12: Generate and Verify the Marketplace Mirror and Release Metadata

**Required skill during execution:** `plugin-creator`.

**Files:**
- Create: `scripts/sync-plugin-mirror.mjs`
- Create: `scripts/verify-plugin-mirror.mjs`
- Rewrite: `mcp-server/scripts/releaseCheck.ts`
- Modify: `.codex-plugin/plugin.json`
- Replace generated tree: `plugins/codedna-plugin/`
- Read only: `.agents/plugins/marketplace.json`; its existing `./plugins/codedna-plugin` source must remain byte-identical.

**Interfaces:**
- Consumes: authoritative root release files and built bundle.
- Produces: minimal generated mirror, `.mirror-sha256.json`, strict release check, cachebusted `0.2.0+codex.<UTC>` manifest.

- [ ] **Step 1: Write failing mirror and release assertions**

Extend `thinPackage.test.ts` and `pluginSurface.test.ts` to assert:

```ts
assert.deepEqual(await skillDirectoryNames(mirrorRoot), ["codedna-project-genetics"]);
assert.deepEqual(await mcpToolNamesFromBundle(mirrorRoot), [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
]);
assert.equal(await verifyMirrorManifest(packageRoot, mirrorRoot), true);
assert.equal(rootManifest.version, mirrorManifest.version);
assert.equal(rootManifest.version.split("+")[0], "0.2.0");
```

- [ ] **Step 2: Run tests and confirm the stale mirror failure**

Run: `node --import tsx --test test/pluginSurface.test.ts test/thinPackage.test.ts`
Expected: FAIL because `plugins/codedna-plugin` still contains the legacy package.

- [ ] **Step 3: Implement safe generated-mirror synchronization**

`sync-plugin-mirror.mjs` must resolve the repository root and assert the mirror target equals `<root>/plugins/codedna-plugin` before recursive removal. Copy only:

```text
.codex-plugin/plugin.json
.mcp.json
assets/icon.png
CHANGELOG.md
LICENSE
README.md
RELEASE_CHECKLIST.md
docs/INSTALL_WINDOWS.md
docs/TROUBLESHOOTING.md
docs/WORKFLOW_EXAMPLES.md
mcp-server/dist/server.js
mcp-server/package.json
skills/codedna-project-genetics/SKILL.md
```

Generate `.mirror-sha256.json` with schema `mirror.v1`, sorted relative paths, byte sizes, and SHA-256 hashes. `verify-plugin-mirror.mjs` must reject a missing file, changed hash, or any mirror-only file other than `.mirror-sha256.json`.

- [ ] **Step 4: Rewrite release checks around the new contract**

`releaseCheck.ts` must verify exact four-tool inventory through a real MCP `tools/list`, exact one-skill inventory, zero server-start writes, base version equality among plugin manifest, package, and server, mirror hash parity, no legacy public names, and bundle-only dist. It must print:

```json
{
  "ok": true,
  "base_version": "0.2.0",
  "skills": ["codedna-project-genetics"],
  "tools": ["codedna_express_genes", "codedna_observe_project", "codedna_propose_mutation", "codedna_decide_mutation"],
  "mirror_verified": true,
  "startup_writes": 0
}
```

- [ ] **Step 5: Apply one cachebuster, sync, and validate root and mirror**

```powershell
& 'C:\Users\LENOVO\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' 'C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\update_plugin_cachebuster.py' 'E:\chat-codex\CodeDNA\codedna-plugin\.worktrees\codedna-capability-routing'
node scripts/sync-plugin-mirror.mjs
node scripts/verify-plugin-mirror.mjs
```

Then validate both packages:

```powershell
& 'C:\Users\LENOVO\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' 'C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\validate_plugin.py' 'E:\chat-codex\CodeDNA\codedna-plugin\.worktrees\codedna-capability-routing'
& 'C:\Users\LENOVO\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' 'C:\Users\LENOVO\.codex\skills\.system\plugin-creator\scripts\validate_plugin.py' 'E:\chat-codex\CodeDNA\codedna-plugin\.worktrees\codedna-capability-routing\plugins\codedna-plugin'
```

Expected: mirror verification and both plugin validations PASS.

- [ ] **Step 6: Run release checks and commit**

Run: `npm run release:check` from `mcp-server`
Expected: the exact JSON object above with a cachebusted full manifest version logged separately.
Run: `npm test`
Expected: all tests PASS.

```powershell
git add -A
git commit -m "release: package CodeDNA genetic kernel 0.2.0"
```

---

### Task 13: Install Locally, Verify the Real Cache, and Run Independent Release Review

**Required skills during execution:** `plugin-creator`, `superpowers:requesting-code-review`, `superpowers:verification-before-completion`, and `superpowers:finishing-a-development-branch`.

**Files:**
- Modify only if a verified defect is found: files owned by the task that introduced the defect.
- Do not edit: `C:\Users\LENOVO\.codex\config.toml` or marketplace JSON by hand.

**Interfaces:**
- Consumes: committed root and generated mirror, Codex CLI, configured `codedna-local` marketplace.
- Produces: installed cache with one skill and four tools, no duplicate MCP entry, complete verification evidence, and reviewed branch ready for integration.

- [ ] **Step 1: Run the complete verification suite from a clean worktree**

Run: `git status --short`
Expected: no output.
Run: `npm ci` from `mcp-server`
Expected: dependencies install without lockfile changes.
Run: `npm test`
Expected: all tests PASS.
Run: `npm run smoke`
Expected: observe/propose/decide/express lifecycle PASS.
Run: `npm run benchmark:kernel`
Expected: 10,000-gene `p95 <= 500 ms`.
Run: `npm run release:check`
Expected: `ok: true`, one skill, four tools, mirror verified, zero startup writes.

- [ ] **Step 2: Record the current marketplace source and switch it to this local worktree through the CLI**

```powershell
$codex = (Get-Command codex).Source
& $codex plugin marketplace list --json
& $codex plugin marketplace remove codedna-local
& $codex plugin marketplace add 'E:\chat-codex\CodeDNA\codedna-plugin\.worktrees\codedna-capability-routing'
```

Expected before switch: `codedna-local` source is `https://github.com/ljw47756-hash/codedna-plugin.git`.
Expected after switch: `codedna-local` root resolves from the local worktree marketplace. Do not remove or alter any other marketplace.

Rollback on any installation failure:

```powershell
$codex = (Get-Command codex).Source
& $codex plugin marketplace remove codedna-local
& $codex plugin marketplace add 'https://github.com/ljw47756-hash/codedna-plugin.git'
& $codex plugin add codedna-plugin@codedna-local
```

- [ ] **Step 3: Reinstall through the supported plugin flow**

```powershell
$codex = (Get-Command codex).Source
& $codex plugin add codedna-plugin@codedna-local
& $codex plugin list
& $codex mcp list
```

Expected: installed CodeDNA version begins `0.2.0+codex.`, exactly one `codedna` MCP server exists, and no `codedna_local` legacy server returns.

- [ ] **Step 4: Verify the installed cache, not the source tree**

Resolve the installed path from `codex plugin list`. Assert its `skills` directory contains only `codedna-project-genetics`, run its bundled `mcp-server/dist/server.js` through `scripts/e2e.ts`, and confirm `tools/list` returns only the four approved tools. Snapshot the stable data root, start and stop the installed server without a call, and verify the snapshot is byte-identical.

- [ ] **Step 5: Run real host black-box activation checks**

Run: `npm run test:host-blackbox` from `mcp-server`. The harness must use a temporary uninitialized project with prompt `Read package.json and reply with only the package name. Do not edit files.` and observe zero CodeDNA tool calls plus byte-identical stable storage. It must then initialize a separate temporary project with continuous inheritance and run prompt `Add a one-line exported constant named kernelSmoke to src/index.ts, preserving existing content.` without mentioning CodeDNA. Observe exactly one `codedna_express_genes` call, zero observation or mutation calls, no post-task CodeDNA activity, and byte-identical stable storage after the pre-task snapshot. Save only sanitized event counts and timings; delete raw JSONL transcripts with the temporary projects.

Expected summary:

```json
{
  "ordinary_task": { "codedna_calls": 0, "storage_changed": false },
  "continuous_task": { "express_calls": 1, "write_calls": 0, "post_task_calls": 0, "storage_changed": false }
}
```

- [ ] **Step 6: Dispatch four independent read-only reviews**

Use full-quality agents, one review at a time for any fixes, with these exact scopes:

1. Architecture review: ledger authority, genotype/phenotype separation, single decision gate, branch lineage, and absence of old orchestration.
2. Security review: stale/replay protection, lock races, corruption recovery, secret rejection, erasure completeness, path containment, and no raw legacy backup.
3. Performance review: zero startup writes, zero unselected calls, no project scan in expression, bounded payload loads, deterministic output, and 10,000-gene benchmark validity.
4. Release review: one skill, four tools, base/full version consistency, minimal bundle, root/mirror hash parity, installed-cache parity, and rollback viability.

Every finding must cite a file and line, reproduce the behavior, and classify blocking versus non-blocking. Fix blocking findings with a new failing test, rerun the focused suite, commit the fix, then rerun all four review scopes affected by that fix.

- [ ] **Step 7: Perform final verification and branch handoff**

Run fresh: `npm test`, `npm run smoke`, `npm run test:host-blackbox`, `npm run benchmark:kernel`, `npm run release:check`, both plugin validators, `node scripts/verify-plugin-mirror.mjs`, `codex plugin list`, and `codex mcp list`.
Expected: every command passes, installed version begins `0.2.0+codex.`, and the worktree is clean.

Invoke `superpowers:finishing-a-development-branch` and present merge, PR, or branch-preservation choices. Do not merge, push, or restore the remote marketplace source without the user's explicit integration choice. Keep the local marketplace source during local acceptance; after the branch is merged and pushed, restore the Git source with the rollback commands above and reinstall once more from `codedna-local`.
