import { resolve } from "node:path";
import { LedgerStore } from "../kernel/ledger.js";
import {
  projectStorageRoot,
  readProjectMarker,
  type ProjectIdentityDependencies
} from "../kernel/projectIdentity.js";
import type {
  DecideMutationResult,
  EvidenceRef,
  ExpressGenesResult,
  GeneDraft,
  GeneRelationship,
  MutationAuthority,
  ObserveProjectResult,
  ProposeMutationResult,
  TaskContext
} from "../kernel/types.js";

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const nonemptyStringSchema = { type: "string", minLength: 1 } as const;
const projectRoot = { ...nonemptyStringSchema, maxLength: 4_096 } as const;
const boundedString = { ...nonemptyStringSchema, maxLength: 512 } as const;
const semanticKey = {
  ...nonemptyStringSchema,
  maxLength: 128,
  pattern: "^[a-z0-9][a-z0-9._-]*$"
} as const;
const hash = { type: "string", pattern: "^[0-9a-f]{64}$" } as const;
const uuid = {
  type: "string",
  pattern: "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$"
} as const;
const nullableBoundedString = {
  anyOf: [{ ...nonemptyStringSchema, maxLength: 256 }, { type: "null" }]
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
    summary: { ...nonemptyStringSchema, maxLength: 1_024 },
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

export interface KernelToolDependencies {
  data_root: string;
  identity?: Partial<ProjectIdentityDependencies>;
  now?: () => string;
}

export async function initializedLedger(projectRoot: string, deps: KernelToolDependencies): Promise<{
  project_id: string;
  ledger: LedgerStore;
}> {
  const marker = await readProjectMarker(projectRoot);
  if (!marker) throw new Error("PROJECT_NOT_INITIALIZED");
  return {
    project_id: marker.project_id,
    ledger: new LedgerStore({
      project_storage_root: projectStorageRoot(requiredDataRoot(deps), marker.project_id),
      project_id: marker.project_id
    })
  };
}

export function requiredDataRoot(deps: KernelToolDependencies): string {
  if (typeof deps.data_root !== "string" || deps.data_root.length === 0) {
    throw new Error("CODEDNA_DATA_ROOT_INVALID");
  }
  return resolve(deps.data_root);
}

export function strictRecord(
  value: unknown,
  allowedKeys: readonly string[],
  requiredKeys: readonly string[],
  code: string
): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(code);
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some((key) => !allowedKeys.includes(key))) {
    throw new Error(`${code}:UNKNOWN_FIELD`);
  }
  const missing = requiredKeys.find((key) => !(key in record));
  if (missing) throw new Error(`${code}:MISSING_${missing.toUpperCase()}`);
  return record;
}

export function nonemptyString(value: unknown, code: string, maxBytes = 512): string {
  if (
    typeof value !== "string"
    || value.length === 0
    || Buffer.byteLength(value, "utf8") > maxBytes
    || /[\0]/.test(value)
  ) {
    throw new Error(code);
  }
  return value;
}

export function nullableString(value: unknown, code: string, maxBytes = 512): string | null {
  return value === null ? null : nonemptyString(value, code, maxBytes);
}

export function hashString(value: unknown, code: string): string {
  const hash = nonemptyString(value, code, 64);
  if (!HASH_PATTERN.test(hash)) throw new Error(code);
  return hash;
}

export function uuidString(value: unknown, code: string): string {
  const id = nonemptyString(value, code, 64);
  if (!UUID_PATTERN.test(id)) throw new Error(code);
  return id;
}

export function stringArray(value: unknown, code: string): string[] {
  if (!Array.isArray(value) || value.length > 64) throw new Error(code);
  return value.map((item) => nonemptyString(item, code));
}

export function authority(value: unknown): MutationAuthority {
  const record = strictRecord(
    value,
    ["type", "actor_ref", "confirmation_ref"],
    ["type", "actor_ref", "confirmation_ref"],
    "AUTHORITY_INVALID"
  );
  const type = nonemptyString(record.type, "AUTHORITY_TYPE_INVALID");
  if (type !== "explicit_user" && type !== "project_policy") {
    throw new Error("AUTHORITY_TYPE_INVALID");
  }
  return {
    type,
    actor_ref: nonemptyString(record.actor_ref, "AUTHORITY_ACTOR_INVALID"),
    confirmation_ref: nonemptyString(record.confirmation_ref, "AUTHORITY_CONFIRMATION_INVALID")
  };
}

