import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const activationGate =
  /only after the user affirmatively selects or requests CodeDNA, or when an existing project policy explicitly requires CodeDNA/i;
const expectedSkillNames = [
  "bug-repair",
  "code-review",
  "codedna-orchestrator",
  "codex-task-pack",
  "memory-evolution",
  "pairing-review",
  "requirement-capture",
  "reverse-analysis",
  "test-planner"
] as const;
type CodeDnaMode = "genome_assist" | "audit" | "full_genome";

async function readPackageFile(relativePath: string, root = packageRoot): Promise<string> {
  return readFile(path.join(root, relativePath), "utf8");
}

async function currentSkillNames(root = packageRoot): Promise<string[]> {
  const entries = await readdir(path.join(root, "skills"), { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function skillFile(skillName: string): string {
  return path.join("skills", skillName, "SKILL.md");
}

function assertExactSkillInventory(actual: readonly string[], label: string): void {
  assert.deepEqual(
    [...actual].sort(),
    [...expectedSkillNames].sort(),
    `${label} must contain exactly the nine shipped CodeDNA skills`
  );
}

function assertMatchingSkillInventories(rootNames: readonly string[], mirrorNames: readonly string[]): void {
  const missingFromMirror = rootNames.filter((name) => !mirrorNames.includes(name)).sort();
  const mirrorOnly = mirrorNames.filter((name) => !rootNames.includes(name)).sort();
  assert.deepEqual(
    { missingFromMirror, mirrorOnly },
    { missingFromMirror: [], mirrorOnly: [] },
    "Root and mirror skill inventories must match in both directions"
  );
}

function assertAffirmativeModePrompt(prompt: string, mode: CodeDnaMode, label: string): void {
  assert.doesNotMatch(
    prompt,
    /\b(?:do not|don't|never)\s+(?:use|run|select|request|invoke|activate|enable)\s+CodeDNA\b/i,
    `${label} must not opt out of CodeDNA`
  );
  assert.match(
    prompt,
    new RegExp(`^\\s*(?:Use|Run|Select|Request|Invoke|Activate|Enable)\\s+CodeDNA\\s+${mode}\\b`, "i"),
    `${label} must affirmatively select CodeDNA ${mode}`
  );
}

function assertExplicitAuditReviewExamples(section: string, label: string): void {
  assert.match(section, /CodeDNA audit/i, `${label} must explicitly select CodeDNA audit`);
  const statements = section.split(/(?:\r?\n|[。.!?;；]\s*)/);
  const reviewPrompt = /(?:只)?审查这个\s*diff|\b(?:review|inspect|audit|analy[sz]e)\s+(?:this|the)\s+(?:Codex\s+)?(?:result|output|diff)\b/i;
  for (const statement of statements.filter((candidate) => reviewPrompt.test(candidate))) {
    assert.match(statement, /CodeDNA audit/i, `${label} contains a generic review prompt without explicit CodeDNA audit`);
  }
}

function frontmatter(skill: string): string {
  return skill.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
}

function whenToUse(skill: string): string {
  return skill.match(/## when_to_use\s*([\s\S]*?)(?=\r?\n## )/i)?.[1].trim() ?? "";
}

function readmeSection(readme: string, start: string, end: string): string {
  const startIndex = readme.indexOf(start);
  const endIndex = readme.indexOf(end, startIndex + start.length);
  assert.notEqual(startIndex, -1, `README is missing ${start}`);
  assert.notEqual(endIndex, -1, `README is missing ${end}`);
  return readme.slice(startIndex, endIndex);
}

function readmeFencedPromptBlocks(readme: string): string[] {
  return [...readme.matchAll(/```text\s*\r?\n([\s\S]*?)\r?\n```/gi)].map((match) => match[1]);
}

function assertReadmeActivationExamples(readme: string): void {
  const examples = readmeSection(readme, "## 常用触发方式", "## 第一次测试");
  const firstTest = readmeSection(readme, "## 第一次测试", "## 生成文件在哪里");
  const promptBlocks = readmeFencedPromptBlocks(readme);

  assert.ok(promptBlocks.length > 0, "README must contain fenced prompt blocks");
  assertExplicitAuditReviewExamples(promptBlocks.join("\n"), "README fenced prompt blocks");
  assert.match(examples, /native[\s\S]{0,160}原生 Codex[\s\S]{0,160}(?:不要(?:使用|调用)?|不使用|不调用) CodeDNA/i);
  assert.match(examples, /CodeDNA genome_assist/i);
  assertExplicitAuditReviewExamples(examples, "README common trigger examples");
  assert.match(examples, /CodeDNA full_genome/i);
  assert.match(examples, /preauthorized_local_research[\s\S]{0,160}CodeDNA genome_assist/i);
  assert.match(firstTest, /native Codex[\s\S]{0,120}(?:Do not|Don't) use CodeDNA/i);
  assert.match(firstTest, /CodeDNA genome_assist/i);
}

test("all current-package skills require affirmative CodeDNA activation before specialized direct use", async () => {
  const skillNames = await currentSkillNames();
  assertExactSkillInventory(skillNames, "Current package skill inventory");

  for (const skillName of skillNames) {
    const relativePath = skillFile(skillName);
    const skill = await readPackageFile(relativePath);
    const metadata = frontmatter(skill);
    const usage = whenToUse(skill);

    assert.match(metadata, activationGate, `${relativePath} frontmatter must state the CodeDNA activation gate`);
    assert.match(metadata, /Use directly for|Use directly to/i, `${relativePath} frontmatter must preserve specialized direct use`);
    assert.match(usage, activationGate, `${relativePath} when_to_use must state the CodeDNA activation gate`);
    assert.match(
      usage,
      /Within that selected CodeDNA mode/i,
      `${relativePath} when_to_use must scope specialized use to the selected CodeDNA mode`
    );
  }
});

test("affirmative prompt assertion accepts selections and rejects negative opt-out pressure", () => {
  assert.doesNotThrow(() => assertAffirmativeModePrompt("Use CodeDNA genome_assist for this task.", "genome_assist", "positive fixture"));
  assert.doesNotThrow(() => assertAffirmativeModePrompt("Run CodeDNA audit on this diff.", "audit", "positive fixture"));

  const negativeFixtures: ReadonlyArray<readonly [string, CodeDnaMode]> = [
    ["Do not use CodeDNA genome_assist for this task.", "genome_assist"],
    ["Don't run CodeDNA audit on this diff.", "audit"],
    ["Use native Codex; never activate CodeDNA full_genome.", "full_genome"],
    ["Use CodeDNA genome_assist for this task, then do not use CodeDNA genome_assist.", "genome_assist"]
  ];
  for (const [prompt, mode] of negativeFixtures) {
    assert.throws(() => assertAffirmativeModePrompt(prompt, mode, "negative fixture"));
  }
});

test("README audit assertion rejects generic review pressure even beside a positive example", () => {
  assert.doesNotThrow(() =>
    assertExplicitAuditReviewExamples("使用 CodeDNA audit 只审查这个 diff，不要继续开发。", "positive fixture")
  );
  assert.throws(() =>
    assertExplicitAuditReviewExamples(
      "使用 CodeDNA audit 审查上面的输出。\n只审查这个 diff，不要继续开发。",
      "mixed Chinese fixture"
    )
  );
  assert.throws(() =>
    assertExplicitAuditReviewExamples(
      "Use CodeDNA audit on the first result.\nReview this Codex result against my original request.",
      "mixed English fixture"
    )
  );
});

test("README activation assertion rejects a generic fenced review prompt after first test", () => {
  const readmeWithLateGenericReview = `## 常用触发方式

\`\`\`text
保持 native：只使用原生 Codex，不调用 CodeDNA。
\`\`\`
\`\`\`text
使用 CodeDNA genome_assist 提取项目基因。
\`\`\`
\`\`\`text
使用 CodeDNA audit 只审查这个 diff。
\`\`\`
\`\`\`text
使用 CodeDNA full_genome 运行完整链路。
\`\`\`
\`\`\`text
这是 preauthorized_local_research。使用 CodeDNA genome_assist 规范化意图。
\`\`\`

## 第一次测试

\`\`\`text
Use native Codex only. Do not use CodeDNA.
\`\`\`
\`\`\`text
Use CodeDNA genome_assist for this task.
\`\`\`
\`\`\`text
只审查这个 diff，不要继续开发。
\`\`\`

## 生成文件在哪里
`;

  assert.throws(() => assertReadmeActivationExamples(readmeWithLateGenericReview));
});

test("skill inventory assertions reject deletions and mirror-only additions", () => {
  assert.doesNotThrow(() => assertExactSkillInventory(expectedSkillNames, "positive fixture"));
  assert.doesNotThrow(() => assertMatchingSkillInventories(expectedSkillNames, expectedSkillNames));
  assert.throws(() => assertExactSkillInventory(expectedSkillNames.slice(1), "missing-skill fixture"));
  assert.throws(() => assertMatchingSkillInventories(expectedSkillNames, expectedSkillNames.slice(1)));
  assert.throws(() => assertMatchingSkillInventories(expectedSkillNames, [...expectedSkillNames, "mirror-only-skill"]));
});

test("default prompts explicitly select CodeDNA genome assist, audit, full genome, or later research", async () => {
  const manifest = JSON.parse(await readPackageFile(path.join(".codex-plugin", "plugin.json"))) as {
    interface?: { defaultPrompt?: unknown };
  };
  const prompts = manifest.interface?.defaultPrompt;
  assert.ok(Array.isArray(prompts), "Manifest defaultPrompt must be an array");
  assert.ok(prompts.length >= 4, "Manifest must include the three CodeDNA modes and a later research prompt");
  assert.ok(prompts.every((prompt) => typeof prompt === "string"), "Every default prompt must be text");
  assertAffirmativeModePrompt(prompts[0], "genome_assist", "First default prompt");
  assertAffirmativeModePrompt(prompts[1], "audit", "Second default prompt");
  assertAffirmativeModePrompt(prompts[2], "full_genome", "Third default prompt");
  for (const [index, prompt] of prompts.entries()) {
    const mode = prompt.match(/\bCodeDNA\s+(genome_assist|audit|full_genome)\b/i)?.[1] as CodeDnaMode | undefined;
    assert.ok(mode, `Default prompt ${index + 1} must name a CodeDNA mode`);
    assertAffirmativeModePrompt(prompt, mode, `Default prompt ${index + 1}`);
  }
  assert.ok(
    prompts.slice(3).some((prompt) => /CodeDNA/i.test(prompt) && /preauthorized_local_research|authorized local research/i.test(prompt)),
    "Authorized local research must remain a later explicit CodeDNA prompt"
  );
  assert.doesNotMatch(prompts.slice(0, 3).join("\n"), /^(?:Fix|Analyze|Review) this (?:coding task|request|Codex result)/im);
});

test("README examples explicitly distinguish native execution from each selected CodeDNA mode", async () => {
  const readme = await readPackageFile("README.md");
  assertReadmeActivationExamples(readme);
});

test("repository mirror matches modified current-package policy files when present", async (t) => {
  const mirrorRoot = path.join(packageRoot, "plugins", "codedna-plugin");
  try {
    await access(mirrorRoot);
  } catch {
    t.skip("Standalone package has no repository mirror");
    return;
  }

  const rootSkillNames = await currentSkillNames();
  const mirrorSkillNames = await currentSkillNames(mirrorRoot);
  assertExactSkillInventory(rootSkillNames, "Repository root skill inventory");
  assertExactSkillInventory(mirrorSkillNames, "Repository mirror skill inventory");
  assertMatchingSkillInventories(rootSkillNames, mirrorSkillNames);

  const files = [
    path.join(".codex-plugin", "plugin.json"),
    "README.md",
    ...rootSkillNames.map(skillFile),
    path.join("mcp-server", "test", "nativeFirstActivation.test.ts")
  ];
  for (const relativePath of files) {
    assert.equal(
      await readPackageFile(relativePath, mirrorRoot),
      await readPackageFile(relativePath),
      `${relativePath} must match the repository mirror byte-for-byte`
    );
  }
});
