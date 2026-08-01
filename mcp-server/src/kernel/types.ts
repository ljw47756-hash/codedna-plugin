export type GeneKind = "hard_constraint" | "contract" | "decision" | "invariant" | "preference";
export type GeneStatus = "active" | "recessive" | "superseded" | "revoked" | "erased";
export type ProposalAction = "introduce" | "supersede" | "revoke" | "erase";
export type MutationDecision = "accept" | "reject" | "supersede" | "revoke" | "erase";
export type GeneRelationshipType = "extends" | "compatible_with" | "conflicts_with" | "supersedes";
export type DecisionLifecycleOutcome = "accepted" | "rejected" | "superseded" | "revoked";

export interface MutationAuthority {
  type: "explicit_user" | "project_policy";
  actor_ref: string;
  confirmation_ref: string;
}

export interface DecisionLifecycleBinding {
  proposal_id: string;
  proposal_hash: string;
  action: ProposalAction;
  outcome: DecisionLifecycleOutcome;
  decision_event_id: string;
  gene_id?: string;
  semantic_key?: string;
}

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
  decision_binding?: DecisionLifecycleBinding;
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
  authority: MutationAuthority;
  status: GeneStatus;
  lineage: { parent_gene_ids: string[]; relationships: GeneRelationship[]; payload_hashes: string[] };
  evidence_refs: string[];
  git_anchor: string | null;
  created_event_id: string;
}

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
  expected_head: string | null;
  action: ProposalAction;
  semantic_key: string;
  candidate_gene: GeneDraft | null;
  target_gene_id: string | null;
  relationships: GeneRelationship[];
  evidence_refs: string[];
  git_anchor: string | null;
  authority?: MutationAuthority;
  created_event_id: string;
}

export interface ProposeMutationInput {
  expected_head: string;
  action: ProposalAction;
  semantic_key: string;
  candidate_gene: GeneDraft | null;
  target_gene_id: string | null;
  relationships: GeneRelationship[];
  evidence_refs: string[];
  git_anchor: string | null;
  authority: MutationAuthority;
}

export interface DecideMutationInput {
  proposal_id: string;
  proposal_hash: string;
  expected_head: string;
  decision: MutationDecision;
  authority: MutationAuthority;
}

export type ProposalLifecycleStatus =
  | "proposed"
  | "accepted"
  | "rejected"
  | "superseded"
  | "revoked"
  | "erased";

export interface MutationProposalState {
  proposal: MutationProposal;
  status: ProposalLifecycleStatus;
  payload_hashes: string[];
  decision_event_id: string | null;
}

export interface KernelState {
  project_id: string | null;
  genotype: {
    genes: Map<string, ProjectGene>;
    proposals: Map<string, MutationProposalState>;
    decided_proposal_ids: Set<string>;
  };
  phenotype: {
    observations: Map<string, Observation>;
    candidates: Map<string, MutationCandidate>;
  };
  erased_payload_hashes: Set<string>;
}

export interface KernelIndexPaths {
  project_storage_root: string;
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

export type IndexReadStatus = "ok" | "missing" | "stale" | "invalid";

export interface IndexReadResult<T> {
  status: IndexReadStatus;
  index: T | null;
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

export type ObserveProjectMode = "initialize" | "milestone" | "post_task" | "recover";

export interface ObserveProjectInput {
  project_root: string;
  mode: ObserveProjectMode;
  continuous_inheritance?: boolean;
  max_files?: number;
  max_depth?: number;
  host_evidence?: EvidenceRef[];
  legacy_roots?: string[];
  git_anchor?: string | null;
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
