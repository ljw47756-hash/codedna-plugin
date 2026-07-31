import { randomUUID } from "node:crypto";
import { canonicalJson, sha256Canonical } from "./canonicalJson.js";
import {
  MAX_ARRAY_ITEMS,
  MAX_EVENT_PAYLOAD_BYTES,
  MAX_GENE_STATEMENT_BYTES,
  MAX_SEMANTIC_KEY_BYTES
} from "./constants.js";
import {
  LedgerStore,
  LedgerWriteError,
  type AppendEventInput,
  type AppendEventResult
} from "./ledger.js";
import { reduceKernelState } from "./reducers.js";
import { assertPayloadBounds, detectSensitiveData } from "./sensitiveData.js";
import type {
  DecideMutationInput,
  DecideMutationResult,
  DecisionLifecycleBinding,
  GeneDraft,
  GeneRelationship,
  GeneScope,
  KernelState,
  LedgerEvent,
  LedgerHead,
  MutationAuthority,
  MutationDecision,
  MutationProposal,
  MutationProposalState,
  ProjectGene,
  ProposalAction,
  ProposeMutationInput,
  ProposeMutationResult
} from "./types.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HASH_PATTERN = /^[0-9a-f]{64}$/;
const SEMANTIC_KEY_PATTERN = /^[a-z0-9][a-z0-9._-]*$/;
const AUTHORITY_KEYS = ["actor_ref", "confirmation_ref", "type"] as const;
const GENE_KEYS = [
  "evidence_refs",
  "expression_predicates",
  "gene_id",
  "git_anchor",
  "kind",
  "regulates",
  "relationships",
  "scope",
  "semantic_key",
  "statement"
] as const;
const DECISION_FOR_ACTION: Record<ProposalAction, MutationDecision> = {
  introduce: "accept",
  supersede: "supersede",
  revoke: "revoke",
  erase: "erase"
};
const EVENT_FOR_DECISION: Record<MutationDecision, string> = {
  accept: "mutation_accepted",
  reject: "mutation_rejected",
  supersede: "mutation_superseded",
  revoke: "mutation_revoked",
  erase: "mutation_erased"
};
const STATUS_FOR_DECISION: Record<MutationDecision, DecideMutationResult["status"]> = {
  accept: "accepted",
  reject: "rejected",
  supersede: "superseded",
  revoke: "revoked",
  erase: "erased"
};

export interface MutationServiceOptions {
  ledger: LedgerStore;
  project_id: string;
  random_uuid?: () => string;
}

interface StateSnapshot {
  events: LedgerEvent[];
  state: KernelState;
}

interface DecisionTerminalPayload {
  proposal_id: string;
  proposal_hash: string;
  action: ProposalAction;
  outcome: DecisionLifecycleBinding["outcome"];
  decision_event_id: string;
  decision_payload_hash: string;
  proposal_event_id: string;
  proposal_payload_hash: string;
  gene_id: string;
}

export class MutationService {
  private readonly ledger: LedgerStore;
  private readonly project_id: string;
  private readonly random_uuid: () => string;

  constructor(options: MutationServiceOptions) {
    assertUuid(options.project_id, "PROJECT_ID_INVALID");
    this.ledger = options.ledger;
    this.project_id = options.project_id;
    this.random_uuid = options.random_uuid ?? randomUUID;
  }

