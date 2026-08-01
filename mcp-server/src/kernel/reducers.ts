import type {
  EvidenceRef,
  ExpressionPredicates,
  GeneDraft,
  GeneKind,
  GeneRelationship,
  GeneScope,
  KernelState,
  LedgerEvent,
  MutationCandidate,
  MutationProposal,
  MutationProposalState,
  Observation,
  ProjectGene,
  ProposalLifecycleStatus
} from "./types.js";
import { canonicalJson } from "./canonicalJson.js";
import { MAX_ARRAY_ITEMS } from "./constants.js";
import { validateErasedPayloadHashes } from "./recovery.js";

const GENE_KINDS = new Set<GeneKind>([
  "hard_constraint",
  "contract",
  "decision",
  "invariant",
  "preference"
]);
const GENE_STATUSES = new Set<ProjectGene["status"]>([
  "active",
  "recessive",
  "superseded",
  "revoked",
  "erased"
]);
const PROPOSAL_ACTIONS = new Set<MutationProposal["action"]>([
  "introduce",
  "supersede",
  "revoke",
  "erase"
]);
const RELATIONSHIP_TYPES = new Set<GeneRelationship["type"]>([
  "extends",
  "compatible_with",
  "conflicts_with",
  "supersedes"
]);
const DECISION_OUTCOMES = new Set<DecisionTerminal["outcome"]>([
  "accepted",
  "rejected",
  "superseded",
  "revoked"
]);

interface DecisionTerminal {
  proposal_id: string;
  proposal_hash: string;
  action: MutationProposal["action"];
  outcome: Exclude<ProposalLifecycleStatus, "proposed" | "erased">;
  decision_event_id: string;
  decision_payload_hash: string;
  proposal_event_id: string | null;
  proposal_payload_hash: string | null;
  gene_id: string | null;
}

interface ErasurePayload {
  proposal_id: string;
  proposal_hash: string;
  gene_id: string;
  semantic_key: string;
  erased_payload_hashes: string[];
  tombstone: {
    prior_kind: GeneKind | null;
    prior_scope: GeneScope;
    superseded_gene_ids: string[];
    decision_terminals: DecisionTerminal[];
  };
}

interface BoundDecisionTerminal {
  terminal: DecisionTerminal;
  decision_event: LedgerEvent;
  proposal_event: LedgerEvent | null;
}

interface ParsedErasure {
  event: LedgerEvent;
  proposal_event: LedgerEvent;
  proposal: MutationProposal;
  payload: ErasurePayload;
  decision_terminals: BoundDecisionTerminal[];
}

export class KernelReductionError extends Error {
  constructor(
    readonly code: "KERNEL_REDUCTION_INVALID" | "KERNEL_REDUCTION_UNKNOWN_EVENT",
    readonly event: LedgerEvent,
    detail: string,
    options?: { cause?: unknown }
  ) {
    super(`${code}:${event.event_type}:${event.event_id}:${detail}`, options);
  }
}

export async function reduceKernelState(
  events: readonly LedgerEvent[],
  loadPayload: (hash: string) => Promise<unknown>
): Promise<KernelState> {
  const parsedErasurePayloads: Array<{
    event: LedgerEvent;
    payload: ErasurePayload;
  }> = [];
  const tombstonePayloadHashes = new Set(
    events
      .filter((event) => event.event_type === "mutation_erased")
      .map((event) => event.payload_hash)
  );
  const erasedPayloadHashes = new Set<string>();

  for (const event of events) {
    if (event.event_type !== "mutation_erased") continue;
    let payload: ErasurePayload;
    try {
      payload = parseErasurePayload(await loadPayload(event.payload_hash));
      if (payload.erased_payload_hashes.includes(event.payload_hash)) {
        throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payload cannot erase itself");
      }
      for (const hash of payload.erased_payload_hashes) {
        if (tombstonePayloadHashes.has(hash)) {
          throw new Error("ERASURE_TOMBSTONE_INVALID:tombstone payloads cannot be erased");
        }
        erasedPayloadHashes.add(hash);
      }
    } catch (error) {
      throw invalidPayload(event, error);
    }
    parsedErasurePayloads.push({ event, payload });
  }

  const erasures: ParsedErasure[] = [];
  for (const { event, payload } of parsedErasurePayloads) {
    try {
      const boundProposal = await bindErasureProposal(
        events,
        event,
        payload,
        erasedPayloadHashes,
        loadPayload
      );
      erasures.push({
        event,
        proposal_event: boundProposal.event,
        proposal: boundProposal.proposal,
        payload,
        decision_terminals: bindDecisionTerminals(events, event, payload)
      });
    } catch (error) {
      throw invalidPayload(event, error);
    }
  }

  const state = emptyKernelState();
  for (const event of events) {
    if (event.event_type === "mutation_erased") continue;
    if (erasedPayloadHashes.has(event.payload_hash)) continue;

    let payload: unknown;
    try {
      payload = await loadPayload(event.payload_hash);
    } catch (error) {
      throw invalidPayload(event, error);
    }
    applyEvent(state, event, payload, erasures);
  }

  for (const erasure of erasures) applyErasure(state, erasure, events);
  return state;
}

function emptyKernelState(): KernelState {
  return {
    project_id: null,
    genotype: {
      genes: new Map(),
      proposals: new Map(),
      decided_proposal_ids: new Set()
    },
    phenotype: {
      observations: new Map(),
      candidates: new Map()
    },
    erased_payload_hashes: new Set()
  };
}

