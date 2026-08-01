import assert from "node:assert/strict";
import test from "node:test";
import { sha256Canonical } from "../src/kernel/canonicalJson.js";
import {
  ExpressionEngine,
  type ExpressionEngineInput,
  type GitLineageReader
} from "../src/kernel/expression.js";
import { GitLineage } from "../src/kernel/gitLineage.js";
import type {
  GeneIndexRecord,
  GeneKind,
  GeneRelationship,
  ProjectGene,
  TaskContext
} from "../src/kernel/types.js";
import {
  createKernelFixture,
  initializedKernelFixture,
  type InitializedKernelFixture
} from "./helpers/kernelFixture.js";

const DEFAULT_CONTEXT: TaskContext = {
  task_kind: "bug_fix",
  operations: ["modify"],
  paths: ["src/api/login.ts"],
  modules: ["auth"],
  regulates: ["api", "security"]
};

test("expression matches exact context and stable ordering", async () => {
  const fixture = await expressionFixture([
    gene("z", "api.auth", "contract"),
    gene("a", "api.auth", "hard_constraint"),
    gene("ui", "ui.theme", "preference", { paths: ["src/ui/**"], modules: ["ui"] })
  ]);
  try {
    const result = await fixture.express();
    assert.equal(result.status, "expressed");
    assert.deepEqual(result.genes.map(({ gene_id }) => gene_id), ["a", "z"]);
    assert.ok(Buffer.byteLength(JSON.stringify(result), "utf8") <= 6_144);
  } finally {
    await fixture.cleanup();
  }
});

test("Git ancestry runs only for structured-context survivors", async () => {
  const fixture = await expressionFixture([
    gene("branch-only", "api.branch", "decision", {}, { git_anchor: "feature-a" }),
    gene("branch-only-two", "api.branch.two", "decision", {}, { git_anchor: "feature-a" }),
    gene("wrong-path", "ui.branch", "decision", { paths: ["src/ui/**"] }, {
      git_anchor: "feature-b"
    })
  ], {
    ancestry: { "feature-a->main-head": false, "feature-b->main-head": true }
  });
  try {
    const result = await fixture.express();
    assert.equal(result.status, "pass_through");
    assert.deepEqual(fixture.ancestry_calls, ["feature-a->main-head"]);
  } finally {
    await fixture.cleanup();
  }
});

test("different overlapping genes with one semantic key produce a structural conflict", async () => {
  const fixture = await expressionFixture([
    gene("branch-a", "api.auth", "contract", {}, { statement: "Require session A" }),
    gene("branch-b", "api.auth", "contract", {}, { statement: "Require session B" })
  ]);
  try {
    const result = await fixture.express();
    assert.equal(result.status, "conflict");
    assert.equal(result.code, "structural_conflict");
    assert.deepEqual(result.conflicts[0]?.gene_ids, ["branch-a", "branch-b"]);
  } finally {
    await fixture.cleanup();
  }
});

test("an accepted compatibility edge suppresses a structural conflict", async () => {
  const fixture = await expressionFixture([
    gene("compatible-a", "api.auth", "contract", {}, {
      statement: "Require session A",
      relationships: [{ gene_id: "compatible-b", type: "compatible_with" }]
    }),
    gene("compatible-b", "api.auth", "contract", {}, { statement: "Require session B" })
  ]);
  try {
    const result = await fixture.express();
    assert.equal(result.status, "expressed");
    assert.deepEqual(result.genes.map(({ gene_id }) => gene_id), ["compatible-a", "compatible-b"]);
  } finally {
    await fixture.cleanup();
  }
});

test("read-only expression never changes storage", async () => {
  const fixture = await expressionFixture([gene("g1", "api.contract", "contract")]);
  try {
    const before = await fixture.base.storage_digest();
    await fixture.express();
    assert.equal(await fixture.base.storage_digest(), before);
  } finally {
    await fixture.cleanup();
  }
});