  async propose(input: ProposeMutationInput): Promise<ProposeMutationResult> {
    const sensitiveMatches = detectSensitiveData(input);
    if (sensitiveMatches.length > 0) {
      const expectedHead = requiredHash(input.expected_head, "EXPECTED_HEAD_INVALID");
      const append = await this.appendWithCommittedResult({
        event_type: "sensitive_payload_rejected",
        payload: {
          operation: "mutation_proposal",
          code: "SENSITIVE_PAYLOAD_REJECTED",
          detected_kinds: [...new Set(sensitiveMatches.map(({ kind }) => kind))].sort()
        },
        expected_head: expectedHead,
        git_anchor: null
      });
      return {
        status: "rejected_sensitive_payload",
        proposal_id: null,
        proposal_hash: null,
        ledger_head: append.head.event_hash,
        diagnostics: append.post_commit_degraded ? ["post_commit_degraded"] : []
      };
    }

    const candidate = validateProposalInput(input);
    await this.assertCurrentHead(candidate.expected_head);
    const snapshot = await this.loadState();
    assertProposalTransition(candidate, snapshot.state);

    const proposalId = this.random_uuid();
    assertUuid(proposalId, "PROPOSAL_ID_INVALID");
    let proposal: MutationProposal | null = null;
    const appendInput: AppendEventInput = {
      event_type: "mutation_proposed",
      payload: (eventId: string) => {
        const withoutHash: Omit<MutationProposal, "proposal_hash"> = {
          proposal_id: proposalId,
          project_id: this.project_id,
          expected_head: candidate.expected_head,
          action: candidate.action,
          semantic_key: candidate.semantic_key,
          candidate_gene: candidate.candidate_gene,
          target_gene_id: candidate.target_gene_id,
          relationships: candidate.relationships,
          evidence_refs: candidate.evidence_refs,
          git_anchor: candidate.git_anchor,
          authority: candidate.authority,
          created_event_id: eventId
        };
        proposal = {
          ...withoutHash,
          proposal_hash: sha256Canonical(withoutHash)
        };
        return { proposal };
      },
      expected_head: candidate.expected_head,
      git_anchor: candidate.git_anchor
    };

    const appended = await this.appendWithCommittedResult(appendInput);
    const createdProposal = requiredCreatedProposal(proposal);
    return {
      status: "proposed",
      proposal_id: createdProposal.proposal_id,
      proposal_hash: createdProposal.proposal_hash,
      ledger_head: appended.head.event_hash,
      diagnostics: appended.post_commit_degraded ? ["post_commit_degraded"] : []
    };
  }

  async decide(input: DecideMutationInput): Promise<DecideMutationResult> {
    if (detectSensitiveData(input).length > 0) {
      throw new Error("SENSITIVE_PAYLOAD_REJECTED");
    }
    const decision = validateDecisionInput(input);
    await this.assertCurrentHead(decision.expected_head);
    const snapshot = await this.loadState();
    const proposalState = requiredPendingProposal(snapshot.state, decision.proposal_id);
    const proposal = proposalState.proposal;
    if (proposal.proposal_hash !== decision.proposal_hash) {
      throw new Error(`PROPOSAL_HASH_MISMATCH:${proposal.proposal_id}`);
    }
    assertCanonicalProposal(proposal);
    const proposalEvent = requiredProposalEvent(snapshot.events, proposalState);
    if (decision.expected_head !== proposalEvent.event_hash) {
      throw new Error(
        `PROPOSAL_HEAD_MISMATCH:${proposal.proposal_id}:expected=${proposalEvent.event_hash}`
      );
    }
    const requiredDecision = DECISION_FOR_ACTION[proposal.action];
    if (decision.decision !== "reject" && decision.decision !== requiredDecision) {
      throw new Error(
        `PROPOSAL_DECISION_MISMATCH:${proposal.proposal_id}:${proposal.action}:${decision.decision}`
      );
    }

    const payload = decisionPayload(
      decision,
      proposalState,
      snapshot
    );
    const appendInput: AppendEventInput = {
      event_type: EVENT_FOR_DECISION[decision.decision],
      payload,
      expected_head: decision.expected_head,
      git_anchor: proposal.git_anchor
    };
    const appended = await this.appendWithCommittedResult(appendInput);
    return {
      status: STATUS_FOR_DECISION[decision.decision],
      proposal_id: proposal.proposal_id,
      affected_gene_ids: affectedGeneIds(proposal, decision.decision),
      ledger_head: appended.head.event_hash,
      index_degraded: appended.post_commit_degraded
    };
  }

