import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import { MAX_ARRAY_ITEMS } from "../src/kernel/constants.js";
import { authorizeErasurePayload } from "../src/kernel/erasureAuthorization.js";
import { LedgerWriteError, type LedgerFailpoint } from "../src/kernel/ledger.js";
import { MutationService } from "../src/kernel/mutationService.js";
import type {
  DecideMutationInput,
  GeneDraft,
  LedgerEvent,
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

    const unrelated = await fixture.base.ledger().append({
      event_type: "sensitive_payload_rejected",
      payload: {
        operation: "test_only_head_advance",
        code: "SENSITIVE_PAYLOAD_REJECTED",
        detected_kinds: []
      },
      expected_head: first.ledger_head,
      git_anchor: null
    });
    await assert.rejects(() => fixture.mutations.decide({
      ...decisionInput(first, "accept"),
      expected_head: unrelated.head.event_hash
    }), /PROPOSAL_HEAD_MISMATCH/);
    assert.equal((await fixture.state()).genotype.genes.size, 0);
  } finally {
    await fixture.cleanup();
  }
});

test("mutation decision rejects a tampered committed event chain without writing", async () => {
  const fixture = await mutationFixture();
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const segmentPath = join(
      fixture.base.storage_root,
      "ledger",
      "events-000001.jsonl"
    );
    const events = (await readFile(segmentPath, "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as LedgerEvent);
    events[0].event_type = "tampered";
    await writeFile(segmentPath, `${events.map(canonicalJson).join("\n")}\n`, "utf8");
    const digestBefore = await fixture.base.storage_digest();

    await assert.rejects(
      () => fixture.mutations.decide(decisionInput(proposal, "accept")),
      /invalid canonical hash/i
    );
    assert.equal(await fixture.base.storage_digest(), digestBefore);
  } finally {
    await fixture.cleanup();
  }
});

test("a second proposal is rejected without a write while the first remains decidable", async () => {
  const fixture = await mutationFixture();
  try {
    const first = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const digestBeforeSecond = await fixture.base.storage_digest();

    await assert.rejects(
      () => fixture.mutations.propose(validIntroduceInput(
        first.ledger_head,
        "A second pending gene",
        GENE_V2,
        "testing.second"
      )),
      new RegExp(`PENDING_PROPOSAL_EXISTS:${requiredProposalId(first)}`)
    );
    assert.equal(await fixture.base.storage_digest(), digestBeforeSecond);

    const accepted = await fixture.mutations.decide(decisionInput(first, "accept"));
    assert.equal(accepted.status, "accepted");
    assert.equal((await fixture.state()).genotype.genes.get(GENE_V1)?.status, "active");
  } finally {
    await fixture.cleanup();
  }
});

test("a sensitive second proposal cannot advance the head of the pending proposal", async () => {
  const fixture = await mutationFixture();
  try {
    const first = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const digestBeforeSecond = await fixture.base.storage_digest();
    const secret = "ghp_1234567890abcdefghijklmnop";

    await assert.rejects(
      () => fixture.mutations.propose(validIntroduceInput(
        first.ledger_head,
        `Sensitive second proposal ${secret}`,
        GENE_V2,
        "testing.second"
      )),
      new RegExp(`PENDING_PROPOSAL_EXISTS:${requiredProposalId(first)}`)
    );
    assert.equal(await fixture.base.storage_digest(), digestBeforeSecond);
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(secret));

    const accepted = await fixture.mutations.decide(decisionInput(first, "accept"));
    assert.equal(accepted.status, "accepted");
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

test("raw erasure rejects cross-gene direct and terminal hashes before head commit", async (t) => {
  for (const forgedField of ["direct", "terminal"] as const) {
    await t.test(forgedField, async () => {
      const fixture = await mutationFixture();
      try {
        const proposalA = await fixture.mutations.propose(
          validIntroduceInput(await fixture.headHash())
        );
        const acceptedA = await fixture.mutations.decide(decisionInput(proposalA, "accept"));
        const proposalB = await fixture.mutations.propose(
          validIntroduceInput(
            acceptedA.ledger_head,
            "Preserve the unrelated private contract",
            GENE_V2,
            "testing.unrelated"
          )
        );
        const acceptedB = await fixture.mutations.decide(decisionInput(proposalB, "accept"));
        const terminalA = await decisionTerminal(fixture, proposalA);
        const terminalB = await decisionTerminal(fixture, proposalB);
        const eraseA = await fixture.mutations.propose(
          validTargetInput(acceptedB.ledger_head, "erase", GENE_V1)
        );
        const headBefore = await fixture.base.ledger().readHead();
        const eventCountBefore = (await fixture.base.ledger().readCommittedEvents()).length;

        await assert.rejects(
          () => fixture.base.ledger().append({
            event_type: "mutation_erased",
            payload: {
              proposal_id: requiredProposalId(eraseA),
              proposal_hash: requiredProposalHash(eraseA),
              gene_id: GENE_V1,
              semantic_key: "testing.gene",
              erased_payload_hashes: forgedField === "direct"
                ? [terminalB.decision_payload_hash]
                : [],
              authority: explicitAuthority("forged-raw-erasure"),
              tombstone: {
                prior_kind: "hard_constraint",
                prior_scope: { paths: ["src/**"], modules: ["kernel"] },
                superseded_gene_ids: [],
                decision_terminals: forgedField === "terminal"
                  ? [terminalA, { ...terminalB, gene_id: GENE_V1 }]
                  : [terminalA]
              }
            },
            expected_head: requiredHeadHash(headBefore),
            git_anchor: null
          }),
          /ERASURE_(?:AUTHORIZATION|CLOSURE|DECISION)/
        );

        assert.deepEqual(await fixture.base.ledger().readHead(), headBefore);
        assert.equal(
          (await fixture.base.ledger().readCommittedEvents()).length,
          eventCountBefore
        );
        assert.equal(
          typeof (
            await fixture.base.ledger().readPayload(terminalB.proposal_payload_hash)
          ).payload_id,
          "string"
        );
        assert.equal(
          typeof (
            await fixture.base.ledger().readPayload(terminalB.decision_payload_hash)
          ).payload_id,
          "string"
        );
      } finally {
        await fixture.cleanup();
      }
    });
  }
});

test("raw erasure rejects a target whose establishment decision never reduced", async () => {
  const fixture = await mutationFixture();
  try {
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    const proposalEvent = (await fixture.base.ledger().readCommittedEvents()).at(-1);
    assert.equal(proposalEvent?.event_type, "mutation_proposed");
    assert.ok(proposalEvent);

    const wrongDraft = geneDraft(
      GENE_V2,
      "testing.unrelated",
      "This is not the accepted target gene"
    );
    const { relationships, ...wrongGeneFields } = wrongDraft;
    const malformedAcceptance = await fixture.base.ledger().append({
      event_type: "mutation_accepted",
      payload: (eventId) => ({
        proposal_id: requiredProposalId(introduced),
        proposal_hash: requiredProposalHash(introduced),
        authority: explicitAuthority("malformed-acceptance"),
        gene: {
          ...wrongGeneFields,
          authority: explicitAuthority("malformed-acceptance"),
          status: "active",
          lineage: {
            parent_gene_ids: [],
            relationships,
            payload_hashes: []
          },
          created_event_id: eventId
        }
      }),
      expected_head: introduced.ledger_head,
      git_anchor: null
    });

    const eraseProposalId = "99999999-9999-4999-8999-999999999999";
    let eraseProposal: MutationProposal | null = null;
    const proposedErase = await fixture.base.ledger().append({
      event_type: "mutation_proposed",
      payload: (eventId) => {
        const withoutHash: Omit<MutationProposal, "proposal_hash"> = {
          proposal_id: eraseProposalId,
          project_id: fixture.base.marker.project_id,
          expected_head: malformedAcceptance.head.event_hash,
          action: "erase",
          semantic_key: "testing.gene",
          candidate_gene: null,
          target_gene_id: GENE_V1,
          relationships: [],
          evidence_refs: [],
          git_anchor: null,
          authority: explicitAuthority("malformed-erasure-proposal"),
          created_event_id: eventId
        };
        eraseProposal = {
          ...withoutHash,
          proposal_hash: sha256Canonical(withoutHash)
        };
        return { proposal: eraseProposal };
      },
      expected_head: malformedAcceptance.head.event_hash,
      git_anchor: null
    });
    assert.ok(eraseProposal);
    const headBefore = await fixture.base.ledger().readHead();
    const eventCountBefore = (await fixture.base.ledger().readCommittedEvents()).length;

    const malformedErasurePayload = {
      proposal_id: eraseProposal.proposal_id,
      proposal_hash: eraseProposal.proposal_hash,
      gene_id: GENE_V1,
      semantic_key: "testing.gene",
      erased_payload_hashes: [],
      authority: explicitAuthority("malformed-erasure-decision"),
      tombstone: {
        prior_kind: "hard_constraint",
        prior_scope: { paths: ["src/**"], modules: ["kernel"] },
        superseded_gene_ids: [],
        decision_terminals: [{
          proposal_id: requiredProposalId(introduced),
          proposal_hash: requiredProposalHash(introduced),
          action: "introduce" as const,
          outcome: "accepted" as const,
          decision_event_id: malformedAcceptance.event.event_id,
          decision_payload_hash: malformedAcceptance.payload_hash,
          proposal_event_id: proposalEvent.event_id,
          proposal_payload_hash: proposalEvent.payload_hash,
          gene_id: GENE_V1
        }]
      }
    };
    const eventsBeforeErasure = await fixture.base.ledger().readCommittedEvents();
    await assert.rejects(
      () => authorizeErasurePayload({
        project_id: fixture.base.marker.project_id,
        erasure_sequence: eventsBeforeErasure.length + 1,
        events: eventsBeforeErasure,
        payload: malformedErasurePayload,
        load_payload: async (hash) => (await fixture.base.ledger().readPayload(hash)).value,
        allow_missing_authorized_payloads: true
      }),
      /ERASURE_AUTHORIZATION_DECISION_PAYLOAD_MISMATCH/
    );

    await assert.rejects(
      () => fixture.base.ledger().append({
        event_type: "mutation_erased",
        payload: malformedErasurePayload,
        expected_head: proposedErase.head.event_hash,
        git_anchor: null
      }),
      /ERASURE_AUTHORIZATION_PRESTATE_INVALID/
    );

    assert.deepEqual(await fixture.base.ledger().readHead(), headBefore);
    assert.equal(
      (await fixture.base.ledger().readCommittedEvents()).length,
      eventCountBefore
    );
    assert.equal(
      typeof (await fixture.base.ledger().readPayload(proposalEvent.payload_hash)).payload_id,
      "string"
    );
    assert.equal(
      typeof (
        await fixture.base.ledger().readPayload(malformedAcceptance.payload_hash)
      ).payload_id,
      "string"
    );
  } finally {
    await fixture.cleanup();
  }
});

test("erase removes private payloads from 32 rejected target-only proposals", async () => {
  const fixture = await mutationFixture();
  try {
    const privateMarker = "private-target-rejection-marker";
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), `${privateMarker}-gene`)
    );
    let currentHead = (await fixture.mutations.decide(
      decisionInput(introduced, "accept")
    )).ledger_head;
    const privatePayloadHashes = new Set(
      (await fixture.state()).genotype.genes.get(GENE_V1)?.lineage.payload_hashes ?? []
    );

    for (let index = 0; index < 32; index += 1) {
      const marker = `${privateMarker}-${index}`;
      const input = validTargetInput(currentHead, "revoke", GENE_V1);
      input.evidence_refs = [`evidence-${marker}`];
      input.authority = explicitAuthority(`proposal-${marker}`);
      const proposal = await fixture.mutations.propose(input);
      const proposalEvent = (await fixture.base.ledger().readCommittedEvents()).at(-1);
      assert.equal(proposalEvent?.event_type, "mutation_proposed");
      assert.ok(proposalEvent);
      privatePayloadHashes.add(proposalEvent.payload_hash);
      const rejectionInput = decisionInput(proposal, "reject");
      rejectionInput.authority = explicitAuthority(`decision-${marker}`);
      currentHead = (await fixture.mutations.decide(
        rejectionInput
      )).ledger_head;
      const decisionEvent = (await fixture.base.ledger().readCommittedEvents()).at(-1);
      assert.equal(decisionEvent?.event_type, "mutation_rejected");
      assert.ok(decisionEvent);
      privatePayloadHashes.add(decisionEvent.payload_hash);
    }

    const erase = await fixture.mutations.propose(
      validTargetInput(currentHead, "erase", GENE_V1)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));
    const state = await fixture.state();

    assert.equal(erased.status, "erased");
    assert.equal(state.genotype.genes.get(GENE_V1)?.status, "erased");
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(privateMarker));
    assert.equal(privatePayloadHashes.size, 66);
    for (const hash of privatePayloadHashes) {
      await assert.rejects(
        () => fixture.base.ledger().readPayload(hash),
        new RegExp(`PAYLOAD_NOT_FOUND:${hash}`)
      );
    }
  } finally {
    await fixture.cleanup();
  }
});

