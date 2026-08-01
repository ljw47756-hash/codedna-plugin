import { ExpressionEngine } from "../kernel/expression.js";
import type { ExpressGenesResult } from "../kernel/types.js";
import {
  nonemptyString,
  nullableString,
  requiredDataRoot,
  strictRecord,
  taskContext,
  type KernelToolDependencies
} from "./kernelToolCommon.js";

export async function expressGenes(
  value: unknown,
  deps: KernelToolDependencies
): Promise<ExpressGenesResult> {
  const input = strictRecord(
    value,
    ["project_root", "git_head", "task_context"],
    ["project_root", "git_head", "task_context"],
    "EXPRESS_INPUT_INVALID"
  );
  return new ExpressionEngine({ data_root: requiredDataRoot(deps) }).express({
    project_root: nonemptyString(input.project_root, "PROJECT_ROOT_INVALID", 4_096),
    git_head: nullableString(input.git_head, "GIT_HEAD_INVALID", 256),
    task_context: taskContext(input.task_context)
  });
}
