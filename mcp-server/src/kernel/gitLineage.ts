import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const GIT_OBJECT_PATTERN = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const MAX_REF_BYTES = 256;

export interface GitCommandRunner {
  (cwd: string, args: readonly string[]): Promise<{ stdout: string; stderr: string }>;
}

export class GitLineage {
  constructor(private readonly run_git: GitCommandRunner = runGit) {}

  async resolveHead(projectRoot: string): Promise<string | null> {
    const root = requiredProjectRoot(projectRoot);
    try {
      const result = await this.run_git(root, ["rev-parse", "--verify", "HEAD"]);
      const head = result.stdout.trim().toLowerCase();
      if (!GIT_OBJECT_PATTERN.test(head)) throw new Error("GIT_HEAD_INVALID");
      return head;
    } catch (error) {
      if (isNoRepository(error)) return null;
      throw new Error("GIT_HEAD_UNAVAILABLE", { cause: error });
    }
  }

  async isAncestor(projectRoot: string, anchor: string, head: string): Promise<boolean> {
    const root = requiredProjectRoot(projectRoot);
    const safeAnchor = requiredRef(anchor, "GIT_ANCHOR_INVALID");
    const safeHead = requiredRef(head, "GIT_HEAD_INVALID");
    try {
      await this.run_git(root, ["merge-base", "--is-ancestor", safeAnchor, safeHead]);
      return true;
    } catch (error) {
      if (exitCode(error) === 1) return false;
      throw new Error("GIT_ANCESTRY_UNAVAILABLE", { cause: error });
    }
  }
}

async function runGit(cwd: string, args: readonly string[]): Promise<{
  stdout: string;
  stderr: string;
}> {
  const result = await execFileAsync("git", [...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, LANG: "C", LC_ALL: "C" },
    maxBuffer: 64 * 1024,
    timeout: 2_000,
    windowsHide: true
  });
  return { stdout: result.stdout, stderr: result.stderr };
}

function requiredProjectRoot(value: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error("PROJECT_ROOT_INVALID");
  return value;
}

function requiredRef(value: string, code: string): string {
  if (
    typeof value !== "string"
    || value.length === 0
    || Buffer.byteLength(value, "utf8") > MAX_REF_BYTES
    || /[\0\r\n]/.test(value)
  ) {
    throw new Error(code);
  }
  return value;
}

function isNoRepository(error: unknown): boolean {
  if (exitCode(error) !== 128) return false;
  const stderr = errorText(error, "stderr").toLowerCase();
  return stderr.includes("not a git repository")
    || stderr.includes("unknown revision")
    || stderr.includes("needed a single revision")
    || stderr.includes("ambiguous argument 'head'");
}

function exitCode(error: unknown): number | null {
  if (!error || typeof error !== "object" || !("code" in error)) return null;
  return typeof error.code === "number" ? error.code : null;
}

function errorText(error: unknown, field: "stderr" | "stdout"): string {
  if (!error || typeof error !== "object" || !(field in error)) return "";
  const value = (error as Record<string, unknown>)[field];
  return typeof value === "string" ? value : "";
}