test("erasability budget rejects a 65th terminal before proposal persistence", async () => {
  const fixture = await mutationFixture();
  try {
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    let currentHead = (await fixture.mutations.decide(
      decisionInput(introduced, "accept")
    )).ledger_head;

    for (let index = 0; index < MAX_ARRAY_ITEMS - 1; index += 1) {
      const proposal = await fixture.mutations.propose(
        validTargetInput(currentHead, "revoke", GENE_V1)
      );
      currentHead = (await fixture.mutations.decide(
        decisionInput(proposal, "reject")
      )).ledger_head;
    }
    const digestBeforeOverflow = await fixture.base.storage_digest();

    await assert.rejects(
      () => fixture.mutations.propose(
        validTargetInput(currentHead, "revoke", GENE_V1)
      ),
      new RegExp(`ERASABILITY_BUDGET_EXCEEDED:${GENE_V1}:65`)
    );
    assert.equal(await fixture.base.storage_digest(), digestBeforeOverflow);

    const erase = await fixture.mutations.propose(
      validTargetInput(currentHead, "erase", GENE_V1)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));
    assert.equal(erased.status, "erased");
    assert.equal((await fixture.state()).genotype.genes.get(GENE_V1)?.status, "erased");
  } finally {
    await fixture.cleanup();
  }
});