function applyEvent(
  state: KernelState,
  event: LedgerEvent,
  payload: unknown,
  futureErasures: readonly ParsedErasure[]
): void {
  try {
    switch (event.event_type) {
      case "project_initialized":
        recordProject(state, event, payload);
        return;
      case "observation_recorded":
        recordObservation(state, event, payload);
        return;
      case "legacy_imported":
        recordLegacyImport(state, event, payload);
        return;
      case "mutation_proposed":
        recordProposal(state, event, payload);
        return;
      case "mutation_accepted":
        acceptProposal(state, event, payload);
        return;
      case "mutation_rejected":
        rejectProposal(state, event, payload);
        return;
      case "mutation_superseded":
        supersedeProposal(state, event, payload, futureErasures);
        return;
      case "mutation_revoked":
        revokeProposal(state, event, payload);
        return;
      case "sensitive_payload_rejected":
      case "ledger_recovered":
        asRecord(payload, `${event.event_type} payload`);
        setProjectFromEvent(state, event);
        return;
      default:
        throw new KernelReductionError(
          "KERNEL_REDUCTION_UNKNOWN_EVENT",
          event,
          "unsupported committed event type"
        );
    }
  } catch (error) {
    if (error instanceof KernelReductionError) throw error;
    throw invalidPayload(event, error);
  }
}

function recordProject(state: KernelState, event: LedgerEvent, payload: unknown): void {
  asRecord(payload, "project initialization payload");
  if (state.project_id !== null && state.project_id !== event.project_id) {
    throw new Error(`PROJECT_ID_CHANGED:${state.project_id}:${event.project_id}`);
  }
  state.project_id = event.project_id;
}

function recordObservation(state: KernelState, event: LedgerEvent, payload: unknown): void {
  const value = asRecord(payload, "observation payload");
  if ("observations" in value) {
    const observations = parseArray(value.observations, "observations", parseObservation);
    const candidates = value.mutation_candidates === undefined
      ? []
      : parseArray(value.mutation_candidates, "mutation candidates", parseMutationCandidate);
    for (const observation of observations) {
      if (state.phenotype.observations.has(observation.observation_id)) {
        throw new Error(`DUPLICATE_OBSERVATION:${observation.observation_id}`);
      }
      state.phenotype.observations.set(observation.observation_id, observation);
    }
    for (const candidate of candidates) {
      if (state.phenotype.candidates.has(candidate.gene_id)) {
        throw new Error(`DUPLICATE_CANDIDATE:${candidate.gene_id}`);
      }
      state.phenotype.candidates.set(candidate.gene_id, candidate);
    }
    setProjectFromEvent(state, event);
    return;
  }
  const item = "observation" in value
    ? parseObservation(value.observation)
    : compactObservation(value, event);
  if (state.phenotype.observations.has(item.observation_id)) {
    throw new Error(`DUPLICATE_OBSERVATION:${item.observation_id}`);
  }
  state.phenotype.observations.set(item.observation_id, item);
  setProjectFromEvent(state, event);
}

function compactObservation(value: Record<string, unknown>, event: LedgerEvent): Observation {
  const summary = requiredString(value.summary, "observation summary");
  return {
    observation_id: event.event_id,
    fact_type: optionalString(value.fact_type, "observation fact_type") ?? "observation",
    summary,
    paths: optionalStringArray(value.paths, "observation paths") ?? [],
    evidence_refs: [],
    git_anchor: event.git_anchor,
    created_event_id: event.event_id
  };
}

function recordLegacyImport(state: KernelState, event: LedgerEvent, payload: unknown): void {
  const value = asRecord(payload, "legacy import payload");
  const observations = parseArray(value.observations, "legacy observations", parseObservation);
  const candidates = parseArray(
    value.mutation_candidates ?? value.candidates,
    "legacy mutation candidates",
    parseMutationCandidate
  );
  for (const observation of observations) {
    if (state.phenotype.observations.has(observation.observation_id)) {
      throw new Error(`DUPLICATE_OBSERVATION:${observation.observation_id}`);
    }
    state.phenotype.observations.set(observation.observation_id, observation);
  }
  for (const candidate of candidates) {
    if (state.phenotype.candidates.has(candidate.gene_id)) {
      throw new Error(`DUPLICATE_CANDIDATE:${candidate.gene_id}`);
    }
    state.phenotype.candidates.set(candidate.gene_id, candidate);
  }
  setProjectFromEvent(state, event);
}

function recordProposal(state: KernelState, event: LedgerEvent, payload: unknown): void {
  const value = asRecord(payload, "proposal payload");
  const proposal = parseMutationProposal(value.proposal ?? payload);
  if (proposal.project_id !== event.project_id) {
    throw new Error(`PROPOSAL_PROJECT_MISMATCH:${proposal.proposal_id}`);
  }
  if (state.genotype.proposals.has(proposal.proposal_id)) {
    throw new Error(`DUPLICATE_PROPOSAL:${proposal.proposal_id}`);
  }
  state.genotype.proposals.set(proposal.proposal_id, {
    proposal,
    status: "proposed",
    payload_hashes: [event.payload_hash],
    decision_event_id: null
  });
  setProjectFromEvent(state, event);
}

function acceptProposal(state: KernelState, event: LedgerEvent, payload: unknown): void {
  const value = asRecord(payload, "acceptance payload");
  const proposalState = pendingProposal(state, value, "introduce");
  const gene = parseProjectGene(value.gene);
  assertCandidateMatches(proposalState.proposal, gene);
  if (state.genotype.genes.has(gene.gene_id)) throw new Error(`DUPLICATE_GENE:${gene.gene_id}`);
  const accepted = acceptedGene(gene, proposalState, event);
  state.genotype.genes.set(accepted.gene_id, accepted);
  decideProposal(state, proposalState, "accepted", event);
}

