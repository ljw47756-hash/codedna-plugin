import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { canonicalJson, sha256Canonical } from "../src/kernel/canonicalJson.js";
import { KERNEL_SCHEMA_VERSION, MAX_ARRAY_ITEMS } from "../src/kernel/constants.js";
import {
  buildExpressionIndex,
  buildPhenotypeIndex,
  readExpressionIndex,
  readPhenotypeIndex,
  writeIndexesAtomically
} from "../src/kernel/indexes.js";
import { reduceKernelState } from "../src/kernel/reducers.js";
import type {
  DecisionLifecycleBinding,
  GeneDraft,
  KernelIndexPaths,
  KernelState,
  LedgerEvent,
  LedgerHead,
  MutationCandidate,
  MutationProposal,
  Observation,
  ProjectGene,
  ProposalAction
} from "../src/kernel/types.js";
import { initializedKernelFixture } from "./helpers/kernelFixture.js";

const PROJECT_ID = "11111111-1111-4111-8111-111111111111";

test("observation_recorded enters phenotype but never genotype", async () => {
  const fixture = new ReducerFixture();
  fixture.add("project_initialized", {});
  fixture.add("observation_recorded", {
    observation: observation("obs-1", "Uses TypeScript")
  });

  const state = await fixture.reduce();

  assert.equal(state.phenotype.observations.size, 1);
  assert.equal(state.phenotype.observations.get("obs-1")?.summary, "Uses TypeScript");
  assert.equal(state.genotype.genes.size, 0);
});

test("proposal decisions are terminal and retain deterministic lifecycle status", async () => {
  const fixture = new ReducerFixture();
  const introduce = proposal("proposal-introduce", "introduce", geneDraft("gene-v1"));
  fixture.add("mutation_proposed", { proposal: introduce });
  fixture.add("mutation_accepted", {
    proposal_id: introduce.proposal_id,
    proposal_hash: introduce.proposal_hash,
    gene: projectGene("gene-v1")
  });

  const rejected = proposal("proposal-rejected", "introduce", geneDraft("gene-unused"));
  fixture.add("mutation_proposed", { proposal: rejected });
  fixture.add("mutation_rejected", {
    proposal_id: rejected.proposal_id,
    proposal_hash: rejected.proposal_hash
  });

  const supersede = proposal("proposal-supersede", "supersede", geneDraft("gene-v2"), "gene-v1");
  fixture.add("mutation_proposed", { proposal: supersede });
  fixture.add("mutation_superseded", {
    proposal_id: supersede.proposal_id,
    proposal_hash: supersede.proposal_hash,
    target_gene_id: "gene-v1",
    gene: projectGene("gene-v2")
  });

  const revoke = proposal("proposal-revoke", "revoke", null, "gene-v2");
  fixture.add("mutation_proposed", { proposal: revoke });
  fixture.add("mutation_revoked", {
    proposal_id: revoke.proposal_id,
    proposal_hash: revoke.proposal_hash,
    target_gene_id: "gene-v2"
  });

  const state = await fixture.reduce();

  assert.equal(state.genotype.proposals.get(introduce.proposal_id)?.status, "accepted");
  assert.equal(state.genotype.proposals.get(rejected.proposal_id)?.status, "rejected");
  assert.equal(state.genotype.proposals.get(supersede.proposal_id)?.status, "superseded");
  assert.equal(state.genotype.proposals.get(revoke.proposal_id)?.status, "revoked");
  assert.equal(state.genotype.genes.get("gene-v1")?.status, "superseded");
  assert.equal(state.genotype.genes.get("gene-v2")?.status, "revoked");
  assert.deepEqual([...state.genotype.decided_proposal_ids].sort(), [
    introduce.proposal_id,
    rejected.proposal_id,
    revoke.proposal_id,
    supersede.proposal_id
  ].sort());
});

test("rejected and accepted proposal IDs reject every repeated decision deterministically", async () => {
  for (const firstDecision of ["mutation_rejected", "mutation_accepted"] as const) {
    const fixture = new ReducerFixture();
    const item = proposal(`proposal-${firstDecision}`, "introduce", geneDraft("gene-terminal"));
    fixture.add("mutation_proposed", { proposal: item });
    fixture.add(firstDecision, firstDecision === "mutation_accepted"
      ? {
          proposal_id: item.proposal_id,
          proposal_hash: item.proposal_hash,
          gene: projectGene("gene-terminal")
        }
      : {
          proposal_id: item.proposal_id,
          proposal_hash: item.proposal_hash
        });
    fixture.add("mutation_rejected", {
      proposal_id: item.proposal_id,
      proposal_hash: item.proposal_hash
    });

    const first = await fixture.reduce().then(() => "resolved", errorMessage);
    const second = await fixture.reduce().then(() => "resolved", errorMessage);

    assert.match(first, new RegExp(`PROPOSAL_ALREADY_DECIDED:${item.proposal_id}`));
    assert.equal(second, first);
  }
});

test("mutation_erased requires an erase proposal binding", async () => {
  const fixture = new ReducerFixture();
  fixture.add("mutation_erased", {
    gene_id: "gene-unbound",
    semantic_key: "testing.gene-unbound",
    erased_payload_hashes: [hash("unbound-erasure-target")],
    tombstone: { prior_kind: "preference", prior_scope: { paths: [], modules: [] } }
  });

  await assert.rejects(
    () => fixture.reduce(),
    /erasure proposal_id must be a nonempty string/
  );
});

test("mutation_erased rejects either half of a proposal binding", async () => {
  for (const payload of [
    { proposal_id: "proposal-half", proposal_hash: undefined },
    { proposal_id: undefined, proposal_hash: hash("proposal-half") }
  ]) {
    const fixture = new ReducerFixture();
    fixture.add("mutation_erased", {
      ...payload,
      gene_id: "gene-half",
      semantic_key: "testing.gene-half",
      erased_payload_hashes: [hash(`half-${String(payload.proposal_id)}`)],
      tombstone: { prior_kind: "preference", prior_scope: { paths: [], modules: [] } }
    });

    await assert.rejects(() => fixture.reduce(), /proposal_(?:id|hash) must be a nonempty string/);
  }
});

test("mutation_erased rejects a mismatched proposal hash", async () => {
  const fixture = new ReducerFixture();
  const erase = addEraseProposal(fixture, "gene-erase-hash");
  fixture.add("mutation_erased", erasurePayload(erase, {
    proposal_hash: hash("wrong-erase-proposal")
  }));

  await assert.rejects(() => fixture.reduce(), /PROPOSAL_HASH_MISMATCH/);
});

test("mutation_erased binds the proposal target to the payload gene", async () => {
  const fixture = new ReducerFixture();
  const erase = addEraseProposal(fixture, "gene-erase-target");
  fixture.add("mutation_erased", erasurePayload(erase, {
    gene_id: "gene-other-target"
  }));

  await assert.rejects(() => fixture.reduce(), /PROPOSAL_TARGET_MISMATCH/);
});

test("mutation_erased binds the proposal and tombstone semantic key", async () => {
  const fixture = new ReducerFixture();
  const erase = addEraseProposal(fixture, "gene-erase-semantic");
  fixture.add("mutation_erased", erasurePayload(erase, {
    semantic_key: "testing.wrong-semantic-key"
  }));

  await assert.rejects(() => fixture.reduce(), /PROPOSAL_SEMANTIC_KEY_MISMATCH/);
});