test("erase removes an earlier rejected candidate for the same gene", async () => {
  const fixture = await mutationFixture();
  try {
    const privateMarker = "private-rejected-candidate-marker";
    const rejectedCandidate = await fixture.mutations.propose(
      validIntroduceInput(
        await fixture.headHash(),
        privateMarker,
        GENE_V1,
        "testing.gene"
      )
    );
    const rejected = await fixture.mutations.decide(
      decisionInput(rejectedCandidate, "reject")
    );
    const acceptedCandidate = await fixture.mutations.propose(
      validIntroduceInput(rejected.ledger_head)
    );
    const accepted = await fixture.mutations.decide(
      decisionInput(acceptedCandidate, "accept")
    );
    const relatedHashes = (await fixture.base.ledger().readCommittedEvents())
      .filter(({ event_type }) => (
        event_type === "mutation_proposed"
        || event_type === "mutation_rejected"
        || event_type === "mutation_accepted"
      ))
      .map(({ payload_hash }) => payload_hash);

    const erase = await fixture.mutations.propose(
      validTargetInput(accepted.ledger_head, "erase", GENE_V1)
    );
    await fixture.mutations.decide(decisionInput(erase, "erase"));

    for (const hash of relatedHashes) {
      await assert.rejects(() => fixture.base.ledger().readPayload(hash), /PAYLOAD_NOT_FOUND/);
    }
    assert.doesNotMatch(await fixture.allStorageText(), new RegExp(privateMarker));
  } finally {
    await fixture.cleanup();
  }
});