  private async loadState(): Promise<StateSnapshot> {
    const events = await this.ledger.readCommittedEvents();
    const state = await reduceKernelState(events, async (hash) => (
      await this.ledger.readPayload(hash)
    ).value);
    return { events, state };
  }

  private async assertCurrentHead(expectedHead: string): Promise<void> {
    const current = await this.ledger.readHead();
    if (current?.event_hash !== expectedHead) {
      throw new Error(`STALE_LEDGER_HEAD:current_head=${current?.event_hash ?? "null"}`);
    }
  }

  private async appendWithCommittedResult(input: AppendEventInput): Promise<AppendEventResult> {
    try {
      return await this.ledger.append(input);
    } catch (error) {
      if (!(error instanceof LedgerWriteError) || !error.committed || !error.current_head) {
        throw error;
      }
      const event = (await this.ledger.readCommittedEvents()).find(
        ({ event_id }) => event_id === error.current_head?.event_id
      );
      if (!event || !(await this.committedEventMatchesInput(event, input))) {
        throw new LedgerWriteError(
          "LEDGER_RETRY_REQUIRED",
          `LEDGER_RETRY_REQUIRED:current_head=${error.current_head.event_hash}`,
          error.current_head,
          false,
          { cause: error }
        );
      }
      return {
        event,
        head: error.current_head,
        payload_hash: event.payload_hash,
        post_commit_degraded: true
      };
    }
  }

  private async committedEventMatchesInput(
    event: LedgerEvent,
    input: AppendEventInput
  ): Promise<boolean> {
    if (event.event_type !== input.event_type || event.git_anchor !== input.git_anchor) {
      return false;
    }
    try {
      const expectedPayload = typeof input.payload === "function"
        ? input.payload(event.event_id)
        : input.payload;
      const actualPayload = (await this.ledger.readPayload(event.payload_hash)).value;
      return canonicalJson(actualPayload) === canonicalJson(expectedPayload);
    } catch {
      return false;
    }
  }
}

function validateProposalInput(input: ProposeMutationInput): ProposeMutationInput {
  assertPlainRecord(input, "PROPOSAL_INPUT_INVALID");
  assertOnlyKeys(input, [
    "action",
    "authority",
    "candidate_gene",
    "evidence_refs",
    "expected_head",
    "git_anchor",
    "relationships",
    "semantic_key",
    "target_gene_id"
  ], "PROPOSAL_FIELDS_INVALID");
  const action = requiredAction(input.action);
  const semanticKey = requiredSemanticKey(input.semantic_key);
  const candidate = input.candidate_gene === null
    ? null
    : validateGeneDraft(input.candidate_gene);
  const targetGeneId = input.target_gene_id === null
    ? null
    : requiredUuid(input.target_gene_id, "TARGET_GENE_ID_INVALID");
  const relationships = validateRelationships(input.relationships);
  const evidenceRefs = validateStringArray(input.evidence_refs, "EVIDENCE_REFS_INVALID");
  const gitAnchor = input.git_anchor === null
    ? null
    : boundedString(input.git_anchor, 256, "GIT_ANCHOR_INVALID");
  const authority = validateAuthority(input.authority);
  const expectedHead = requiredHash(input.expected_head, "EXPECTED_HEAD_INVALID");

  if (candidate) {
    if (candidate.semantic_key !== semanticKey) throw new Error("PROPOSAL_SEMANTIC_KEY_MISMATCH");
    if (canonicalJson(candidate.relationships) !== canonicalJson(relationships)) {
      throw new Error("PROPOSAL_RELATIONSHIPS_MISMATCH");
    }
    if (canonicalJson(candidate.evidence_refs) !== canonicalJson(evidenceRefs)) {
      throw new Error("PROPOSAL_EVIDENCE_REFS_MISMATCH");
    }
    if (candidate.git_anchor !== gitAnchor) throw new Error("PROPOSAL_GIT_ANCHOR_MISMATCH");
  }

  const normalized: ProposeMutationInput = {
    expected_head: expectedHead,
    action,
    semantic_key: semanticKey,
    candidate_gene: candidate,
    target_gene_id: targetGeneId,
    relationships,
    evidence_refs: evidenceRefs,
    git_anchor: gitAnchor,
    authority
  };
  assertPayloadBounds(normalized, {
    label: "mutation proposal",
    max_bytes: MAX_EVENT_PAYLOAD_BYTES,
    max_items: MAX_ARRAY_ITEMS
  });
  return normalized;
}

