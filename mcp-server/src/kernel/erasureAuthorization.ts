import { MAX_ARRAY_ITEMS } from "./constants.js";
import { canonicalJson } from "./canonicalJson.js";
import type {
  DecisionLifecycleBinding,
  LedgerEvent,
  MutationProposal,
  ProposalAction
} from "./types.js";

const HASH_PATTERN = /^[0-9a-f]{64}$/;
const DECISION_EVENT_OUTCOMES = new Map<string, DecisionLifecycleBinding["outcome"]>([
  ["mutation_accepted", "accepted"],
  ["mutation_rejected", "rejected"],
  ["mutation_superseded", "superseded"],
  ["mutation_revoked", "revoked"]
]);

export interface AuthorizedDecisionTerminal {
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

export interface AuthorizedErasure {
  proposal_id: string;
  proposal_hash: string;
  gene_id: string;
  semantic_key: string;
  direct_payload_hashes: string[];
  decision_terminals: AuthorizedDecisionTerminal[];
  erased_payload_hashes: string[];
  has_establishment_terminal: boolean;
}

export async function authorizeErasurePayload(input: {
  project_id: string;
  erasure_sequence: number;
  events: readonly LedgerEvent[];
  payload: unknown;
  load_payload: (hash: string) => Promise<unknown>;
  allow_missing_authorized_payloads?: boolean;
}): Promise<AuthorizedErasure> {
  const payload = requiredRecord(input.payload, "payload");
  const proposalId = requiredString(payload.proposal_id, "proposal_id");
  const proposalHash = requiredHash(payload.proposal_hash, "proposal_hash");
  const geneId = requiredString(payload.gene_id, "gene_id");
  const semanticKey = requiredString(payload.semantic_key, "semantic_key");
  const directHashes = hashArray(payload.erased_payload_hashes, "erased_payload_hashes");
  const tombstone = requiredRecord(payload.tombstone, "tombstone");
  const terminals = parseDecisionTerminals(tombstone.decision_terminals);
  const history = input.events.filter((event) => event.sequence < input.erasure_sequence);

  const eraseProposalEvent = await findEraseProposal(
    history,
    input.project_id,
    proposalId,
    proposalHash,
    geneId,
    semanticKey,
    input.load_payload
  );
  if (directHashes.includes(eraseProposalEvent.payload_hash)) {
    throw new Error("ERASURE_AUTHORIZATION_ERASE_PROPOSAL_INCLUDED");
  }

  await assertNoLegacyTargetDecisions(
    history,
    input.project_id,
    geneId,
    semanticKey,
    input.load_payload
  );
  const expectedDecisions = history.filter((event) => {
    const binding = event.decision_binding;
    return event.project_id === input.project_id
      && binding?.gene_id === geneId
      && binding.semantic_key === semanticKey
      && DECISION_EVENT_OUTCOMES.has(event.event_type);
  });
  if (expectedDecisions.length > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASURE_AUTHORIZATION_TERMINAL_BOUNDS:${expectedDecisions.length}`);
  }
  if (terminals.length !== expectedDecisions.length) {
    throw new Error(
      `ERASURE_AUTHORIZATION_TERMINAL_SET_MISMATCH:${terminals.length}:${expectedDecisions.length}`
    );
  }

  const terminalsByDecision = new Map(
    terminals.map((terminal) => [terminal.decision_event_id, terminal])
  );
  const terminalHashes = new Set<string>();
  let hasEstablishmentTerminal = false;
  for (const decisionEvent of expectedDecisions) {
    const terminal = terminalsByDecision.get(decisionEvent.event_id);
    if (!terminal) {
      throw new Error(`ERASURE_AUTHORIZATION_TERMINAL_MISSING:${decisionEvent.event_id}`);
    }
    const binding = requiredDecisionBinding(decisionEvent);
    const eventOutcome = DECISION_EVENT_OUTCOMES.get(decisionEvent.event_type);
    if (
      terminal.proposal_id !== binding.proposal_id
      || terminal.proposal_hash !== binding.proposal_hash
      || terminal.action !== binding.action
      || terminal.outcome !== binding.outcome
      || terminal.outcome !== eventOutcome
      || terminal.decision_event_id !== binding.decision_event_id
      || terminal.decision_payload_hash !== decisionEvent.payload_hash
      || terminal.gene_id !== geneId
    ) {
      throw new Error(`ERASURE_AUTHORIZATION_TERMINAL_MISMATCH:${decisionEvent.event_id}`);
    }
    assertOutcomeAction(terminal.action, terminal.outcome, terminal.proposal_id);

    const proposalEvent = history.find((event) => (
      event.event_id === terminal.proposal_event_id
    ));
    if (
      !proposalEvent
      || proposalEvent.event_type !== "mutation_proposed"
      || proposalEvent.project_id !== input.project_id
      || proposalEvent.sequence >= decisionEvent.sequence
      || proposalEvent.payload_hash !== terminal.proposal_payload_hash
    ) {
      throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_EVENT_MISMATCH:${terminal.proposal_id}`);
    }
    const terminalProposal = await assertTerminalProposal(
      proposalEvent,
      terminal,
      geneId,
      semanticKey,
      input.load_payload,
      input.allow_missing_authorized_payloads ?? false
    );
    await assertTerminalDecisionPayload(
      decisionEvent,
      terminal,
      terminalProposal,
      geneId,
      semanticKey,
      input.load_payload,
      input.allow_missing_authorized_payloads ?? false
    );
    terminalHashes.add(terminal.proposal_payload_hash);
    terminalHashes.add(terminal.decision_payload_hash);
    hasEstablishmentTerminal ||= (
      (terminal.action === "introduce" && terminal.outcome === "accepted")
      || (terminal.action === "supersede" && terminal.outcome === "superseded")
    );
  }

  if (directHashes.length !== 0) {
    throw new Error(`ERASURE_AUTHORIZATION_DIRECT_SET_MISMATCH:${directHashes.length}:0`);
  }
  const allHashes = [...terminalHashes].sort();
  if (allHashes.length === 0) {
    throw new Error("ERASURE_AUTHORIZATION_EMPTY_CLOSURE");
  }
  if (!hasEstablishmentTerminal) {
    throw new Error(`ERASURE_AUTHORIZATION_ESTABLISHMENT_MISSING:${geneId}`);
  }
  return {
    proposal_id: proposalId,
    proposal_hash: proposalHash,
    gene_id: geneId,
    semantic_key: semanticKey,
    direct_payload_hashes: directHashes,
    decision_terminals: terminals,
    erased_payload_hashes: allHashes,
    has_establishment_terminal: hasEstablishmentTerminal
  };
}