function rejectProposal(state: KernelState, event: LedgerEvent, payload: unknown): void {
  const value = asRecord(payload, "rejection payload");
  const proposalState = pendingProposal(state, value);
  decideProposal(state, proposalState, "rejected", event);
}

function supersedeProposal(
  state: KernelState,
  event: LedgerEvent,
  payload: unknown,
  futureErasures: readonly ParsedErasure[]
): void {
  const value = asRecord(payload, "supersession payload");
  const proposalState = pendingProposal(state, value, "supersede");
  const targetGeneId = requiredString(value.target_gene_id, "supersession target_gene_id");
  if (targetGeneId !== proposalState.proposal.target_gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  let target = state.genotype.genes.get(targetGeneId);
  if (!target) {
    target = futureErasedAncestor(
      futureErasures,
      targetGeneId,
      proposalState.proposal.semantic_key,
      event.sequence
    );
    if (!target) throw new Error(`GENE_NOT_FOUND:${targetGeneId}`);
    state.genotype.genes.set(targetGeneId, target);
  }
  if (target.status === "revoked" || target.status === "erased") {
    throw new Error(`GENE_TERMINAL:${targetGeneId}:${target.status}`);
  }
  const successor = parseProjectGene(value.gene);
  assertCandidateMatches(proposalState.proposal, successor);
  if (state.genotype.genes.has(successor.gene_id)) {
    throw new Error(`DUPLICATE_GENE:${successor.gene_id}`);
  }
  target.status = "superseded";
  const accepted = acceptedGene(successor, proposalState, event);
  if (!accepted.lineage.parent_gene_ids.includes(targetGeneId)) {
    accepted.lineage.parent_gene_ids.push(targetGeneId);
  }
  state.genotype.genes.set(accepted.gene_id, accepted);
  decideProposal(state, proposalState, "superseded", event);
}

function futureErasedAncestor(
  erasures: readonly ParsedErasure[],
  geneId: string,
  semanticKey: string,
  beforeSequence: number
): ProjectGene | undefined {
  const matching = erasures.filter(({ event, payload, proposal_event }) => (
    event.sequence > beforeSequence
    && proposal_event.sequence > beforeSequence
    && payload.gene_id === geneId
    && payload.semantic_key === semanticKey
  )).filter(({ proposal, payload }) => (
    proposal.action === "erase"
    && proposal.target_gene_id === payload.gene_id
    && proposal.semantic_key === payload.semantic_key
  )).filter(({ decision_terminals: terminals }) => (
    terminals.some(({ terminal }) => (
      terminal.gene_id === geneId
      && (
        (terminal.action === "introduce" && terminal.outcome === "accepted")
        || (terminal.action === "supersede" && terminal.outcome === "superseded")
      )
    ))
  ));
  if (matching.length === 0) return undefined;
  if (matching.length > 1) {
    throw new Error(`ERASURE_TOMBSTONE_AMBIGUOUS:${geneId}`);
  }
  const erasure = matching[0];
  return {
    gene_id: geneId,
    semantic_key: semanticKey,
    kind: erasure.payload.tombstone.prior_kind ?? "preference",
    statement: "",
    scope: erasure.payload.tombstone.prior_scope,
    expression_predicates: { task_kinds: [], operations: [] },
    regulates: [],
    authority: {
      type: "project_policy",
      actor_ref: "erasure_tombstone",
      confirmation_ref: erasure.event.event_id
    },
    status: "superseded",
    lineage: {
      parent_gene_ids: [...erasure.payload.tombstone.superseded_gene_ids],
      relationships: [],
      payload_hashes: [...erasure.payload.erased_payload_hashes]
    },
    evidence_refs: [],
    git_anchor: erasure.event.git_anchor,
    created_event_id: erasure.event.event_id
  };
}

function revokeProposal(state: KernelState, event: LedgerEvent, payload: unknown): void {
  const value = asRecord(payload, "revocation payload");
  const proposalState = pendingProposal(state, value, "revoke");
  const targetGeneId = requiredString(value.target_gene_id, "revocation target_gene_id");
  if (targetGeneId !== proposalState.proposal.target_gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  const target = state.genotype.genes.get(targetGeneId);
  if (!target) throw new Error(`GENE_NOT_FOUND:${targetGeneId}`);
  if (target.status === "revoked" || target.status === "erased") {
    throw new Error(`GENE_TERMINAL:${targetGeneId}:${target.status}`);
  }
  target.status = "revoked";
  decideProposal(state, proposalState, "revoked", event);
}

function applyErasure(
  state: KernelState,
  erasure: ParsedErasure,
  events: readonly LedgerEvent[]
): void {
  const { event, payload } = erasure;
  const proposalState = pendingProposal(state, {
    proposal_id: payload.proposal_id,
    proposal_hash: payload.proposal_hash
  }, "erase");
  const proposalTarget = proposalState.proposal.target_gene_id;
  if (proposalTarget === null || proposalTarget !== payload.gene_id) {
    throw new Error(`PROPOSAL_TARGET_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  if (proposalState.proposal.semantic_key !== payload.semantic_key) {
    throw new Error(`PROPOSAL_SEMANTIC_KEY_MISMATCH:${proposalState.proposal.proposal_id}`);
  }
  const target = state.genotype.genes.get(payload.gene_id) ?? null;
  if (target && target.semantic_key !== payload.semantic_key) {
    throw new Error(`ERASURE_TOMBSTONE_TARGET_MISMATCH:${payload.gene_id}`);
  }
  assertProjectFromEvent(state, event);
  const terminalStates = erasure.decision_terminals.map(({
    terminal,
    decision_event,
    proposal_event
  }) => {
    if (terminal.proposal_id === payload.proposal_id) {
      throw new Error(`PROPOSAL_ALREADY_DECIDED:${terminal.proposal_id}:${terminal.outcome}`);
    }
    const existing = state.genotype.proposals.get(terminal.proposal_id);
    if (!existing) {
      if (!proposal_event || terminal.gene_id !== payload.gene_id) {
        throw new Error(
          `ERASURE_DECISION_TERMINAL_PROPOSAL_MISSING:${terminal.proposal_id}`
        );
      }
      const terminalState = restoreErasedTerminal(
        state,
        terminal,
        decision_event,
        proposal_event,
        payload
      );
      return { terminalState, terminal, decision_event, restored: true };
    }
    const terminalState = pendingProposal(state, {
      proposal_id: terminal.proposal_id,
      proposal_hash: terminal.proposal_hash
    });
    if (terminalState.proposal.action !== terminal.action) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_ACTION_MISMATCH:${terminal.proposal_id}`
      );
    }
    assertTerminalTargetsErasure(terminalState.proposal, payload);
    const proposalPrecedesDecision = events.some((candidate) => (
      candidate.event_type === "mutation_proposed"
      && candidate.project_id === decision_event.project_id
      && candidate.payload_hash === terminalState.payload_hashes[0]
      && candidate.sequence < decision_event.sequence
    ));
    if (!proposalPrecedesDecision) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_EVENT_MISMATCH:${terminal.decision_event_id}`
      );
    }
    if (
      proposal_event
      && (
        proposal_event.event_id !== terminalState.proposal.created_event_id
        || proposal_event.payload_hash !== terminalState.payload_hashes[0]
      )
    ) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_PROPOSAL_MISMATCH:${terminal.proposal_id}`
      );
    }
    return { terminalState, terminal, decision_event, restored: false };
  });

  for (const hash of payload.erased_payload_hashes) state.erased_payload_hashes.add(hash);
  for (const geneId of payload.tombstone.superseded_gene_ids) {
    const superseded = state.genotype.genes.get(geneId);
    if (superseded && superseded.status !== "erased") superseded.status = "superseded";
  }

  if (target) {
    target.status = "erased";
    target.statement = "";
    target.evidence_refs = [];
    appendUnique(target.lineage.payload_hashes, ...payload.erased_payload_hashes);
  } else {
    state.genotype.genes.set(payload.gene_id, {
      gene_id: payload.gene_id,
      semantic_key: payload.semantic_key,
      kind: payload.tombstone.prior_kind ?? "preference",
      statement: "",
      scope: payload.tombstone.prior_scope,
      expression_predicates: { task_kinds: [], operations: [] },
      regulates: [],
      authority: {
        type: "project_policy",
        actor_ref: "erasure_tombstone",
        confirmation_ref: event.event_id
      },
      status: "erased",
      lineage: {
        parent_gene_ids: [...payload.tombstone.superseded_gene_ids],
        relationships: [],
        payload_hashes: [...new Set([
          ...proposalState.payload_hashes,
          ...payload.erased_payload_hashes,
          event.payload_hash
        ])]
      },
      evidence_refs: [],
      git_anchor: event.git_anchor,
      created_event_id: event.event_id
    });
  }
  for (const { terminalState, terminal, decision_event, restored } of terminalStates) {
    if (restored) continue;
    decideProposal(state, terminalState, terminal.outcome, decision_event);
  }
  decideProposal(state, proposalState, "erased", event);
  setProjectFromEvent(state, event);
}

