import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import { ExpressionEngine, type GitLineageReader } from "../src/kernel/expression.js";
import { LedgerStore } from "../src/kernel/ledger.js";
import {
  initializeProjectIdentity,
  projectStorageRoot
} from "../src/kernel/projectIdentity.js";
import type { GeneIndexRecord, PayloadEnvelope, ProjectGene } from "../src/kernel/types.js";

const PROJECT_ID = "77777777-7777-4777-8777-777777777777";
const GENE_COUNT = 10_000;
const SELECTED_GENE_COUNT = 12;
const ITERATIONS = 30;

const workspace = await mkdtemp(join(tmpdir(), "codedna-expression-benchmark-"));
try {
  const projectRoot = join(workspace, "project");
  const dataRoot = join(workspace, "data");
  await mkdir(projectRoot);
  const marker = await initializeProjectIdentity({ project_root: projectRoot }, {
    random_uuid: () => PROJECT_ID,
    now: () => "2026-07-16T00:00:00.000Z"
  });
  const storageRoot = projectStorageRoot(dataRoot, marker.project_id);
  const ledger = new LedgerStore({
    project_storage_root: storageRoot,
    project_id: marker.project_id
  });
  const initialized = await ledger.append({
    event_type: "project_initialized",
    payload: { benchmark: true },
    expected_head: null,
    git_anchor: null
  });

  const records: GeneIndexRecord[] = [];
  for (let index = 0; index < GENE_COUNT; index += 1) {
    const selected = index < SELECTED_GENE_COUNT;
    const gene = benchmarkGene(index, selected);
    // Missing nonmatching payloads make the benchmark fail if expression reads past its selection bound.
    const payloadHash = selected
      ? await writeGenePayload(storageRoot, gene)
      : sha256Canonical({ benchmark_unselected_gene_id: gene.gene_id });
    records.push({
      gene_id: gene.gene_id,
      semantic_key: gene.semantic_key,
      kind: gene.kind,
      status: gene.status,
      scope: gene.scope,
      expression_predicates: gene.expression_predicates,
      regulates: gene.regulates,
      relationships: gene.lineage.relationships,
      git_anchor: gene.git_anchor,
      payload_hash: payloadHash,
      constraint_hash: constraintHash(gene)
    });
  }
  assert.equal(new Set(records.map(({ payload_hash }) => payload_hash)).size, GENE_COUNT);
  await writeFile(
    join(storageRoot, "indexes", "expression-v1.json"),
    `${canonicalJson({
      schema_version: "kernel.v1",
      project_id: marker.project_id,
      source_head_hash: initialized.head.event_hash,
      genes: records
    })}\n`,
    "utf8"
  );

  const lineage: GitLineageReader = {
    resolveHead: async () => "benchmark-head",
    isAncestor: async () => true
  };
  const engine = new ExpressionEngine({ data_root: dataRoot, git_lineage: lineage });
  const input = {
    project_root: projectRoot,
    git_head: "benchmark-head",
    task_context: {
      task_kind: "bug_fix",
      operations: ["modify"],
      paths: ["src/api/login.ts"],
      modules: ["auth"],
      regulates: ["api"]
    }
  };

  for (let warmup = 0; warmup < 3; warmup += 1) await engine.express(input);
  const durations: number[] = [];
  let normalized: string | null = null;
  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    const started = performance.now();
    const result = await engine.express(input);
    durations.push(performance.now() - started);
    assert.equal(result.status, "expressed");
    assert.ok(result.genes.length <= 12);
    assert.ok(Buffer.byteLength(JSON.stringify(result), "utf8") <= 6_144);
    const current = canonicalJson(result);
    normalized ??= current;
    assert.equal(current, normalized);
  }
  durations.sort((left, right) => left - right);
  const p95 = durations[Math.ceil(durations.length * 0.95) - 1];
  if (p95 > 500) throw new Error(`Expression p95 ${p95.toFixed(2)}ms exceeds 500ms.`);
  process.stdout.write(`${JSON.stringify({
    genes: GENE_COUNT,
    iterations: ITERATIONS,
    p95_ms: Number(p95.toFixed(2))
  })}\n`);
} finally {
  await rm(workspace, { recursive: true, force: true });
}

function benchmarkGene(index: number, selected: boolean): ProjectGene {
  const suffix = String(index).padStart(5, "0");
  return {
    gene_id: `benchmark-${suffix}`,
    semantic_key: `benchmark.api.${suffix}`,
    kind: "preference",
    statement: `Benchmark constraint ${suffix}`,
    scope: {
      paths: [selected ? "src/api/**" : "src/unrelated/**"],
      modules: [selected ? "auth" : "unrelated"]
    },
    expression_predicates: { task_kinds: ["bug_fix"], operations: ["modify"] },
    regulates: ["api"],
    authority: {
      type: "project_policy",
      actor_ref: "benchmark",
      confirmation_ref: "benchmark-fixture"
    },
    status: "active",
    lineage: { parent_gene_ids: [], relationships: [], payload_hashes: [] },
    evidence_refs: [],
    git_anchor: null,
    created_event_id: `benchmark-event-${suffix}`
  };
}

async function writeGenePayload(storageRoot: string, gene: ProjectGene): Promise<string> {
  const envelope: PayloadEnvelope<unknown> = {
    payload_id: randomUUID(),
    schema_version: "kernel.v1",
    value: {
      proposal_id: `proposal-${gene.gene_id}`,
      proposal_hash: "a".repeat(64),
      authority: gene.authority,
      gene
    }
  };
  const hash = sha256Canonical(envelope);
  await writeFile(
    join(storageRoot, "payloads", `${hash}.json`),
    `${canonicalJson(envelope)}\n`,
    "utf8"
  );
  return hash;
}

function constraintHash(gene: ProjectGene): string {
  return sha256Canonical({
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates
  });
}
