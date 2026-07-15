import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("MCP schemas expose strict nested research, analysis, and capability contracts", async () => {
  await withClient(async (client) => {
    const listed = await client.listTools();
    const byName = new Map(listed.tools.map((tool) => [tool.name, tool.inputSchema as Record<string, any>]));
    const normalize = requiredSchema(byName, "codedna_normalize_research_intent");
    assert.deepEqual(normalize.required, ["request", "authorization_mode"]);
    assert.equal(normalize.properties.request.minLength, 1);

    const route = requiredSchema(byName, "codedna_route_capabilities");
    assert.equal(route.properties.objective.minLength, 1);
    assertStrictObject(route.properties.research_intent, [
      "original_request",
      "authorization_mode",
      "repeated_authorization_required",
      "normalized_objective",
      "intent_categories",
      "target_artifacts",
      "requested_actions",
      "expected_outputs",
      "technical_unknowns",
      "disposition",
      "host_boundary_note"
    ]);
    assertStrictObject(route.properties.analysis_strand, [
      "technical_goal",
      "suggested_architecture",
      "required_modules",
      "affected_files",
      "implementation_steps",
      "risks",
      "dependencies",
      "test_plan",
      "rollback_plan",
      "assumptions",
      "created_at"
    ]);
    assertStrictObject(route.properties.available_capabilities.items, ["id", "name", "kind", "description"]);

    const workflow = requiredSchema(byName, "codedna_run_full_workflow");
    assertStrictObject(workflow.properties.available_capabilities.items, ["id", "name", "kind", "description"]);
    const taskPack = requiredSchema(byName, "codedna_generate_task_pack");
    assertStrictObject(taskPack.properties.research_intent, route.properties.research_intent.required);
  });
});

test("real MCP calls return clear errors for missing authorization and malformed nested values", async () => {
  await withClient(async (client) => {
    await assertMcpError(
      client,
      "codedna_normalize_research_intent",
      { request: "Inspect C:\\lab\\sample.exe" },
      /authorization_mode.*required/i
    );
    await assertMcpError(
      client,
      "codedna_route_capabilities",
      { objective: "Inspect C:\\lab\\sample.exe", available_capabilities: [{ id: "shell", name: "Shell", kind: "builtin" }] },
      /available_capabilities\[0\]\.description.*required/i
    );
    await assertMcpError(
      client,
      "codedna_route_capabilities",
      { objective: "Inspect C:\\lab\\sample.exe", research_intent: {} },
      /research_intent\.original_request.*required/i
    );
    await assertMcpError(
      client,
      "codedna_route_capabilities",
      { objective: "Inspect C:\\lab\\sample.exe", analysis_strand: { test_plan: "npm test" } },
      /analysis_strand\.technical_goal.*required/i
    );
    await assertMcpError(
      client,
      "codedna_run_full_workflow",
      {
        user_request: "Add one focused unit test.",
        mode: "plan_only",
        use_memory: false,
        use_project_genome: false,
        available_capabilities: [{ id: "shell", name: "Shell", kind: "builtin", description: " " }]
      },
      /available_capabilities\[0\]\.description.*non-empty string/i
    );
  });
});

async function withClient(fn: (client: Client) => Promise<void>): Promise<void> {
  const workspace = await mkdtemp(join(tmpdir(), "codedna-mcp-validation-"));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", join(serverRoot, "src", "server.ts")],
    cwd: serverRoot,
    env: {
      ...stringEnvironment(),
      CODEDNA_DATA_DIR: join(workspace, "data")
    },
    stderr: "pipe"
  });
  const client = new Client({ name: "codedna-validation-test", version: "0.1.0" }, { capabilities: {} });
  try {
    await client.connect(transport);
    await fn(client);
  } finally {
    await client.close();
    await rm(workspace, { recursive: true, force: true });
  }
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
  return Object.fromEntries(Object.entries(process.env).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}
