import { access, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const serverRoot = resolve(here, "..");
const pluginRoot = resolve(serverRoot, "..");

const requiredFiles = [
  ".codex-plugin/plugin.json",
  ".mcp.json",
  "README.md",
  "CHANGELOG.md",
  "RELEASE_CHECKLIST.md",
  "docs/INSTALL_WINDOWS.md",
  "docs/TROUBLESHOOTING.md",
  "docs/WORKFLOW_EXAMPLES.md",
  "examples/full-workflow/input-requirement.md",
  "examples/real-project-validation/validation-report.md",
  "mcp-server/package.json",
  "mcp-server/tsconfig.json",
  "mcp-server/src/server.ts"
];

const requiredSkillDirs = [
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

const missing: string[] = [];
for (const file of requiredFiles) {
  if (!(await exists(join(pluginRoot, file)))) {
    missing.push(file);
  }
}
for (const skill of requiredSkillDirs) {
  const file = join(pluginRoot, "skills", skill, "SKILL.md");
  if (!(await exists(file))) {
    missing.push(`skills/${skill}/SKILL.md`);
  }
}

const plugin = JSON.parse(await readFile(join(pluginRoot, ".codex-plugin", "plugin.json"), "utf8"));
const mcp = JSON.parse(await readFile(join(pluginRoot, ".mcp.json"), "utf8"));
const codednaServer = mcp.mcpServers?.codedna;
const marketplacePath = join(pluginRoot, ".agents", "plugins", "marketplace.json");
const marketplace = (await exists(marketplacePath)) ? JSON.parse(await readFile(marketplacePath, "utf8")) : null;
const serverSource = await readFile(join(pluginRoot, "mcp-server", "src", "server.ts"), "utf8");

const requiredTools = [
  "codedna_load_memory",
  "codedna_scan_project",
  "codedna_build_project_genome",
  "codedna_run_full_workflow",
  "codedna_normalize_research_intent",
  "codedna_parse_requirement",
  "codedna_reverse_analyze",
  "codedna_pair_strands",
  "codedna_route_capabilities",
  "codedna_generate_task_pack",
  "codedna_generate_guardrails",
  "codedna_validate_changes",
  "codedna_review_diff",
  "codedna_review_output",
  "codedna_generate_repair_task",
  "codedna_propose_memory_update",
  "codedna_confirm_memory_update",
  "codedna_generate_test_plan",
  "codedna_score_outcome",
  "codedna_update_memory"
];

const requiredToolSet = new Set(requiredTools);
const registeredTools = extractRegisteredToolNames(serverSource);
const registeredToolSet = new Set(registeredTools);
const duplicateTools = [...new Set(registeredTools.filter((name, index) => registeredTools.indexOf(name) !== index))];
const missingTools = requiredTools.filter((name) => !registeredToolSet.has(name));
const extraTools = [...registeredToolSet].filter((name) => !requiredToolSet.has(name));

if (requiredToolSet.size !== requiredTools.length) {
  missing.push("release check requiredTools must contain unique names");
}
if (duplicateTools.length > 0) {
  missing.push(`server.ts tool registrations must be unique; duplicates: ${duplicateTools.join(", ")}`);
}
if (missingTools.length > 0) {
  missing.push(`server.ts is missing registered tools: ${missingTools.join(", ")}`);
}
if (extraTools.length > 0) {
  missing.push(`server.ts registers unexpected tools: ${extraTools.join(", ")}`);
}

if (plugin.hooks) {
  missing.push("plugin.json must not include unsupported hooks field");
}
if (plugin.name !== "codedna-plugin") {
  missing.push("plugin.json name must be codedna-plugin");
}
if (plugin.skills !== "./skills/") {
  missing.push("plugin.json skills path must be ./skills/");
}
if (plugin.mcpServers !== "./.mcp.json") {
  missing.push("plugin.json mcpServers path must be ./.mcp.json");
}
if (!mcp.mcpServers || typeof mcp.mcpServers !== "object") {
  missing.push(".mcp.json must use the mcpServers wrapper accepted by the current Codex plugin loader");
}
if (codednaServer?.args?.[0] !== "./mcp-server/dist/server.js") {
  missing.push(".mcp.json codedna server path must be ./mcp-server/dist/server.js");
}
if (codednaServer?.cwd !== ".") {
  missing.push(".mcp.json codedna server cwd must be .");
}
if (codednaServer?.env?.CODEDNA_DATA_DIR === "./data") {
  missing.push(".mcp.json must not depend on CODEDNA_DATA_DIR=./data");
}
if (marketplace && !marketplace.plugins?.some((entry: any) => entry.name === "codedna-plugin" && entry.source?.path === "./plugins/codedna-plugin")) {
  missing.push("marketplace must include codedna-plugin entry pointing to ./plugins/codedna-plugin");
}

if (missing.length > 0) {
  throw new Error(`Release check failed:\n${missing.map((item) => `- ${item}`).join("\n")}`);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      plugin: plugin.name,
      version: plugin.version,
      required_files: requiredFiles.length,
      required_skills: requiredSkillDirs.length,
      required_tools: requiredTools.length,
      marketplace: marketplace?.name ?? null
    },
    null,
    2
  )
);

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function extractRegisteredToolNames(sourceText: string): string[] {
  const sourceFile = ts.createSourceFile("server.ts", sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const declaration = sourceFile.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find((item) => ts.isIdentifier(item.name) && item.name.text === "tools");
  if (!declaration?.initializer) {
    return [];
  }

  let initializer: ts.Expression = declaration.initializer;
  while (ts.isAsExpression(initializer) || ts.isParenthesizedExpression(initializer) || ts.isSatisfiesExpression(initializer)) {
    initializer = initializer.expression;
  }
  if (!ts.isArrayLiteralExpression(initializer)) {
    return [];
  }

  return initializer.elements.map((element, index) => {
    if (!ts.isObjectLiteralExpression(element)) {
      throw new Error(`Release check cannot statically inspect tools[${index}]; expected an object literal.`);
    }
    const nameProperty = element.properties.find(
      (property): property is ts.PropertyAssignment =>
        ts.isPropertyAssignment(property) && property.name.getText(sourceFile).replace(/['"]/g, "") === "name"
    );
    if (!nameProperty || (!ts.isStringLiteral(nameProperty.initializer) && !ts.isNoSubstitutionTemplateLiteral(nameProperty.initializer))) {
      throw new Error(`Release check cannot statically inspect tools[${index}].name; expected a string literal.`);
    }
    return nameProperty.initializer.text;
  });
}