function validateDecisionInput(input: DecideMutationInput): DecideMutationInput {
  assertPlainRecord(input, "DECISION_INPUT_INVALID");
  assertOnlyKeys(input, [
    "authority",
    "decision",
    "expected_head",
    "proposal_hash",
    "proposal_id"
  ], "DECISION_FIELDS_INVALID");
  const decision = input.decision;
  if (!["accept", "reject", "supersede", "revoke", "erase"].includes(decision)) {
    throw new Error(`DECISION_INVALID:${String(decision)}`);
  }
  return {
    proposal_id: requiredUuid(input.proposal_id, "PROPOSAL_ID_INVALID"),
    proposal_hash: boundedString(input.proposal_hash, 256, "PROPOSAL_HASH_INVALID"),
    expected_head: requiredHash(input.expected_head, "EXPECTED_HEAD_INVALID"),
    decision,
    authority: validateAuthority(input.authority)
  };
}

function validateGeneDraft(input: GeneDraft): GeneDraft {
  assertPlainRecord(input, "GENE_DRAFT_INVALID");
  assertOnlyKeys(input, GENE_KEYS, "GENE_FIELDS_INVALID");
  const kind = input.kind;
  if (!["hard_constraint", "contract", "decision", "invariant", "preference"].includes(kind)) {
    throw new Error(`GENE_KIND_INVALID:${String(kind)}`);
  }
  const statement = boundedString(
    input.statement,
    MAX_GENE_STATEMENT_BYTES,
    "GENE_STATEMENT_TOO_LARGE"
  );
  const scope = validateScope(input.scope);
  const predicates = input.expression_predicates;
  assertPlainRecord(predicates, "EXPRESSION_PREDICATES_INVALID");
  assertOnlyKeys(predicates, ["operations", "task_kinds"], "EXPRESSION_PREDICATE_FIELDS_INVALID");
  return {
    gene_id: requiredUuid(input.gene_id, "GENE_ID_INVALID"),
    semantic_key: requiredSemanticKey(input.semantic_key),
    kind,
    statement,
    scope,
    expression_predicates: {
      task_kinds: validateStringArray(predicates.task_kinds, "TASK_KINDS_INVALID"),
      operations: validateStringArray(predicates.operations, "OPERATIONS_INVALID")
    },
    regulates: validateStringArray(input.regulates, "REGULATES_INVALID"),
    relationships: validateRelationships(input.relationships),
    evidence_refs: validateStringArray(input.evidence_refs, "EVIDENCE_REFS_INVALID"),
    git_anchor: input.git_anchor === null
      ? null
      : boundedString(input.git_anchor, 256, "GIT_ANCHOR_INVALID")
  };
}

function validateScope(input: GeneScope): GeneScope {
  assertPlainRecord(input, "GENE_SCOPE_INVALID");
  assertOnlyKeys(input, ["modules", "paths"], "GENE_SCOPE_FIELDS_INVALID");
  return {
    paths: validateStringArray(input.paths, "GENE_SCOPE_PATHS_INVALID"),
    modules: validateStringArray(input.modules, "GENE_SCOPE_MODULES_INVALID")
  };
}