test("mutation_erased rejects a repeated decision", async () => {
  const fixture = new ReducerFixture();
  const erase = addEraseProposal(fixture, "gene-erase-repeat");
  fixture.add("mutation_erased", erasurePayload(erase, {
    erased_payload_hashes: [hash("erase-repeat-first")]
  }));
  fixture.add("mutation_erased", erasurePayload(erase, {
    erased_payload_hashes: [hash("erase-repeat-second")]
  }));

  await assert.rejects(() => fixture.reduce(), /PROPOSAL_ALREADY_DECIDED/);
});

for (const [name, erasedPayloadHashes, expected] of [
  ["non-hash", ["not-a-hash"], /erased payload hash is invalid/],
  ["uppercase hash", [hash("uppercase-erasure").toUpperCase()], /erased payload hash is invalid/],
  ["duplicate hash", [hash("duplicate-erasure"), hash("duplicate-erasure")], /unique/],
  [
    "over-limit array",
    Array.from({ length: MAX_ARRAY_ITEMS + 1 }, (_, index) => hash(`erasure-${index}`)),
    new RegExp(`must contain 1-${MAX_ARRAY_ITEMS} hashes`)
  ]
] as const) {
  test(`mutation_erased rejects ${name} input`, async () => {
    const fixture = new ReducerFixture();
    fixture.add("mutation_erased", {
      erased_payload_hashes: erasedPayloadHashes,
      tombstone: { prior_kind: "preference", prior_scope: { paths: [], modules: [] } }
    });

    await assert.rejects(() => fixture.reduce(), expected);
  });
}

for (const [decision, change, mutate] of [
  [
    "mutation_accepted",
    "statement",
    (gene: ProjectGene) => { gene.statement = "Decision payload rewrite"; }
  ],
  [
    "mutation_accepted",
    "nested predicate",
    (gene: ProjectGene) => { gene.expression_predicates.operations.push("delete"); }
  ],
  [
    "mutation_superseded",
    "statement",
    (gene: ProjectGene) => { gene.statement = "Superseding payload rewrite"; }
  ],
  [
    "mutation_superseded",
    "nested relationship",
    (gene: ProjectGene) => {
      gene.lineage.relationships.push({ gene_id: "gene-foreign", type: "conflicts_with" });
    }
  ]
] as const) {
  test(`${decision} rejects a candidate ${change} rewrite`, async () => {
    const fixture = new ReducerFixture();
    if (decision === "mutation_accepted") {
      const candidate = geneDraft("gene-immutable-accept");
      const item = proposal("proposal-immutable-accept", "introduce", candidate);
      const gene = projectGene(candidate.gene_id);
      mutate(gene);
      fixture.add("mutation_proposed", { proposal: item });
      fixture.add(decision, {
        proposal_id: item.proposal_id,
        proposal_hash: item.proposal_hash,
        gene
      });
    } else {
      const first = proposal(
        "proposal-immutable-base",
        "introduce",
        geneDraft("gene-immutable-base")
      );
      fixture.add("mutation_proposed", { proposal: first });
      fixture.add("mutation_accepted", {
        proposal_id: first.proposal_id,
        proposal_hash: first.proposal_hash,
        gene: projectGene("gene-immutable-base")
      });
      const candidate = geneDraft("gene-immutable-successor");
      const item = proposal(
        "proposal-immutable-supersede",
        "supersede",
        candidate,
        "gene-immutable-base"
      );
      const gene = projectGene(candidate.gene_id);
      mutate(gene);
      fixture.add("mutation_proposed", { proposal: item });
      fixture.add(decision, {
        proposal_id: item.proposal_id,
        proposal_hash: item.proposal_hash,
        target_gene_id: "gene-immutable-base",
        gene
      });
    }

    await assert.rejects(() => fixture.reduce(), /PROPOSAL_CANDIDATE_MISMATCH/);
  });
}

test("two-pass erasure retains causal gene state and never reads removed payloads", async () => {
  const fixture = new ReducerFixture();
  const first = proposal("proposal-first", "introduce", geneDraft("gene-v1"));
  fixture.add("mutation_proposed", { proposal: first });
  fixture.add("mutation_accepted", {
    proposal_id: first.proposal_id,
    proposal_hash: first.proposal_hash,
    gene: projectGene("gene-v1")
  });
  const second = proposal("proposal-second", "supersede", geneDraft("gene-v2"), "gene-v1");
  fixture.add("mutation_proposed", { proposal: second });
  const removed = bindDecisionEvent(fixture.add("mutation_superseded", {
    proposal_id: second.proposal_id,
    proposal_hash: second.proposal_hash,
    target_gene_id: "gene-v1",
    gene: projectGene("gene-v2")
  }), second, "superseded");
  const erase = proposal("proposal-erase", "erase", null, "gene-v2");
  fixture.add("mutation_proposed", { proposal: erase });
  fixture.add("mutation_erased", {
    proposal_id: erase.proposal_id,
    proposal_hash: erase.proposal_hash,
    gene_id: "gene-v2",
    semantic_key: "testing.gene-v2",
    erased_payload_hashes: [removed.payload_hash],
    tombstone: {
      prior_kind: "hard_constraint",
      prior_scope: { paths: ["src/**"], modules: ["kernel"] },
      superseded_gene_ids: ["gene-v1"],
      decision_terminals: [{
        proposal_id: second.proposal_id,
        proposal_hash: second.proposal_hash,
        action: second.action,
        outcome: "superseded",
        decision_event_id: removed.event_id,
        decision_payload_hash: removed.payload_hash
      }]
    }
  });
  fixture.removePayload(removed.payload_hash);

  const state = await fixture.reduce();

  assert.equal(fixture.loads.get(removed.payload_hash) ?? 0, 0);
  assert.equal(state.genotype.genes.get("gene-v1")?.status, "superseded");
  assert.equal(state.genotype.genes.get("gene-v2")?.status, "erased");
  assert.equal(state.genotype.proposals.get(second.proposal_id)?.status, "superseded");
  assert.equal(state.genotype.proposals.get(second.proposal_id)?.decision_event_id, removed.event_id);
  assert.equal(state.genotype.proposals.get(erase.proposal_id)?.status, "erased");
  assert.ok(state.erased_payload_hashes.has(removed.payload_hash));
});