test("erasing a superseded ancestor preserves and deterministically rebuilds its successor", async () => {
  const fixture = await mutationFixture();
  try {
    const ancestorMarker = "private-erased-ancestor-marker";
    const successorMarker = "retained-successor-marker";
    const ancestorProposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), ancestorMarker)
    );
    const ancestorAccepted = await fixture.mutations.decide(
      decisionInput(ancestorProposal, "accept")
    );
    const ancestorHashes = [
      ...(await fixture.state()).genotype.genes.get(GENE_V1)?.lineage.payload_hashes ?? []
    ];
    const supersedeInput = validSupersedeInput(
      ancestorAccepted.ledger_head,
      GENE_V1,
      GENE_V2
    );
    assert.ok(supersedeInput.candidate_gene);
    supersedeInput.candidate_gene.statement = successorMarker;
    const supersede = await fixture.mutations.propose(supersedeInput);
    const superseded = await fixture.mutations.decide(
      decisionInput(supersede, "supersede")
    );
    const successorHashes = [
      ...(await fixture.state()).genotype.genes.get(GENE_V2)?.lineage.payload_hashes ?? []
    ];

    const erase = await fixture.mutations.propose(
      validTargetInput(superseded.ledger_head, "erase", GENE_V1)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));
    const rebuilt = await fixture.state();

    assert.equal(erased.status, "erased");
    assert.equal(rebuilt.genotype.genes.get(GENE_V1)?.status, "erased");
    assert.equal(rebuilt.genotype.genes.get(GENE_V2)?.status, "active");
    assert.equal(rebuilt.genotype.genes.get(GENE_V2)?.statement, successorMarker);
    for (const hash of ancestorHashes) {
      await assert.rejects(() => fixture.base.ledger().readPayload(hash), /PAYLOAD_NOT_FOUND/);
    }
    for (const hash of successorHashes) {
      assert.equal(typeof (await fixture.base.ledger().readPayload(hash)).payload_id, "string");
    }
    const storage = await fixture.allStorageText();
    assert.doesNotMatch(storage, new RegExp(ancestorMarker));
    assert.match(storage, new RegExp(successorMarker));
  } finally {
    await fixture.cleanup();
  }
});

