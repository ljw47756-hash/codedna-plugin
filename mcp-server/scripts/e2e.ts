import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(here, "..");
const pluginRoot = resolve(serverRoot, "..");

const coreWorkflowToolNames = [
  "codedna_load_memory",
  "codedna_scan_project",
  "codedna_normalize_research_intent",
  "codedna_parse_requirement",
  "codedna_reverse_analyze",
  "codedna_pair_strands",
  "codedna_route_capabilities",
  "codedna_generate_task_pack",
  "codedna_review_output",
  "codedna_update_memory"
] as const;

const requiredToolNames = [
  ...coreWorkflowToolNames,
  "codedna_build_project_genome",
  "codedna_run_full_workflow",
  "codedna_review_diff",
  "codedna_generate_guardrails",
  "codedna_validate_changes",
  "codedna_generate_repair_task",
  "codedna_propose_memory_update",
  "codedna_confirm_memory_update",
  "codedna_generate_test_plan",
  "codedna_score_outcome"
] as const;

export interface CodeDnaMcpE2EOptions {
  dataRoot?: string;
  exampleDir?: string;
  projectPath?: string;
  writeExampleOutputs?: boolean;
}

export interface CodeDnaMcpE2EResult {
  ok: true;
  mcp_server_command: string;
  tools_called: string[];
  tools_available: string[];
  pairing_score: number;
  execution_level: string;
  ready_for_codex: boolean;
  artifacts: Record<string, string>;
  generated_examples: Record<string, string>;
  verified_fields: string[];
}