for (const lifecycle of [
  {
    event_type: "mutation_accepted",
    action: "introduce",
    outcome: "accepted"
  },
  {
    event_type: "mutation_rejected",
    action: "introduce",
    outcome: "rejected"
  },
  {
    event_type: "mutation_superseded",
    action: "supersede",
    outcome: "superseded"
  },
  {
    event_type: "mutation_revoked",
    action: "revoke",
    outcome: "revoked"
  }
] as const) {
  test(`an erased ${lifecycle.outcome} decision remains terminal without restoring private gene content`, async () => {
    const fixture = new ReducerFixture();
    const geneId = `gene-erased-${lifecycle.outcome}`;
    const privateMarker = `private-${lifecycle.outcome}-decision-content`;
    let targetGeneId: string | null = null;
    let supersededGeneIds: string[] = [];

    if (lifecycle.action === "supersede" || lifecycle.action === "revoke") {
      const baseGeneId = `gene-base-${lifecycle.outcome}`;
      addAcceptedGene(fixture, baseGeneId);
      targetGeneId = baseGeneId;
      if (lifecycle.action === "supersede") supersededGeneIds = [baseGeneId];
    }

    const candidate = lifecycle.action === "introduce" || lifecycle.action === "supersede"
      ? geneDraft(geneId)
      : null;
    const item = proposal(
      `proposal-erased-${lifecycle.outcome}`,
      lifecycle.action,
      candidate,
      targetGeneId
    );
    fixture.add("mutation_proposed", { proposal: item });

    const decisionGene = lifecycle.action === "introduce" || lifecycle.action === "supersede"
      ? projectGene(geneId)
      : null;
    if (decisionGene) decisionGene.authority.actor_ref = privateMarker;
    const decisionPayload = {
      proposal_id: item.proposal_id,
      proposal_hash: item.proposal_hash,
      ...(lifecycle.action === "supersede" || lifecycle.action === "revoke"
        ? { target_gene_id: targetGeneId }
        : {}),
      ...(decisionGene ? { gene: decisionGene } : {}),
      private_note: privateMarker
    };
    const decision = bindDecisionEvent(
      fixture.add(lifecycle.event_type, decisionPayload),
      item,
      lifecycle.outcome
    );

    const erasedGeneId = lifecycle.action === "supersede" ? geneId : (targetGeneId ?? geneId);
    const erase = proposal(
      `proposal-erase-${lifecycle.outcome}`,
      "erase",
      null,
      erasedGeneId
    );
    fixture.add("mutation_proposed", { proposal: erase });
    fixture.add("mutation_erased", {
      proposal_id: erase.proposal_id,
      proposal_hash: erase.proposal_hash,
      gene_id: erasedGeneId,
      semantic_key: `testing.${erasedGeneId}`,
      erased_payload_hashes: [decision.payload_hash],
      tombstone: {
        prior_kind: "hard_constraint",
        prior_scope: { paths: ["src/**"], modules: ["kernel"] },
        superseded_gene_ids: supersededGeneIds,
        decision_terminals: [{
          proposal_id: item.proposal_id,
          proposal_hash: item.proposal_hash,
          action: lifecycle.action,
          outcome: lifecycle.outcome,
          decision_event_id: decision.event_id,
          decision_payload_hash: decision.payload_hash
        }]
      }
    });
    fixture.removePayload(decision.payload_hash);

    const state = await fixture.reduce();
    const terminal = state.genotype.proposals.get(item.proposal_id);
    const erasedGene = state.genotype.genes.get(erasedGeneId);

    assert.equal(fixture.loads.get(decision.payload_hash) ?? 0, 0);
    assert.equal(terminal?.proposal.proposal_hash, item.proposal_hash);
    assert.equal(terminal?.status, lifecycle.outcome);
    assert.equal(terminal?.decision_event_id, decision.event_id);
    assert.ok(state.genotype.decided_proposal_ids.has(item.proposal_id));
    assert.equal(erasedGene?.status, "erased");
    assert.equal(erasedGene?.statement, "");
    assert.deepEqual(erasedGene?.evidence_refs, []);
    assert.equal(canonicalJson(normalizeState(state)).includes(privateMarker), false);

    fixture.add(lifecycle.event_type, decisionPayload);
    await assert.rejects(
      () => fixture.reduce(),
      new RegExp(`PROPOSAL_ALREADY_DECIDED:${item.proposal_id}`)
    );
  });
}

test("erased decision terminal metadata cannot contradict the authoritative event graph", async () => {
  for (const terminalOverride of [
    { decision_event_id: eventId(999) },
    { decision_payload_hash: hash("forged-decision-payload") },
    { action: "supersede" },
    { outcome: "rejected" }
  ]) {
    const fixture = new ReducerFixture();
    const item = proposal("proposal-terminal-graph", "introduce", geneDraft("gene-terminal-graph"));
    fixture.add("mutation_proposed", { proposal: item });
    const decision = bindDecisionEvent(fixture.add("mutation_accepted", {
      proposal_id: item.proposal_id,
      proposal_hash: item.proposal_hash,
      gene: projectGene("gene-terminal-graph")
    }), item, "accepted");
    const erase = proposal(
      "proposal-erase-terminal-graph",
      "erase",
      null,
      "gene-terminal-graph"
    );
    fixture.add("mutation_proposed", { proposal: erase });
    fixture.add("mutation_erased", {
      proposal_id: erase.proposal_id,
      proposal_hash: erase.proposal_hash,
      gene_id: "gene-terminal-graph",
      semantic_key: "testing.gene-terminal-graph",
      erased_payload_hashes: [decision.payload_hash],
      tombstone: {
        prior_kind: "hard_constraint",
        prior_scope: { paths: ["src/**"], modules: ["kernel"] },
        superseded_gene_ids: [],
        decision_terminals: [{
          proposal_id: item.proposal_id,
          proposal_hash: item.proposal_hash,
          action: item.action,
          outcome: "accepted",
          decision_event_id: decision.event_id,
          decision_payload_hash: decision.payload_hash,
          ...terminalOverride
        }]
      }
    });
    fixture.removePayload(decision.payload_hash);

    await assert.rejects(
      () => fixture.reduce(),
      /ERASURE_DECISION_TERMINAL_(?:EVENT|PAYLOAD|ACTION|OUTCOME)_MISMATCH/
    );
  }
});

test("an erased decision cannot terminalize another same-action same-target proposal", async () => {
  const fixture = await initializedKernelFixture();
  const ledger = fixture.ledger();
  try {
    const sharedGeneId = "gene-chain-bound";
    const first = proposal(
      "proposal-chain-bound-a",
      "introduce",
      geneDraft(sharedGeneId)
    );
    const second = proposal(
      "proposal-chain-bound-b",
      "introduce",
      geneDraft(sharedGeneId)
    );
    const proposedFirst = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: first },
      expected_head: null,
      git_anchor: null
    });
    const proposedSecond = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: second },
      expected_head: proposedFirst.head.event_hash,
      git_anchor: null
    });
    const decidedFirst = await ledger.append({
      event_type: "mutation_accepted",
      payload: {
        proposal_id: first.proposal_id,
        proposal_hash: first.proposal_hash,
        gene: projectGene(sharedGeneId)
      },
      expected_head: proposedSecond.head.event_hash,
      git_anchor: null
    });
    assert.deepEqual(
      decidedFirst.event.decision_binding,
      {
        proposal_id: first.proposal_id,
        proposal_hash: first.proposal_hash,
        action: first.action,
        outcome: "accepted",
        decision_event_id: decidedFirst.event.event_id,
        gene_id: sharedGeneId,
        semantic_key: first.semantic_key
      }
    );
    const { event_hash: decisionEventHash, ...decisionEventWithoutHash } = decidedFirst.event;
    assert.equal(sha256Canonical(decisionEventWithoutHash), decisionEventHash);
    assert.equal(canonicalJson(decidedFirst.event).includes(`Preserve ${sharedGeneId}`), false);
    assert.equal(canonicalJson(decidedFirst.event).includes("project-owner"), false);
    const erase = proposal(
      "proposal-erase-chain-bound",
      "erase",
      null,
      sharedGeneId
    );
    const proposedErase = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: erase },
      expected_head: decidedFirst.head.event_hash,
      git_anchor: null
    });
    await assert.rejects(
      () => ledger.append({
        event_type: "mutation_erased",
        payload: {
          proposal_id: erase.proposal_id,
          proposal_hash: erase.proposal_hash,
          gene_id: sharedGeneId,
          semantic_key: `testing.${sharedGeneId}`,
          erased_payload_hashes: [decidedFirst.payload_hash],
          tombstone: {
            prior_kind: "hard_constraint",
            prior_scope: { paths: ["src/**"], modules: ["kernel"] },
            superseded_gene_ids: [],
            decision_terminals: [{
              proposal_id: second.proposal_id,
              proposal_hash: second.proposal_hash,
              action: second.action,
              outcome: "accepted",
              decision_event_id: decidedFirst.event.event_id,
              decision_payload_hash: decidedFirst.payload_hash
            }]
          }
        },
        expected_head: proposedErase.head.event_hash,
        git_anchor: null
      }),
      /ERASURE_AUTHORIZATION/
    );
    assert.deepEqual(await ledger.readHead(), proposedErase.head);
    assert.equal(typeof (await ledger.readPayload(decidedFirst.payload_hash)).payload_id, "string");
  } finally {
    await fixture.cleanup();
  }
});