function validateRelationships(input: GeneRelationship[]): GeneRelationship[] {
  if (!Array.isArray(input)) throw new Error("GENE_RELATIONSHIPS_INVALID");
  if (input.length > MAX_ARRAY_ITEMS) {
    throw new Error(`gene relationships exceeds ${MAX_ARRAY_ITEMS} array items.`);
  }
  return input.map((relationship) => {
    assertPlainRecord(relationship, "GENE_RELATIONSHIP_INVALID");
    assertOnlyKeys(relationship, ["gene_id", "type"], "GENE_RELATIONSHIP_FIELDS_INVALID");
    if (!["extends", "compatible_with", "conflicts_with", "supersedes"].includes(
      relationship.type
    )) {
      throw new Error(`GENE_RELATIONSHIP_TYPE_INVALID:${String(relationship.type)}`);
    }
    return {
      gene_id: requiredUuid(relationship.gene_id, "GENE_RELATIONSHIP_ID_INVALID"),
      type: relationship.type
    };
  });
}

function validateAuthority(input: MutationAuthority): MutationAuthority {
  assertPlainRecord(input, "AUTHORITY_INVALID");
  assertOnlyKeys(input, AUTHORITY_KEYS, "AUTHORITY_FIELDS_INVALID");
  if (input.type !== "explicit_user" && input.type !== "project_policy") {
    throw new Error(`AUTHORITY_TYPE_INVALID:${String(input.type)}`);
  }
  return {
    type: input.type,
    actor_ref: boundedString(input.actor_ref, 256, "AUTHORITY_ACTOR_REF_INVALID"),
    confirmation_ref: boundedString(
      input.confirmation_ref,
      256,
      "AUTHORITY_CONFIRMATION_REF_INVALID"
    )
  };
}

function assertProposalTransition(input: ProposeMutationInput, state: KernelState): void {
  const target = input.target_gene_id === null
    ? null
    : state.genotype.genes.get(input.target_gene_id) ?? null;
  if (input.action === "introduce") {
    if (!input.candidate_gene || input.target_gene_id !== null) {
      throw new Error("PROPOSAL_STRUCTURE_INVALID:introduce");
    }
  } else if (input.action === "supersede") {
    if (!input.candidate_gene || !target || input.target_gene_id === null) {
      throw new Error("PROPOSAL_STRUCTURE_INVALID:supersede");
    }
    if (!input.candidate_gene.relationships.some((relationship) => (
      relationship.gene_id === input.target_gene_id && relationship.type === "supersedes"
    ))) {
      throw new Error("SUPERSESSION_RELATIONSHIP_REQUIRED");
    }
  } else if (input.candidate_gene !== null || !target || input.target_gene_id === null) {
    throw new Error(`PROPOSAL_STRUCTURE_INVALID:${input.action}`);
  }

  if (target) {
    if (target.semantic_key !== input.semantic_key) {
      throw new Error(`PROPOSAL_SEMANTIC_KEY_MISMATCH:${target.gene_id}`);
    }
    if (target.status === "erased" || (input.action !== "erase" && target.status === "revoked")) {
      throw new Error(`GENE_TERMINAL:${target.gene_id}:${target.status}`);
    }
  }
  if (input.candidate_gene) {
    if (state.genotype.genes.has(input.candidate_gene.gene_id)) {
      throw new Error(`DUPLICATE_GENE:${input.candidate_gene.gene_id}`);
    }
    assertNoStructuralConflict(input.candidate_gene, state);
  }
}

function assertNoStructuralConflict(candidate: GeneDraft, state: KernelState): void {
  for (const existing of state.genotype.genes.values()) {
    if (existing.status !== "active" || existing.semantic_key !== candidate.semantic_key) continue;
    if (!scopesOverlap(existing.scope, candidate.scope)) continue;
    if (!predicatesOverlap(existing, candidate)) continue;
    if (canonicalGeneConstraint(existing) === canonicalGeneConstraint(candidate)) continue;
    const related = candidate.relationships.some((relation) => (
      relation.gene_id === existing.gene_id
      && (relation.type === "compatible_with" || relation.type === "supersedes")
    ));
    if (!related) throw new Error(`GENE_CONFLICT:${existing.gene_id}`);
  }
}