test("legacy five-field decision binding blocks erasure before any write", async () => {
  const fixture = await mutationFixture();
  try {
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), "legacy-binding-private-marker")
    );
    await fixture.mutations.decide(decisionInput(introduced, "accept"));
    await downgradeFinalDecisionBindingToLegacy(fixture.base);
    assert.equal((await fixture.base.ledger().verifyCommittedChain()).valid, true);
    const headBefore = await fixture.base.ledger().readHead();
    const digestBefore = await fixture.base.storage_digest();
    const payloadsBefore = await fixture.base.payload_files();

    await assert.rejects(
      () => fixture.mutations.propose(
        validTargetInput(requiredHeadHash(headBefore), "erase", GENE_V1)
      ),
      /ERASURE_DECISION_BINDING_TARGET_MISSING/
    );

    assert.deepEqual(await fixture.base.ledger().readHead(), headBefore);
    assert.equal(await fixture.base.storage_digest(), digestBefore);
    assert.deepEqual(await fixture.base.payload_files(), payloadsBefore);
    assert.equal((await fixture.state()).genotype.genes.get(GENE_V1)?.status, "active");
  } finally {
    await fixture.cleanup();
  }
});

test("raw erasure fails closed when mixed history contains a legacy target binding", async () => {
  const fixture = await mutationFixture();
  try {
    const acceptedCandidate = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), "legacy-mixed-private-marker")
    );
    const accepted = await fixture.mutations.decide(
      decisionInput(acceptedCandidate, "accept")
    );
    const legacyCandidate = await fixture.mutations.propose(
      validTargetInput(accepted.ledger_head, "revoke", GENE_V1)
    );
    const legacyRejected = await fixture.mutations.decide(
      decisionInput(legacyCandidate, "reject")
    );
    await downgradeFinalDecisionBindingToLegacy(fixture.base, "mutation_rejected");
    const acceptedTerminal = await decisionTerminal(fixture, acceptedCandidate);
    const legacyHead = requiredHeadHash(await fixture.base.ledger().readHead());
    const proposalId = "88888888-8888-4888-8888-888888888888";
    let eraseProposal: MutationProposal | null = null;
    const proposedErase = await fixture.base.ledger().append({
      event_type: "mutation_proposed",
      payload: (eventId) => {
        const withoutHash: Omit<MutationProposal, "proposal_hash"> = {
          proposal_id: proposalId,
          project_id: fixture.base.marker.project_id,
          expected_head: legacyHead,
          action: "erase",
          semantic_key: "testing.gene",
          candidate_gene: null,
          target_gene_id: GENE_V1,
          relationships: [],
          evidence_refs: [],
          git_anchor: null,
          authority: explicitAuthority("raw-legacy-erasure-proposal"),
          created_event_id: eventId
        };
        eraseProposal = {
          ...withoutHash,
          proposal_hash: sha256Canonical(withoutHash)
        };
        return { proposal: eraseProposal };
      },
      expected_head: legacyHead,
      git_anchor: null
    });
    assert.ok(eraseProposal);
    const headBefore = await fixture.base.ledger().readHead();

    await assert.rejects(
      () => fixture.base.ledger().append({
        event_type: "mutation_erased",
        payload: {
          proposal_id: eraseProposal.proposal_id,
          proposal_hash: eraseProposal.proposal_hash,
          gene_id: GENE_V1,
          semantic_key: "testing.gene",
          erased_payload_hashes: [],
          authority: explicitAuthority("raw-legacy-erasure-decision"),
          tombstone: {
            prior_kind: "hard_constraint",
            prior_scope: { paths: ["src/**"], modules: ["kernel"] },
            superseded_gene_ids: [],
            decision_terminals: [acceptedTerminal]
          }
        },
        expected_head: proposedErase.head.event_hash,
        git_anchor: null
      }),
      /ERASURE_AUTHORIZATION_DECISION_BINDING_TARGET_MISSING/
    );
    assert.deepEqual(await fixture.base.ledger().readHead(), headBefore);
    assert.equal(
      (await fixture.state()).genotype.proposals.get(
        requiredProposalId(legacyCandidate)
      )?.status,
      "rejected"
    );
    assert.doesNotMatch(
      await fixture.allStorageText(),
      /raw-legacy-erasure-decision/
    );
    assert.match(await fixture.allStorageText(), /legacy-mixed-private-marker/);
    assert.equal(legacyRejected.status, "rejected");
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

