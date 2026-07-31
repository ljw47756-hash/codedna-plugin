import assert from "node:assert/strict";
import test from "node:test";
import { sha256Canonical } from "../src/kernel/canonicalJson.js";
import { MAX_ARRAY_ITEMS } from "../src/kernel/constants.js";
import { LedgerWriteError, type LedgerFailpoint } from "../src/kernel/ledger.js";
import { MutationService } from "../src/kernel/mutationService.js";
import type {
  DecideMutationInput,
  GeneDraft,
  MutationAuthority,
  MutationDecision,
  MutationProposal,
  ProposeMutationInput,
  ProposeMutationResult
} from "../src/kernel/types.js";
import {
  initializedGenomeFixture,
  type InitializedGenomeFixture
} from "./helpers/kernelFixture.js";

const GENE_V1 = "22222222-2222-4222-8222-222222222222";
const GENE_V2 = "33333333-3333-4333-8333-333333333333";
const GENE_V3 = "44444444-4444-4444-8444-444444444444";

test("proposal creation is immutable and does not activate a gene", async () => {
  const fixture = await mutationFixture();
  try {
    const before = await fixture.headHash();
    const result = await fixture.mutations.propose(validIntroduceInput(before));
    const state = await fixture.state();
    const stored = state.genotype.proposals.get(requiredProposalId(result))?.proposal;

    assert.equal(result.status, "proposed");
    assert.equal(state.genotype.genes.size, 0);
    assert.ok(stored);
    assert.equal(stored.expected_head, before);
    assert.deepEqual(stored.authority, explicitAuthority("proposal-confirmation"));
    const { proposal_hash: _proposalHash, ...hashInput } = stored;
    assert.equal(stored.proposal_hash, sha256Canonical(hashInput));
    assert.equal(result.proposal_hash, stored.proposal_hash);
    assert.match(stored.proposal_id, /^[0-9a-f-]{36}$/i);
    assert.match(stored.created_event_id, /^[0-9a-f-]{36}$/i);
  } finally {
    await fixture.cleanup();
  }
});

