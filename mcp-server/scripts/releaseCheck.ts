import { createHash } from "node:crypto";
import { watch } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { verifyPluginMirror } from "../../scripts/verify-plugin-mirror.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(here, "..");
const pluginRoot = resolve(serverRoot, "..");
const mirrorRoot = join(pluginRoot, "plugins", "codedna-plugin");
const EXPECTED_BASE_VERSION = "0.2.0";
const EXPECTED_SKILLS = ["codedna-project-genetics"];
const EXPECTED_TOOLS = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
];
export const LEGACY_PUBLIC_TOOL_NAMES = [
  "codedna_normalize_research_intent",
  "codedna_parse_requirement",
  "codedna_reverse_analyze",
  "codedna_pair_strands",
  "codedna_scan_project",
  "codedna_generate_task_pack",
  "codedna_review_output",
  "codedna_update_memory",
  "codedna_load_memory",
  "codedna_run_full_workflow",
  "codedna_route_capabilities",
  "codedna_build_project_genome",
  "codedna_review_diff",
  "codedna_generate_guardrails",
  "codedna_validate_changes",
  "codedna_generate_repair_task",
  "codedna_propose_memory_update",
  "codedna_confirm_memory_update",
  "codedna_generate_test_plan",
  "codedna_score_outcome"
] as const;
const LEGACY_PUBLIC_TERMS = [
  ...LEGACY_PUBLIC_TOOL_NAMES,
  "full_genome",
  "genome_assist",
  "codedna-orchestrator",
  "requirement-capture",
  "reverse-analysis",
  "pairing-review",
  "codex-task-pack",
  "code-review",
  "test-planner",
  "bug-repair",
  "memory-evolution"
];
const ACTIVE_PUBLIC_TEXT = [
  ".codex-plugin/plugin.json",
  ".mcp.json",
  "README.md",
  "RELEASE_CHECKLIST.md",
  "docs/INSTALL_WINDOWS.md",
  "docs/TROUBLESHOOTING.md",
  "docs/WORKFLOW_EXAMPLES.md",
  "mcp-server/package.json",
  "skills/codedna-project-genetics/SKILL.md"
];

export interface ReleaseCheckSummary {
  ok: true;
  base_version: string;
  skills: string[];
  tools: string[];
  mirror_verified: true;
  startup_writes: number;
}

export async function runReleaseCheck(): Promise<{
  fullVersion: string;
  summary: ReleaseCheckSummary;
}> {
  const plugin = await readJson(join(pluginRoot, ".codex-plugin", "plugin.json"));
  const mirrorPlugin = await readJson(join(mirrorRoot, ".codex-plugin", "plugin.json"));
  const packageJson = await readJson(join(serverRoot, "package.json"));
  const mirrorPackage = await readJson(join(mirrorRoot, "mcp-server", "package.json"));
  const skills = await skillDirectoryNames(pluginRoot);
  assertEqual(skills, EXPECTED_SKILLS, "skill inventory");

  const fullVersion = requiredString(plugin.version, "plugin manifest version");
  if (!/^0\.2\.0\+codex\.\d{14}$/.test(fullVersion)) {
    throw new Error(`Plugin manifest must have a release cachebuster: ${fullVersion}`);
  }
  if (mirrorPlugin.version !== fullVersion) throw new Error("Root and mirror manifest versions differ.");
  const baseVersion = fullVersion.split("+")[0];
  if (baseVersion !== EXPECTED_BASE_VERSION) throw new Error(`Unexpected base version: ${baseVersion}`);
  if (packageJson.version !== baseVersion || mirrorPackage.version !== baseVersion) {
    throw new Error("Plugin, root package, and mirror package base versions differ.");
  }

  assertEqual(await listRelativeFiles(join(serverRoot, "dist")), ["server.js"], "dist inventory");
  await assertNoLegacyPublicNames();
  await verifyPluginMirror(pluginRoot, mirrorRoot);

  const startup = await inspectBundledServer(baseVersion);
  assertEqual(startup.tools, EXPECTED_TOOLS, "MCP tool inventory");
  if (startup.serverVersion !== baseVersion) {
    throw new Error(`Bundled server version ${startup.serverVersion} differs from ${baseVersion}.`);
  }
  if (startup.writes !== 0) throw new Error(`Server startup performed ${startup.writes} storage writes.`);

  return {
    fullVersion,
    summary: {
      ok: true,
      base_version: baseVersion,
      skills,
      tools: startup.tools,
      mirror_verified: true,
      startup_writes: startup.writes
    }
  };
}