function restoreErasedTerminal(
  state: KernelState,
  terminal: DecisionTerminal,
  decisionEvent: LedgerEvent,
  proposalEvent: LedgerEvent,
  erasure: ErasurePayload
): MutationProposalState {
  const proposal: MutationProposal = {
    proposal_id: terminal.proposal_id,
    proposal_hash: terminal.proposal_hash,
    project_id: proposalEvent.project_id,
    expected_head: proposalEvent.previous_event_hash,
    action: terminal.action,
    semantic_key: erasure.semantic_key,
    candidate_gene: null,
    target_gene_id: terminal.action === "revoke" || terminal.action === "erase"
      ? erasure.gene_id
      : null,
    relationships: [],
    evidence_refs: [],
    git_anchor: proposalEvent.git_anchor,
    created_event_id: proposalEvent.event_id
  };
  const restored: MutationProposalState = {
    proposal,
    status: terminal.outcome,
    payload_hashes: [proposalEvent.payload_hash, decisionEvent.payload_hash],
    decision_event_id: decisionEvent.event_id
  };
  state.genotype.proposals.set(proposal.proposal_id, restored);
  state.genotype.decided_proposal_ids.add(proposal.proposal_id);
  return restored;
}

function assertTerminalTargetsErasure(
  proposal: MutationProposal,
  erasure: ErasurePayload
): void {
  const proposalGeneId = proposal.action === "introduce" || proposal.action === "supersede"
    ? proposal.candidate_gene?.gene_id ?? null
    : proposal.target_gene_id;
  if (proposalGeneId !== erasure.gene_id) {
    throw new Error(`ERASURE_DECISION_TERMINAL_TARGET_MISMATCH:${proposal.proposal_id}`);
  }
  if (proposal.semantic_key !== erasure.semantic_key) {
    throw new Error(`ERASURE_DECISION_TERMINAL_SEMANTIC_KEY_MISMATCH:${proposal.proposal_id}`);
  }
}

