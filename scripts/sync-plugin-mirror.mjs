import { createHash } from "node:crypto";
import { copyFile, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const defaultPackageRoot = resolve(scriptRoot, "..");

export const MIRROR_SOURCE_FILES = [
  ".codex-plugin/plugin.json",
  ".mcp.json",
  "CHANGELOG.md",
  "LICENSE",
  "README.md",
  "RELEASE_CHECKLIST.md",
  "assets/icon.png",
  "docs/INSTALL_WINDOWS.md",
  "docs/TROUBLESHOOTING.md",
  "docs/WORKFLOW_EXAMPLES.md",
  "mcp-server/dist/server.js",
  "mcp-server/package.json",
  "skills/codedna-project-genetics/SKILL.md"
].sort();

export async function syncPluginMirror(packageRoot = defaultPackageRoot) {
  const root = resolve(packageRoot);
  const mirrorRoot = resolve(root, "plugins", "codedna-plugin");
  assertMirrorTarget(root, mirrorRoot);
  await assertOrdinaryDirectory(join(root, "plugins"), "mirror parent");
  await assertRemovableMirror(mirrorRoot);

  for (const relativePath of MIRROR_SOURCE_FILES) {
    const source = join(root, ...relativePath.split("/"));
    const stat = await lstat(source);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error(`Mirror source must be an ordinary file: ${relativePath}`);
    }
  }

  await rm(mirrorRoot, { recursive: true, force: true });
  await mkdir(mirrorRoot, { recursive: true });

  const files = [];
  for (const relativePath of MIRROR_SOURCE_FILES) {
    const source = join(root, ...relativePath.split("/"));
    const destination = join(mirrorRoot, ...relativePath.split("/"));
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(source, destination);
    const bytes = await readFile(destination);
    files.push({
      path: relativePath,
      bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex")
    });
  }

  const manifest = { schema: "mirror.v1", files };
  await writeFile(
    join(mirrorRoot, ".mirror-sha256.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );
  return { mirrorRoot, files: files.length };
}

function assertMirrorTarget(packageRoot, mirrorRoot) {
  const expected = resolve(packageRoot, "plugins", "codedna-plugin");
  const normalized = (value) => process.platform === "win32" ? value.toLowerCase() : value;
  if (normalized(mirrorRoot) !== normalized(expected)) {
    throw new Error(`Refusing to replace unexpected mirror target: ${mirrorRoot}`);
  }
  if (relative(packageRoot, mirrorRoot).replaceAll("\\", "/") !== "plugins/codedna-plugin") {
    throw new Error(`Mirror target escaped package root: ${mirrorRoot}`);
  }
}

async function assertOrdinaryDirectory(path, label) {
  const stat = await lstat(path);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`${label} must be an ordinary directory: ${path}`);
  }
}

async function assertRemovableMirror(path) {
  try {
    const stat = await lstat(path);
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Error(`Mirror target must be an ordinary directory: ${path}`);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await syncPluginMirror();
  console.log(JSON.stringify({ ok: true, files: result.files, mirror: "plugins/codedna-plugin" }));
}
