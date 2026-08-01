import { observeProject as observeProjectKernel } from "../kernel/observer.js";
import type { ObserveProjectResult } from "../kernel/types.js";
import {
  evidenceRefs,
  initializedLedger,
  nonemptyString,
  nullableString,
  strictRecord,
  stringArray,
  type KernelToolDependencies
} from "./kernelToolCommon.js";

export async function observeProject(
  value: unknown,
  deps: KernelToolDependencies
): Promise<ObserveProjectResult> {
  const input = strictRecord(value, [
    "project_root",
    "mode",
    "continuous_inheritance",
    "max_files",
    "max_depth",
    "host_evidence",
    "legacy_roots",
    "git_anchor"
  ], ["project_root", "mode"], "OBSERVE_INPUT_INVALID");
  const projectRoot = nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4_096);
  const mode = nonemptyString(input.mode, "OBSERVE_MODE_INVALID");
  if (!["initialize", "milestone", "post_task", "recover"].includes(mode)) {
    throw new Error("OBSERVE_MODE_INVALID");
  }
  if (mode === "recover") {
    const extra = Object.keys(input).filter((key) => !["project_root", "mode"].includes(key));
    if (extra.length > 0) throw new Error("RECOVER_INPUT_FIELDS_INVALID");
    const { project_id, ledger } = await initializedLedger(projectRoot, deps);
    const recovery = await ledger.recover();
    const head = await ledger.readHead();
    return {
      status: "recovered",
      project_id,
      ledger_head: head?.event_hash ?? "",
      observations: [],
      mutation_candidates: [],
      scan: { scanned_files: 0, skipped_files: 0, truncated: false, elapsed_ms: 0 },
      recovery: {
        recovered: recovery.recovered,
        quarantined_count: recovery.quarantined_paths.length,
        completed_erasure_count: recovery.completed_erasure_hashes.length
      }
    };
  }
  if (
    input.continuous_inheritance !== undefined
    && typeof input.continuous_inheritance !== "boolean"
  ) {
    throw new Error("CONTINUOUS_INHERITANCE_INVALID");
  }
  return observeProjectKernel({
    project_root: projectRoot,
    mode: mode as "initialize" | "milestone" | "post_task",
    continuous_inheritance: input.continuous_inheritance as boolean | undefined,
    max_files: optionalInteger(input.max_files, "MAX_FILES_INVALID"),
    max_depth: optionalInteger(input.max_depth, "MAX_DEPTH_INVALID"),
    host_evidence: input.host_evidence === undefined ? [] : evidenceRefs(input.host_evidence),
    legacy_roots: input.legacy_roots === undefined
      ? []
      : stringArray(input.legacy_roots, "LEGACY_ROOTS_INVALID"),
    git_anchor: input.git_anchor === undefined
      ? null
      : nullableString(input.git_anchor, "GIT_ANCHOR_INVALID", 256)
  }, {
    data_root: deps.data_root,
    identity: deps.identity,
    now: deps.now
  });
}

function optionalInteger(value: unknown, code: string): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value)) throw new Error(code);
  return Number(value);
}