test("an erasure tombstone cannot use another gene's bound proposal and decision", async () => {
  const fixture = await initializedKernelFixture();
  const ledger = fixture.ledger();
  try {
    const geneA = "gene-cross-bound-a";
    const geneB = "gene-cross-bound-b";
    const proposalA = proposal("proposal-cross-bound-a", "introduce", geneDraft(geneA));
    const proposedA = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: proposalA },
      expected_head: null,
      git_anchor: null
    });
    const decidedA = await ledger.append({
      event_type: "mutation_accepted",
      payload: {
        proposal_id: proposalA.proposal_id,
        proposal_hash: proposalA.proposal_hash,
        gene: projectGene(geneA)
      },
      expected_head: proposedA.head.event_hash,
      git_anchor: null
    });

    const proposalB = proposal("proposal-cross-bound-b", "introduce", geneDraft(geneB));
    const proposedB = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: proposalB },
      expected_head: decidedA.head.event_hash,
      git_anchor: null
    });
    const decidedB = await ledger.append({
      event_type: "mutation_accepted",
      payload: {
        proposal_id: proposalB.proposal_id,
        proposal_hash: proposalB.proposal_hash,
        gene: projectGene(geneB)
      },
      expected_head: proposedB.head.event_hash,
      git_anchor: null
    });

    const eraseA = proposal("proposal-erase-cross-bound-a", "erase", null, geneA);
    const proposedEraseA = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: eraseA },
      expected_head: decidedB.head.event_hash,
      git_anchor: null
    });
    await assert.rejects(
      () => ledger.append({
        event_type: "mutation_erased",
        payload: {
          proposal_id: eraseA.proposal_id,
          proposal_hash: eraseA.proposal_hash,
          gene_id: geneA,
          semantic_key: `testing.${geneA}`,
          erased_payload_hashes: [proposedB.payload_hash, decidedB.payload_hash],
          tombstone: {
            prior_kind: "hard_constraint",
            prior_scope: { paths: ["src/**"], modules: ["kernel"] },
            superseded_gene_ids: [],
            decision_terminals: [{
              proposal_id: proposalB.proposal_id,
              proposal_hash: proposalB.proposal_hash,
              action: proposalB.action,
              outcome: "accepted",
              decision_event_id: decidedB.event.event_id,
              decision_payload_hash: decidedB.payload_hash,
              proposal_event_id: proposedB.event.event_id,
              proposal_payload_hash: proposedB.payload_hash,
              gene_id: geneA
            }]
          }
        },
        expected_head: proposedEraseA.head.event_hash,
        git_anchor: null
      }),
      /ERASURE_AUTHORIZATION/
    );
    assert.deepEqual(await ledger.readHead(), proposedEraseA.head);
    assert.equal(typeof (await ledger.readPayload(proposedB.payload_hash)).payload_id, "string");
    assert.equal(typeof (await ledger.readPayload(decidedB.payload_hash)).payload_id, "string");
  } finally {
    await fixture.cleanup();
  }
});

test("a future erasure cannot synthesize an ancestor without a bound establishment terminal", async () => {
  const fixture = await initializedKernelFixture();
  const ledger = fixture.ledger();
  try {
    const initialized = await ledger.append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    const disposable = await ledger.append({
      event_type: "observation_recorded",
      payload: { observation: observation("forged-ancestor", "Disposable phenotype") },
      expected_head: initialized.head.event_hash,
      git_anchor: null
    });
    const missingAncestor = "gene-never-established";
    const successor = "gene-forged-successor";
    const successorDraft = geneDraft(successor);
    successorDraft.semantic_key = `testing.${missingAncestor}`;
    const successorGene = projectGene(successor);
    successorGene.semantic_key = successorDraft.semantic_key;
    const supersede = proposal(
      "proposal-forged-successor",
      "supersede",
      successorDraft,
      missingAncestor
    );
    const proposedSuccessor = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: supersede },
      expected_head: disposable.head.event_hash,
      git_anchor: null
    });
    const decidedSuccessor = await ledger.append({
      event_type: "mutation_superseded",
      payload: {
        proposal_id: supersede.proposal_id,
        proposal_hash: supersede.proposal_hash,
        target_gene_id: missingAncestor,
        gene: successorGene
      },
      expected_head: proposedSuccessor.head.event_hash,
      git_anchor: null
    });
    const erase = proposal(
      "proposal-forged-missing-ancestor-erasure",
      "erase",
      null,
      missingAncestor
    );
    const proposedErase = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: erase },
      expected_head: decidedSuccessor.head.event_hash,
      git_anchor: null
    });
    const tombstoneValue = {
      proposal_id: erase.proposal_id,
      proposal_hash: erase.proposal_hash,
      gene_id: missingAncestor,
      semantic_key: erase.semantic_key,
      erased_payload_hashes: [disposable.payload_hash],
      tombstone: {
        prior_kind: "hard_constraint",
        prior_scope: { paths: ["src/**"], modules: ["kernel"] },
        superseded_gene_ids: [],
        decision_terminals: []
      }
    };
    const tombstonePayload = await fixture.write_orphan_payload(tombstoneValue);
    const eventWithoutHash: Omit<LedgerEvent, "event_hash"> = {
      event_id: randomUUID(),
      sequence: proposedErase.head.sequence + 1,
      event_type: "mutation_erased",
      project_id: fixture.marker.project_id,
      previous_event_hash: proposedErase.head.event_hash,
      payload_hash: tombstonePayload.hash,
      git_anchor: null,
      recorded_at: "2026-07-31T00:00:00.000Z",
      schema_version: KERNEL_SCHEMA_VERSION
    };
    const forgedErasure: LedgerEvent = {
      ...eventWithoutHash,
      event_hash: sha256Canonical(eventWithoutHash)
    };
    await fixture.append_raw_ledger_text(`${canonicalJson(forgedErasure)}\n`);
    await writeFile(
      join(fixture.storage_root, "ledger", "head.json"),
      `${canonicalJson({
        sequence: forgedErasure.sequence,
        event_id: forgedErasure.event_id,
        event_hash: forgedErasure.event_hash,
        segment: "events-000001.jsonl"
      })}\n`,
      "utf8"
    );
    const events = [
      ...await ledger.readCommittedEvents(),
      forgedErasure
    ].filter((event, index, all) => (
      all.findIndex(({ event_id }) => event_id === event.event_id) === index
    ));

    const { event_hash: eventHash, ...canonicalEvent } = forgedErasure;
    assert.equal(sha256Canonical(canonicalEvent), eventHash);
    await assert.rejects(
      () => reduceKernelState(events, async (payloadHash) => (
        await ledger.readPayload(payloadHash)
      ).value),
      new RegExp(`(?:GENE_NOT_FOUND|ERASURE_.*ESTABLISHMENT).*${missingAncestor}`)
    );
  } finally {
    await fixture.cleanup();
  }
});