function acceptedGene(
  gene: ProjectGene,
  proposalState: MutationProposalState,
  event: LedgerEvent
): ProjectGene {
  if (gene.lineage.payload_hashes.includes(event.payload_hash)) {
    throw new Error(`ACCEPTED_PAYLOAD_SELF_REFERENCE:${event.payload_hash}`);
  }
  const payloadHashes = [...gene.lineage.payload_hashes];
  appendUnique(payloadHashes, ...proposalState.payload_hashes, event.payload_hash);
  return {
    ...gene,
    status: "active",
    lineage: {
      parent_gene_ids: [...gene.lineage.parent_gene_ids],
      relationships: [...gene.lineage.relationships],
      payload_hashes: payloadHashes
    }
  };
}

function pendingProposal(
  state: KernelState,
  payload: Record<string, unknown>,
  expectedAction?: MutationProposal["action"]
): MutationProposalState {
  const proposalId = requiredString(payload.proposal_id, "decision proposal_id");
  const proposalHash = requiredString(payload.proposal_hash, "decision proposal_hash");
  const proposalState = state.genotype.proposals.get(proposalId);
  if (!proposalState) throw new Error(`PROPOSAL_NOT_FOUND:${proposalId}`);
  if (proposalState.status !== "proposed" || state.genotype.decided_proposal_ids.has(proposalId)) {
    throw new Error(`PROPOSAL_ALREADY_DECIDED:${proposalId}:${proposalState.status}`);
  }
  if (proposalState.proposal.proposal_hash !== proposalHash) {
    throw new Error(`PROPOSAL_HASH_MISMATCH:${proposalId}`);
  }
  if (expectedAction && proposalState.proposal.action !== expectedAction) {
    throw new Error(`PROPOSAL_ACTION_MISMATCH:${proposalId}:${expectedAction}`);
  }
  return proposalState;
}

function decideProposal(
  state: KernelState,
  proposalState: MutationProposalState,
  status: Exclude<ProposalLifecycleStatus, "proposed">,
  event: LedgerEvent
): void {
  proposalState.status = status;
  proposalState.decision_event_id = event.event_id;
  state.genotype.decided_proposal_ids.add(proposalState.proposal.proposal_id);
}

function assertCandidateMatches(proposal: MutationProposal, gene: ProjectGene): void {
  if (!proposal.candidate_gene) {
    throw new Error(`PROPOSAL_CANDIDATE_MISSING:${proposal.proposal_id}`);
  }
  const decisionCandidate: GeneDraft = {
    gene_id: gene.gene_id,
    semantic_key: gene.semantic_key,
    kind: gene.kind,
    statement: gene.statement,
    scope: gene.scope,
    expression_predicates: gene.expression_predicates,
    regulates: gene.regulates,
    relationships: gene.lineage.relationships,
    evidence_refs: gene.evidence_refs,
    git_anchor: gene.git_anchor
  };
  if (
    proposal.semantic_key !== proposal.candidate_gene.semantic_key
    || canonicalJson(proposal.candidate_gene) !== canonicalJson(decisionCandidate)
  ) {
    throw new Error(`PROPOSAL_CANDIDATE_MISMATCH:${proposal.proposal_id}`);
  }
}

function parseErasurePayload(value: unknown): ErasurePayload {
  const payload = asRecord(value, "erasure payload");
  const hashes = validateErasedPayloadHashes(payload);
  const tombstone = payload.tombstone === undefined
    ? {}
    : asRecord(payload.tombstone, "erasure tombstone");
  const priorKind = tombstone.prior_kind === undefined
    ? null
    : parseGeneKind(tombstone.prior_kind);
  return {
    proposal_id: requiredString(payload.proposal_id, "erasure proposal_id"),
    proposal_hash: requiredString(payload.proposal_hash, "erasure proposal_hash"),
    gene_id: requiredString(payload.gene_id, "erasure gene_id"),
    semantic_key: requiredString(payload.semantic_key, "erasure semantic_key"),
    erased_payload_hashes: hashes,
    tombstone: {
      prior_kind: priorKind,
      prior_scope: parsePriorScope(tombstone.prior_scope),
      superseded_gene_ids: optionalStringArray(
        tombstone.superseded_gene_ids,
        "erasure superseded_gene_ids"
      ) ?? [],
      decision_terminals: parseDecisionTerminals(tombstone.decision_terminals)
    }
  };
}

