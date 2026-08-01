import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  codexExecArguments,
  countCodeDnaToolEvents,
  countPostTaskCodeDnaToolEvents,
  resolveCodexCommand
} from "../scripts/blackBoxCodex.js";

test("starting, listing, and stopping the server creates no storage", async () => {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-zero-startup-"));
  const dataRoot = join(workspace, "data");
  await mkdir(dataRoot);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", join(process.cwd(), "src", "server.ts")],
    cwd: process.cwd(),
    env: { ...stringEnvironment(), CODEDNA_DATA_DIR: dataRoot },
    stderr: "pipe"
  });
  const client = new Client({ name: "zero-startup-test", version: "0.2.0" }, { capabilities: {} });
  try {
    await client.connect(transport);
    await client.listTools();
    await client.close();
    assert.deepEqual(await readdir(dataRoot), []);
  } finally {
    await client.close().catch(() => undefined);
    await rm(workspace, { recursive: true, force: true });
  }
});

test("black-box JSONL counter counts only real CodeDNA tool events", () => {
  const jsonl = [
    JSON.stringify({ type: "item.started", item: { type: "mcp_tool_call", tool: "codedna_express_genes" } }),
    JSON.stringify({ type: "item.completed", item: { type: "command_execution", command: "npm test" } }),
    JSON.stringify({ type: "item.completed", item: { type: "mcp_tool_call", name: "github.search" } }),
    JSON.stringify({ type: "item.completed", item: { type: "mcp_tool_call", name: "codedna_observe_project" } }),
    "not-json"
  ].join("\n");
  assert.deepEqual(countCodeDnaToolEvents(jsonl), {
    total: 2,
    by_tool: {
      codedna_express_genes: 1,
      codedna_observe_project: 1
    }
  });
});

test("black-box JSONL counter deduplicates one tool call lifecycle by item id", () => {
  const jsonl = [
    JSON.stringify({
      type: "item.started",
      item: { id: "call-1", type: "mcp_tool_call", tool: "codedna_express_genes" }
    }),
    JSON.stringify({
      type: "item.completed",
      item: { id: "call-1", type: "mcp_tool_call", tool: "codedna_express_genes" }
    }),
    JSON.stringify({
      type: "item.completed",
      item: { id: "call-2", type: "mcp_tool_call", tool: "codedna_express_genes" }
    })
  ].join("\n");
  assert.deepEqual(countCodeDnaToolEvents(jsonl), {
    total: 2,
    by_tool: { codedna_express_genes: 2 }
  });
});

test("black-box harness marks post-task calls after the last file change", () => {
  const jsonl = [
    JSON.stringify({
      type: "item.completed",
      item: { id: "call-1", type: "mcp_tool_call", tool: "codedna_express_genes" }
    }),
    JSON.stringify({ type: "item.completed", item: { id: "edit-1", type: "file_change" } }),
    JSON.stringify({
      type: "item.completed",
      item: { id: "call-2", type: "mcp_tool_call", tool: "codedna_observe_project" }
    })
  ].join("\n");
  assert.equal(countPostTaskCodeDnaToolEvents(jsonl), 1);
});

test("black-box Codex arguments allow isolated temporary fixtures", () => {
  assert.deepEqual(codexExecArguments("Do the task."), [
    "exec",
    "--ephemeral",
    "--json",
    "--skip-git-repo-check",
    "--model",
    "gpt-5.6-sol",
    "--config",
    "model_reasoning_effort=\"low\"",
    "--config",
    "service_tier=\"priority\"",
    "Do the task."
  ]);
});

test("black-box harness honors the explicit Codex CLI path", () => {
  assert.equal(resolveCodexCommand({ CODEX_CLI_PATH: "C:\\Codex\\codex.exe" }), "C:\\Codex\\codex.exe");
  assert.equal(resolveCodexCommand({}), "codex");
});

function stringEnvironment(): Record<string, string> {
  return Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => (
    typeof entry[1] === "string"
  )));
}