test("decision binds the proposal hash and the exact post-proposal head", async () => {
  const fixture = await mutationFixture();
  try {
    const first = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    await assert.rejects(() => fixture.mutations.decide({
      ...decisionInput(first, "accept"),
      proposal_hash: "edited"
    }), /PROPOSAL_HASH_MISMATCH/);

    const second = await fixture.mutations.propose(validIntroduceInput(
      first.ledger_head,
      "A second pending gene",
      GENE_V2,
      "testing.second"
    ));
    await assert.rejects(() => fixture.mutations.decide({
      ...decisionInput(first, "accept"),
      expected_head: second.ledger_head
    }), /PROPOSAL_HEAD_MISMATCH/);
    assert.equal((await fixture.state()).genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("reject is valid for every action and every terminal decision rejects replay", async () => {
  const fixture = await mutationFixture();
  try {
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const accepted = await fixture.mutations.decide(decisionInput(introduced, "accept"));
    assert.equal(accepted.status, "accepted");

    let currentHead = accepted.ledger_head;
    for (const createInput of [
      (head: string) => validIntroduceInput(head, "Unused", GENE_V2, "testing.unused"),
      (head: string) => validSupersedeInput(head, GENE_V1, GENE_V2),
      (head: string) => validTargetInput(head, "revoke", GENE_V1),
      (head: string) => validTargetInput(head, "erase", GENE_V1)
    ]) {
      const input = createInput(currentHead);
      const proposal = await fixture.mutations.propose(input);
      const rejected = await fixture.mutations.decide(decisionInput(proposal, "reject"));
      assert.equal(rejected.status, "rejected");
      await assert.rejects(() => fixture.mutations.decide({
        ...decisionInput(proposal, decisionForAction(input.action)),
        expected_head: rejected.ledger_head
      }), /PROPOSAL_ALREADY_DECIDED/);
      currentHead = rejected.ledger_head;
    }
  } finally {
    await fixture.cleanup();
  }
});

test("non-reject decisions must match the proposal action", async () => {
  const fixture = await mutationFixture();
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    await assert.rejects(
      () => fixture.mutations.decide(decisionInput(proposal, "revoke")),
      /PROPOSAL_DECISION_MISMATCH/
    );
    assert.equal((await fixture.state()).genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("sensitive proposals persist only a sanitized rejection", async () => {
  const fixture = await mutationFixture();
  try {
    const secret = "ghp_1234567890abcdefghijklmnop";
    const result = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), `Use ${secret}`)
    );

    assert.equal(result.status, "rejected_sensitive_payload");
    assert.equal(result.proposal_id, null);
    assert.equal(result.proposal_hash, null);
    const storage = await fixture.allStorageText();
    assert.doesNotMatch(storage, /ghp_1234567890/);
    assert.match(storage, /SENSITIVE_PAYLOAD_REJECTED/);
  } finally {
    await fixture.cleanup();
  }
});

test("sensitive expected_head validation never echoes the rejected secret", async () => {
  const fixture = await mutationFixture();
  try {
    const secret = "ghp_1234567890abcdefghijklmnop";
    const input = validIntroduceInput(secret);
    let rejection: unknown;

    try {
      await fixture.mutations.propose(input);
      assert.fail("Expected the sensitive proposal to be rejected.");
    } catch (error) {
      rejection = error;
    }

    assert.ok(rejection instanceof Error);
    assert.match(rejection.message, /EXPECTED_HEAD_INVALID/);
    assert.doesNotMatch(rejection.message, new RegExp(secret));
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(secret));
  } finally {
    await fixture.cleanup();
  }
});

test("proposal and decision authority accept only the structured authority triple", async () => {
  const fixture = await mutationFixture();
  try {
    const rawConversation = "full conversation text must stay out of storage";
    const malformed = validIntroduceInput(await fixture.headHash()) as ProposeMutationInput & {
      authority: MutationAuthority & { conversation_text: string };
    };
    malformed.authority = {
      ...malformed.authority,
      conversation_text: rawConversation
    };
    await assert.rejects(
      () => fixture.mutations.propose(malformed),
      /AUTHORITY_FIELDS_INVALID/
    );
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(rawConversation));

    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const malformedDecision = decisionInput(proposal, "accept") as DecideMutationInput & {
      authority: MutationAuthority & { conversation_text: string };
    };
    malformedDecision.authority = {
      ...malformedDecision.authority,
      conversation_text: rawConversation
    };
    await assert.rejects(
      () => fixture.mutations.decide(malformedDecision),
      /AUTHORITY_FIELDS_INVALID/
    );
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(rawConversation));
  } finally {
    await fixture.cleanup();
  }
});

test("sensitive decision authority is rejected before persistence", async () => {
  const fixture = await mutationFixture();
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const secret = "ghp_abcdefghijklmnopqrstuvwxyz";
    const decision = decisionInput(proposal, "accept");
    decision.authority = {
      ...decision.authority,
      actor_ref: secret
    };

    await assert.rejects(
      () => fixture.mutations.decide(decision),
      /SENSITIVE_PAYLOAD_REJECTED/
    );
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(secret));
    assert.equal(
      (await fixture.state()).genotype.proposals.get(requiredProposalId(proposal))?.status,
      "proposed"
    );
  } finally {
    await fixture.cleanup();
  }
});

