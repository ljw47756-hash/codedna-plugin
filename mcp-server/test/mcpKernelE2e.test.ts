import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { runCodeDnaMcpE2E } from "../scripts/e2e.js";

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const EXPECTED_TOOLS = [
  "codedna_express_genes",
  "codedna_observe_project",
  "codedna_propose_mutation",
  "codedna_decide_mutation"
] as const;

test("MCP exposes exactly four genetic tools", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-kernel-list-"));
  try {
    const result = await runCodeDnaMcpE2E({
      scenario: "list_only",
      dataRoot: join(workspace, "data")
    });
    assert.deepEqual(result.tools_available, [...EXPECTED_TOOLS]);
    assert.equal(result.tools_available.includes("codedna_run_full_workflow"), false);
    assert.deepEqual(result.tools_called, []);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("E2E can target an installed plugin root", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-installed-e2e-"));
  const installedRoot = join(workspace, "installed-plugin");
  try {
    await mkdir(join(installedRoot, "mcp-server", "dist"), { recursive: true });
    await copyFile(join(serverRoot, "..", ".mcp.json"), join(installedRoot, ".mcp.json"));
    await copyFile(
      join(serverRoot, "dist", "server.js"),
      join(installedRoot, "mcp-server", "dist", "server.js")
    );
    const result = await runCodeDnaMcpE2E({
      scenario: "list_only",
      dataRoot: join(workspace, "data"),
      pluginRoot: installedRoot
    });
    assert.equal(result.plugin_root, resolve(installedRoot));
    assert.deepEqual(result.tools_available, [...EXPECTED_TOOLS]);
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("MCP completes observe, propose, decide, and express", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-kernel-lifecycle-"));
  const projectRoot = join(workspace, "project");
  try {
    await mkdir(join(projectRoot, "src", "api"), { recursive: true });
    await writeFile(join(projectRoot, "src", "api", "auth.ts"), "export const auth = true;\n");
    const result = await runCodeDnaMcpE2E({
      scenario: "full_lifecycle",
      dataRoot: join(workspace, "data"),
      projectPath: projectRoot
    });
    assert.deepEqual(result.tools_called, [
      "codedna_observe_project",
      "codedna_propose_mutation",
      "codedna_decide_mutation",
      "codedna_express_genes"
    ]);
    assert.equal(result.expression?.status, "expressed");
    assert.equal(result.expression?.genes[0]?.semantic_key, "api.authentication.contract");
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
});

test("MCP schemas expose four strict genetic contracts", async () => {
  await withClient(async (client) => {
    const listed = await client.listTools();
    const byName = new Map(listed.tools.map((tool) => [tool.name, tool.inputSchema as Record<string, any>]));
    assert.deepEqual([...byName.keys()], [...EXPECTED_TOOLS]);
    const express = requiredSchema(byName, "codedna_express_genes");
    assertStrictObject(express, ["project_root", "git_head", "task_context"]);
    assertStrictObject(express.properties.task_context, [
      "task_kind", "operations", "paths", "modules", "regulates"
    ]);
    const observe = requiredSchema(byName, "codedna_observe_project");
    assertStrictObject(observe, ["project_root", "mode"]);
    assert.deepEqual(observe.properties.mode.enum, ["initialize", "milestone", "post_task", "recover"]);
    assertStrictObject(observe.properties.host_evidence.items, [
      "evidence_id", "kind", "summary", "paths", "sha256", "git_anchor"
    ]);
    const propose = requiredSchema(byName, "codedna_propose_mutation");
    assertStrictObject(propose, [
      "project_root", "expected_head", "action", "semantic_key", "candidate_gene",
      "target_gene_id", "relationships", "evidence_refs", "git_anchor", "authority"
    ]);
    const candidate = propose.properties.candidate_gene.anyOf[0];
    assertStrictObject(candidate, [
      "gene_id", "semantic_key", "kind", "statement", "scope", "expression_predicates",
      "regulates", "relationships", "evidence_refs", "git_anchor"
    ]);
    assertStrictObject(candidate.properties.scope, ["paths", "modules"]);
    assertStrictObject(candidate.properties.expression_predicates, ["task_kinds", "operations"]);
    assertStrictObject(propose.properties.authority, ["type", "actor_ref", "confirmation_ref"]);
    const decide = requiredSchema(byName, "codedna_decide_mutation");
    assertStrictObject(decide, [
      "project_root", "proposal_id", "proposal_hash", "expected_head", "decision", "authority"
    ]);
  });
});

test("real MCP calls reject malformed values and retired tools", async () => {
  await withClient(async (client) => {
    await assertMcpError(client, "codedna_express_genes", {
      project_root: "C:\\project", git_head: null
    }, /EXPRESS_INPUT_INVALID:MISSING_TASK_CONTEXT/);
    await assertMcpError(client, "codedna_observe_project", {
      project_root: "C:\\project", mode: "initialize", unexpected: true
    }, /OBSERVE_INPUT_INVALID:UNKNOWN_FIELD/);
    await assertMcpError(client, "codedna_propose_mutation", {
      project_root: "C:\\project",
      expected_head: "0".repeat(64),
      action: "introduce",
      semantic_key: "api.contract",
      candidate_gene: { gene_id: "not-a-uuid" },
      target_gene_id: null,
      relationships: [],
      evidence_refs: [],
      git_anchor: null,
      authority: { type: "explicit_user", actor_ref: "user", confirmation_ref: "turn" }
    }, /CANDIDATE_GENE_INVALID:MISSING_SEMANTIC_KEY/);
    await assertMcpError(client, "codedna_run_full_workflow", {}, /UNKNOWN_CODEDNA_TOOL/);
  });
});

test("recover repairs the ledger without recording phenotype observations", async () => {
  await withClient(async (client, workspace) => {
    const projectRoot = join(workspace, "project");
    await mkdir(projectRoot, { recursive: true });
    const initialized = await callTool(client, "codedna_observe_project", {
      project_root: projectRoot,
      mode: "initialize"
    });
    const recovered = await callTool(client, "codedna_observe_project", {
      project_root: projectRoot,
      mode: "recover"
    });
    assert.equal(recovered.status, "recovered");
    assert.equal(recovered.ledger_head, initialized.ledger_head);
    assert.deepEqual(recovered.observations, []);
    assert.deepEqual(recovered.mutation_candidates, []);
    assert.deepEqual(recovered.scan, {
      scanned_files: 0,
      skipped_files: 0,
      truncated: false,
      elapsed_ms: 0
    });
    await assertMcpError(client, "codedna_observe_project", {
      project_root: projectRoot,
      mode: "recover",
      max_files: 1
    }, /RECOVER_INPUT_FIELDS_INVALID/);
  });
});

test("unexpected MCP failures do not expose local filesystem paths", async () => {
  await withClient(async (client, workspace) => {
    const projectRoot = join(workspace, "private-project-name");
    await mkdir(join(projectRoot, ".codedna"), { recursive: true });
    await writeFile(join(projectRoot, ".codedna", "project.json"), "not-json\n");
    const response = await client.callTool({
      name: "codedna_decide_mutation",
      arguments: {
        project_root: projectRoot,
        proposal_id: "99999999-9999-4999-8999-999999999999",
        proposal_hash: "0".repeat(64),
        expected_head: "0".repeat(64),
        decision: "accept",
        authority: { type: "explicit_user", actor_ref: "user", confirmation_ref: "turn" }
      }
    });
    assert.equal(response.isError, true);
    const text = response.content.find((item) => item.type === "text")?.text ?? "";
    assert.match(text, /CODEDNA_TOOL_FAILED/);
    assert.doesNotMatch(text, /private-project-name|project\.json/i);
  });
});

async function withClient(
  fn: (client: Client, workspace: string) => Promise<void>
): Promise<void> {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-mcp-kernel-"));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", join(serverRoot, "src", "server.ts")],
    cwd: serverRoot,
    env: { ...stringEnvironment(), CODEDNA_DATA_DIR: join(workspace, "data") },
    stderr: "pipe"
  });
  const client = new Client({ name: "codedna-kernel-test", version: "0.2.0" }, { capabilities: {} });
  try {
    await client.connect(transport);
    await fn(client, workspace);
  } finally {
    await client.close().catch(() => undefined);
    await rm(workspace, { recursive: true, force: true });
  }
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown>
): Promise<Record<string, any>> {
  const response = await client.callTool({ name, arguments: args });
  assert.notEqual(response.isError, true, JSON.stringify(response));
  if (response.structuredContent) return response.structuredContent;
  const text = response.content.find((item) => item.type === "text")?.text;
  assert.ok(text);
  return JSON.parse(text);
}

async function assertMcpError(
  client: Client,
  name: string,
  args: Record<string, unknown>,
  expected: RegExp
): Promise<void> {
  const response = await client.callTool({ name, arguments: args });
  assert.equal(response.isError, true, `${name} should return isError.`);
  const message = response.content
    .filter((item): item is { type: "text"; text: string } => item.type === "text")
    .map((item) => item.text)
    .join("\n");
  assert.match(message, expected);
}

function requiredSchema(
  schemas: Map<string, Record<string, any>>,
  name: string
): Record<string, any> {
  const schema = schemas.get(name);
  assert.ok(schema, `Missing schema for ${name}.`);
  return schema;
}

function assertStrictObject(schema: Record<string, any>, required: string[]): void {
  assert.equal(schema.type, "object");
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, required);
}

function stringEnvironment(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).filter(
    (entry): entry is [string, string] => typeof entry[1] === "string"
  ));
}
