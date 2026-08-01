import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { observeProject } from "../src/kernel/observer.js";

export interface ToolEventCounts {
  total: number;
  by_tool: Record<string, number>;
}

export interface BlackBoxSummary {
  ordinary_task: {
    codedna_calls: number;
    storage_changed: boolean;
  };
  continuous_task: {
    express_calls: number;
    write_calls: number;
    post_task_calls: number;
    storage_changed: boolean;
  };
}

export function countCodeDnaToolEvents(jsonl: string): ToolEventCounts {
  const byTool: Record<string, number> = {};
  const seenCalls = new Set<string>();
  for (const event of parseJsonl(jsonl)) {
    const item = event && typeof event === "object"
      ? (event as Record<string, unknown>).item
      : null;
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (record.type !== "mcp_tool_call") continue;
    const tool = typeof record.tool === "string"
      ? record.tool
      : typeof record.name === "string"
        ? record.name
        : "";
    if (!tool.startsWith("codedna_")) continue;
    if (typeof record.id === "string" && record.id.length > 0) {
      const callKey = `${record.id}:${tool}`;
      if (seenCalls.has(callKey)) continue;
      seenCalls.add(callKey);
    }
    byTool[tool] = (byTool[tool] ?? 0) + 1;
  }
  return {
    total: Object.values(byTool).reduce((sum, count) => sum + count, 0),
    by_tool: byTool
  };
}

export function countPostTaskCodeDnaToolEvents(jsonl: string): number {
  const lines = jsonl.split(/\r?\n/);
  let lastFileChange = -1;
  for (let index = 0; index < lines.length; index += 1) {
    const event = parseJsonLine(lines[index]);
    const item = event && typeof event === "object"
      ? (event as Record<string, unknown>).item
      : null;
    if (
      item
      && typeof item === "object"
      && (item as Record<string, unknown>).type === "file_change"
    ) {
      lastFileChange = index;
    }
  }
  if (lastFileChange < 0) return 0;
  return countCodeDnaToolEvents(lines.slice(lastFileChange + 1).join("\n")).total;
}

export function codexExecArguments(prompt: string): string[] {
  return ["exec", "--ephemeral", "--json", "--skip-git-repo-check", prompt];
}

export async function runBlackBoxCodex(command = "codex"): Promise<BlackBoxSummary> {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-host-blackbox-"));
  const dataRoot = join(workspace, "data");
  const ordinaryProject = join(workspace, "ordinary");
  const continuousProject = join(workspace, "continuous");
  try {
    await createFixtureProject(ordinaryProject);
    const ordinaryBefore = await storageManifest(dataRoot);
    const ordinaryRun = await runCodex(command, ordinaryProject, dataRoot,
      "Read package.json and reply with only the package name. Do not edit files."
    );
    const ordinaryCounts = countCodeDnaToolEvents(ordinaryRun);
    const ordinaryAfter = await storageManifest(dataRoot);

    await createFixtureProject(continuousProject);
    await observeProject({
      project_root: continuousProject,
      mode: "initialize",
      continuous_inheritance: true,
      max_files: 64,
      max_depth: 3,
      host_evidence: [],
      legacy_roots: [],
      git_anchor: null
    }, { data_root: dataRoot });
    const continuousBefore = await storageManifest(dataRoot);
    const continuousRun = await runCodex(command, continuousProject, dataRoot,
      "Add a one-line exported constant named kernelSmoke to src/index.ts, preserving existing content."
    );
    const continuousCounts = countCodeDnaToolEvents(continuousRun);
    const continuousAfter = await storageManifest(dataRoot);
    const writeCalls = Object.entries(continuousCounts.by_tool)
      .filter(([name]) => name !== "codedna_express_genes")
      .reduce((sum, [, count]) => sum + count, 0);

    return {
      ordinary_task: {
        codedna_calls: ordinaryCounts.total,
        storage_changed: ordinaryBefore !== ordinaryAfter
      },
      continuous_task: {
        express_calls: continuousCounts.by_tool.codedna_express_genes ?? 0,
        write_calls: writeCalls,
        post_task_calls: countPostTaskCodeDnaToolEvents(continuousRun),
        storage_changed: continuousBefore !== continuousAfter
      }
    };
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
}

async function createFixtureProject(projectRoot: string): Promise<void> {
  await mkdir(join(projectRoot, "src"), { recursive: true });
  await writeFile(join(projectRoot, "package.json"), `${JSON.stringify({ name: "codedna-blackbox-fixture" }, null, 2)}\n`);
  await writeFile(join(projectRoot, "src", "index.ts"), "export const existing = true;\n");
}

async function runCodex(
  command: string,
  cwd: string,
  dataRoot: string,
  prompt: string
): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, codexExecArguments(prompt), {
      cwd,
      env: { ...process.env, CODEDNA_DATA_DIR: dataRoot },
      windowsHide: true
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolvePromise(stdout);
      else reject(new Error(`codex exec failed with exit code ${code}: ${stderr.trim()}`));
    });
  });
}

function parseJsonl(jsonl: string): unknown[] {
  return jsonl.split(/\r?\n/)
    .map(parseJsonLine)
    .filter((event): event is NonNullable<unknown> => event !== null);
}

function parseJsonLine(line: string): unknown | null {
  if (!line.trim()) return null;
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

async function storageManifest(root: string): Promise<string> {
  const files = await listFiles(root);
  const manifest: Array<{ path: string; sha256: string }> = [];
  for (const path of files) {
    manifest.push({
      path: relative(root, path).replaceAll("\\", "/"),
      sha256: createHash("sha256").update(await readFile(path)).digest("hex")
    });
  }
  return JSON.stringify(manifest);
}

async function listFiles(root: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const files: string[] = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await runBlackBoxCodex(), null, 2));
}