test("proposal validation rejects invalid IDs, semantic keys, UTF-8 bounds, and arrays", async () => {
  const fixture = await mutationFixture();
  try {
    for (const [mutate, expected] of [
      [
        (input: ProposeMutationInput) => {
          if (input.candidate_gene) input.candidate_gene.gene_id = "not-a-uuid";
        },
        /GENE_ID_INVALID/
      ],
      [
        (input: ProposeMutationInput) => {
          input.semantic_key = "Invalid Key";
          if (input.candidate_gene) input.candidate_gene.semantic_key = "Invalid Key";
        },
        /SEMANTIC_KEY_INVALID/
      ],
      [
        (input: ProposeMutationInput) => {
          if (input.candidate_gene) input.candidate_gene.statement = "界".repeat(171);
        },
        /GENE_STATEMENT_TOO_LARGE/
      ],
      [
        (input: ProposeMutationInput) => {
          if (input.candidate_gene) {
            input.candidate_gene.regulates = Array.from(
              { length: MAX_ARRAY_ITEMS + 1 },
              (_, index) => `domain-${index}`
            );
          }
        },
        /exceeds 64 array items/
      ]
    ] as const) {
      const input = validIntroduceInput(await fixture.headHash());
      mutate(input);
      await assert.rejects(() => fixture.mutations.propose(input), expected);
    }
    assert.equal((await fixture.state()).genotype.proposals.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("structurally conflicting active genes require compatibility or supersession", async () => {
  const fixture = await mutationFixture();
  try {
    const first = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const accepted = await fixture.mutations.decide(decisionInput(first, "accept"));
    const conflict = validIntroduceInput(
      accepted.ledger_head,
      "Use a contradictory testing rule",
      GENE_V2,
      "testing.gene"
    );

    await assert.rejects(
      () => fixture.mutations.propose(conflict),
      new RegExp(`GENE_CONFLICT:${GENE_V1}`)
    );
  } finally {
    await fixture.cleanup();
  }
});

test("supersede, revoke, and erase use the single decision gate", async () => {
  const fixture = await mutationFixture();
  try {
    const first = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const accepted = await fixture.mutations.decide(decisionInput(first, "accept"));
    const supersede = await fixture.mutations.propose(
      validSupersedeInput(accepted.ledger_head, GENE_V1, GENE_V2)
    );
    const superseded = await fixture.mutations.decide(
      decisionInput(supersede, "supersede")
    );
    let state = await fixture.state();
    assert.equal(state.genotype.genes.get(GENE_V1)?.status, "superseded");
    assert.equal(state.genotype.genes.get(GENE_V2)?.status, "active");

    const revoke = await fixture.mutations.propose(
      validTargetInput(superseded.ledger_head, "revoke", GENE_V2)
    );
    const revoked = await fixture.mutations.decide(decisionInput(revoke, "revoke"));
    state = await fixture.state();
    assert.equal(state.genotype.genes.get(GENE_V2)?.status, "revoked");

    const erase = await fixture.mutations.propose(
      validTargetInput(revoked.ledger_head, "erase", GENE_V2)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));
    state = await fixture.state();
    assert.equal(erased.status, "erased");
    assert.equal(state.genotype.genes.get(GENE_V2)?.status, "erased");
  } finally {
    await fixture.cleanup();
  }
});

test("erase removes the complete target payload lineage and retains bound terminals", async () => {
  const fixture = await mutationFixture();
  try {
    const privateMarker = "erase-this-gene-statement-marker";
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), privateMarker)
    );
    const accepted = await fixture.mutations.decide(decisionInput(proposal, "accept"));
    const before = await fixture.state();
    const lineage = before.genotype.genes.get(GENE_V1)?.lineage.payload_hashes ?? [];
    assert.equal(lineage.length, 2);

    const erase = await fixture.mutations.propose(
      validTargetInput(accepted.ledger_head, "erase", GENE_V1)
    );
    const result = await fixture.mutations.decide(decisionInput(erase, "erase"));
    const after = await fixture.state();

    assert.equal(result.status, "erased");
    assert.equal(after.genotype.genes.get(GENE_V1)?.status, "erased");
    assert.equal(after.genotype.genes.get(GENE_V1)?.statement, "");
    assert.equal(after.genotype.proposals.get(requiredProposalId(proposal))?.status, "accepted");
    for (const hash of lineage) {
      await assert.rejects(() => fixture.base.ledger().readPayload(hash), /PAYLOAD_NOT_FOUND/);
    }
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(privateMarker));
  } finally {
    await fixture.cleanup();
  }
});

test("rejected target-only proposals cannot make a gene impossible to erase", async () => {
  const fixture = await mutationFixture();
  try {
    const privateMarker = "erase-target-after-many-rejected-proposals";
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), privateMarker)
    );
    let currentHead = (await fixture.mutations.decide(
      decisionInput(introduced, "accept")
    )).ledger_head;

    for (let index = 0; index < 32; index += 1) {
      const proposal = await fixture.mutations.propose(
        validTargetInput(currentHead, "revoke", GENE_V1)
      );
      currentHead = (await fixture.mutations.decide(
        decisionInput(proposal, "reject")
      )).ledger_head;
    }

    const erase = await fixture.mutations.propose(
      validTargetInput(currentHead, "erase", GENE_V1)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));
    const state = await fixture.state();

    assert.equal(erased.status, "erased");
    assert.equal(state.genotype.genes.get(GENE_V1)?.status, "erased");
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(privateMarker));
    const rejectedEvents = (await fixture.base.ledger().readCommittedEvents())
      .filter(({ event_type }) => event_type === "mutation_rejected");
    assert.equal(rejectedEvents.length, 32);
    for (const event of rejectedEvents) {
      assert.equal(
        typeof (await fixture.base.ledger().readPayload(event.payload_hash)).payload_id,
        "string"
      );
    }
  } finally {
    await fixture.cleanup();
  }
});