test("decision binding skips unrelated erased proposals but never binds the erased target", async () => {
  const fixture = await initializedKernelFixture();
  const ledger = fixture.ledger();
  try {
    const retained = proposal(
      "proposal-binding-retained",
      "introduce",
      geneDraft("gene-binding-retained")
    );
    const erased = proposal(
      "proposal-binding-erased",
      "introduce",
      geneDraft("gene-binding-erased")
    );
    const proposedRetained = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: retained },
      expected_head: null,
      git_anchor: null
    });
    const proposedErased = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: erased },
      expected_head: proposedRetained.head.event_hash,
      git_anchor: null
    });
    const decidedErased = await ledger.append({
      event_type: "mutation_accepted",
      payload: {
        proposal_id: erased.proposal_id,
        proposal_hash: erased.proposal_hash,
        gene: projectGene("gene-binding-erased")
      },
      expected_head: proposedErased.head.event_hash,
      git_anchor: null
    });
    const eraseProposal = proposal(
      "proposal-binding-erase-payload",
      "erase",
      null,
      "gene-binding-erased"
    );
    const proposedErase = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: eraseProposal },
      expected_head: decidedErased.head.event_hash,
      git_anchor: null
    });
    const erasedPayload = await ledger.append({
      event_type: "mutation_erased",
      payload: {
        proposal_id: eraseProposal.proposal_id,
        proposal_hash: eraseProposal.proposal_hash,
        gene_id: "gene-binding-erased",
        semantic_key: "testing.gene-binding-erased",
        erased_payload_hashes: [],
        tombstone: {
          prior_kind: "hard_constraint",
          prior_scope: { paths: ["src/**"], modules: ["kernel"] },
          superseded_gene_ids: [],
          decision_terminals: [{
            proposal_id: erased.proposal_id,
            proposal_hash: erased.proposal_hash,
            action: erased.action,
            outcome: "accepted",
            decision_event_id: decidedErased.event.event_id,
            decision_payload_hash: decidedErased.payload_hash,
            proposal_event_id: proposedErased.event.event_id,
            proposal_payload_hash: proposedErased.payload_hash,
            gene_id: "gene-binding-erased"
          }]
        }
      },
      expected_head: proposedErase.head.event_hash,
      git_anchor: null
    });
    await assert.rejects(
      () => ledger.readPayload(proposedErased.payload_hash),
      /PAYLOAD_NOT_FOUND/
    );
    await assert.rejects(
      () => ledger.readPayload(decidedErased.payload_hash),
      /PAYLOAD_NOT_FOUND/
    );

    const decidedRetained = await ledger.append({
      event_type: "mutation_accepted",
      payload: {
        proposal_id: retained.proposal_id,
        proposal_hash: retained.proposal_hash,
        gene: projectGene("gene-binding-retained")
      },
      expected_head: erasedPayload.head.event_hash,
      git_anchor: null
    });
    assert.deepEqual(decidedRetained.event.decision_binding, {
      proposal_id: retained.proposal_id,
      proposal_hash: retained.proposal_hash,
      action: retained.action,
      outcome: "accepted",
      decision_event_id: decidedRetained.event.event_id,
      gene_id: "gene-binding-retained",
      semantic_key: retained.semantic_key
    });

    await assert.rejects(
      () => ledger.append({
        event_type: "mutation_accepted",
        payload: {
          proposal_id: erased.proposal_id,
          proposal_hash: erased.proposal_hash,
          gene: projectGene("gene-binding-erased")
        },
        expected_head: decidedRetained.head.event_hash,
        git_anchor: null
      }),
      new RegExp(`DECISION_BINDING_PROPOSAL_NOT_FOUND:${erased.proposal_id}`)
    );
  } finally {
    await fixture.cleanup();
  }
});

test("a legacy un-erased decision keeps its historical event hash without a binding", async () => {
  const fixture = await initializedKernelFixture();
  const ledger = fixture.ledger();
  try {
    const item = proposal(
      "proposal-legacy-decision-hash",
      "introduce",
      geneDraft("gene-legacy-decision-hash")
    );
    const proposed = await ledger.append({
      event_type: "mutation_proposed",
      payload: { proposal: item },
      expected_head: null,
      git_anchor: null
    });
    const decided = await ledger.append({
      event_type: "mutation_accepted",
      payload: {
        proposal_id: item.proposal_id,
        proposal_hash: item.proposal_hash,
        gene: projectGene("gene-legacy-decision-hash")
      },
      expected_head: proposed.head.event_hash,
      git_anchor: null
    });
    const events = await ledger.readCommittedEvents();
    const legacyDecision = { ...decided.event };
    delete legacyDecision.decision_binding;
    const { event_hash: _currentHash, ...legacyWithoutHash } = legacyDecision;
    legacyDecision.event_hash = sha256Canonical(legacyWithoutHash);
    await fixture.write_raw_ledger_segment(
      "events-000001.jsonl",
      `${events.slice(0, -1).map(canonicalJson).join("\n")}\n`
      + `${canonicalJson(legacyDecision)}\n`
    );
    await writeFile(
      join(fixture.storage_root, "ledger", "head.json"),
      `${canonicalJson({
        sequence: legacyDecision.sequence,
        event_id: legacyDecision.event_id,
        event_hash: legacyDecision.event_hash,
        segment: "events-000001.jsonl"
      })}\n`,
      "utf8"
    );

    assert.equal((await ledger.verifyCommittedChain()).valid, true);
    const legacyEvents = await ledger.readCommittedEvents();
    assert.equal(Object.hasOwn(legacyEvents.at(-1) as LedgerEvent, "decision_binding"), false);
    const state = await reduceKernelState(legacyEvents, async (payloadHash) => (
      await ledger.readPayload(payloadHash)
    ).value);
    assert.equal(state.genotype.proposals.get(item.proposal_id)?.status, "accepted");
  } finally {
    await fixture.cleanup();
  }
});

test("a physically erased legacy decision without a target binding fails closed", async () => {
  const fixture = new ReducerFixture();
  const item = proposal(
    "proposal-erased-legacy-unbound",
    "introduce",
    geneDraft("gene-erased-legacy-unbound")
  );
  fixture.add("mutation_proposed", { proposal: item });
  const decision = fixture.add("mutation_rejected", {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash
  });
  decision.decision_binding = {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash,
    action: item.action,
    outcome: "rejected",
    decision_event_id: decision.event_id
  };
  const erase = proposal(
    "proposal-erase-legacy-unbound",
    "erase",
    null,
    "gene-erased-legacy-unbound"
  );
  fixture.add("mutation_proposed", { proposal: erase });
  fixture.add("mutation_erased", {
    proposal_id: erase.proposal_id,
    proposal_hash: erase.proposal_hash,
    gene_id: "gene-erased-legacy-unbound",
    semantic_key: "testing.gene-erased-legacy-unbound",
    erased_payload_hashes: [decision.payload_hash],
    tombstone: {
      prior_kind: "hard_constraint",
      prior_scope: { paths: ["src/**"], modules: ["kernel"] },
      superseded_gene_ids: [],
      decision_terminals: [{
        proposal_id: item.proposal_id,
        proposal_hash: item.proposal_hash,
        action: item.action,
        outcome: "rejected",
        decision_event_id: decision.event_id,
        decision_payload_hash: decision.payload_hash
      }]
    }
  });
  fixture.removePayload(decision.payload_hash);

  await assert.rejects(
    () => fixture.reduce(),
    new RegExp(`ERASURE_DECISION_BINDING_TARGET_MISMATCH:${decision.event_id}`)
  );
});

