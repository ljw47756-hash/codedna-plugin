import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ExpressGenesResult, ObserveProjectResult } from "../src/kernel/types.js";

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(here, "..");
const defaultPluginRoot = resolve(serverRoot, "..");
const expectedTools = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
] as const;

export interface CodeDnaMcpE2EOptions {
  scenario?: "list_only" | "full_lifecycle";
  dataRoot?: string;
  projectPath?: string;
  pluginRoot?: string;
}

export interface CodeDnaMcpE2EResult {
  ok: true;
  plugin_root: string;
  mcp_server_command: string;
  tools_available: string[];
  tools_called: string[];
  expression?: ExpressGenesResult;
}

export async function runCodeDnaMcpE2E(
  options: CodeDnaMcpE2EOptions = {}
): Promise<CodeDnaMcpE2EResult> {
  const scenario = options.scenario ?? "full_lifecycle";
  const pluginRoot = resolve(options.pluginRoot ?? defaultPluginRoot);
  const ownedWorkspace = options.dataRoot && (scenario === "list_only" || options.projectPath)
    ? null
    : await mkdtemp(join(tmpdir(), "codedna-mcp-e2e-"));
  const dataRoot = resolve(options.dataRoot ?? join(ownedWorkspace as string, "data"));
  const projectRoot = resolve(
    options.projectPath
      ?? (ownedWorkspace ? join(ownedWorkspace, "project") : serverRoot)
  );
  if (scenario === "full_lifecycle" && !options.projectPath) {
    await mkdir(join(projectRoot, "src", "api"), { recursive: true });
    await writeFile(join(projectRoot, "src", "api", "auth.ts"), "export const auth = true;\n");
  }

  const mcpConfig = JSON.parse(await readFile(join(pluginRoot, ".mcp.json"), "utf8"));
  const serverConfig = mcpConfig?.mcpServers?.codedna;
  if (!serverConfig || typeof serverConfig.command !== "string" || !Array.isArray(serverConfig.args)) {
    throw new Error("Missing codedna MCP server configuration.");
  }
  const command = serverConfig.command;
  const args = serverConfig.args.map(String);
  const transport = new StdioClientTransport({
    command,
    args,
    cwd: pluginRoot,
    env: {
      ...stringEnvironment(),
      ...stringRecord(serverConfig.env),
      CODEDNA_DATA_DIR: dataRoot
    },
    stderr: "pipe"
  });
  let stderr = "";
  transport.stderr?.on("data", (chunk) => { stderr += String(chunk); });
  const client = new Client(
    { name: "codedna-kernel-e2e", version: "0.2.0" },
    { capabilities: {} }
  );
  const toolsCalled: string[] = [];

  try {
    await client.connect(transport);
    const listed = await client.listTools();
    const toolsAvailable = listed.tools.map(({ name }) => name);
    ensureExactTools(toolsAvailable);
    if (scenario === "list_only") {
      return {
        ok: true,
        plugin_root: pluginRoot,
        mcp_server_command: `${command} ${args.join(" ")}`,
        tools_available: toolsAvailable,
        tools_called: []
      };
    }

    const observe = await callTool<ObserveProjectResult>(client, toolsCalled, "codedna_observe_project", {
      project_root: projectRoot,
      mode: "initialize",
      continuous_inheritance: false,
      max_files: 256,
      max_depth: 4,
      host_evidence: [],
      legacy_roots: [],
      git_anchor: null
    });
    const authority = {
      type: "explicit_user",
      actor_ref: "codedna-e2e-user",
      confirmation_ref: "codedna-e2e-confirmation"
    };
    const proposal = await callTool<Record<string, unknown>>(
      client,
      toolsCalled,
      "codedna_propose_mutation",
      {
        project_root: projectRoot,
        expected_head: observe.ledger_head,
        action: "introduce",
        semantic_key: "api.authentication.contract",
        candidate_gene: {
          gene_id: "99999999-9999-4999-8999-999999999999",
          semantic_key: "api.authentication.contract",
          kind: "contract",
          statement: "Authentication API changes preserve the established project contract.",
          scope: { paths: ["src/api/**"], modules: ["auth"] },
          expression_predicates: { task_kinds: ["bug_fix"], operations: ["modify"] },
          regulates: ["api", "security"],
          relationships: [],
          evidence_refs: [],
          git_anchor: null
        },
        target_gene_id: null,
        relationships: [],
        evidence_refs: [],
        git_anchor: null,
        authority
      }
    );
    const proposalId = requiredString(proposal.proposal_id, "proposal_id");
    const proposalHash = requiredString(proposal.proposal_hash, "proposal_hash");
    const proposalHead = requiredString(proposal.ledger_head, "proposal ledger_head");
    await callTool(client, toolsCalled, "codedna_decide_mutation", {
      project_root: projectRoot,
      proposal_id: proposalId,
      proposal_hash: proposalHash,
      expected_head: proposalHead,
      decision: "accept",
      authority
    });
    const expression = await callTool<ExpressGenesResult>(client, toolsCalled, "codedna_express_genes", {
      project_root: projectRoot,
      git_head: null,
      task_context: {
        task_kind: "bug_fix",
        operations: ["modify"],
        paths: ["src/api/auth.ts"],
        modules: ["auth"],
        regulates: ["api", "security"]
      }
    });

    return {
      ok: true,
      plugin_root: pluginRoot,
      mcp_server_command: `${command} ${args.join(" ")}`,
      tools_available: toolsAvailable,
      tools_called: toolsCalled,
      expression
    };
  } catch (error) {
    const detail = stderr.trim() ? `\nServer stderr:\n${stderr.trim()}` : "";
    throw new Error(`${error instanceof Error ? error.message : String(error)}${detail}`);
  } finally {
    await client.close().catch(() => undefined);
    if (ownedWorkspace) await rm(ownedWorkspace, { recursive: true, force: true });
  }
}

async function callTool<T>(
  client: Client,
  called: string[],
  name: (typeof expectedTools)[number],
  args: Record<string, unknown>
): Promise<T> {
  const result = await client.callTool({ name, arguments: args });
  called.push(name);
  if (result.isError) {
    const message = result.content
      .filter((item): item is { type: "text"; text: string } => item.type === "text")
      .map(({ text }) => text)
      .join("\n");
    throw new Error(`MCP tool ${name} failed: ${message}`);
  }
  if (result.structuredContent) return result.structuredContent as T;
  const text = result.content.find((item) => item.type === "text")?.text;
  if (!text) throw new Error(`MCP tool ${name} returned no structured result.`);
  return JSON.parse(text) as T;
}

function ensureExactTools(actual: string[]): void {
  if (JSON.stringify(actual) !== JSON.stringify(expectedTools)) {
    throw new Error(`MCP tool inventory mismatch: ${actual.join(", ")}`);
  }
}

function requiredString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Missing ${label}.`);
  }
  return value;
}

function stringEnvironment(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  ));
}

function stringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  ));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const scenario = process.env.CODEDNA_E2E_SCENARIO === "list_only" ? "list_only" : "full_lifecycle";
  console.log(JSON.stringify(await runCodeDnaMcpE2E({
    scenario,
    pluginRoot: process.env.CODEDNA_E2E_PLUGIN_ROOT
  }), null, 2));
}
