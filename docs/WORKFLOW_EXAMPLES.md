# CodeDNA Project Genetics Examples

## Ordinary Native Work

```text
Fix the typo in README.md and verify the diff.
```

Ordinary Codex work makes zero CodeDNA calls. CodeDNA does not plan, review, route tools, or select other plugins for this task.

## Initialize Project Genetics

```text
Initialize CodeDNA project genetics here and enable continuous inheritance.
```

Codex calls `codedna_observe_project` with mode `initialize`. Initialization creates a stable project identity and records bounded phenotype evidence. Discovered candidates remain inert.

## Express Before Covered Work

```text
Express the relevant CodeDNA genes before changing the authentication API, then implement normally.
```

Codex calls `codedna_express_genes` once with a structured task context. The call is read-only. After it returns, Codex chooses its own implementation and verification tools.

No observation or mutation call runs automatically after completion.

## Observe A Milestone

```text
Observe the current release milestone in CodeDNA without activating inferred rules.
```

Codex calls `codedna_observe_project` with mode `milestone`. The result may contain observations and mutation candidates; neither changes the genotype.

## Remember A Confirmed Rule

```text
Remember this as a project gene: authentication endpoints must preserve the existing error envelope.
```

For an explicit current-turn instruction like this, Codex may:

1. Call `codedna_propose_mutation` with action `introduce` and the current ledger head.
2. Show or retain the exact proposal ID and hash.
3. Call `codedna_decide_mutation` with decision `accept` and the same current-turn authority.

Without explicit authority, stop after the inert proposal.

## Supersede A Gene

```text
Supersede gene <gene-id> with this confirmed replacement rule: use versioned authentication error envelopes.
```

Use `codedna_propose_mutation` action `supersede`, then `codedna_decide_mutation` decision `supersede` only for the exact proposal.

## Revoke A Gene

```text
Revoke gene <gene-id>; this project rule no longer applies.
```

Use an exact revoke proposal and matching revoke decision. Revocation changes status while retaining causal history.

## Erase A Gene

```text
Erase gene <gene-id> and its erasable private payload lineage.
```

Use an exact erase proposal and matching erase decision. Erasure removes the authorized private payload closure and leaves an opaque causal tombstone so the ledger remains verifiable.

## Recover Storage

```text
Recover this project's CodeDNA ledger only. Do not scan or observe the project.
```

Use `codedna_observe_project` mode `recover`. Recovery performs locked repair only and returns zero new observations and candidates.

## Disable Continuous Inheritance

```text
Disable CodeDNA continuous inheritance for this project but keep its existing genetics.
```

Remove only the managed CodeDNA block from root `AGENTS.md` and set `.codedna/project.json` `continuous_inheritance` to `false`. Do not call a genetic tool and do not delete stable storage.