function parseDecisionTerminals(value: unknown): DecisionTerminal[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > MAX_ARRAY_ITEMS) {
    throw new Error(
      `ERASURE_TOMBSTONE_INVALID:decision_terminals must contain 0-${MAX_ARRAY_ITEMS} entries`
    );
  }
  const proposalIds = new Set<string>();
  const decisionEventIds = new Set<string>();
  return value.map((item) => {
    const terminal = asRecord(item, "erasure decision terminal");
    assertOnlyKeys(terminal, [
      "proposal_id",
      "proposal_hash",
      "action",
      "outcome",
      "decision_event_id",
      "decision_payload_hash",
      "proposal_event_id",
      "proposal_payload_hash",
      "gene_id"
    ], "erasure decision terminal");
    const action = requiredString(terminal.action, "erasure decision terminal action");
    if (!PROPOSAL_ACTIONS.has(action as MutationProposal["action"])) {
      throw new Error(`Invalid erasure decision terminal action: ${action}`);
    }
    const outcome = requiredString(terminal.outcome, "erasure decision terminal outcome");
    if (!DECISION_OUTCOMES.has(outcome as DecisionTerminal["outcome"])) {
      throw new Error(`Invalid erasure decision terminal outcome: ${outcome}`);
    }
    const parsed: DecisionTerminal = {
      proposal_id: requiredString(
        terminal.proposal_id,
        "erasure decision terminal proposal_id"
      ),
      proposal_hash: requiredString(
        terminal.proposal_hash,
        "erasure decision terminal proposal_hash"
      ),
      action: action as MutationProposal["action"],
      outcome: outcome as DecisionTerminal["outcome"],
      decision_event_id: requiredString(
        terminal.decision_event_id,
        "erasure decision terminal decision_event_id"
      ),
      decision_payload_hash: requiredString(
        terminal.decision_payload_hash,
        "erasure decision terminal decision_payload_hash"
      ),
      proposal_event_id: optionalString(
        terminal.proposal_event_id,
        "erasure decision terminal proposal_event_id"
      ),
      proposal_payload_hash: optionalString(
        terminal.proposal_payload_hash,
        "erasure decision terminal proposal_payload_hash"
      ),
      gene_id: optionalString(
        terminal.gene_id,
        "erasure decision terminal gene_id"
      )
    };
    if (
      (parsed.proposal_event_id === null) !== (parsed.proposal_payload_hash === null)
    ) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_PROPOSAL_BINDING_INCOMPLETE:${parsed.proposal_id}`
      );
    }
    if (proposalIds.has(parsed.proposal_id)) {
      throw new Error(
        `ERASURE_TOMBSTONE_INVALID:duplicate decision terminal proposal ${parsed.proposal_id}`
      );
    }
    if (decisionEventIds.has(parsed.decision_event_id)) {
      throw new Error(
        `ERASURE_TOMBSTONE_INVALID:duplicate decision terminal event ${parsed.decision_event_id}`
      );
    }
    proposalIds.add(parsed.proposal_id);
    decisionEventIds.add(parsed.decision_event_id);
    return parsed;
  });
}

async function bindErasureProposal(
  events: readonly LedgerEvent[],
  erasureEvent: LedgerEvent,
  payload: ErasurePayload,
  erasedPayloadHashes: ReadonlySet<string>,
  loadPayload: (hash: string) => Promise<unknown>
): Promise<{ event: LedgerEvent; proposal: MutationProposal }> {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (
      event.event_type !== "mutation_proposed"
      || event.project_id !== erasureEvent.project_id
      || event.sequence >= erasureEvent.sequence
      || erasedPayloadHashes.has(event.payload_hash)
    ) {
      continue;
    }
    const value = asRecord(await loadPayload(event.payload_hash), "proposal payload");
    const proposal = parseMutationProposal(value.proposal ?? value);
    if (proposal.proposal_id !== payload.proposal_id) continue;
    if (proposal.proposal_hash !== payload.proposal_hash) {
      throw new Error(`PROPOSAL_HASH_MISMATCH:${proposal.proposal_id}`);
    }
    return { event, proposal };
  }
  throw new Error(`PROPOSAL_NOT_FOUND:${payload.proposal_id}`);
}

function bindDecisionTerminals(
  events: readonly LedgerEvent[],
  erasureEvent: LedgerEvent,
  payload: ErasurePayload
): BoundDecisionTerminal[] {
  const erasedHashes = new Set(payload.erased_payload_hashes);
  const bound = payload.tombstone.decision_terminals.map((terminal) => {
    const decisionEvent = events.find((event) => event.event_id === terminal.decision_event_id);
    if (
      !decisionEvent
      || decisionEvent.project_id !== erasureEvent.project_id
      || decisionEvent.sequence >= erasureEvent.sequence
    ) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_EVENT_MISMATCH:${terminal.decision_event_id}`
      );
    }
    if (
      decisionEvent.payload_hash !== terminal.decision_payload_hash
      || !erasedHashes.has(terminal.decision_payload_hash)
    ) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_PAYLOAD_MISMATCH:${terminal.decision_event_id}`
      );
    }
    const eventOutcome = decisionOutcome(decisionEvent.event_type);
    if (eventOutcome !== terminal.outcome) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_OUTCOME_MISMATCH:${terminal.decision_event_id}`
      );
    }
    const requiredAction = outcomeAction(terminal.outcome);
    if (requiredAction !== null && terminal.action !== requiredAction) {
      throw new Error(
        `ERASURE_DECISION_TERMINAL_ACTION_MISMATCH:${terminal.proposal_id}`
      );
    }
    const decisionBinding = decisionEvent.decision_binding;
    if (
      !decisionBinding
      || decisionBinding.proposal_id !== terminal.proposal_id
      || decisionBinding.proposal_hash !== terminal.proposal_hash
      || decisionBinding.action !== terminal.action
      || decisionBinding.outcome !== terminal.outcome
      || decisionBinding.decision_event_id !== terminal.decision_event_id
    ) {
      throw new Error(
        `ERASURE_DECISION_BINDING_MISMATCH:${terminal.decision_event_id}`
      );
    }
    if (
      decisionBinding.gene_id !== payload.gene_id
      || decisionBinding.semantic_key !== payload.semantic_key
      || (
        terminal.gene_id !== null
        && terminal.gene_id !== decisionBinding.gene_id
      )
    ) {
      throw new Error(
        `ERASURE_DECISION_BINDING_TARGET_MISMATCH:${terminal.decision_event_id}`
      );
    }
    let proposalEvent: LedgerEvent | null = null;
    if (terminal.proposal_event_id !== null && terminal.proposal_payload_hash !== null) {
      proposalEvent = events.find(
        (event) => event.event_id === terminal.proposal_event_id
      ) ?? null;
      if (
        !proposalEvent
        || proposalEvent.event_type !== "mutation_proposed"
        || proposalEvent.project_id !== erasureEvent.project_id
        || proposalEvent.sequence >= decisionEvent.sequence
        || proposalEvent.payload_hash !== terminal.proposal_payload_hash
        || !erasedHashes.has(terminal.proposal_payload_hash)
      ) {
        throw new Error(
          `ERASURE_DECISION_TERMINAL_PROPOSAL_MISMATCH:${terminal.proposal_id}`
        );
      }
    }
    return { terminal, decision_event: decisionEvent, proposal_event: proposalEvent };
  });

  const boundEventIds = new Set(bound.map(({ decision_event }) => decision_event.event_id));
  for (const event of events) {
    if (
      erasedHashes.has(event.payload_hash)
      && decisionOutcome(event.event_type) !== null
      && !boundEventIds.has(event.event_id)
    ) {
      throw new Error(`ERASURE_DECISION_TERMINAL_EVENT_MISMATCH:${event.event_id}`);
    }
  }
  return bound;
}