async function assertNoLegacyTargetDecisions(
  events: readonly LedgerEvent[],
  projectId: string,
  geneId: string,
  semanticKey: string,
  loadPayload: (hash: string) => Promise<unknown>
): Promise<void> {
  for (const event of events) {
    if (
      event.project_id !== projectId
      || !DECISION_EVENT_OUTCOMES.has(event.event_type)
      || (
        event.decision_binding?.gene_id !== undefined
        && event.decision_binding.semantic_key !== undefined
      )
    ) {
      continue;
    }
    const identity = await legacyDecisionIdentity(events, event, loadPayload);
    if (identity?.gene_id === geneId && identity.semantic_key === semanticKey) {
      throw new Error(
        `ERASURE_AUTHORIZATION_DECISION_BINDING_TARGET_MISSING:${event.event_id}`
      );
    }
  }
}

async function legacyDecisionIdentity(
  events: readonly LedgerEvent[],
  decisionEvent: LedgerEvent,
  loadPayload: (hash: string) => Promise<unknown>
): Promise<{ gene_id: string; semantic_key: string } | null> {
  let proposalId = decisionEvent.decision_binding?.proposal_id;
  let proposalHash = decisionEvent.decision_binding?.proposal_hash;
  if (!proposalId || !proposalHash) {
    let decisionPayload: unknown;
    try {
      decisionPayload = await loadPayload(decisionEvent.payload_hash);
    } catch (error) {
      if (isMissingPayload(error, decisionEvent.payload_hash)) return null;
      throw error;
    }
    const payload = requiredRecord(decisionPayload, "legacy decision payload");
    proposalId = requiredString(payload.proposal_id, "legacy decision proposal_id");
    proposalHash = requiredHash(payload.proposal_hash, "legacy decision proposal_hash");
  }

  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (
      event.event_type !== "mutation_proposed"
      || event.project_id !== decisionEvent.project_id
      || event.sequence >= decisionEvent.sequence
    ) {
      continue;
    }
    let proposalPayload: unknown;
    try {
      proposalPayload = await loadPayload(event.payload_hash);
    } catch (error) {
      if (isMissingPayload(error, event.payload_hash)) continue;
      throw error;
    }
    const proposal = proposalFromPayload(proposalPayload);
    if (proposal.proposal_id !== proposalId || proposal.proposal_hash !== proposalHash) {
      continue;
    }
    return proposalIdentity(proposal);
  }
  return null;
}