test("an uninitialized project needs observation without creating storage", async () => {
  const fixture = await createKernelFixture();
  try {
    const engine = new ExpressionEngine({ data_root: fixture.data_root });
    const result = await engine.express(expressionInput(fixture.project_root, null));
    assert.equal(result.status, "needs_observation");
    assert.equal(result.project_id, null);
  } finally {
    await fixture.cleanup();
  }
});

test("a stale expression index degrades without changing storage", async () => {
  const fixture = await expressionFixture([gene("g1", "api.contract", "contract")], {
    index_head: "stale-head"
  });
  try {
    const before = await fixture.base.storage_digest();
    const result = await fixture.express();
    assert.equal(result.status, "degraded_pass_through");
    assert.equal(result.code, "expression_index_stale");
    assert.equal(await fixture.base.storage_digest(), before);
  } finally {
    await fixture.cleanup();
  }
});

test("a non-null caller Git head must match the resolved repository head", async () => {
  const fixture = await expressionFixture([gene("g1", "api.contract", "contract")]);
  try {
    const result = await fixture.express({ git_head: "caller-head" });
    assert.equal(result.status, "degraded_pass_through");
    assert.equal(result.code, "git_head_mismatch");
  } finally {
    await fixture.cleanup();
  }
});

test("non-Git projects express only project genes and report degraded lineage", async () => {
  const fixture = await expressionFixture([
    gene("project", "api.project", "contract"),
    gene("branch", "api.branch", "contract", {}, { git_anchor: "feature-a" })
  ], { real_git_head: null });
  try {
    const result = await fixture.express({ git_head: null });
    assert.equal(result.status, "expressed");
    assert.deepEqual(result.genes.map(({ gene_id }) => gene_id), ["project"]);
    assert.deepEqual(result.diagnostics, ["lineage_degraded"]);
  } finally {
    await fixture.cleanup();
  }
});

test("more than twelve applicable hard constraints returns bounded overflow", async () => {
  const fixture = await expressionFixture(Array.from({ length: 13 }, (_, index) => (
    gene(`hard-${String(index).padStart(2, "0")}`, `api.hard.${index}`, "hard_constraint")
  )));
  try {
    const result = await fixture.express();
    assert.equal(result.status, "conflict");
    assert.equal(result.code, "hard_constraint_overflow");
    assert.equal(result.conflicts[0]?.total, 13);
    assert.match(result.conflicts[0]?.ids_sha256 ?? "", /^[0-9a-f]{64}$/);
    assert.ok(Buffer.byteLength(JSON.stringify(result), "utf8") <= 6_144);
  } finally {
    await fixture.cleanup();
  }
});

test("canonical duplicates coalesce while retaining payload and evidence provenance", async () => {
  const fixture = await expressionFixture([
    gene("duplicate-a", "api.duplicate", "contract", {}, { statement: "Same rule" }),
    gene("duplicate-b", "api.duplicate", "contract", {}, { statement: "Same rule" })
  ]);
  try {
    const result = await fixture.express();
    assert.equal(result.status, "expressed");
    assert.equal(result.genes.length, 1);
    assert.equal(result.genes[0]?.conflict_state, "coalesced");
    assert.deepEqual(result.genes[0]?.evidence_refs, [
      "evidence-duplicate-a",
      "evidence-duplicate-b"
    ]);
    assert.equal(result.genes[0]?.lineage.payload_hashes.length, 3);
  } finally {
    await fixture.cleanup();
  }
});

test("non-hard expression truncates at the payload bound without exceeding the byte bound", async () => {
  const fixture = await expressionFixture(Array.from({ length: 20 }, (_, index) => (
    gene(`preference-${String(index).padStart(2, "0")}`, `api.preference.${index}`, "preference")
  )));
  try {
    const result = await fixture.express();
    assert.equal(result.status, "expressed");
    assert.ok(result.genes.length <= 12);
    assert.ok(result.diagnostics.includes("expression_truncated"));
    assert.ok(Buffer.byteLength(JSON.stringify(result), "utf8") <= 6_144);
  } finally {
    await fixture.cleanup();
  }
});