function scopesOverlap(left: GeneScope, right: GeneScope): boolean {
  return dimensionOverlaps(left.paths, right.paths)
    && dimensionOverlaps(left.modules, right.modules);
}

function predicatesOverlap(left: ProjectGene, right: GeneDraft): boolean {
  return dimensionOverlaps(
    left.expression_predicates.task_kinds,
    right.expression_predicates.task_kinds
  ) && dimensionOverlaps(
    left.expression_predicates.operations,
    right.expression_predicates.operations
  );
}

function dimensionOverlaps(left: string[], right: string[]): boolean {
  if (left.length === 0 || right.length === 0) return true;
  return left.some((value) => right.includes(value));
}

function canonicalGeneConstraint(gene: ProjectGene | GeneDraft): string {
  return canonicalJson({
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates
  });
}

function requiredPendingProposal(state: KernelState, proposalId: string): MutationProposalState {
  const proposalState = state.genotype.proposals.get(proposalId);
  if (!proposalState) throw new Error(`PROPOSAL_NOT_FOUND:${proposalId}`);
  if (
    proposalState.status !== "proposed"
    || state.genotype.decided_proposal_ids.has(proposalId)
  ) {
    throw new Error(`PROPOSAL_ALREADY_DECIDED:${proposalId}:${proposalState.status}`);
  }
  return proposalState;
}

function assertCanonicalProposal(proposal: MutationProposal): void {
  if (!proposal.authority) throw new Error(`LEGACY_PROPOSAL_INERT:${proposal.proposal_id}`);
  validateAuthority(proposal.authority);
  assertUuid(proposal.proposal_id, "PROPOSAL_ID_INVALID");
  const { proposal_hash: proposalHash, ...hashInput } = proposal;
  if (sha256Canonical(hashInput) !== proposalHash) {
    throw new Error(`PROPOSAL_HASH_MISMATCH:${proposal.proposal_id}`);
  }
}

function requiredProposalEvent(
  events: readonly LedgerEvent[],
  proposalState: MutationProposalState
): LedgerEvent {
  const event = events.find((candidate) => (
    candidate.event_type === "mutation_proposed"
    && candidate.event_id === proposalState.proposal.created_event_id
    && candidate.payload_hash === proposalState.payload_hashes[0]
  ));
  if (!event) throw new Error(`PROPOSAL_EVENT_NOT_FOUND:${proposalState.proposal.proposal_id}`);
  return event;
}

function decisionPayload(
  input: DecideMutationInput,
  proposalState: MutationProposalState,
  snapshot: StateSnapshot
): AppendEventInput["payload"] {
  const proposal = proposalState.proposal;
  const identity = {
    proposal_id: proposal.proposal_id,
    proposal_hash: proposal.proposal_hash
  };
  const authority = { ...input.authority };
  switch (input.decision) {
    case "accept":
    case "supersede":
      return (eventId: string) => {
        if (!proposal.candidate_gene) {
          throw new Error(`PROPOSAL_CANDIDATE_MISSING:${proposal.proposal_id}`);
        }
        const gene = acceptedGene(
          proposal.candidate_gene,
          authority,
          eventId,
          input.decision === "supersede" ? proposal.target_gene_id : null
        );
        return {
          ...identity,
          ...(input.decision === "supersede"
            ? { target_gene_id: proposal.target_gene_id }
            : {}),
          authority,
          gene
        };
      };
    case "reject":
      return { ...identity, authority };
    case "revoke":
      return {
        ...identity,
        target_gene_id: proposal.target_gene_id,
        authority
      };
    case "erase":
      return erasurePayload(proposalState, snapshot, authority);
  }
}

