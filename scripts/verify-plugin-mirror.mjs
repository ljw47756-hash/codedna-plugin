import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MIRROR_SOURCE_FILES } from "./sync-plugin-mirror.mjs";

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const defaultPackageRoot = resolve(scriptRoot, "..");

export async function verifyPluginMirror(
  packageRoot = defaultPackageRoot,
  mirrorRoot = join(resolve(packageRoot), "plugins", "codedna-plugin")
) {
  const root = resolve(packageRoot);
  const mirror = resolve(mirrorRoot);
  const expectedMirror = resolve(root, "plugins", "codedna-plugin");
  if (normalize(mirror) !== normalize(expectedMirror)) {
    throw new Error(`Unexpected mirror root: ${mirror}`);
  }

  await assertOrdinaryDirectory(root, "Package root");
  await assertOrdinaryDirectory(join(root, "plugins"), "Mirror parent");
  await assertOrdinaryDirectory(mirror, "Mirror root");
  const actualFiles = await listRelativeFiles(mirror);
  const expectedFiles = [...MIRROR_SOURCE_FILES, ".mirror-sha256.json"].sort();
  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
    throw new Error("Mirror contains a missing, unexpected, or mirror-only file.");
  }
  for (const path of MIRROR_SOURCE_FILES) {
    await assertOrdinarySourceFile(root, path);
  }

  const manifestPath = join(mirror, ".mirror-sha256.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assertExactKeys(manifest, ["files", "schema"], "mirror manifest");
  if (manifest.schema !== "mirror.v1" || !Array.isArray(manifest.files)) {
    throw new Error("Mirror manifest must use schema mirror.v1 with a files array.");
  }

  const paths = manifest.files.map((entry, index) => {
    assertExactKeys(entry, ["bytes", "path", "sha256"], `mirror file ${index}`);
    if (typeof entry.path !== "string" || !isSafeRelativePath(entry.path)) {
      throw new Error(`Unsafe mirror path at index ${index}.`);
    }
    if (!Number.isSafeInteger(entry.bytes) || entry.bytes < 0) {
      throw new Error(`Invalid byte size for ${entry.path}.`);
    }
    if (typeof entry.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(entry.sha256)) {
      throw new Error(`Invalid SHA-256 for ${entry.path}.`);
    }
    return entry.path;
  });
  if (JSON.stringify(paths) !== JSON.stringify(MIRROR_SOURCE_FILES)) {
    throw new Error("Mirror manifest file inventory is not the exact sorted release whitelist.");
  }

  for (const entry of manifest.files) {
    const parts = entry.path.split("/");
    const sourceBytes = await readFile(join(root, ...parts));
    const mirrorBytes = await readFile(join(mirror, ...parts));
    const sourceHash = sha256(sourceBytes);
    const mirrorHash = sha256(mirrorBytes);
    if (entry.bytes !== mirrorBytes.byteLength || entry.sha256 !== mirrorHash) {
      throw new Error(`Mirror manifest mismatch: ${entry.path}`);
    }
    if (sourceBytes.byteLength !== mirrorBytes.byteLength || sourceHash !== mirrorHash) {
      throw new Error(`Root and mirror differ: ${entry.path}`);
    }
  }

  return { ok: true, schema: "mirror.v1", files: manifest.files.length };
}

async function assertOrdinaryDirectory(path, label) {
  const stat = await lstat(path);
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error(`${label} must be an ordinary directory: ${path}`);
  }
}

async function assertOrdinarySourceFile(root, relativePath) {
  const parts = relativePath.split("/");
  let current = root;
  for (let index = 0; index < parts.length; index += 1) {
    current = join(current, parts[index]);
    const stat = await lstat(current);
    if (stat.isSymbolicLink()) {
      throw new Error(`Mirror source path contains a link: ${relativePath}`);
    }
    const isLast = index === parts.length - 1;
    if (isLast ? !stat.isFile() : !stat.isDirectory()) {
      throw new Error(`Mirror source path has an invalid entry: ${relativePath}`);
    }
  }
}

async function listRelativeFiles(root) {
  const files = [];
  const visit = async (directory) => {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`Mirror links are forbidden: ${path}`);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.push(relative(root, path).replaceAll("\\", "/"));
      else throw new Error(`Unsupported mirror entry: ${path}`);
    }
  };
  await visit(root);
  return files.sort();
}

function assertExactKeys(value, keys, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  const actual = Object.keys(value).sort();
  if (JSON.stringify(actual) !== JSON.stringify(keys)) {
    throw new Error(`${label} has unexpected fields.`);
  }
}

function isSafeRelativePath(path) {
  return path.length > 0
    && path === path.replaceAll("\\", "/")
    && !path.startsWith("/")
    && !/^[A-Za-z]:/.test(path)
    && path.split("/").every((part) => part.length > 0 && part !== "." && part !== "..");
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function normalize(path) {
  return process.platform === "win32" ? path.toLowerCase() : path;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  console.log(JSON.stringify(await verifyPluginMirror()));
}