test("GitLineage uses bounded head and ancestry commands", async () => {
  const calls: string[][] = [];
  const lineage = new GitLineage(async (_cwd, args) => {
    calls.push([...args]);
    if (args[0] === "rev-parse") {
      return { stdout: `${"a".repeat(40)}\n`, stderr: "" };
    }
    return { stdout: "", stderr: "" };
  });

  assert.equal(await lineage.resolveHead("C:/project"), "a".repeat(40));
  assert.equal(await lineage.isAncestor("C:/project", "feature-a", "main"), true);
  assert.deepEqual(calls, [
    ["rev-parse", "--verify", "HEAD"],
    ["merge-base", "--is-ancestor", "feature-a", "main"]
  ]);
  assert.equal(calls.flat().includes("rev-list"), false);
});

test("GitLineage treats a non-repository as null lineage and exit one as non-ancestor", async () => {
  const noRepository = new GitLineage(async () => {
    throw Object.assign(new Error("not a repository"), {
      code: 128,
      stderr: "fatal: not a git repository"
    });
  });
  assert.equal(await noRepository.resolveHead("C:/project"), null);

  const unrelated = new GitLineage(async () => {
    throw Object.assign(new Error("not ancestor"), { code: 1, stderr: "" });
  });
  assert.equal(await unrelated.isAncestor("C:/project", "a", "b"), false);
});

test("task, operation, regulates, and path globs are exact structured filters", async () => {
  const fixture = await expressionFixture([
    gene("deep", "api.deep", "contract", { paths: ["src/**"] }),
    gene("shallow", "api.shallow", "contract", { paths: ["src/*"] }),
    gene("wrong-task", "api.task", "contract", {}, { task_kinds: ["feature"] }),
    gene("wrong-operation", "api.operation", "contract", {}, { operations: ["delete"] }),
    gene("wrong-domain", "api.domain", "contract", {}, { regulates: ["data"] })
  ]);
  try {
    const result = await fixture.express();
    assert.equal(result.status, "expressed");
    assert.deepEqual(result.genes.map(({ gene_id }) => gene_id), ["deep"]);
  } finally {
    await fixture.cleanup();
  }
});

test("a Git command failure degrades instead of returning a partial expression", async () => {
  const fixture = await expressionFixture([gene("g1", "api.contract", "contract")], {
    git_error: true
  });
  try {
    const result = await fixture.express();
    assert.equal(result.status, "degraded_pass_through");
    assert.equal(result.code, "git_lineage_unavailable");
    assert.deepEqual(result.genes, []);
  } finally {
    await fixture.cleanup();
  }
});

test("payload metadata that disagrees with the index degrades safely", async () => {
  const fixture = await expressionFixture([gene("g1", "api.contract", "contract")], {
    payload_gene: (item) => ({ ...item, statement: "Tampered statement" })
  });
  try {
    const result = await fixture.express();
    assert.equal(result.status, "degraded_pass_through");
    assert.equal(result.code, "expression_payload_invalid");
  } finally {
    await fixture.cleanup();
  }
});

test("identical expression inputs produce byte-identical normalized results", async () => {
  const fixture = await expressionFixture([
    gene("b", "api.b", "preference"),
    gene("a", "api.a", "contract")
  ]);
  try {
    const first = await fixture.express();
    const second = await fixture.express();
    assert.equal(JSON.stringify(second), JSON.stringify(first));
  } finally {
    await fixture.cleanup();
  }
});

interface GeneOptions {
  statement?: string;
  relationships?: GeneRelationship[];
  git_anchor?: string | null;
  status?: ProjectGene["status"];
  task_kinds?: string[];
  operations?: string[];
  regulates?: string[];
}

interface ExpressionFixtureOptions {
  real_git_head?: string | null;
  index_head?: string;
  ancestry?: Record<string, boolean>;
  git_error?: boolean;
  payload_gene?: (gene: ProjectGene) => ProjectGene;
}