function acceptedGene(
  draft: GeneDraft,
  authority: MutationAuthority,
  eventId: string,
  parentGeneId: string | null
): ProjectGene {
  return {
    gene_id: draft.gene_id,
    semantic_key: draft.semantic_key,
    kind: draft.kind,
    statement: draft.statement,
    scope: cloneScope(draft.scope),
    expression_predicates: {
      task_kinds: [...draft.expression_predicates.task_kinds],
      operations: [...draft.expression_predicates.operations]
    },
    regulates: [...draft.regulates],
    authority: { ...authority },
    status: "active",
    lineage: {
      parent_gene_ids: parentGeneId ? [parentGeneId] : [],
      relationships: draft.relationships.map((relationship) => ({ ...relationship })),
      payload_hashes: []
    },
    evidence_refs: [...draft.evidence_refs],
    git_anchor: draft.git_anchor,
    created_event_id: eventId
  };
}

function erasurePayload(
  eraseProposal: MutationProposalState,
  snapshot: StateSnapshot,
  authority: MutationAuthority
): Record<string, unknown> {
  const proposal = eraseProposal.proposal;
  const geneId = proposal.target_gene_id;
  if (!geneId) throw new Error(`PROPOSAL_TARGET_MISSING:${proposal.proposal_id}`);
  const target = snapshot.state.genotype.genes.get(geneId);
  if (!target) throw new Error(`GENE_NOT_FOUND:${geneId}`);

  const hashes = new Set(target.lineage.payload_hashes);
  const relatedStates: MutationProposalState[] = [];
  for (const state of snapshot.state.genotype.proposals.values()) {
    if (state.proposal.proposal_id === proposal.proposal_id) continue;
    const proposalTouchesLineage = state.payload_hashes.some((hash) => hashes.has(hash));
    let decisionEvent: LedgerEvent | undefined;
    if (state.decision_event_id) {
      decisionEvent = snapshot.events.find(({ event_id }) => event_id === state.decision_event_id);
      if (!decisionEvent) throw new Error(`DECISION_EVENT_NOT_FOUND:${state.decision_event_id}`);
    }
    const decisionTouchesLineage = !!decisionEvent && hashes.has(decisionEvent.payload_hash);
    const appliedRevokeTargetsGene = state.proposal.action === "revoke"
      && state.proposal.target_gene_id === geneId
      && decisionEvent?.decision_binding?.outcome === "revoked";
    if (!proposalTouchesLineage && !decisionTouchesLineage && !appliedRevokeTargetsGene) continue;
    if (appliedRevokeTargetsGene && decisionEvent) {
      state.payload_hashes.forEach((hash) => hashes.add(hash));
      hashes.add(decisionEvent.payload_hash);
    }
    relatedStates.push(state);
  }
  if (hashes.size === 0 || hashes.size > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASURE_LINEAGE_BOUNDS:${hashes.size}`);
  }

  const decisionTerminals: DecisionTerminalPayload[] = [];
  for (const state of relatedStates) {
    if (!state.decision_event_id) continue;
    const decisionEvent = snapshot.events.find(
      ({ event_id }) => event_id === state.decision_event_id
    );
    if (!decisionEvent || !decisionEvent.decision_binding) {
      throw new Error(`ERASURE_DECISION_BINDING_MISSING:${state.decision_event_id}`);
    }
    if (!hashes.has(decisionEvent.payload_hash)) continue;
    const proposalEvent = requiredProposalEvent(snapshot.events, state);
    decisionTerminals.push({
      proposal_id: state.proposal.proposal_id,
      proposal_hash: state.proposal.proposal_hash,
      action: state.proposal.action,
      outcome: decisionEvent.decision_binding.outcome,
      decision_event_id: decisionEvent.event_id,
      decision_payload_hash: decisionEvent.payload_hash,
      proposal_event_id: proposalEvent.event_id,
      proposal_payload_hash: proposalEvent.payload_hash,
      gene_id: geneId
    });
  }

  const payload = {
    proposal_id: proposal.proposal_id,
    proposal_hash: proposal.proposal_hash,
    gene_id: geneId,
    semantic_key: proposal.semantic_key,
    erased_payload_hashes: [...hashes],
    authority,
    tombstone: {
      prior_kind: target.kind,
      prior_scope: cloneScope(target.scope),
      superseded_gene_ids: [...target.lineage.parent_gene_ids],
      decision_terminals: decisionTerminals
    }
  };
  assertPayloadBounds(payload, {
    label: "erasure tombstone",
    max_bytes: MAX_EVENT_PAYLOAD_BYTES,
    max_items: MAX_ARRAY_ITEMS
  });
  return payload;
}

function affectedGeneIds(
  proposal: MutationProposal,
  decision: MutationDecision
): string[] {
  if (decision === "reject") return [];
  if (decision === "accept") return proposal.candidate_gene ? [proposal.candidate_gene.gene_id] : [];
  if (decision === "supersede") {
    return [
      ...(proposal.target_gene_id ? [proposal.target_gene_id] : []),
      ...(proposal.candidate_gene ? [proposal.candidate_gene.gene_id] : [])
    ];
  }
  return proposal.target_gene_id ? [proposal.target_gene_id] : [];
}

function cloneScope(scope: GeneScope): GeneScope {
  return { paths: [...scope.paths], modules: [...scope.modules] };
}

function requiredCreatedProposal(
  proposal: MutationProposal | null
): MutationProposal {
  if (!proposal) throw new Error("PROPOSAL_NOT_CREATED");
  return proposal;
}

function requiredAction(value: unknown): ProposalAction {
  if (!["introduce", "supersede", "revoke", "erase"].includes(value as string)) {
    throw new Error(`PROPOSAL_ACTION_INVALID:${String(value)}`);
  }
  return value as ProposalAction;
}

function requiredSemanticKey(value: unknown): string {
  const key = boundedString(value, MAX_SEMANTIC_KEY_BYTES, "SEMANTIC_KEY_INVALID");
  if (!SEMANTIC_KEY_PATTERN.test(key)) throw new Error(`SEMANTIC_KEY_INVALID:${key}`);
  return key;
}

function validateStringArray(value: unknown, code: string): string[] {
  if (!Array.isArray(value)) throw new Error(code);
  if (value.length > MAX_ARRAY_ITEMS) {
    throw new Error(`${code}:exceeds ${MAX_ARRAY_ITEMS} array items`);
  }
  return value.map((item) => boundedString(item, 512, code));
}

function boundedString(value: unknown, maxBytes: number, code: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(code);
  if (Buffer.byteLength(value, "utf8") > maxBytes) throw new Error(code);
  return value;
}

function requiredUuid(value: unknown, code: string): string {
  const text = boundedString(value, 64, code);
  assertUuid(text, code);
  return text;
}

function assertUuid(value: string, code: string): void {
  if (!UUID_PATTERN.test(value)) throw new Error(`${code}:${value}`);
}

function requiredHash(value: unknown, code: string): string {
  const text = boundedString(value, 64, code);
  if (!HASH_PATTERN.test(text)) throw new Error(code);
  return text;
}

function assertPlainRecord(value: unknown, code: string): asserts value is Record<string, unknown> {
  if (
    !value
    || typeof value !== "object"
    || Array.isArray(value)
    || (Object.getPrototypeOf(value) !== Object.prototype
      && Object.getPrototypeOf(value) !== null)
  ) {
    throw new Error(code);
  }
}

function assertOnlyKeys(
  value: object,
  allowed: readonly string[],
  code: string
): void {
  const allowedKeys = new Set(allowed);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) throw new Error(code);
}