test("erased decision terminal metadata is bounded", async () => {
  const fixture = new ReducerFixture();
  const item = proposal("proposal-terminal-bounds", "introduce", geneDraft("gene-terminal-bounds"));
  fixture.add("mutation_proposed", { proposal: item });
  const decision = bindDecisionEvent(fixture.add("mutation_rejected", {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash
  }), item, "rejected");
  const erase = proposal(
    "proposal-erase-terminal-bounds",
    "erase",
    null,
    "gene-terminal-bounds"
  );
  fixture.add("mutation_proposed", { proposal: erase });
  fixture.add("mutation_erased", {
    proposal_id: erase.proposal_id,
    proposal_hash: erase.proposal_hash,
    gene_id: "gene-terminal-bounds",
    semantic_key: "testing.gene-terminal-bounds",
    erased_payload_hashes: [decision.payload_hash],
    tombstone: {
      prior_kind: "hard_constraint",
      prior_scope: { paths: ["src/**"], modules: ["kernel"] },
      superseded_gene_ids: [],
      decision_terminals: Array.from({ length: MAX_ARRAY_ITEMS + 1 }, () => ({
        proposal_id: item.proposal_id,
        proposal_hash: item.proposal_hash,
        action: item.action,
        outcome: "rejected",
        decision_event_id: decision.event_id,
        decision_payload_hash: decision.payload_hash
      }))
    }
  });
  fixture.removePayload(decision.payload_hash);

  await assert.rejects(
    () => fixture.reduce(),
    new RegExp(`decision_terminals must contain 0-${MAX_ARRAY_ITEMS} entries`)
  );
});

test("mutation_erased always parses its own retained payload instead of tombstoning itself", async () => {
  const fixture = new ReducerFixture();
  const erasureHash = fixture.nextPayloadHash("mutation_erased");
  fixture.add("mutation_erased", {
    proposal_id: "proposal-self-erasure",
    proposal_hash: hash("proposal-self-erasure"),
    gene_id: "gene-self",
    semantic_key: "private.self",
    erased_payload_hashes: [erasureHash],
    tombstone: { prior_kind: "preference", prior_scope: { paths: [], modules: [] } }
  }, erasureHash);

  await assert.rejects(
    () => fixture.reduce(),
    /ERASURE_TOMBSTONE_INVALID:tombstone payload cannot erase itself/
  );
  assert.equal(fixture.loads.get(erasureHash), 1);
});

test("legacy_imported creates only lazy observations and candidates", async () => {
  const fixture = new ReducerFixture();
  const candidate: MutationCandidate = {
    ...geneDraft("legacy-candidate"),
    source: "legacy_import"
  };
  fixture.add("legacy_imported", {
    observations: [observation("legacy-observation", "Legacy TypeScript rule")],
    mutation_candidates: [candidate]
  });

  const state = await fixture.reduce();

  assert.equal(state.phenotype.observations.size, 1);
  assert.equal(state.phenotype.candidates.size, 1);
  assert.equal(state.genotype.genes.size, 0);
});

test("unknown and malformed payloads fail in a controlled way without returning partial state", async () => {
  const malformed = new ReducerFixture();
  malformed.add("observation_recorded", { observation: observation("valid", "first") });
  malformed.add("observation_recorded", { observation: null });
  await assert.rejects(
    () => malformed.reduce(),
    /KERNEL_REDUCTION_INVALID:observation_recorded/
  );

  const unknown = new ReducerFixture();
  unknown.add("project_initialized", {});
  unknown.add("future_unknown_event", {});
  await assert.rejects(
    () => unknown.reduce(),
    /KERNEL_REDUCTION_UNKNOWN_EVENT:future_unknown_event/
  );
});

test("all no-op audit events are parsed without mutating genotype or phenotype", async () => {
  const fixture = new ReducerFixture();
  fixture.add("project_initialized", { marker: "v1" });
  fixture.add("sensitive_payload_rejected", { classifications: ["credential_assignment"] });
  fixture.add("ledger_recovered", {
    quarantined_count: 1,
    quarantined_files: ["q-file.bin"],
    quarantined_files_truncated: false,
    removed_orphan_payload_count: 0,
    completed_erasure_count: 0
  });

  const state = await fixture.reduce();

  assert.equal(state.project_id, PROJECT_ID);
  assert.equal(state.genotype.genes.size, 0);
  assert.equal(state.phenotype.observations.size, 0);
});

test("repeating the same event sequence produces an identical normalized state", async () => {
  const fixture = new ReducerFixture();
  fixture.add("observation_recorded", { observation: observation("obs-stable", "Stable") });
  const item = proposal("proposal-stable", "introduce", geneDraft("gene-stable"));
  fixture.add("mutation_proposed", { proposal: item });
  fixture.add("mutation_accepted", {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash,
    gene: projectGene("gene-stable")
  });

  assert.deepEqual(normalizeState(await fixture.reduce()), normalizeState(await fixture.reduce()));
});

test("an accepted payload cannot pre-embed its own payload hash", async () => {
  const fixture = new ReducerFixture();
  const item = proposal("proposal-self-hash", "introduce", geneDraft("gene-self-hash"));
  fixture.add("mutation_proposed", { proposal: item });
  const acceptanceHash = fixture.nextPayloadHash("mutation_accepted");
  const gene = projectGene("gene-self-hash");
  gene.lineage.payload_hashes.push(acceptanceHash);
  fixture.add("mutation_accepted", {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash,
    gene
  }, acceptanceHash);

  await assert.rejects(
    () => fixture.reduce(),
    /ACCEPTED_PAYLOAD_SELF_REFERENCE/
  );
});

test("index reads return missing, stale, or invalid and perform zero writes", async () => {
  const fixture = await initializedKernelFixture();
  const paths: KernelIndexPaths = { project_storage_root: fixture.storage_root };
  const expressionPath = join(fixture.storage_root, "indexes", "expression-v1.json");
  try {
    assert.deepEqual(await readExpressionIndex(paths, "head-new"), {
      status: "missing",
      index: null
    });
    assert.deepEqual(await readPhenotypeIndex(paths, "head-new"), {
      status: "missing",
      index: null
    });
    await assert.rejects(() => access(fixture.storage_root), { code: "ENOENT" });

    await mkdir(join(fixture.storage_root, "indexes"), { recursive: true });
    await writeFile(expressionPath, `${canonicalJson({
      schema_version: "kernel.v1",
      project_id: PROJECT_ID,
      source_head_hash: "head-old",
      genes: []
    })}\n`, "utf8");
    const beforeStale = await fixture.storage_digest();
    assert.deepEqual(await readExpressionIndex(paths, "head-new"), {
      status: "stale",
      index: null
    });
    assert.equal(await fixture.storage_digest(), beforeStale);

    await writeFile(expressionPath, "{broken\n", "utf8");
    const beforeInvalid = await fixture.storage_digest();
    assert.deepEqual(await readExpressionIndex(paths, "head-new"), {
      status: "invalid",
      index: null
    });
    assert.equal(await fixture.storage_digest(), beforeInvalid);
  } finally {
    await fixture.cleanup();
  }
});

