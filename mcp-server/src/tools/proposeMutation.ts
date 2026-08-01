import { MutationService } from "../kernel/mutationService.js";
import type { ProposeMutationResult } from "../kernel/types.js";
import {
  authority,
  geneDraft,
  hashString,
  initializedLedger,
  nonemptyString,
  nullableString,
  relationships,
  strictRecord,
  stringArray,
  uuidString,
  type KernelToolDependencies
} from "./kernelToolCommon.js";

export async function proposeMutation(
  value: unknown,
  deps: KernelToolDependencies
): Promise<ProposeMutationResult> {
  const input = strictRecord(value, [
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
  ], [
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
  ], "PROPOSE_INPUT_INVALID");
  const projectRoot = nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4_096);
  const action = nonemptyString(input.action, "PROPOSAL_ACTION_INVALID");
  if (!["introduce", "supersede", "revoke", "erase"].includes(action)) {
    throw new Error("PROPOSAL_ACTION_INVALID");
  }
  const proposal = {
    expected_head: hashString(input.expected_head, "EXPECTED_HEAD_INVALID"),
    action: action as "introduce" | "supersede" | "revoke" | "erase",
    semantic_key: nonemptyString(input.semantic_key, "SEMANTIC_KEY_INVALID", 128),
    candidate_gene: input.candidate_gene === null ? null : geneDraft(input.candidate_gene),
    target_gene_id: input.target_gene_id === null
      ? null
      : uuidString(input.target_gene_id, "TARGET_GENE_ID_INVALID"),
    relationships: relationships(input.relationships),
    evidence_refs: stringArray(input.evidence_refs, "EVIDENCE_REFS_INVALID"),
    git_anchor: nullableString(input.git_anchor, "GIT_ANCHOR_INVALID", 256),
    authority: authority(input.authority)
  };
  const initialized = await initializedLedger(projectRoot, deps);
  return new MutationService({
    ledger: initialized.ledger,
    project_id: initialized.project_id
  }).propose(proposal);
}