interface TestExpressionFixture {
  base: InitializedKernelFixture;
  ancestry_calls: string[];
  express: (overrides?: Partial<ExpressionEngineInput>) => ReturnType<ExpressionEngine["express"]>;
  cleanup: () => Promise<void>;
}

async function expressionFixture(
  genes: ProjectGene[],
  options: ExpressionFixtureOptions = {}
): Promise<TestExpressionFixture> {
  const base = await initializedKernelFixture();
  try {
    const initialized = await base.seed_one_event();
    const records: GeneIndexRecord[] = [];
    for (const item of genes) {
      const stored = await base.write_orphan_payload({
        proposal_id: `proposal-${item.gene_id}`,
        proposal_hash: "a".repeat(64),
        authority: item.authority,
        gene: options.payload_gene?.(item) ?? item
      });
      records.push({
        gene_id: item.gene_id,
        semantic_key: item.semantic_key,
        kind: item.kind,
        status: item.status,
        scope: item.scope,
        expression_predicates: item.expression_predicates,
        regulates: item.regulates,
        relationships: item.lineage.relationships,
        git_anchor: item.git_anchor,
        payload_hash: stored.hash,
        constraint_hash: constraintHash(item)
      });
    }
    await base.write_expression_index({
      schema_version: "kernel.v1",
      project_id: base.marker.project_id,
      source_head_hash: options.index_head ?? initialized.head.event_hash,
      genes: records
    });

    const ancestryCalls: string[] = [];
    const lineage: GitLineageReader = {
      resolveHead: async () => {
        if (options.git_error) throw new Error("git unavailable");
        return options.real_git_head === undefined ? "main-head" : options.real_git_head;
      },
      isAncestor: async (_root, anchor, head) => {
        const key = `${anchor}->${head}`;
        ancestryCalls.push(key);
        return options.ancestry?.[key] ?? true;
      }
    };
    const engine = new ExpressionEngine({ data_root: base.data_root, git_lineage: lineage });
    return {
      base,
      ancestry_calls: ancestryCalls,
      express: (overrides = {}) => engine.express({
        ...expressionInput(base.project_root, "main-head"),
        ...overrides
      }),
      cleanup: base.cleanup
    };
  } catch (error) {
    await base.cleanup();
    throw error;
  }
}

function gene(
  geneId: string,
  semanticKey: string,
  kind: GeneKind,
  scope: Partial<ProjectGene["scope"]> = {},
  options: GeneOptions = {}
): ProjectGene {
  return {
    gene_id: geneId,
    semantic_key: semanticKey,
    kind,
    statement: options.statement ?? `Constraint for ${geneId}`,
    scope: {
      paths: scope.paths ?? ["src/api/**"],
      modules: scope.modules ?? ["auth"]
    },
    expression_predicates: {
      task_kinds: options.task_kinds ?? ["bug_fix"],
      operations: options.operations ?? ["modify"]
    },
    regulates: options.regulates ?? ["api"],
    authority: {
      type: "explicit_user",
      actor_ref: "test-user",
      confirmation_ref: `confirm-${geneId}`
    },
    status: options.status ?? "active",
    lineage: {
      parent_gene_ids: [],
      relationships: options.relationships ?? [],
      payload_hashes: ["b".repeat(64)]
    },
    evidence_refs: [`evidence-${geneId}`],
    git_anchor: options.git_anchor ?? null,
    created_event_id: `event-${geneId}`
  };
}

function constraintHash(item: ProjectGene): string {
  return sha256Canonical({
    kind: item.kind,
    statement: item.statement,
    scope: item.scope,
    expression_predicates: item.expression_predicates,
    regulates: item.regulates
  });
}

function expressionInput(projectRoot: string, gitHead: string | null): ExpressionEngineInput {
  return {
    project_root: projectRoot,
    git_head: gitHead,
    task_context: DEFAULT_CONTEXT
  };
}