export function relationships(value: unknown): GeneRelationship[] {
  if (!Array.isArray(value) || value.length > 64) throw new Error("RELATIONSHIPS_INVALID");
  return value.map((item) => {
    const record = strictRecord(
      item,
      ["gene_id", "type"],
      ["gene_id", "type"],
      "RELATIONSHIP_INVALID"
    );
    const type = nonemptyString(record.type, "RELATIONSHIP_TYPE_INVALID");
    if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(type)) {
      throw new Error("RELATIONSHIP_TYPE_INVALID");
    }
    return {
      gene_id: uuidString(record.gene_id, "RELATIONSHIP_GENE_ID_INVALID"),
      type: type as GeneRelationship["type"]
    };
  });
}

export function geneDraft(value: unknown): GeneDraft {
  const record = strictRecord(value, [
    "gene_id", "semantic_key", "kind", "statement", "scope", "expression_predicates",
    "regulates", "relationships", "evidence_refs", "git_anchor"
  ], [
    "gene_id", "semantic_key", "kind", "statement", "scope", "expression_predicates",
    "regulates", "relationships", "evidence_refs", "git_anchor"
  ], "CANDIDATE_GENE_INVALID");
  const kind = nonemptyString(record.kind, "GENE_KIND_INVALID");
  if (!["hard_constraint", "contract", "decision", "invariant", "preference"].includes(kind)) {
    throw new Error("GENE_KIND_INVALID");
  }
  const scope = strictRecord(record.scope, ["paths", "modules"], ["paths", "modules"], "GENE_SCOPE_INVALID");
  const predicates = strictRecord(
    record.expression_predicates,
    ["task_kinds", "operations"],
    ["task_kinds", "operations"],
    "GENE_PREDICATES_INVALID"
  );
  return {
    gene_id: uuidString(record.gene_id, "GENE_ID_INVALID"),
    semantic_key: nonemptyString(record.semantic_key, "SEMANTIC_KEY_INVALID", 128),
    kind: kind as GeneDraft["kind"],
    statement: nonemptyString(record.statement, "GENE_STATEMENT_INVALID", 512),
    scope: {
      paths: stringArray(scope.paths, "GENE_SCOPE_PATHS_INVALID"),
      modules: stringArray(scope.modules, "GENE_SCOPE_MODULES_INVALID")
    },
    expression_predicates: {
      task_kinds: stringArray(predicates.task_kinds, "GENE_TASK_KINDS_INVALID"),
      operations: stringArray(predicates.operations, "GENE_OPERATIONS_INVALID")
    },
    regulates: stringArray(record.regulates, "GENE_REGULATES_INVALID"),
    relationships: relationships(record.relationships),
    evidence_refs: stringArray(record.evidence_refs, "GENE_EVIDENCE_REFS_INVALID"),
    git_anchor: nullableString(record.git_anchor, "GENE_GIT_ANCHOR_INVALID")
  };
}

export function taskContext(value: unknown): TaskContext {
  const record = strictRecord(value,
    ["task_kind", "operations", "paths", "modules", "regulates"],
    ["task_kind", "operations", "paths", "modules", "regulates"],
    "TASK_CONTEXT_INVALID"
  );
  return {
    task_kind: nonemptyString(record.task_kind, "TASK_KIND_INVALID"),
    operations: stringArray(record.operations, "TASK_OPERATIONS_INVALID"),
    paths: stringArray(record.paths, "TASK_PATHS_INVALID"),
    modules: stringArray(record.modules, "TASK_MODULES_INVALID"),
    regulates: stringArray(record.regulates, "TASK_REGULATES_INVALID")
  };
}

export function evidenceRefs(value: unknown): EvidenceRef[] {
  if (!Array.isArray(value) || value.length > 64) throw new Error("HOST_EVIDENCE_INVALID");
  return value.map((item) => {
    const record = strictRecord(item, [
      "evidence_id", "kind", "summary", "paths", "sha256", "git_anchor"
    ], [
      "evidence_id", "kind", "summary", "paths", "sha256", "git_anchor"
    ], "HOST_EVIDENCE_INVALID");
    const kind = nonemptyString(record.kind, "HOST_EVIDENCE_KIND_INVALID");
    if (!["project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"].includes(kind)) {
      throw new Error("HOST_EVIDENCE_KIND_INVALID");
    }
    return {
      evidence_id: nonemptyString(record.evidence_id, "HOST_EVIDENCE_ID_INVALID"),
      kind: kind as EvidenceRef["kind"],
      summary: nonemptyString(record.summary, "HOST_EVIDENCE_SUMMARY_INVALID", 1_024),
      paths: stringArray(record.paths, "HOST_EVIDENCE_PATHS_INVALID"),
      sha256: record.sha256 === null ? null : hashString(record.sha256, "HOST_EVIDENCE_HASH_INVALID"),
      git_anchor: nullableString(record.git_anchor, "HOST_EVIDENCE_GIT_ANCHOR_INVALID")
    };
  });
}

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
