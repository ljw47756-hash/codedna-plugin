import { MutationService } from "../kernel/mutationService.js";
import type { DecideMutationResult } from "../kernel/types.js";
import {
  authority,
  hashString,
  initializedLedger,
  nonemptyString,
  strictRecord,
  uuidString,
  type KernelToolDependencies
} from "./kernelToolCommon.js";

export async function decideMutation(
  value: unknown,
  deps: KernelToolDependencies
): Promise<DecideMutationResult> {
  const input = strictRecord(value, [
    "project_root", "proposal_id", "proposal_hash", "expected_head", "decision", "authority"
  ], [
    "project_root", "proposal_id", "proposal_hash", "expected_head", "decision", "authority"
  ], "DECIDE_INPUT_INVALID");
  const decision = nonemptyString(input.decision, "DECISION_INVALID");
  if (!["accept", "reject", "supersede", "revoke", "erase"].includes(decision)) {
    throw new Error("DECISION_INVALID");
  }
  const projectRoot = nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4_096);
  const exactDecision = {
    proposal_id: uuidString(input.proposal_id, "PROPOSAL_ID_INVALID"),
    proposal_hash: hashString(input.proposal_hash, "PROPOSAL_HASH_INVALID"),
    expected_head: hashString(input.expected_head, "EXPECTED_HEAD_INVALID"),
    decision: decision as "accept" | "reject" | "supersede" | "revoke" | "erase",
    authority: authority(input.authority)
  };
  const initialized = await initializedLedger(
    projectRoot,
    deps
  );
  return new MutationService({
    ledger: initialized.ledger,
    project_id: initialized.project_id
  }).decide(exactDecision);
}