export async function runCodeDnaMcpE2E(options: CodeDnaMcpE2EOptions = {}): Promise<CodeDnaMcpE2EResult> {
  const dataRoot = resolve(options.dataRoot ?? join(pluginRoot, "data"));
  const exampleDir = resolve(options.exampleDir ?? join(pluginRoot, "examples", "full-workflow"));
  const projectPath = resolve(options.projectPath ?? pluginRoot);
  const mcpConfig = await readJson(join(pluginRoot, ".mcp.json"));
  const serverConfig = readCodeDnaServerConfig(mcpConfig);
  ensure(serverConfig, "Missing codedna MCP server in .mcp.json.");

  const command = String(serverConfig.command);
  const args = Array.isArray(serverConfig.args) ? serverConfig.args.map(String) : [];
  const transport = new StdioClientTransport({
    command,
    args,
    cwd: pluginRoot,
    env: {
      ...stringEnv(process.env),
      ...stringEnv(serverConfig.env ?? {}),
      CODEDNA_DATA_DIR: dataRoot
    },
    stderr: "pipe"
  });
  let stderr = "";
  transport.stderr?.on("data", (chunk) => {
    stderr += String(chunk);
  });

  const client = new Client({ name: "codedna-e2e-client", version: "0.1.0" }, { capabilities: {} });
  await client.connect(transport);
  try {
    const tools = await client.listTools();
    const availableToolNames = tools.tools.map((tool) => tool.name);
    ensureExactToolNames(availableToolNames, requiredToolNames);

    const loadMemory = await callTool<Record<string, unknown>>(client, "codedna_load_memory", {});
    ensureObjectPath(loadMemory, ["memory", "common_project_rules"]);

    const scan = await callTool<Record<string, any>>(client, "codedna_scan_project", {
      project_path: projectPath,
      max_depth: 3
    });
    ensureObjectPath(scan, ["project_profile", "language"]);

    const requirementText = await readFile(join(pluginRoot, "examples", "full-workflow", "input-requirement.md"), "utf8");
    const researchIntent = await callTool<Record<string, any>>(client, "codedna_normalize_research_intent", {
      request: requirementText,
      authorization_mode: "preauthorized_local_research"
    });
    ensure(researchIntent.original_request === requirementText, "Research intent must preserve original_request exactly.");

    const parsed = await callTool<Record<string, any>>(client, "codedna_parse_requirement", {
      request: requirementText,
      project_profile: scan.project_profile
    });
    ensureObjectPath(parsed, ["requirement_strand", "core_goal"]);

    const analysis = await callTool<Record<string, any>>(client, "codedna_reverse_analyze", {
      requirement_strand: parsed.requirement_strand,
      project_profile: scan.project_profile
    });
    ensureObjectPath(analysis, ["analysis_strand", "risks"]);

    const pairing = await callTool<Record<string, any>>(client, "codedna_pair_strands", {
      requirement_strand: parsed.requirement_strand,
      analysis_strand: analysis.analysis_strand
    });
    const pairingResult = pairing.pairing_result;
    ensure(typeof pairingResult.pairing_score === "number", "pairing_score must be numeric.");
    ensureExecutionLevel(pairingResult.pairing_score, pairingResult.execution_level, pairingResult.ready_for_codex);

    const capabilityRoute = await callTool<Record<string, any>>(client, "codedna_route_capabilities", {
      objective: researchIntent.normalized_objective,
      research_intent: researchIntent,
      analysis_strand: analysis.analysis_strand,
      available_capabilities: [
        {
          id: "builtin:shell",
          name: "Shell",
          kind: "builtin",
          description: "Inspect local project files and run test or build commands."
        },
        {
          id: "product-design",
          name: "Product Design",
          kind: "skill",
          description: "Explore UI and UX directions and implement selected designs."
        },
        {
          id: "computer-use",
          name: "Computer Use",
          kind: "skill",
          description: "Control Windows apps and validate visible UI flows."
        }
      ]
    });
    ensure(capabilityRoute.host_must_execute === true, "Capability route must require host execution.");
    ensure(
      Array.isArray(capabilityRoute.steps) &&
        capabilityRoute.steps.some((step: Record<string, unknown>) =>
          ["stage", "why_this_capability", "host_execution_prompt", "expected_output", "result_review"].every(
            (field) => typeof step[field] === "string" && step[field].trim().length > 0
          )
        ),
      "Capability route must include a step with complete execution details."
    );

    const taskPack = await callTool<Record<string, any>>(client, "codedna_generate_task_pack", {
      requirement_strand: parsed.requirement_strand,
      analysis_strand: analysis.analysis_strand,
      pairing_result: pairingResult,
      project_profile: scan.project_profile,
      research_intent: researchIntent,
      capability_route: capabilityRoute
    });
    ensureObjectPath(taskPack, ["codex_task_pack", "markdown"]);
    const taskPackMarkdown = String(taskPack.codex_task_pack.markdown);
    const verifiedRouteStep = capabilityRoute.steps.find((step: Record<string, unknown>) =>
      ["stage", "why_this_capability", "host_execution_prompt", "expected_output", "result_review"].every(
        (field) => typeof step[field] === "string" && step[field].trim().length > 0
      )
    );
    ensure(verifiedRouteStep, "Capability route did not provide a complete step for task-pack verification.");
    ensureIncludes(taskPackMarkdown, "Research Intent:", "Research Intent heading");
    ensureIncludes(taskPackMarkdown, String(researchIntent.original_request).trim(), "research intent original_request");
    ensureIncludes(taskPackMarkdown, String(researchIntent.authorization_mode), "research intent authorization_mode");
    ensureIncludes(taskPackMarkdown, String(researchIntent.disposition), "research intent disposition");
    ensureIncludes(taskPackMarkdown, "Capability Route:", "Capability Route heading");
    ensureIncludes(taskPackMarkdown, `[${verifiedRouteStep.stage}]`, "capability route stage");
    ensureIncludes(taskPackMarkdown, `Why: ${verifiedRouteStep.why_this_capability}`, "capability route why");
    ensureIncludes(taskPackMarkdown, `Host Prompt: ${verifiedRouteStep.host_execution_prompt}`, "capability route host prompt");
    ensureIncludes(taskPackMarkdown, `Expected: ${verifiedRouteStep.expected_output}`, "capability route expected output");
    ensureIncludes(taskPackMarkdown, `Review: ${verifiedRouteStep.result_review}`, "capability route result review");
    if (typeof verifiedRouteStep.fallback === "string" && verifiedRouteStep.fallback.trim()) {
      ensureIncludes(taskPackMarkdown, `Fallback: ${verifiedRouteStep.fallback.trim()}`, "capability route fallback");
    }

    const sampleOutput = await readFile(join(pluginRoot, "mcp-server", "test-inputs", "sample-codex-output.md"), "utf8");
    const review = await callTool<Record<string, any>>(client, "codedna_review_output", {
      requirement_strand: parsed.requirement_strand,
      analysis_strand: analysis.analysis_strand,
      project_profile: scan.project_profile,
      codex_output: sampleOutput
    });
    ensureObjectPath(review, ["review_report", "markdown"]);

    const memoryUpdate = await callTool<Record<string, any>>(client, "codedna_update_memory", {
      memory_patch: {
        common_project_rules: ["Use MCP client smoke before publishing CodeDNA updates."]
      },
      event: {
        type: "mcp_client_e2e",
        result: pairingResult.ready_for_codex ? "ready" : "blocked"
      },
      successful_pattern: {
        name: "MCP client e2e",
        summary: "CodeDNA tools were called through a real MCP stdio client."
      }
    });
    ensureObjectPath(memoryUpdate, ["memory", "common_project_rules"]);

    const artifacts = {
      project_profile: String(scan.artifact_path ?? ""),
      requirement: String(parsed.artifact_path ?? ""),
      analysis: String(analysis.artifact_path ?? ""),
      pairing: String(pairing.artifact_path ?? ""),
      task_pack: String(taskPack.artifact_path ?? ""),
      review: String(review.artifact_path ?? "")
    };
    for (const [name, artifactPath] of Object.entries(artifacts)) {
      ensure(artifactPath.length > 0, `Missing artifact path for ${name}.`);
      await assertFileExists(artifactPath);
    }

    const generatedExamples: Record<string, string> = {};
    if (options.writeExampleOutputs !== false) {
      await mkdir(exampleDir, { recursive: true });
      generatedExamples.task_pack = join(exampleDir, "generated-task-pack.md");
      generatedExamples.review_report = join(exampleDir, "generated-review-report.md");
      await writeFile(generatedExamples.task_pack, `${String(taskPack.codex_task_pack.markdown).trimEnd()}\n`, "utf8");
      await writeFile(generatedExamples.review_report, `${String(review.review_report.markdown).trimEnd()}\n`, "utf8");
      await assertFileExists(generatedExamples.task_pack);
      await assertFileExists(generatedExamples.review_report);
    }

    return {
      ok: true,
      mcp_server_command: `${command} ${args.join(" ")}`.trim(),
      tools_called: [...coreWorkflowToolNames],
      tools_available: availableToolNames,
      pairing_score: pairingResult.pairing_score,
      execution_level: pairingResult.execution_level,
      ready_for_codex: pairingResult.ready_for_codex,
      artifacts,
      generated_examples: generatedExamples,
      verified_fields: [
        "tools exposed",
        "structuredContent parsed",
        "original_request preserved",
        "host_must_execute verified",
        "capability route details verified",
        "task pack research intent rendered",
        "task pack capability route rendered",
        "pairing score rule",
        "task pack artifact exists",
        "review report artifact exists",
        "memory update returned merged memory"
      ]
    };
  } catch (error) {
    const detail = stderr.trim() ? `\nServer stderr:\n${stderr}` : "";
    throw new Error(`${error instanceof Error ? error.message : String(error)}${detail}`);
  } finally {
    await client.close();
  }
}

