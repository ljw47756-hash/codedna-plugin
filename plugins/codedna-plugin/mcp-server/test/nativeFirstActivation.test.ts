import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const activationGate =
  /only after the user affirmatively selects or requests CodeDNA, or when an existing project policy explicitly requires CodeDNA/i;

async function readPackageFile(relativePath: string, root = packageRoot): Promise<string> {
  return readFile(path.join(root, relativePath), "utf8");
}

async function currentSkillFiles(root = packageRoot): Promise<string[]> {
  const entries = await readdir(path.join(root, "skills"), { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join("skills", entry.name, "SKILL.md"))
    .sort();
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

test("all current-package skills require affirmative CodeDNA activation before specialized direct use", async () => {
  const skillFiles = await currentSkillFiles();
  assert.ok(skillFiles.length > 0, "Expected at least one current-package skill");

  for (const skillFile of skillFiles) {
    const skill = await readPackageFile(skillFile);
    const metadata = frontmatter(skill);
    const usage = whenToUse(skill);

    assert.match(metadata, activationGate, `${skillFile} frontmatter must state the CodeDNA activation gate`);
    assert.match(metadata, /Use directly for|Use directly to/i, `${skillFile} frontmatter must preserve specialized direct use`);
    assert.match(usage, activationGate, `${skillFile} when_to_use must state the CodeDNA activation gate`);
    assert.match(
      usage,
      /Within that selected CodeDNA mode/i,
      `${skillFile} when_to_use must scope specialized use to the selected CodeDNA mode`
    );
  }
});

test("default prompts explicitly select CodeDNA genome assist, audit, full genome, or later research", async () => {
  const manifest = JSON.parse(await readPackageFile(path.join(".codex-plugin", "plugin.json"))) as {
    interface?: { defaultPrompt?: unknown };
  };
  const prompts = manifest.interface?.defaultPrompt;
  assert.ok(Array.isArray(prompts), "Manifest defaultPrompt must be an array");
  assert.ok(prompts.length >= 4, "Manifest must include the three CodeDNA modes and a later research prompt");
  assert.ok(prompts.every((prompt) => typeof prompt === "string" && /CodeDNA/i.test(prompt)), "Every default prompt must explicitly select CodeDNA");
  assert.match(prompts[0], /CodeDNA[\s\S]*genome_assist/i);
  assert.match(prompts[1], /CodeDNA[\s\S]*audit/i);
  assert.match(prompts[2], /CodeDNA[\s\S]*full_genome/i);
  assert.ok(
    prompts.slice(3).some((prompt) => /CodeDNA/i.test(prompt) && /preauthorized_local_research|authorized local research/i.test(prompt)),
    "Authorized local research must remain a later explicit CodeDNA prompt"
  );
  assert.doesNotMatch(prompts.slice(0, 3).join("\n"), /^(?:Fix|Analyze|Review) this (?:coding task|request|Codex result)/im);
});

test("README examples explicitly distinguish native execution from each selected CodeDNA mode", async () => {
  const readme = await readPackageFile("README.md");
  const examples = readmeSection(readme, "## 常用触发方式", "## 第一次测试");
  const firstTest = readmeSection(readme, "## 第一次测试", "## 生成文件在哪里");

  assert.match(examples, /native[\s\S]{0,160}原生 Codex[\s\S]{0,160}(?:不要(?:使用|调用)?|不使用|不调用) CodeDNA/i);
  assert.match(examples, /CodeDNA genome_assist/i);
  assert.match(examples, /CodeDNA audit/i);
  assert.match(examples, /CodeDNA full_genome/i);
  assert.match(examples, /preauthorized_local_research[\s\S]{0,160}CodeDNA genome_assist/i);
  assert.match(firstTest, /native Codex[\s\S]{0,120}(?:Do not|Don't) use CodeDNA/i);
  assert.match(firstTest, /CodeDNA genome_assist/i);
});

test("repository mirror matches modified current-package policy files when present", async (t) => {
  const mirrorRoot = path.join(packageRoot, "plugins", "codedna-plugin");
  try {
    await access(mirrorRoot);
  } catch {
    t.skip("Standalone package has no repository mirror");
    return;
  }

  const files = [
    path.join(".codex-plugin", "plugin.json"),
    "README.md",
    ...(await currentSkillFiles()),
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