test("index readers and writers reject a Windows junction parent without touching its target", {
  skip: process.platform !== "win32"
}, async () => {
  const fixture = await initializedKernelFixture();
  const outside = join(fixture.workspace_root, "outside-indexes");
  const indexParent = join(fixture.storage_root, "indexes");
  const outsideExpression = join(outside, "expression-v1.json");
  const outsidePhenotype = join(outside, "phenotype-v1.json");
  try {
    await mkdir(fixture.storage_root, { recursive: true });
    await mkdir(outside);
    await writeFile(outsideExpression, "outside-expression\n", "utf8");
    await writeFile(outsidePhenotype, "outside-phenotype\n", "utf8");
    await symlink(outside, indexParent, "junction");
    const before = await Promise.all([readFile(outsideExpression), readFile(outsidePhenotype)]);

    assert.equal((await readExpressionIndex(fixture.paths(), hash("junction-head"))).status, "invalid");
    assert.equal((await readPhenotypeIndex(fixture.paths(), hash("junction-head"))).status, "invalid");
    const afterRead = await Promise.all([readFile(outsideExpression), readFile(outsidePhenotype)]);
    assert.deepEqual(afterRead, before);

    const reducer = new ReducerFixture();
    const initialized = reducer.add("project_initialized", {});
    const state = await reducer.reduce();
    const writeError = await writeIndexesAtomically(
      fixture.paths(),
      state,
      ledgerHead(initialized)
    ).then(() => null, (error: unknown) => error);
    const afterWrite = await Promise.all([readFile(outsideExpression), readFile(outsidePhenotype)]);

    assert.deepEqual(afterWrite, before);
    assert.ok(writeError instanceof Error);
  } finally {
    await fixture.cleanup();
  }
});

test("indexes contain matching metadata and hashes but never gene statements", async () => {
  const fixture = new ReducerFixture();
  fixture.add("observation_recorded", { observation: observation("obs-index", "Index evidence") });
  const item = proposal("proposal-index", "introduce", geneDraft("gene-index"));
  const proposed = fixture.add("mutation_proposed", { proposal: item });
  const acceptance = fixture.add("mutation_accepted", {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash,
    gene: projectGene("gene-index")
  });
  const state = await fixture.reduce();
  const head = ledgerHead(fixture.events.at(-1) as LedgerEvent);

  const expression = buildExpressionIndex(state, head);
  const phenotype = buildPhenotypeIndex(state, head);
  const record = expression.genes[0];
  const acceptedGene = state.genotype.genes.get("gene-index") as ProjectGene;

  assert.equal(record.payload_hash, acceptance.payload_hash);
  assert.deepEqual(acceptedGene.lineage.payload_hashes, [
    proposed.payload_hash,
    acceptance.payload_hash
  ]);
  assert.equal(record.constraint_hash, sha256Canonical({
    kind: acceptedGene.kind,
    statement: acceptedGene.statement,
    scope: acceptedGene.scope,
    expression_predicates: acceptedGene.expression_predicates,
    regulates: acceptedGene.regulates
  }));
  assert.equal(Object.hasOwn(record, "statement"), false);
  assert.equal(canonicalJson(expression).includes(acceptedGene.statement), false);
  assert.deepEqual(phenotype.observations, [{
    observation_id: "obs-index",
    fact_type: "project_fact",
    paths: ["src/index.ts"],
    git_anchor: null
  }]);
});

test("post-commit index failure reports degradation while preserving the committed head", async () => {
  const fixture = await initializedKernelFixture({ index_rename_fail_once: 1 });
  try {
    const first = await fixture.ledger().append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });

    assert.equal(first.post_commit_degraded, true);
    assert.deepEqual(await fixture.ledger().readHead(), first.head);
    assert.deepEqual(await fixture.ledger().readCommittedEvents(), [first.event]);

    const second = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { observation: observation("obs-rebuild", "Rebuild indexes") },
      expected_head: first.head.event_hash,
      git_anchor: null
    });
    assert.equal(second.post_commit_degraded, false);
    assert.equal((await readExpressionIndex({ project_storage_root: fixture.storage_root }, second.head.event_hash)).status, "ok");
  } finally {
    await fixture.cleanup();
  }
});

test("a second index rename failure exposes one current and one stale index until an explicit write", async () => {
  const fixture = await initializedKernelFixture();
  try {
    const first = await fixture.ledger().append({
      event_type: "project_initialized",
      payload: {},
      expected_head: null,
      git_anchor: null
    });
    fixture.fail_index_rename_once(2);

    const degraded = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { observation: observation("obs-partial-publish", "Partial index publish") },
      expected_head: first.head.event_hash,
      git_anchor: null
    });

    assert.equal(degraded.post_commit_degraded, true);
    assert.deepEqual(await fixture.ledger().readHead(), degraded.head);
    assert.equal((await fixture.ledger().readCommittedEvents()).length, 2);
    assert.equal((await readExpressionIndex(fixture.paths(), degraded.head.event_hash)).status, "ok");
    assert.equal((await readPhenotypeIndex(fixture.paths(), degraded.head.event_hash)).status, "stale");

    const rebuilt = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { observation: observation("obs-rebuild-both", "Rebuild both indexes") },
      expected_head: degraded.head.event_hash,
      git_anchor: null
    });

    assert.equal(rebuilt.post_commit_degraded, false);
    const expression = await readExpressionIndex(fixture.paths(), rebuilt.head.event_hash);
    const phenotype = await readPhenotypeIndex(fixture.paths(), rebuilt.head.event_hash);
    assert.equal(expression.status, "ok");
    assert.equal(phenotype.status, "ok");
    assert.equal(expression.index?.source_head_hash, rebuilt.head.event_hash);
    assert.equal(phenotype.index?.source_head_hash, rebuilt.head.event_hash);
    assert.equal((await fixture.ledger().readCommittedEvents()).length, 3);
  } finally {
    await fixture.cleanup();
  }
});

test("a recovery-only commit maintains indexes without replaying caller data", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_payload_sync" });
  try {
    await assert.rejects(() => fixture.ledger().append({
      event_type: "project_initialized",
      payload: { orphan: true },
      expected_head: null,
      git_anchor: null
    }), /INJECTED_FAILURE:after_payload_sync/);
    fixture.clear_failpoint();

    let callerEvaluations = 0;
    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: () => {
        callerEvaluations += 1;
        throw new Error("caller payload failed");
      },
      expected_head: null,
      git_anchor: null
    }), /LEDGER_RETRY_REQUIRED/);

    const head = await fixture.ledger().readHead() as LedgerHead;
    assert.equal(callerEvaluations, 1);
    assert.deepEqual(
      (await fixture.ledger().readCommittedEvents()).map((event) => event.event_type),
      ["ledger_recovered"]
    );
    assert.equal((await readExpressionIndex({ project_storage_root: fixture.storage_root }, head.event_hash)).status, "ok");
  } finally {
    await fixture.cleanup();
  }
});