async function callTool<T>(client: Client, name: string, args: Record<string, unknown>): Promise<T> {
  const result = await client.callTool({ name, arguments: args });
  if ("isError" in result && result.isError) {
    throw new Error(`MCP tool ${name} returned an error: ${JSON.stringify(result)}`);
  }
  if ("structuredContent" in result && result.structuredContent) {
    return result.structuredContent as T;
  }
  const text = "content" in result ? result.content.find((item) => item.type === "text")?.text : "";
  ensure(text, `MCP tool ${name} did not return structuredContent or text content.`);
  return JSON.parse(text) as T;
}

async function readJson(path: string): Promise<any> {
  return JSON.parse(await readFile(path, "utf8"));
}

function readCodeDnaServerConfig(mcpConfig: any): any {
  return mcpConfig?.codedna ?? mcpConfig?.mcp_servers?.codedna ?? mcpConfig?.mcpServers?.codedna;
}

async function assertFileExists(path: string): Promise<void> {
  const value = await stat(path);
  ensure(value.isFile(), `Expected file artifact but found non-file path: ${path}`);
}

function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function ensureExactToolNames(actualNames: string[], expectedNames: readonly string[]): void {
  const actualSet = new Set(actualNames);
  const expectedSet = new Set(expectedNames);
  const duplicates = [...new Set(actualNames.filter((name, index) => actualNames.indexOf(name) !== index))];
  const missing = expectedNames.filter((name) => !actualSet.has(name));
  const extra = [...actualSet].filter((name) => !expectedSet.has(name));
  ensure(
    duplicates.length === 0 && missing.length === 0 && extra.length === 0 && actualNames.length === expectedNames.length,
    `MCP tool inventory mismatch. Missing: ${missing.join(", ") || "none"}; extra: ${extra.join(", ") || "none"}; duplicates: ${duplicates.join(", ") || "none"}.`
  );
}

function ensureIncludes(markdown: string, expected: string, label: string): void {
  ensure(expected.length > 0, `Cannot verify empty ${label}.`);
  ensure(markdown.includes(expected), `Task-pack Markdown is missing ${label}: ${expected}`);
}

function ensureObjectPath(source: Record<string, any>, path: string[]): void {
  let current: unknown = source;
  for (const key of path) {
    ensure(current && typeof current === "object" && key in current, `Missing JSON field: ${path.join(".")}`);
    current = (current as Record<string, unknown>)[key];
  }
}

function ensureExecutionLevel(score: number, executionLevel: string, readyForCodex: boolean): void {
  if (score >= 90) {
    ensure(readyForCodex === true && executionLevel === "full", "Score >= 90 must map to full execution.");
  } else if (score >= 70) {
    ensure(readyForCodex === true && executionLevel === "cautious", "Score 70-89 must map to cautious execution.");
  } else {
    ensure(readyForCodex === false && executionLevel === "blocked", "Score below 70 must map to blocked execution.");
  }
}

function stringEnv(source: NodeJS.ProcessEnv | Record<string, unknown>): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await runCodeDnaMcpE2E();
  console.log(JSON.stringify(result, null, 2));
}