function decisionOutcome(eventType: string): DecisionTerminal["outcome"] | null {
  switch (eventType) {
    case "mutation_accepted":
      return "accepted";
    case "mutation_rejected":
      return "rejected";
    case "mutation_superseded":
      return "superseded";
    case "mutation_revoked":
      return "revoked";
    default:
      return null;
  }
}

function outcomeAction(
  outcome: DecisionTerminal["outcome"]
): MutationProposal["action"] | null {
  switch (outcome) {
    case "accepted":
      return "introduce";
    case "superseded":
      return "supersede";
    case "revoked":
      return "revoke";
    case "rejected":
      return null;
  }
}

function parsePriorScope(value: unknown): GeneScope {
  if (value === undefined) return { paths: [], modules: [] };
  if (Array.isArray(value)) return { paths: stringArray(value, "prior_scope"), modules: [] };
  return parseGeneScope(value);
}

function parseMutationProposal(value: unknown): MutationProposal {
  const proposal = asRecord(value, "mutation proposal");
  const action = requiredString(proposal.action, "proposal action");
  if (!PROPOSAL_ACTIONS.has(action as MutationProposal["action"])) {
    throw new Error(`Invalid proposal action: ${action}`);
  }
  return {
    proposal_id: requiredString(proposal.proposal_id, "proposal_id"),
    proposal_hash: requiredString(proposal.proposal_hash, "proposal_hash"),
    project_id: requiredString(proposal.project_id, "proposal project_id"),
    expected_head: nullableString(proposal.expected_head, "proposal expected_head"),
    action: action as MutationProposal["action"],
    semantic_key: requiredString(proposal.semantic_key, "proposal semantic_key"),
    candidate_gene: proposal.candidate_gene === null
      ? null
      : parseGeneDraft(proposal.candidate_gene),
    target_gene_id: nullableString(proposal.target_gene_id, "proposal target_gene_id"),
    relationships: parseRelationships(proposal.relationships),
    evidence_refs: stringArray(proposal.evidence_refs, "proposal evidence_refs"),
    git_anchor: nullableString(proposal.git_anchor, "proposal git_anchor"),
    ...(proposal.authority === undefined
      ? {}
      : { authority: parseAuthority(proposal.authority, "proposal authority") }),
    created_event_id: requiredString(proposal.created_event_id, "proposal created_event_id")
  };
}

function parseProjectGene(value: unknown): ProjectGene {
  const gene = asRecord(value, "project gene");
  const lineage = asRecord(gene.lineage, "gene lineage");
  const draft = parseGeneDraft(gene, lineage.relationships);
  const status = requiredString(gene.status, "gene status");
  if (!GENE_STATUSES.has(status as ProjectGene["status"])) {
    throw new Error(`Invalid gene status: ${status}`);
  }
  return {
    ...draft,
    authority: parseAuthority(gene.authority, "gene authority"),
    status: status as ProjectGene["status"],
    lineage: {
      parent_gene_ids: stringArray(lineage.parent_gene_ids, "gene parent_gene_ids"),
      relationships: parseRelationships(lineage.relationships),
      payload_hashes: stringArray(lineage.payload_hashes, "gene payload_hashes")
    },
    created_event_id: requiredString(gene.created_event_id, "gene created_event_id")
  };
}

function parseAuthority(
  value: unknown,
  label: string
): ProjectGene["authority"] {
  const authority = asRecord(value, label);
  assertOnlyKeys(authority, [
    "actor_ref",
    "confirmation_ref",
    "type"
  ], label);
  const authorityType = requiredString(authority.type, `${label} type`);
  if (authorityType !== "explicit_user" && authorityType !== "project_policy") {
    throw new Error(`Invalid ${label} type: ${authorityType}`);
  }
  return {
    type: authorityType,
    actor_ref: requiredString(authority.actor_ref, `${label} actor_ref`),
    confirmation_ref: requiredString(authority.confirmation_ref, `${label} confirmation_ref`)
  };
}