test("large committed erasure recovery journals use bounded hash batches and recover idempotently", async () => {
  const fixture = await mutationFixture({ fail_once: "after_erasure_commit" });
  try {
    const introduced = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash(), "bounded-recovery-private-gene")
    );
    let currentHead = (await fixture.mutations.decide(
      decisionInput(introduced, "accept")
    )).ledger_head;
    const erasedHashes = new Set(
      (await fixture.state()).genotype.genes.get(GENE_V1)?.lineage.payload_hashes ?? []
    );

    for (let index = 0; index < 32; index += 1) {
      const input = validTargetInput(currentHead, "revoke", GENE_V1);
      input.evidence_refs = [`bounded-recovery-private-${index}`];
      const proposal = await fixture.mutations.propose(input);
      const proposalEvent = (await fixture.base.ledger().readCommittedEvents()).at(-1);
      assert.ok(proposalEvent);
      erasedHashes.add(proposalEvent.payload_hash);
      currentHead = (await fixture.mutations.decide(
        decisionInput(proposal, "reject")
      )).ledger_head;
      const decisionEvent = (await fixture.base.ledger().readCommittedEvents()).at(-1);
      assert.ok(decisionEvent);
      erasedHashes.add(decisionEvent.payload_hash);
    }
    assert.equal(erasedHashes.size, 66);

    const erase = await fixture.mutations.propose(
      validTargetInput(currentHead, "erase", GENE_V1)
    );
    const erased = await fixture.mutations.decide(decisionInput(erase, "erase"));
    assert.equal(erased.index_degraded, true);
    fixture.base.fail_once("after_recovery_pending_sync");

    await assert.rejects(
      () => fixture.mutations.propose(validIntroduceInput(
        erased.ledger_head,
        "Trigger bounded recovery",
        GENE_V3,
        "testing.recovery-batches"
      )),
      /INJECTED_FAILURE:after_recovery_pending_sync/
    );

    const pendingPath = join(
      fixture.base.storage_root,
      "ledger",
      "recovery.pending.json"
    );
    const pending = JSON.parse(await readFile(pendingPath, "utf8")) as unknown;
    assertPersistedArraysBounded(pending);
    assert.equal(flattenPendingErasureHashes(pending).length, 66);

    fixture.base.clear_failpoint();
    const recovered = await fixture.mutations.propose(validIntroduceInput(
      erased.ledger_head,
      "Trigger bounded recovery",
      GENE_V3,
      "testing.recovery-batches"
    ));
    assert.equal(recovered.status, "proposed");
    for (const hash of erasedHashes) {
      await assert.rejects(
        () => fixture.base.ledger().readPayload(hash),
        new RegExp(`PAYLOAD_NOT_FOUND:${hash}`)
      );
    }
    assert.deepEqual(
      await fixture.base.ledger().removeCommittedPayloads([...erasedHashes]),
      []
    );
  } finally {
    await fixture.cleanup();
  }
});