async function inspectBundledServer(baseVersion: string): Promise<{
  tools: string[];
  serverVersion: string;
  writes: number;
}> {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-release-startup-"));
  const dataRoot = join(workspace, "data");
  await mkdir(dataRoot);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(serverRoot, "dist", "server.js")],
    cwd: pluginRoot,
    env: { ...stringEnvironment(), CODEDNA_DATA_DIR: dataRoot },
    stderr: "pipe"
  });
  const client = new Client({ name: "codedna-release-check", version: baseVersion }, { capabilities: {} });
  let tools: string[] = [];
  let serverVersion = "";
  try {
    const writes = await observeFilesystemWrites(dataRoot, async () => {
      await client.connect(transport);
      tools = (await client.listTools()).tools.map((tool) => tool.name);
      serverVersion = client.getServerVersion()?.version ?? "";
      if (!serverVersion) throw new Error("Bundled MCP server did not report a version.");
      await client.close();
    });
    return { tools, serverVersion, writes };
  } finally {
    await client.close().catch(() => undefined);
    await rm(workspace, { recursive: true, force: true });
  }
}

export async function observeFilesystemWrites(
  root: string,
  action: () => Promise<void>
): Promise<number> {
  await mkdir(root, { recursive: true });
  const before = await snapshotTree(root);
  let observedEvents = 0;
  const watcher = watch(root, { persistent: false }, () => { observedEvents += 1; });
  let failure: unknown;
  try {
    await action();
  } catch (error) {
    failure = error;
  }
  await new Promise((resolveDelay) => setTimeout(resolveDelay, 75));
  watcher.close();
  const after = await snapshotTree(root);
  if (failure) throw failure;
  return Math.max(observedEvents, changedEntryCount(before, after));
}

async function assertNoLegacyPublicNames(): Promise<void> {
  for (const path of ACTIVE_PUBLIC_TEXT) {
    const text = (await readFile(join(pluginRoot, ...path.split("/")), "utf8")).toLowerCase();
    const legacy = LEGACY_PUBLIC_TERMS.find((term) => text.includes(term.toLowerCase()));
    if (legacy) throw new Error(`Legacy public name ${legacy} remains in ${path}.`);
  }
}

async function skillDirectoryNames(root: string): Promise<string[]> {
  const names: string[] = [];
  for (const entry of await readdir(join(root, "skills"), { withFileTypes: true })) {
    if (entry.isSymbolicLink() || !entry.isDirectory()) {
      throw new Error(`Unexpected skill entry: ${entry.name}`);
    }
    const skillPath = join(root, "skills", entry.name, "SKILL.md");
    const stat = await lstat(skillPath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`Skill must contain an ordinary SKILL.md: ${entry.name}`);
    }
    names.push(entry.name);
  }
  return names.sort();
}

async function listRelativeFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Links are forbidden in dist: ${path}`);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.push(relative(root, path).replaceAll("\\", "/"));
      else throw new Error(`Unsupported dist entry: ${path}`);
    }
  };
  await visit(root);
  return files.sort();
}

async function snapshotTree(root: string): Promise<Map<string, string>> {
  const snapshot = new Map<string, string>();
  const visit = async (directory: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      const path = join(directory, entry.name);
      const key = relative(root, path).replaceAll("\\", "/");
      if (entry.isDirectory()) {
        snapshot.set(`${key}/`, "directory");
        await visit(path);
      } else if (entry.isFile()) {
        snapshot.set(key, createHash("sha256").update(await readFile(path)).digest("hex"));
      } else {
        snapshot.set(key, "non-file");
      }
    }
  };
  await visit(root);
  return snapshot;
}

function changedEntryCount(before: Map<string, string>, after: Map<string, string>): number {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key)).length;
}

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${label} mismatch: ${JSON.stringify(actual)}`);
  }
}

async function readJson(path: string): Promise<Record<string, any>> {
  return JSON.parse(await readFile(path, "utf8"));
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`Missing ${label}.`);
  return value;
}

function stringEnvironment(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  ));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await runReleaseCheck();
  console.error(`CodeDNA manifest version: ${result.fullVersion}`);
  console.log(JSON.stringify(result.summary, null, 2));
}
