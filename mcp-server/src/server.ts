#!/usr/bin/env node
import { homedir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { resolveKernelDataRoot } from "./kernel/projectIdentity.js";
import { decideMutation } from "./tools/decideMutation.js";
import { expressGenes } from "./tools/expressGenes.js";
import { observeProject } from "./tools/observeProject.js";
import { proposeMutation } from "./tools/proposeMutation.js";
import {
  toolDefinitions,
  type CodeDnaToolName,
  type KernelToolDependencies,
  type ToolHandler,
  type ToolResult
} from "./tools/toolCatalog.js";

export type ServerDependencies = KernelToolDependencies;

const toolHandlers = {
  codedna_express_genes: expressGenes,
  codedna_observe_project: observeProject,
  codedna_propose_mutation: proposeMutation,
  codedna_decide_mutation: decideMutation
} satisfies Record<CodeDnaToolName, ToolHandler>;

export function systemDependencies(): ServerDependencies {
  return { data_root: resolveKernelDataRoot(process.env, homedir()) };
}

export function createCodeDnaServer(
  deps: ServerDependencies = systemDependencies()
): Server {
  const server = new Server(
    { name: "codedna", version: "0.2.0" },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [...toolDefinitions]
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const name = request.params.name;
    if (!isCodeDnaToolName(name)) return errorResult("UNKNOWN_CODEDNA_TOOL", name);
    try {
      return successResult(await toolHandlers[name](request.params.arguments ?? {}, deps));
    } catch (error) {
      return errorResult(errorCode(error), name);
    }
  });

  return server;
}

export function successResult(payload: ToolResult) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload as unknown as Record<string, unknown>
  };
}

export function errorResult(code: string, tool: string) {
  const payload = { error: code, tool };
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload
  };
}

function isCodeDnaToolName(value: string): value is CodeDnaToolName {
  return Object.prototype.hasOwnProperty.call(toolHandlers, value);
}

function errorCode(error: unknown): string {
  if (!(error instanceof Error)) return "CODEDNA_TOOL_FAILED";
  const match = /^([A-Z][A-Z0-9_]*)(?::([A-Z][A-Z0-9_]*))?(?::|$)/.exec(error.message);
  if (!match) return "CODEDNA_TOOL_FAILED";
  return match[2] ? `${match[1]}:${match[2]}` : match[1];
}

async function main(): Promise<void> {
  const server = createCodeDnaServer();
  await server.connect(new StdioServerTransport());
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