test("a committed mutation at after_head_commit returns the exact result as degraded", async () => {
  const fixture = await mutationFixture();
  try {
    const proposal = await fixture.mutations.propose(
      validIntroduceInput(await fixture.headHash())
    );
    fixture.base.fail_once("after_head_commit");

    const accepted = await fixture.mutations.decide(decisionInput(proposal, "accept"));
    const state = await fixture.state();
    const events = await fixture.base.ledger().readCommittedEvents();

    assert.equal(accepted.status, "accepted");
    assert.equal(accepted.index_degraded, true);
    assert.equal(state.genotype.genes.get(GENE_V1)?.status, "active");
    assert.equal(
      events.filter(({ event_type }) => event_type === "mutation_accepted").length,
      1
    );
    assert.equal(events.at(-1)?.event_hash, accepted.ledger_head);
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

async function decisionTerminal(
  fixture: Awaited<ReturnType<typeof mutationFixture>>,
  result: ProposeMutationResult
): Promise<{
  proposal_id: string;
  proposal_hash: string;
  action: ProposeMutationInput["action"];
  outcome: "accepted" | "rejected" | "superseded" | "revoked";
  decision_event_id: string;
  decision_payload_hash: string;
  proposal_event_id: string;
  proposal_payload_hash: string;
  gene_id: string;
}> {
  const proposalId = requiredProposalId(result);
  const state = await fixture.state();
  const proposalState = state.genotype.proposals.get(proposalId);
  assert.ok(proposalState);
  assert.ok(proposalState.decision_event_id);
  const events = await fixture.base.ledger().readCommittedEvents();
  const proposalEvent = events.find(
    ({ event_id }) => event_id === proposalState.proposal.created_event_id
  );
  const decisionEvent = events.find(
    ({ event_id }) => event_id === proposalState.decision_event_id
  );
  assert.ok(proposalEvent);
  assert.ok(decisionEvent);
  assert.ok(decisionEvent.decision_binding);
  assert.ok(decisionEvent.decision_binding.gene_id);
  return {
    proposal_id: proposalState.proposal.proposal_id,
    proposal_hash: proposalState.proposal.proposal_hash,
    action: proposalState.proposal.action,
    outcome: decisionEvent.decision_binding.outcome,
    decision_event_id: decisionEvent.event_id,
    decision_payload_hash: decisionEvent.payload_hash,
    proposal_event_id: proposalEvent.event_id,
    proposal_payload_hash: proposalEvent.payload_hash,
    gene_id: decisionEvent.decision_binding.gene_id
  };
}

function assertPersistedArraysBounded(value: unknown): void {
  if (Array.isArray(value)) {
    assert.ok(value.length <= MAX_ARRAY_ITEMS, `persisted array length ${value.length}`);
    for (const item of value) assertPersistedArraysBounded(item);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const item of Object.values(value)) assertPersistedArraysBounded(item);
}

function flattenPendingErasureHashes(value: unknown): string[] {
  assert.ok(value && typeof value === "object" && !Array.isArray(value));
  const pending = value as Record<string, unknown>;
  if (Array.isArray(pending.erased_payload_hashes)) {
    return pending.erased_payload_hashes as string[];
  }
  assert.ok(Array.isArray(pending.erased_payload_hash_batches));
  return pending.erased_payload_hash_batches.flatMap((batch) => {
    assert.ok(Array.isArray(batch));
    return batch as string[];
  });
}

function requiredProposalId(result: ProposeMutationResult): string {
  assert.ok(result.proposal_id);
  return result.proposal_id;
}

function requiredProposalHash(result: ProposeMutationResult): string {
  assert.ok(result.proposal_hash);
  return result.proposal_hash;
}

function requiredHeadHash(head: { event_hash: string } | null): string {
  assert.ok(head);
  return head.event_hash;
}

async function downgradeFinalDecisionBindingToLegacy(
  fixture: InitializedGenomeFixture,
  expectedEventType = "mutation_accepted"
): Promise<void> {
  const ledger = fixture.ledger();
  const events = await ledger.readCommittedEvents();
  const final = events.at(-1);
  assert.equal(final?.event_type, expectedEventType);
  assert.ok(final?.decision_binding);
  const {
    gene_id: _geneId,
    semantic_key: _semanticKey,
    ...legacyBinding
  } = final.decision_binding;
  const { event_hash: _eventHash, ...withoutHash } = final;
  const legacyWithoutHash = {
    ...withoutHash,
    decision_binding: legacyBinding
  };
  const legacyEvent: LedgerEvent = {
    ...legacyWithoutHash,
    event_hash: sha256Canonical(legacyWithoutHash)
  };
  events[events.length - 1] = legacyEvent;

  const ledgerDirectory = join(fixture.storage_root, "ledger");
  const head = JSON.parse(
    await readFile(join(ledgerDirectory, "head.json"), "utf8")
  ) as { sequence: number; event_id: string; event_hash: string; segment: string };
  head.event_hash = legacyEvent.event_hash;
  await writeFile(
    join(ledgerDirectory, "events-000001.jsonl"),
    `${events.map((event) => canonicalJson(event)).join("\n")}\n`,
    "utf8"
  );
  await writeFile(
    join(ledgerDirectory, "head.json"),
    `${canonicalJson(head)}\n`,
    "utf8"
  );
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