test("committed erasure degradation is returned and the next write completes recovery", async () => {
  const fixture = await mutationFixture({ fail_once: "after_erasure_commit" });
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const accepted = await fixture.mutations.decide(decisionInput(proposal, "accept"));
    const lineage = (await fixture.state()).genotype.genes.get(GENE_V1)?.lineage.payload_hashes ?? [];
    const erase = await fixture.mutations.propose(
      validTargetInput(accepted.ledger_head, "erase", GENE_V1)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));

    assert.equal(erased.status, "erased");
    assert.equal(erased.index_degraded, true);
    assert.equal(typeof (await fixture.base.ledger().readPayload(lineage[0])).payload_id, "string");

    fixture.base.clear_failpoint();
    const recoveryWrite = await fixture.mutations.propose(validIntroduceInput(
      erased.ledger_head,
      "Post recovery",
      GENE_V3,
      "testing.recovery"
    ));
    assert.equal(recoveryWrite.status, "proposed");
    for (const hash of lineage) {
      await assert.rejects(() => fixture.base.ledger().readPayload(hash), /PAYLOAD_NOT_FOUND/);
    }
  } finally {
    await fixture.cleanup();
  }
});

test("pending proposals survive service recreation and ledger-tail recovery", async () => {
  const fixture = await mutationFixture();
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    await fixture.base.append_raw_ledger_text("damaged-uncommitted-tail");
    const recreated = new MutationService({
      ledger: fixture.base.ledger(),
      project_id: fixture.base.marker.project_id
    });
    const accepted = await recreated.decide(decisionInput(proposal, "accept"));
    const state = await fixture.state();

    assert.equal(accepted.status, "accepted");
    assert.equal(state.genotype.genes.get(GENE_V1)?.status, "active");
    assert.equal(
      (await fixture.base.ledger().readCommittedEvents())
        .filter((event) => event.event_type === "ledger_recovered").length,
      1
    );
  } finally {
    await fixture.cleanup();
  }
});

test("a committed recovery event is never reported as the requested mutation decision", async () => {
  const fixture = await mutationFixture({ fail_once: "after_recovery_head_commit" });
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    await fixture.base.append_raw_ledger_text("damaged-uncommitted-tail");

    let rejection: unknown;
    try {
      await fixture.mutations.decide(decisionInput(proposal, "accept"));
      assert.fail("Expected the mutation to require a safe retry.");
    } catch (error) {
      rejection = error;
    }

    assert.ok(rejection instanceof LedgerWriteError);
    assert.equal(rejection.code, "LEDGER_RETRY_REQUIRED");
    assert.equal(rejection.committed, false);
    const state = await fixture.state();
    assert.equal(state.genotype.genes.has(GENE_V1), false);
    assert.equal(
      state.genotype.proposals.get(requiredProposalId(proposal))?.status,
      "proposed"
    );
    const events = await fixture.base.ledger().readCommittedEvents();
    assert.equal(events.at(-1)?.event_type, "ledger_recovered");
    assert.equal(events.some(({ event_type }) => event_type === "mutation_accepted"), false);
  } finally {
    await fixture.cleanup();
  }
});