async function findEraseProposal(
  events: readonly LedgerEvent[],
  projectId: string,
  proposalId: string,
  proposalHash: string,
  geneId: string,
  semanticKey: string,
  loadPayload: (hash: string) => Promise<unknown>
): Promise<LedgerEvent> {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.event_type !== "mutation_proposed" || event.project_id !== projectId) continue;
    const proposal = proposalFromPayload(await loadPayload(event.payload_hash));
    if (proposal.proposal_id !== proposalId) continue;
    if (proposal.proposal_hash !== proposalHash) {
      throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_HASH_MISMATCH:${proposalId}`);
    }
    const identity = proposalIdentity(proposal);
    if (
      proposal.action !== "erase"
      || identity.gene_id !== geneId
      || identity.semantic_key !== semanticKey
    ) {
      throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_TARGET_MISMATCH:${proposalId}`);
    }
    return event;
  }
  throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_NOT_FOUND:${proposalId}`);
}

function isMissingPayload(error: unknown, hash: string): boolean {
  return error instanceof Error && error.message === `PAYLOAD_NOT_FOUND:${hash}`;
}

async function assertTerminalProposal(
  event: LedgerEvent,
  terminal: AuthorizedDecisionTerminal,
  geneId: string,
  semanticKey: string,
  loadPayload: (hash: string) => Promise<unknown>,
  allowMissing: boolean
): Promise<MutationProposal | null> {
  let payload: unknown;
  try {
    payload = await loadPayload(event.payload_hash);
  } catch (error) {
    if (
      allowMissing
      && error instanceof Error
      && error.message === `PAYLOAD_NOT_FOUND:${event.payload_hash}`
    ) {
      return null;
    }
    throw error;
  }
  const proposal = proposalFromPayload(payload);
  const identity = proposalIdentity(proposal);
  if (
    proposal.proposal_id !== terminal.proposal_id
    || proposal.proposal_hash !== terminal.proposal_hash
    || proposal.action !== terminal.action
    || identity.gene_id !== geneId
    || identity.semantic_key !== semanticKey
  ) {
    throw new Error(`ERASURE_AUTHORIZATION_PROPOSAL_MISMATCH:${terminal.proposal_id}`);
  }
  return proposal;
}

async function assertTerminalDecisionPayload(
  event: LedgerEvent,
  terminal: AuthorizedDecisionTerminal,
  proposal: MutationProposal | null,
  geneId: string,
  semanticKey: string,
  loadPayload: (hash: string) => Promise<unknown>,
  allowMissing: boolean
): Promise<void> {
  let value: unknown;
  try {
    value = await loadPayload(event.payload_hash);
  } catch (error) {
    if (allowMissing && isMissingPayload(error, event.payload_hash)) return;
    throw error;
  }

  try {
    const payload = requiredRecord(value, "decision payload");
    if (
      requiredString(payload.proposal_id, "decision proposal_id") !== terminal.proposal_id
      || requiredHash(payload.proposal_hash, "decision proposal_hash") !== terminal.proposal_hash
    ) {
      throw new Error("decision identity mismatch");
    }

    if (terminal.outcome === "accepted" || terminal.outcome === "superseded") {
      const gene = requiredRecord(payload.gene, "decision gene");
      if (
        requiredString(gene.gene_id, "decision gene_id") !== geneId
        || requiredString(gene.semantic_key, "decision semantic_key") !== semanticKey
      ) {
        throw new Error("decision gene identity mismatch");
      }
      if (proposal !== null) {
        const lineage = requiredRecord(gene.lineage, "decision gene lineage");
        const decisionCandidate = {
          gene_id: gene.gene_id,
          semantic_key: gene.semantic_key,
          kind: gene.kind,
          statement: gene.statement,
          scope: gene.scope,
          expression_predicates: gene.expression_predicates,
          regulates: gene.regulates,
          relationships: lineage.relationships,
          evidence_refs: gene.evidence_refs,
          git_anchor: gene.git_anchor
        };
        if (
          proposal.candidate_gene === null
          || canonicalJson(proposal.candidate_gene) !== canonicalJson(decisionCandidate)
        ) {
          throw new Error("decision candidate mismatch");
        }
      }
    }

    if (terminal.outcome === "superseded" || terminal.outcome === "revoked") {
      const targetGeneId = requiredString(payload.target_gene_id, "decision target_gene_id");
      if (proposal !== null && targetGeneId !== proposal.target_gene_id) {
        throw new Error("decision target mismatch");
      }
    }
  } catch (error) {
    throw new Error(
      `ERASURE_AUTHORIZATION_DECISION_PAYLOAD_MISMATCH:${event.event_id}`,
      { cause: error }
    );
  }
}

function proposalFromPayload(value: unknown): MutationProposal {
  const wrapper = requiredRecord(value, "proposal payload");
  const proposal = requiredRecord(wrapper.proposal ?? wrapper, "proposal");
  requiredHash(proposal.proposal_hash, "proposal hash");
  return proposal as unknown as MutationProposal;
}

function proposalIdentity(
  proposal: MutationProposal
): { gene_id: string; semantic_key: string } {
  const semanticKey = requiredString(proposal.semantic_key, "proposal semantic_key");
  if (proposal.action === "introduce" || proposal.action === "supersede") {
    const candidate = requiredRecord(proposal.candidate_gene, "proposal candidate_gene");
    return {
      gene_id: requiredString(candidate.gene_id, "candidate gene_id"),
      semantic_key: requiredString(candidate.semantic_key, "candidate semantic_key")
    };
  }
  return {
    gene_id: requiredString(proposal.target_gene_id, "proposal target_gene_id"),
    semantic_key: semanticKey
  };
}

function parseDecisionTerminals(value: unknown): AuthorizedDecisionTerminal[] {
  if (!Array.isArray(value) || value.length > MAX_ARRAY_ITEMS) {
    throw new Error("ERASURE_AUTHORIZATION_TERMINALS_INVALID");
  }
  const proposalIds = new Set<string>();
  const decisionIds = new Set<string>();
  return value.map((item) => {
    const terminal = requiredRecord(item, "decision terminal");
    const action = requiredAction(terminal.action);
    const outcome = requiredOutcome(terminal.outcome);
    const parsed: AuthorizedDecisionTerminal = {
      proposal_id: requiredString(terminal.proposal_id, "terminal proposal_id"),
      proposal_hash: requiredHash(terminal.proposal_hash, "terminal proposal_hash"),
      action,
      outcome,
      decision_event_id: requiredString(
        terminal.decision_event_id,
        "terminal decision_event_id"
      ),
      decision_payload_hash: requiredHash(
        terminal.decision_payload_hash,
        "terminal decision_payload_hash"
      ),
      proposal_event_id: requiredString(
        terminal.proposal_event_id,
        "terminal proposal_event_id"
      ),
      proposal_payload_hash: requiredHash(
        terminal.proposal_payload_hash,
        "terminal proposal_payload_hash"
      ),
      gene_id: requiredString(terminal.gene_id, "terminal gene_id")
    };
    if (proposalIds.has(parsed.proposal_id) || decisionIds.has(parsed.decision_event_id)) {
      throw new Error("ERASURE_AUTHORIZATION_TERMINAL_DUPLICATE");
    }
    proposalIds.add(parsed.proposal_id);
    decisionIds.add(parsed.decision_event_id);
    return parsed;
  });
}

function requiredDecisionBinding(event: LedgerEvent): DecisionLifecycleBinding {
  const binding = event.decision_binding;
  if (
    !binding
    || binding.decision_event_id !== event.event_id
    || binding.gene_id === undefined
    || binding.semantic_key === undefined
  ) {
    throw new Error(`ERASURE_AUTHORIZATION_DECISION_BINDING_INVALID:${event.event_id}`);
  }
  return binding;
}

function assertOutcomeAction(
  action: ProposalAction,
  outcome: DecisionLifecycleBinding["outcome"],
  proposalId: string
): void {
  const required = outcome === "accepted"
    ? "introduce"
    : outcome === "superseded"
      ? "supersede"
      : outcome === "revoked"
        ? "revoke"
        : null;
  if (required !== null && action !== required) {
    throw new Error(`ERASURE_AUTHORIZATION_ACTION_MISMATCH:${proposalId}`);
  }
}

function hashArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length > MAX_ARRAY_ITEMS) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  const hashes = value.map((item) => requiredHash(item, label));
  if (new Set(hashes).size !== hashes.length) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_DUPLICATE`);
  }
  return [...hashes].sort();
}

function requiredAction(value: unknown): ProposalAction {
  if (!["introduce", "supersede", "revoke", "erase"].includes(String(value))) {
    throw new Error("ERASURE_AUTHORIZATION_ACTION_INVALID");
  }
  return value as ProposalAction;
}

function requiredOutcome(value: unknown): DecisionLifecycleBinding["outcome"] {
  if (!["accepted", "rejected", "superseded", "revoked"].includes(String(value))) {
    throw new Error("ERASURE_AUTHORIZATION_OUTCOME_INVALID");
  }
  return value as DecisionLifecycleBinding["outcome"];
}

function requiredHash(value: unknown, label: string): string {
  if (typeof value !== "string" || !HASH_PATTERN.test(value)) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  return value;
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  return value;
}

function requiredRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`ERASURE_AUTHORIZATION_${label.toUpperCase()}_INVALID`);
  }
  return value as Record<string, unknown>;
}
