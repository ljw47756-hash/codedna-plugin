import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const mirrorRoot = join(packageRoot, "plugins", "codedna-plugin");

test("plugin exposes exactly one project-genetics skill", async () => {
  assert.deepEqual(await skillDirectoryNames(packageRoot), ["codedna-project-genetics"]);
  const skill = await readFile(
    join(packageRoot, "skills", "codedna-project-genetics", "SKILL.md"),
    "utf8"
  );
  assert.match(skill, /codedna_express_genes/);
  assert.match(skill, /Do not call observation or mutation tools automatically after a task/i);
  assert.match(skill, /reject requests for ongoing or automatic observation/i);
  assert.match(skill, /conflict[\s\S]*stop before editing and await user resolution/i);
  assert.doesNotMatch(
    skill,
    /codedna_run_full_workflow|codedna_route_capabilities|task pack|pairing score/i
  );
});

test("manifest positions CodeDNA as project genetic memory only", async () => {
  const manifest = JSON.parse(await readFile(join(packageRoot, ".codex-plugin", "plugin.json"), "utf8"));
  assert.equal(manifest.version.split("+")[0], "0.2.0");
  assert.match(manifest.interface.longDescription, /project genetic memory/i);
  assert.doesNotMatch(
    JSON.stringify(manifest.interface),
    /full_genome|genome_assist|audit|capability routing/i
  );
  const prompts = manifest.interface.defaultPrompt.join("\n");
  for (const action of ["initialize", "express", "observe", "remember", "supersede", "revoke", "erase"]) {
    assert.match(prompts, new RegExp(action, "i"));
  }
});

test("marketplace mirror exposes the same one-skill genetic surface", async () => {
  assert.deepEqual(await skillDirectoryNames(mirrorRoot), ["codedna-project-genetics"]);
  const rootManifest = JSON.parse(
    await readFile(join(packageRoot, ".codex-plugin", "plugin.json"), "utf8")
  );
  const mirrorManifest = JSON.parse(
    await readFile(join(mirrorRoot, ".codex-plugin", "plugin.json"), "utf8")
  );
  assert.equal(rootManifest.version, mirrorManifest.version);
  assert.equal(rootManifest.version.split("+")[0], "0.2.0");
});

test("current user documentation describes genetics without retired workflows", async () => {
  const files = [
    "README.md",
    "docs/INSTALL_WINDOWS.md",
    "docs/TROUBLESHOOTING.md",
    "docs/WORKFLOW_EXAMPLES.md"
  ];
  const documentation = (await Promise.all(files.map((path) => (
    readFile(join(packageRoot, path), "utf8")
  )))).join("\n");
  for (const tool of [
    "codedna_express_genes",
    "codedna_observe_project",
    "codedna_propose_mutation",
    "codedna_decide_mutation"
  ]) {
    assert.match(documentation, new RegExp(tool));
  }
  assert.doesNotMatch(documentation, /codedna_run_full_workflow|codedna_route_capabilities/i);
  assert.doesNotMatch(documentation, /full_genome|genome_assist|pairing score|task pack/i);
  assert.doesNotMatch(documentation, /register CodeDNA as local MCP|config\.toml/i);
  assert.match(documentation, /ordinary Codex work[^\n]*zero CodeDNA calls/i);
});

async function skillDirectoryNames(root: string): Promise<string[]> {
  const names: string[] = [];
  for (const entry of await readdir(join(root, "skills"), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    try {
      await access(join(root, "skills", entry.name, "SKILL.md"));
      names.push(entry.name);
    } catch {
      // Empty deleted directories are not part of the Git or plugin surface.
    }
  }
  return names.sort();
}