function parseGeneDraft(value: unknown, relationshipValue?: unknown): GeneDraft {
  const gene = asRecord(value, "gene draft");
  return {
    gene_id: requiredString(gene.gene_id, "gene_id"),
    semantic_key: requiredString(gene.semantic_key, "gene semantic_key"),
    kind: parseGeneKind(gene.kind),
    statement: requiredString(gene.statement, "gene statement"),
    scope: parseGeneScope(gene.scope),
    expression_predicates: parseExpressionPredicates(gene.expression_predicates),
    regulates: stringArray(gene.regulates, "gene regulates"),
    relationships: parseRelationships(relationshipValue ?? gene.relationships),
    evidence_refs: stringArray(gene.evidence_refs, "gene evidence_refs"),
    git_anchor: nullableString(gene.git_anchor, "gene git_anchor")
  };
}

function parseMutationCandidate(value: unknown): MutationCandidate {
  const candidate = asRecord(value, "mutation candidate");
  const source = requiredString(candidate.source, "candidate source");
  if (source !== "observation" && source !== "legacy_import" && source !== "explicit_user") {
    throw new Error(`Invalid mutation candidate source: ${source}`);
  }
  return { ...parseGeneDraft(candidate), source };
}

function parseObservation(value: unknown): Observation {
  const item = asRecord(value, "observation");
  return {
    observation_id: requiredString(item.observation_id, "observation_id"),
    fact_type: requiredString(item.fact_type, "observation fact_type"),
    summary: requiredString(item.summary, "observation summary"),
    paths: stringArray(item.paths, "observation paths"),
    evidence_refs: parseArray(item.evidence_refs, "observation evidence_refs", parseEvidenceRef),
    git_anchor: nullableString(item.git_anchor, "observation git_anchor"),
    created_event_id: requiredString(item.created_event_id, "observation created_event_id")
  };
}

function parseEvidenceRef(value: unknown): EvidenceRef {
  const evidence = asRecord(value, "evidence reference");
  const kind = requiredString(evidence.kind, "evidence kind") as EvidenceRef["kind"];
  if (!["project_scan", "git", "test", "build", "ui", "performance", "host", "legacy"].includes(kind)) {
    throw new Error(`Invalid evidence kind: ${kind}`);
  }
  return {
    evidence_id: requiredString(evidence.evidence_id, "evidence_id"),
    kind,
    summary: requiredString(evidence.summary, "evidence summary"),
    paths: stringArray(evidence.paths, "evidence paths"),
    sha256: nullableString(evidence.sha256, "evidence sha256"),
    git_anchor: nullableString(evidence.git_anchor, "evidence git_anchor")
  };
}

function parseGeneKind(value: unknown): GeneKind {
  const kind = requiredString(value, "gene kind") as GeneKind;
  if (!GENE_KINDS.has(kind)) throw new Error(`Invalid gene kind: ${kind}`);
  return kind;
}

function parseGeneScope(value: unknown): GeneScope {
  const scope = asRecord(value, "gene scope");
  return {
    paths: stringArray(scope.paths, "gene scope paths"),
    modules: stringArray(scope.modules, "gene scope modules")
  };
}

function parseExpressionPredicates(value: unknown): ExpressionPredicates {
  const predicates = asRecord(value, "expression predicates");
  return {
    task_kinds: stringArray(predicates.task_kinds, "predicate task_kinds"),
    operations: stringArray(predicates.operations, "predicate operations")
  };
}

function parseRelationships(value: unknown): GeneRelationship[] {
  return parseArray(value, "gene relationships", (item) => {
    const relationship = asRecord(item, "gene relationship");
    const type = requiredString(relationship.type, "relationship type") as GeneRelationship["type"];
    if (!RELATIONSHIP_TYPES.has(type)) throw new Error(`Invalid relationship type: ${type}`);
    return {
      gene_id: requiredString(relationship.gene_id, "relationship gene_id"),
      type
    };
  });
}

function parseArray<T>(
  value: unknown,
  label: string,
  parse: (item: unknown) => T
): T[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value.map(parse);
}

function stringArray(value: unknown, label: string): string[] {
  return parseArray(value, label, (item) => requiredString(item, label));
}

function optionalStringArray(value: unknown, label: string): string[] | null {
  return value === undefined ? null : stringArray(value, label);
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`${label} must be a nonempty string`);
  }
  return value;
}

function optionalString(value: unknown, label: string): string | null {
  return value === undefined ? null : requiredString(value, label);
}

function nullableString(value: unknown, label: string): string | null {
  return value === null ? null : requiredString(value, label);
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

function assertOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string
): void {
  const allowedKeys = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) throw new Error(`${label} contains unsupported field: ${key}`);
  }
}

function appendUnique(values: string[], ...items: string[]): void {
  const present = new Set(values);
  for (const item of items) {
    if (present.has(item)) continue;
    present.add(item);
    values.push(item);
  }
}

function setProjectFromEvent(state: KernelState, event: LedgerEvent): void {
  assertProjectFromEvent(state, event);
  state.project_id = event.project_id;
}

function assertProjectFromEvent(state: KernelState, event: LedgerEvent): void {
  if (state.project_id !== null && state.project_id !== event.project_id) {
    throw new Error(`PROJECT_ID_CHANGED:${state.project_id}:${event.project_id}`);
  }
}

function invalidPayload(event: LedgerEvent, error: unknown): KernelReductionError {
  return new KernelReductionError(
    "KERNEL_REDUCTION_INVALID",
    event,
    error instanceof Error ? error.message : String(error),
    { cause: error }
  );
}
