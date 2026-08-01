import type {
  DecideMutationResult,
  ExpressGenesResult,
  ObserveProjectResult,
  ProposeMutationResult
} from "../kernel/types.js";
import { decideMutation } from "./decideMutation.js";
import { expressGenes } from "./expressGenes.js";
import type { KernelToolDependencies } from "./kernelToolCommon.js";
import { observeProject } from "./observeProject.js";
import { proposeMutation } from "./proposeMutation.js";

const nonemptyString = { type: "string", minLength: 1 } as const;
const projectRoot = { ...nonemptyString, maxLength: 4_096 } as const;
const boundedString = { ...nonemptyString, maxLength: 512 } as const;
const semanticKey = {
  ...nonemptyString,
  maxLength: 128,
  pattern: "^[a-z0-9][a-z0-9._-]*$"
} as const;
const hash = { type: "string", pattern: "^[0-9a-f]{64}$" } as const;
const uuid = {
  type: "string",
  pattern: "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
} as const;
const nullableBoundedString = {
  anyOf: [{ ...nonemptyString, maxLength: 256 }, { type: "null" }]
} as const;
const boundedStringArray = {
  type: "array",
  maxItems: 64,
  items: boundedString
} as const;
const authoritySchema = strictObject(
  ["type", "actor_ref", "confirmation_ref"],
  {
    type: { type: "string", enum: ["explicit_user", "project_policy"] },
    actor_ref: boundedString,
    confirmation_ref: boundedString
  }
);
const relationshipSchema = strictObject(
  ["gene_id", "type"],
  {
    gene_id: uuid,
    type: {
      type: "string",
      enum: ["extends", "compatible_with", "conflicts_with", "supersedes"]
    }
  }
);
const relationshipArray = {
  type: "array",
  maxItems: 64,
  items: relationshipSchema
} as const;
const geneScopeSchema = strictObject(
  ["paths", "modules"],
  { paths: boundedStringArray, modules: boundedStringArray }
);
const expressionPredicatesSchema = strictObject(
  ["task_kinds", "operations"],
  { task_kinds: boundedStringArray, operations: boundedStringArray }
);
const geneDraftSchema = strictObject(
  [
    "gene_id",
    "semantic_key",
    "kind",
    "statement",
    "scope",
    "expression_predicates",
    "regulates",
    "relationships",
    "evidence_refs",
    "git_anchor"
  ],
  {
    gene_id: uuid,
    semantic_key: semanticKey,
    kind: {
      type: "string",
      enum: ["hard_constraint", "contract", "decision", "invariant", "preference"]
    },
    statement: boundedString,
    scope: geneScopeSchema,
    expression_predicates: expressionPredicatesSchema,
    regulates: boundedStringArray,
    relationships: relationshipArray,
    evidence_refs: boundedStringArray,
    git_anchor: nullableBoundedString
  }
);
const taskContextSchema = strictObject(
  ["task_kind", "operations", "paths", "modules", "regulates"],
  {
    task_kind: boundedString,
    operations: boundedStringArray,
    paths: boundedStringArray,
    modules: boundedStringArray,
    regulates: boundedStringArray
  }
);
const evidenceRefSchema = strictObject(
  ["evidence_id", "kind", "summary", "paths", "sha256", "git_anchor"],
  {
    evidence_id: boundedString,
    kind: {
      type: "string",
      enum: ["project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"]
    },
    summary: { ...nonemptyString, maxLength: 1_024 },
    paths: boundedStringArray,
    sha256: { anyOf: [hash, { type: "null" }] },
    git_anchor: nullableBoundedString
  }
);

export const expressGenesSchema = strictObject(
  ["project_root", "git_head", "task_context"],
  {
    project_root: projectRoot,
    git_head: nullableBoundedString,
    task_context: taskContextSchema
  }
);

export const observeProjectSchema = strictObject(
  ["project_root", "mode"],
  {
    project_root: projectRoot,
    mode: { type: "string", enum: ["initialize", "milestone", "post_task", "recover"] },
    continuous_inheritance: { type: "boolean" },
    max_files: { type: "integer", minimum: 1, maximum: 10_000 },
    max_depth: { type: "integer", minimum: 0, maximum: 16 },
    host_evidence: { type: "array", maxItems: 64, items: evidenceRefSchema },
    legacy_roots: boundedStringArray,
    git_anchor: nullableBoundedString
  }
);

export const proposeMutationSchema = strictObject(
  [
    "project_root",
    "expected_head",
    "action",
    "semantic_key",
    "candidate_gene",
    "target_gene_id",
    "relationships",
    "evidence_refs",
    "git_anchor",
    "authority"
  ],
  {
    project_root: projectRoot,
    expected_head: hash,
    action: { type: "string", enum: ["introduce", "supersede", "revoke", "erase"] },
    semantic_key: semanticKey,
    candidate_gene: { anyOf: [geneDraftSchema, { type: "null" }] },
    target_gene_id: { anyOf: [uuid, { type: "null" }] },
    relationships: relationshipArray,
    evidence_refs: boundedStringArray,
    git_anchor: nullableBoundedString,
    authority: authoritySchema
  }
);

export const decideMutationSchema = strictObject(
  ["project_root", "proposal_id", "proposal_hash", "expected_head", "decision", "authority"],
  {
    project_root: projectRoot,
    proposal_id: uuid,
    proposal_hash: hash,
    expected_head: hash,
    decision: { type: "string", enum: ["accept", "reject", "supersede", "revoke", "erase"] },
    authority: authoritySchema
  }
);

export const toolDefinitions = [
  {
    name: "codedna_express_genes",
    description: "Read only the relevant confirmed project genes for one structured task context.",
    inputSchema: expressGenesSchema
  },
  {
    name: "codedna_observe_project",
    description: "Explicitly record bounded project phenotype evidence and return inert mutation candidates.",
    inputSchema: observeProjectSchema
  },
  {
    name: "codedna_propose_mutation",
    description: "Create an immutable project-gene mutation proposal without activating it.",
    inputSchema: proposeMutationSchema
  },
  {
    name: "codedna_decide_mutation",
    description: "Accept, reject, supersede, revoke, or erase one exact pending mutation proposal.",
    inputSchema: decideMutationSchema
  }
] as const;

export type CodeDnaToolName = (typeof toolDefinitions)[number]["name"];
export type ToolResult =
  | ExpressGenesResult
  | ObserveProjectResult
  | ProposeMutationResult
  | DecideMutationResult;
export type ToolHandler = (
  value: unknown,
  deps: KernelToolDependencies
) => Promise<ToolResult>;

export const toolHandlers = {
  codedna_express_genes: expressGenes,
  codedna_observe_project: observeProject,
  codedna_propose_mutation: proposeMutation,
  codedna_decide_mutation: decideMutation
} satisfies Record<CodeDnaToolName, ToolHandler>;

function strictObject<
  Required extends readonly string[],
  Properties extends Record<string, unknown>
>(required: Required, properties: Properties) {
  return {
    type: "object",
    additionalProperties: false,
    required,
    properties
  } as const;
}