test("after_head_commit cannot replay caller data and a later explicit write rebuilds indexes", async () => {
  const fixture = await initializedKernelFixture({ fail_once: "after_head_commit" });
  try {
    const committedError = await fixture.ledger().append({
      event_type: "project_initialized",
      payload: { marker: "once" },
      expected_head: null,
      git_anchor: null
    }).then(() => undefined, (error: unknown) => error);
    const committedHead = errorHead(committedError) as LedgerHead;
    assert.equal(errorCommitted(committedError), true);
    assert.equal((await readExpressionIndex({ project_storage_root: fixture.storage_root }, committedHead.event_hash)).status, "missing");

    let staleRetryEvaluations = 0;
    await assert.rejects(() => fixture.ledger().append({
      event_type: "observation_recorded",
      payload: () => {
        staleRetryEvaluations += 1;
        return { observation: observation("unsafe", "Must not run") };
      },
      expected_head: null,
      git_anchor: null
    }), /STALE_LEDGER_HEAD/);
    assert.equal(staleRetryEvaluations, 0);

    fixture.clear_failpoint();
    const rebuilt = await fixture.ledger().append({
      event_type: "observation_recorded",
      payload: { observation: observation("fresh", "Fresh explicit write") },
      expected_head: committedHead.event_hash,
      git_anchor: null
    });
    assert.equal((await readExpressionIndex({ project_storage_root: fixture.storage_root }, rebuilt.head.event_hash)).status, "ok");
  } finally {
    await fixture.cleanup();
  }
});

class ReducerFixture {
  readonly events: LedgerEvent[] = [];
  readonly loads = new Map<string, number>();
  private readonly payloads = new Map<string, unknown>();

  add(eventType: string, payload: unknown, fixedPayloadHash?: string): LedgerEvent {
    const sequence = this.events.length + 1;
    const payloadHash = fixedPayloadHash ?? this.nextPayloadHash(eventType);
    const previous = this.events.at(-1) ?? null;
    const event: LedgerEvent = {
      event_id: eventId(sequence),
      sequence,
      event_type: eventType,
      project_id: PROJECT_ID,
      previous_event_hash: previous?.event_hash ?? null,
      payload_hash: payloadHash,
      git_anchor: null,
      recorded_at: `2026-07-16T00:00:${String(sequence).padStart(2, "0")}.000Z`,
      schema_version: "kernel.v1",
      event_hash: hash(`event:${sequence}:${eventType}`)
    };
    this.events.push(event);
    this.payloads.set(payloadHash, payload);
    return event;
  }

  nextPayloadHash(eventType: string): string {
    return hash(`payload:${this.events.length + 1}:${eventType}`);
  }

  removePayload(payloadHash: string): void {
    this.payloads.delete(payloadHash);
  }

  reduce(): Promise<KernelState> {
    return reduceKernelState(this.events, async (payloadHash) => {
      this.loads.set(payloadHash, (this.loads.get(payloadHash) ?? 0) + 1);
      if (!this.payloads.has(payloadHash)) throw new Error(`PAYLOAD_NOT_FOUND:${payloadHash}`);
      return this.payloads.get(payloadHash);
    });
  }
}

function observation(id: string, summary: string): Observation {
  return {
    observation_id: id,
    fact_type: "project_fact",
    summary,
    paths: ["src/index.ts"],
    evidence_refs: [],
    git_anchor: null,
    created_event_id: "source-event"
  };
}

function geneDraft(id: string): GeneDraft {
  return {
    gene_id: id,
    semantic_key: `testing.${id}`,
    kind: "hard_constraint",
    statement: `Preserve ${id}`,
    scope: { paths: ["src/**"], modules: ["kernel"] },
    expression_predicates: { task_kinds: ["implementation"], operations: ["edit"] },
    regulates: ["testing", "api"],
    relationships: [],
    evidence_refs: ["obs-1"],
    git_anchor: null
  };
}

function projectGene(id: string): ProjectGene {
  const { relationships, ...draft } = geneDraft(id);
  return {
    ...draft,
    authority: {
      type: "explicit_user",
      actor_ref: "project-owner",
      confirmation_ref: "confirmation-1"
    },
    status: "active",
    lineage: { parent_gene_ids: [], relationships, payload_hashes: [] },
    created_event_id: "decision-event"
  };
}

function proposal(
  id: string,
  action: ProposalAction,
  candidateGene: GeneDraft | null,
  targetGeneId: string | null = null
): MutationProposal {
  return {
    proposal_id: id,
    proposal_hash: hash(`proposal:${id}`),
    project_id: PROJECT_ID,
    expected_head: hash(`expected:${id}`),
    action,
    semantic_key: candidateGene?.semantic_key ?? `testing.${targetGeneId ?? id}`,
    candidate_gene: candidateGene,
    target_gene_id: targetGeneId,
    relationships: candidateGene?.relationships ?? [],
    evidence_refs: candidateGene?.evidence_refs ?? [],
    git_anchor: null,
    created_event_id: "proposal-event"
  };
}

function bindDecisionEvent(
  event: LedgerEvent,
  item: MutationProposal,
  outcome: DecisionLifecycleBinding["outcome"]
): LedgerEvent {
  const geneId = item.action === "introduce" || item.action === "supersede"
    ? item.candidate_gene?.gene_id ?? null
    : item.target_gene_id;
  assert.ok(geneId);
  event.decision_binding = {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash,
    action: item.action,
    outcome,
    decision_event_id: event.event_id,
    gene_id: geneId,
    semantic_key: item.semantic_key
  };
  return event;
}

function addEraseProposal(fixture: ReducerFixture, geneId: string): MutationProposal {
  addAcceptedGene(fixture, geneId);
  const erase = proposal(`proposal-erase-${geneId}`, "erase", null, geneId);
  fixture.add("mutation_proposed", { proposal: erase });
  return erase;
}

function addAcceptedGene(fixture: ReducerFixture, geneId: string): MutationProposal {
  const introduce = proposal(`proposal-introduce-${geneId}`, "introduce", geneDraft(geneId));
  fixture.add("mutation_proposed", { proposal: introduce });
  fixture.add("mutation_accepted", {
    proposal_id: introduce.proposal_id,
    proposal_hash: introduce.proposal_hash,
    gene: projectGene(geneId)
  });
  return introduce;
}

function erasurePayload(
  item: MutationProposal,
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    proposal_id: item.proposal_id,
    proposal_hash: item.proposal_hash,
    gene_id: item.target_gene_id,
    semantic_key: item.semantic_key,
    erased_payload_hashes: [hash(`erasure-target:${item.proposal_id}`)],
    tombstone: {
      prior_kind: "hard_constraint",
      prior_scope: { paths: ["src/**"], modules: ["kernel"] },
      superseded_gene_ids: []
    },
    ...overrides
  };
}

function ledgerHead(event: LedgerEvent): LedgerHead {
  return {
    sequence: event.sequence,
    event_id: event.event_id,
    event_hash: event.event_hash,
    segment: "events-000001.jsonl"
  };
}

function normalizeState(state: KernelState): unknown {
  return {
    project_id: state.project_id,
    genes: [...state.genotype.genes.entries()],
    proposals: [...state.genotype.proposals.entries()],
    decided: [...state.genotype.decided_proposal_ids],
    observations: [...state.phenotype.observations.entries()],
    candidates: [...state.phenotype.candidates.entries()],
    erased: [...state.erased_payload_hashes]
  };
}

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function eventId(sequence: number): string {
  return `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCommitted(error: unknown): unknown {
  return error instanceof Error && "committed" in error ? error.committed : undefined;
}

function errorHead(error: unknown): unknown {
  return error instanceof Error && "current_head" in error ? error.current_head : undefined;
}