test("legacy proposals without explicit structured authority remain inert", async () => {
  const fixture = await mutationFixture();
  try {
    const expectedHead = await fixture.headHash();
    let legacy: MutationProposal | null = null;
    const appended = await fixture.base.ledger().append({
      event_type: "mutation_proposed",
      payload: (eventId) => {
        const withoutHash: Omit<MutationProposal, "proposal_hash"> = {
          proposal_id: "55555555-5555-4555-8555-555555555555",
          project_id: fixture.base.marker.project_id,
          expected_head: expectedHead,
          action: "introduce",
          semantic_key: "testing.legacy",
          candidate_gene: geneDraft(
            GENE_V3,
            "testing.legacy",
            "A legacy proposal must not become active"
          ),
          target_gene_id: null,
          relationships: [],
          evidence_refs: ["observation-1"],
          git_anchor: null,
          created_event_id: eventId
        };
        legacy = { ...withoutHash, proposal_hash: sha256Canonical(withoutHash) };
        return { proposal: legacy };
      },
      expected_head: expectedHead,
      git_anchor: null
    });
    assert.ok(legacy);

    await assert.rejects(() => fixture.mutations.decide({
      proposal_id: legacy.proposal_id,
      proposal_hash: legacy.proposal_hash,
      expected_head: appended.head.event_hash,
      decision: "accept",
      authority: explicitAuthority("legacy-decision")
    }), /LEGACY_PROPOSAL_INERT/);
    assert.equal((await fixture.state()).genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

function validIntroduceInput(
  expectedHead: string,
  statement = "Preserve the project testing contract",
  geneId = GENE_V1,
  semanticKey = "testing.gene"
): ProposeMutationInput {
  const candidate = geneDraft(geneId, semanticKey, statement);
  return {
    expected_head: expectedHead,
    action: "introduce",
    semantic_key: semanticKey,
    candidate_gene: candidate,
    target_gene_id: null,
    relationships: candidate.relationships,
    evidence_refs: candidate.evidence_refs,
    git_anchor: null,
    authority: explicitAuthority("proposal-confirmation")
  };
}

function validSupersedeInput(
  expectedHead: string,
  targetGeneId: string,
  successorGeneId: string
): ProposeMutationInput {
  const candidate = geneDraft(
    successorGeneId,
    "testing.gene",
    "Use the successor testing contract"
  );
  candidate.relationships = [{ gene_id: targetGeneId, type: "supersedes" }];
  return {
    expected_head: expectedHead,
    action: "supersede",
    semantic_key: candidate.semantic_key,
    candidate_gene: candidate,
    target_gene_id: targetGeneId,
    relationships: candidate.relationships,
    evidence_refs: candidate.evidence_refs,
    git_anchor: null,
    authority: explicitAuthority("proposal-confirmation")
  };
}

function validTargetInput(
  expectedHead: string,
  action: "revoke" | "erase",
  targetGeneId: string
): ProposeMutationInput {
  return {
    expected_head: expectedHead,
    action,
    semantic_key: "testing.gene",
    candidate_gene: null,
    target_gene_id: targetGeneId,
    relationships: [],
    evidence_refs: [],
    git_anchor: null,
    authority: explicitAuthority("proposal-confirmation")
  };
}

function geneDraft(geneId: string, semanticKey: string, statement: string): GeneDraft {
  return {
    gene_id: geneId,
    semantic_key: semanticKey,
    kind: "hard_constraint",
    statement,
    scope: { paths: ["src/**"], modules: ["kernel"] },
    expression_predicates: { task_kinds: ["implementation"], operations: ["edit"] },
    regulates: ["testing", "api"],
    relationships: [],
    evidence_refs: ["observation-1"],
    git_anchor: null
  };
}

function explicitAuthority(confirmationRef: string): MutationAuthority {
  return {
    type: "explicit_user",
    actor_ref: "project-owner",
    confirmation_ref: confirmationRef
  };
}

function decisionInput(
  proposal: ProposeMutationResult,
  decision: MutationDecision
): DecideMutationInput {
  return {
    proposal_id: requiredProposalId(proposal),
    proposal_hash: requiredProposalHash(proposal),
    expected_head: proposal.ledger_head,
    decision,
    authority: explicitAuthority("decision-confirmation")
  };
}

function decisionForAction(action: ProposeMutationInput["action"]): MutationDecision {
  switch (action) {
    case "introduce":
      return "accept";
    case "supersede":
      return "supersede";
    case "revoke":
      return "revoke";
    case "erase":
      return "erase";
  }
}

function requiredProposalId(result: ProposeMutationResult): string {
  assert.ok(result.proposal_id);
  return result.proposal_id;
}

function requiredProposalHash(result: ProposeMutationResult): string {
  assert.ok(result.proposal_hash);
  return result.proposal_hash;
}

async function mutationFixture(options: {
  fail_once?: LedgerFailpoint;
} = {}): Promise<{
  base: InitializedGenomeFixture;
  mutations: MutationService;
  headHash: () => Promise<string>;
  state: InitializedGenomeFixture["state"];
  allStorageText: () => Promise<string>;
  cleanup: () => Promise<void>;
}> {
  const base = await initializedGenomeFixture(options);
  return {
    base,
    mutations: base.mutations(),
    headHash: base.head_hash,
    state: base.state,
    allStorageText: base.all_storage_text,
    cleanup: base.cleanup
  };
}
