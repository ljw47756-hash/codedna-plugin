import { randomUUID } from "node:crypto";
import { lstat, mkdir, readFile, readdir, rename, rm, rmdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { KERNEL_SCHEMA_VERSION } from "./constants.js";
import type { ProjectMarker } from "./types.js";

const MARKER_RELATIVE_PATH = join(".codedna", "project.json");
const AGENTS_FILENAME = "AGENTS.md";
const IDENTITY_LOCK_FILENAME = ".codedna-project-identity.lock";
const IDENTITY_RECOVERY_GATE_FILENAME = `${IDENTITY_LOCK_FILENAME}.recovery`;
const IDENTITY_RECOVERY_GATE_OWNER_PREFIX = ".owner.";
const IDENTITY_LOCK_WAIT_MS = 2_000;
const IDENTITY_LOCK_STALE_MS = 30_000;
const IDENTITY_LOCK_RETRY_MS = 10;
const INHERITANCE_START = "<!-- codedna:inheritance:start -->";
const INHERITANCE_END = "<!-- codedna:inheritance:end -->";
const RFC_UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const INHERITANCE_BLOCK = `<!-- codedna:inheritance:start -->
For substantive implementation in this project, call codedna_express_genes once before editing. Skip questions and trivial text-only changes. Do not call other CodeDNA tools unless explicitly requested.
<!-- codedna:inheritance:end -->`;

export interface InitializeProjectIdentityInput {
  project_root: string;
  continuous_inheritance?: boolean;
}

export interface ProjectIdentityDependencies {
  random_uuid: () => string;
  now: () => string;
  file_operations?: Partial<ProjectIdentityFileOperations>;
}

export interface ProjectIdentityFileOperations {
  rename: (source: string, target: string) => Promise<void>;
}

export interface ProjectIdentityOperationDependencies {
  file_operations?: Partial<ProjectIdentityFileOperations>;
}

interface AgentsUpdate {
  path: string;
  content: Buffer;
  prior: { exists: true; content: Buffer } | { exists: false };
}

interface IdentityLock {
  path: string;
  token: string;
}

interface IdentityRecoveryGate {
  path: string;
  ownerPath: string;
  token: string;
}

interface LockFileSnapshot {
  birthtimeMs: number;
  ctimeMs: number;
  dev: number;
  ino: number;
  mtimeMs: number;
  size: number;
}

type IdentityLockInspection =
  | { state: "active" }
  | { state: "missing" }
  | { state: "retry" }
  | { state: "stale"; content: string; snapshot: LockFileSnapshot };

export function resolveKernelDataRoot(env: NodeJS.ProcessEnv, home: string): string {
  if (env.CODEDNA_DATA_DIR) return resolve(env.CODEDNA_DATA_DIR);
  const local = env.LOCALAPPDATA || join(home, "AppData", "Local");
  return join(local, "CodeDNA", "kernel");
}

export function projectStorageRoot(dataRoot: string, projectId: string): string {
  return join(resolve(dataRoot), "projects", projectId);
}

export async function readProjectMarker(projectRoot: string): Promise<ProjectMarker | null> {
  const target = markerPath(projectRoot);
  let raw: string;
  try {
    raw = await readFile(target, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return null;
    throw new Error(`Failed to read project marker ${target}: ${messageFrom(error)}`, { cause: error });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid project marker ${target}: malformed JSON.`, { cause: error });
  }
  return validateProjectMarker(parsed, target);
}

export async function initializeProjectIdentity(
  input: InitializeProjectIdentityInput,
  deps: Partial<ProjectIdentityDependencies> = {}
): Promise<ProjectMarker> {
  const projectRoot = resolve(input.project_root);
  const fileOperations = resolveFileOperations(deps);

  return withIdentityLock(projectRoot, fileOperations, async () => {
    const existing = await readProjectMarker(projectRoot);
    const continuousInheritance = input.continuous_inheritance
      ?? existing?.continuous_inheritance
      ?? false;
    const agentsUpdate = await prepareAgentsUpdate(projectRoot, continuousInheritance);

    let marker: ProjectMarker;
    if (existing) {
      marker = existing.continuous_inheritance === continuousInheritance
        ? existing
        : { ...existing, continuous_inheritance: continuousInheritance };
    } else {
      marker = validateProjectMarker({
        schema_version: KERNEL_SCHEMA_VERSION,
        project_id: (deps.random_uuid ?? randomUUID)(),
        continuous_inheritance: continuousInheritance,
        created_at: (deps.now ?? (() => new Date().toISOString()))()
      }, markerPath(projectRoot));
    }

    await applyIdentityUpdate(
      projectRoot,
      marker,
      !existing || marker !== existing,
      existing === null,
      agentsUpdate,
      fileOperations
    );
    return marker;
  });
}

export async function setContinuousInheritance(
  projectRoot: string,
  enabled: boolean,
  deps: ProjectIdentityOperationDependencies = {}
): Promise<ProjectMarker> {
  const resolvedProjectRoot = resolve(projectRoot);
  const fileOperations = resolveFileOperations(deps);
  return withIdentityLock(resolvedProjectRoot, fileOperations, async () => {
    const current = await readProjectMarker(resolvedProjectRoot);
    if (!current) {
      throw new Error(`CodeDNA project is not initialized at ${resolvedProjectRoot}.`);
    }

    const agentsUpdate = await prepareAgentsUpdate(resolvedProjectRoot, enabled);
    const marker = current.continuous_inheritance === enabled
      ? current
      : { ...current, continuous_inheritance: enabled };

    await applyIdentityUpdate(
      resolvedProjectRoot,
      marker,
      marker !== current,
      false,
      agentsUpdate,
      fileOperations
    );
    return marker;
  });
}

function markerPath(projectRoot: string): string {
  return join(resolve(projectRoot), MARKER_RELATIVE_PATH);
}

function validateProjectMarker(value: unknown, target: string): ProjectMarker {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Invalid project marker ${target}: expected an object.`);
  }
  const marker = value as Record<string, unknown>;
  if (marker.schema_version !== KERNEL_SCHEMA_VERSION) {
    throw new Error(`Invalid project marker ${target}: schema_version must be ${KERNEL_SCHEMA_VERSION}.`);
  }
  if (typeof marker.project_id !== "string" || !RFC_UUID_PATTERN.test(marker.project_id)) {
    throw new Error(`Invalid project marker ${target}: project_id must be an RFC-style UUID.`);
  }
  if (typeof marker.continuous_inheritance !== "boolean") {
    throw new Error(`Invalid project marker ${target}: continuous_inheritance must be boolean.`);
  }
  if (typeof marker.created_at !== "string" || marker.created_at.length === 0) {
    throw new Error(`Invalid project marker ${target}: created_at must be a nonempty string.`);
  }
  return {
    schema_version: KERNEL_SCHEMA_VERSION,
    project_id: marker.project_id,
    continuous_inheritance: marker.continuous_inheritance,
    created_at: marker.created_at
  };
}

async function writeProjectMarker(
  projectRoot: string,
  marker: ProjectMarker,
  createDirectory: boolean,
  fileOperations: ProjectIdentityFileOperations
): Promise<void> {
  const target = markerPath(projectRoot);
  const directory = dirname(target);

  if (createDirectory) {
    await mkdir(directory, { recursive: true });
  }
  await writeAtomicFile(
    target,
    Buffer.from(`${JSON.stringify(marker, null, 2)}\n`, "utf8"),
    `project marker ${target}`,
    fileOperations
  );
}

async function prepareAgentsUpdate(projectRoot: string, enabled: boolean): Promise<AgentsUpdate | null> {
  const target = join(projectRoot, AGENTS_FILENAME);
  let content: Buffer | null;
  try {
    content = await readFile(target);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) {
      content = null;
    } else {
      throw new Error(`Failed to read ${target}: ${messageFrom(error)}`, { cause: error });
    }
  }

  if (content === null) {
    return enabled
      ? { path: target, content: Buffer.from(INHERITANCE_BLOCK, "utf8"), prior: { exists: false } }
      : null;
  }

  const managedRange = locateManagedRange(content, target);
  let nextContent: Buffer;
  if (managedRange) {
    nextContent = enabled
      ? Buffer.concat([
          content.subarray(0, managedRange.start),
          Buffer.from(INHERITANCE_BLOCK, "utf8"),
          content.subarray(managedRange.end)
        ])
      : Buffer.concat([content.subarray(0, managedRange.start), content.subarray(managedRange.end)]);
  } else {
    nextContent = enabled
      ? Buffer.concat([content, Buffer.from(INHERITANCE_BLOCK, "utf8")])
      : content;
  }

  return nextContent.equals(content)
    ? null
    : { path: target, content: nextContent, prior: { exists: true, content } };
}

function locateManagedRange(content: Buffer, target: string): { start: number; end: number } | null {
  const startDelimiter = Buffer.from(INHERITANCE_START, "utf8");
  const endDelimiter = Buffer.from(INHERITANCE_END, "utf8");
  const starts = indexesOf(content, startDelimiter);
  const ends = indexesOf(content, endDelimiter);
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length !== 1 || ends.length !== 1 || starts[0] >= ends[0]) {
    throw new Error(`Cannot update ${target}: malformed or duplicate managed inheritance delimiters.`);
  }
  return { start: starts[0], end: ends[0] + endDelimiter.length };
}

function indexesOf(content: Buffer, needle: Buffer): number[] {
  const indexes: number[] = [];
  let offset = 0;
  while (offset <= content.length - needle.length) {
    const index = content.indexOf(needle, offset);
    if (index === -1) break;
    indexes.push(index);
    offset = index + needle.length;
  }
  return indexes;
}

async function applyIdentityUpdate(
  projectRoot: string,
  marker: ProjectMarker,
  markerNeedsWrite: boolean,
  createMarkerDirectory: boolean,
  agentsUpdate: AgentsUpdate | null,
  fileOperations: ProjectIdentityFileOperations
): Promise<void> {
  if (agentsUpdate) {
    await writeAgentsUpdate(agentsUpdate, fileOperations);
  }
  if (!markerNeedsWrite) return;

  try {
    await writeProjectMarker(projectRoot, marker, createMarkerDirectory, fileOperations);
  } catch (markerError) {
    if (!agentsUpdate) throw markerError;

    try {
      await rollbackAgentsUpdate(agentsUpdate, fileOperations);
    } catch (rollbackError) {
      throw new Error(
        `${messageFrom(markerError)}; AGENTS rollback failed: ${messageFrom(rollbackError)}`,
        { cause: markerError }
      );
    }
    throw markerError;
  }
}

async function writeAgentsUpdate(
  update: AgentsUpdate,
  fileOperations: ProjectIdentityFileOperations
): Promise<void> {
  await writeAtomicFile(update.path, update.content, update.path, fileOperations);
}

async function rollbackAgentsUpdate(
  update: AgentsUpdate,
  fileOperations: ProjectIdentityFileOperations
): Promise<void> {
  if (update.prior.exists) {
    await writeAtomicFile(update.path, update.prior.content, update.path, fileOperations);
    return;
  }

  try {
    await rm(update.path, { force: true });
  } catch (error) {
    throw new Error(`Failed to remove ${update.path}: ${messageFrom(error)}`, { cause: error });
  }
}

async function writeAtomicFile(
  target: string,
  content: Buffer,
  subject: string,
  fileOperations: ProjectIdentityFileOperations
): Promise<void> {
  const temporary = join(dirname(target), `.${basename(target)}.${process.pid}.${randomUUID()}.tmp`);

  try {
    await writeFile(temporary, content, { flag: "wx" });
    await fileOperations.rename(temporary, target);
  } catch (error) {
    try {
      await rm(temporary, { force: true });
    } catch (cleanupError) {
      throw new Error(
        `Failed to write ${subject}: ${messageFrom(error)}; temporary cleanup failed: ${messageFrom(cleanupError)}`,
        { cause: error }
      );
    }
    throw new Error(`Failed to write ${subject}: ${messageFrom(error)}`, { cause: error });
  }
}

function resolveFileOperations(
  deps: ProjectIdentityOperationDependencies
): ProjectIdentityFileOperations {
  return {
    rename: deps.file_operations?.rename ?? rename
  };
}

async function withIdentityLock<T>(
  projectRoot: string,
  fileOperations: ProjectIdentityFileOperations,
  action: () => Promise<T>
): Promise<T> {
  const lock = await acquireIdentityLock(projectRoot, fileOperations);
  let operationError: unknown;

  try {
    return await action();
  } catch (error) {
    operationError = error;
    throw error;
  } finally {
    try {
      await releaseIdentityLock(lock);
    } catch (cleanupError) {
      if (operationError) {
        throw new Error(
          `${messageFrom(operationError)}; identity lock cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: operationError }
        );
      }
      throw cleanupError;
    }
  }
}

async function acquireIdentityLock(
  projectRoot: string,
  fileOperations: ProjectIdentityFileOperations
): Promise<IdentityLock> {
  const target = join(projectRoot, IDENTITY_LOCK_FILENAME);
  const token = randomUUID();
  const deadline = Date.now() + IDENTITY_LOCK_WAIT_MS;
  const content = JSON.stringify({ token, pid: process.pid, acquired_at: new Date().toISOString() });

  while (true) {
    const lock = await tryCreateIdentityLock(target, token, content);
    if (lock) return lock;

    const recovered = await recoverStaleIdentityLock(
      projectRoot,
      target,
      token,
      content,
      deadline,
      fileOperations
    );
    if (recovered) return recovered;

    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new Error(`Timed out waiting for project identity lock ${target}.`);
    }
    await delay(Math.min(IDENTITY_LOCK_RETRY_MS, remaining));
  }
}

async function tryCreateIdentityLock(
  target: string,
  token: string,
  content: string
): Promise<IdentityLock | null> {
  try {
    await writeFile(target, content, { encoding: "utf8", flag: "wx" });
    return { path: target, token };
  } catch (error) {
    if (isIdentityContentionError(error)) return null;
    throw new Error(`Failed to acquire project identity lock ${target}: ${messageFrom(error)}`, { cause: error });
  }
}

async function recoverStaleIdentityLock(
  projectRoot: string,
  target: string,
  token: string,
  content: string,
  deadline: number,
  fileOperations: ProjectIdentityFileOperations
): Promise<IdentityLock | null> {
  const gate = await acquireIdentityRecoveryGate(projectRoot, deadline, fileOperations);
  if (!gate) return null;
  let recoveryError: unknown;

  try {
    while (Date.now() <= deadline) {
      const observed = await inspectIdentityLock(target);
      if (observed.state === "missing") {
        return await tryCreateIdentityLock(target, token, content);
      }
      if (observed.state === "active") return null;
      if (observed.state === "retry") {
        if (!await delayBeforeDeadline(deadline)) return null;
        continue;
      }

      const current = await inspectIdentityLock(target);
      if (current.state === "missing") {
        return await tryCreateIdentityLock(target, token, content);
      }
      if (current.state === "active") return null;
      if (current.state === "retry") {
        if (!await delayBeforeDeadline(deadline)) return null;
        continue;
      }
      if (!sameStaleLock(observed, current)) continue;

      try {
        await rm(target);
      } catch (error) {
        if (isNodeError(error, "ENOENT")) {
          return await tryCreateIdentityLock(target, token, content);
        }
        if (isTransientWindowsContention(error)) {
          if (!await delayBeforeDeadline(deadline)) return null;
          continue;
        }
        throw new Error(`Failed to recover stale project identity lock ${target}: ${messageFrom(error)}`, {
          cause: error
        });
      }

      return await tryCreateIdentityLock(target, token, content);
    }
    return null;
  } catch (error) {
    recoveryError = error;
    throw error;
  } finally {
    try {
      await releaseIdentityRecoveryGate(gate);
    } catch (cleanupError) {
      if (recoveryError) {
        throw new Error(
          `${messageFrom(recoveryError)}; identity recovery gate cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: recoveryError }
        );
      }
      throw cleanupError;
    }
  }
}

async function inspectIdentityLock(target: string): Promise<IdentityLockInspection> {
  let before;
  try {
    before = snapshotLockFile(await stat(target));
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error)) return { state: "retry" };
    throw new Error(`Failed to inspect project identity lock ${target}: ${messageFrom(error)}`, { cause: error });
  }
  if (Date.now() - before.mtimeMs < IDENTITY_LOCK_STALE_MS) return { state: "active" };

  let content: string;
  try {
    content = await readFile(target, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error)) return { state: "retry" };
    throw new Error(`Failed to read project identity lock ${target}: ${messageFrom(error)}`, { cause: error });
  }

  let after;
  try {
    after = snapshotLockFile(await stat(target));
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error)) return { state: "retry" };
    throw new Error(`Failed to inspect project identity lock ${target}: ${messageFrom(error)}`, { cause: error });
  }
  if (!sameLockSnapshot(before, after)) return { state: "retry" };
  if (Date.now() - after.mtimeMs < IDENTITY_LOCK_STALE_MS) return { state: "active" };
  return lockOwnerIsAlive(content)
    ? { state: "active" }
    : { state: "stale", content, snapshot: after };
}

async function acquireIdentityRecoveryGate(
  projectRoot: string,
  deadline: number,
  fileOperations: ProjectIdentityFileOperations
): Promise<IdentityRecoveryGate | null> {
  const target = join(projectRoot, IDENTITY_RECOVERY_GATE_FILENAME);
  const token = randomUUID();
  const ownerFilename = `${IDENTITY_RECOVERY_GATE_OWNER_PREFIX}${token}`;
  const content = JSON.stringify({ token, pid: process.pid, acquired_at: new Date().toISOString() });

  while (Date.now() <= deadline) {
    let targetMetadata: Awaited<ReturnType<typeof lstatLockPathOrNull>>;
    try {
      targetMetadata = await lstatLockPathOrNull(target);
    } catch (error) {
      if (isTransientWindowsContention(error)) {
        return null;
      } else {
        throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error)}`, {
          cause: error
        });
      }
    }
    if (targetMetadata) {
      if (!targetMetadata.isDirectory || targetMetadata.isSymbolicLink) {
        throw new Error(`Unsafe identity recovery gate ${target}: symbolic links and non-directories are forbidden.`);
      }
      if (await recoverStaleIdentityRecoveryGate(projectRoot, target, deadline)) continue;
      return null;
    }

    const stagingPath = join(
      projectRoot,
      `${IDENTITY_RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID()}`
    );
    const stagingOwnerPath = join(stagingPath, ownerFilename);
    try {
      await mkdir(stagingPath);
    } catch (error) {
      if (isNodeError(error, "EEXIST")) continue;
      if (isTransientWindowsContention(error)) return null;
      throw new Error(`Failed to stage identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
    }

    try {
      await writeFile(stagingOwnerPath, content, { encoding: "utf8", flag: "wx" });
    } catch (error) {
      try {
        await cleanupIdentityRecoveryGateStaging(stagingPath, stagingOwnerPath, deadline);
      } catch (cleanupError) {
        throw new Error(
          `Failed to initialize identity recovery gate ${target}: ${messageFrom(error)}; staging cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: error }
        );
      }
      throw new Error(`Failed to initialize identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
    }

    try {
      await fileOperations.rename(stagingPath, target);
      return { path: target, ownerPath: join(target, ownerFilename), token };
    } catch (error) {
      try {
        await cleanupIdentityRecoveryGateStaging(stagingPath, stagingOwnerPath, deadline);
      } catch (cleanupError) {
        throw new Error(
          `Failed to publish identity recovery gate ${target}: ${messageFrom(error)}; staging cleanup failed: ${messageFrom(cleanupError)}`,
          { cause: error }
        );
      }
      if (isIdentityRecoveryGateContentionError(error)) {
        if (await recoverStaleIdentityRecoveryGate(projectRoot, target, deadline)) continue;
        return null;
      }
      throw new Error(`Failed to publish identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
    }
  }
  return null;
}

async function recoverStaleIdentityRecoveryGate(
  projectRoot: string,
  target: string,
  deadline: number
): Promise<boolean> {
  let observed: Awaited<ReturnType<typeof lstatLockPathOrNull>>;
  try {
    observed = await lstatLockPathOrNull(target);
  } catch (error) {
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
  }
  if (!observed) return true;
  if (!observed.isDirectory || observed.isSymbolicLink) {
    throw new Error(`Unsafe identity recovery gate ${target}: symbolic links and non-directories are forbidden.`);
  }
  if (Date.now() - observed.snapshot.mtimeMs < IDENTITY_LOCK_STALE_MS) return false;

  let entries: string[];
  try {
    entries = await readdir(target);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
  }

  if (entries.length === 0) {
    let current: Awaited<ReturnType<typeof lstatLockPathOrNull>>;
    try {
      current = await lstatLockPathOrNull(target);
    } catch (error) {
      if (isTransientWindowsContention(error)) return false;
      throw new Error(`Failed to inspect identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
    }
    if (!current) return true;
    if (!current.isDirectory || current.isSymbolicLink) {
      throw new Error(`Unsafe identity recovery gate ${target}: symbolic links and non-directories are forbidden.`);
    }
    if (
      !sameLockSnapshot(observed.snapshot, current.snapshot)
      || Date.now() - current.snapshot.mtimeMs < IDENTITY_LOCK_STALE_MS
    ) return false;
    return claimAndRemoveIdentityRecoveryGate(projectRoot, target, observed, null, deadline);
  }

  if (entries.length !== 1 || !entries[0].startsWith(IDENTITY_RECOVERY_GATE_OWNER_PREFIX)) {
    throw new Error(`Invalid identity recovery gate ${target}: unexpected recovery artifacts.`);
  }

  const ownerPath = join(target, entries[0]);
  const ownerBefore = await lstatLockPathOrNull(ownerPath);
  if (!ownerBefore) return true;
  if (!ownerBefore.isFile || ownerBefore.isSymbolicLink) {
    throw new Error(`Unsafe identity recovery gate owner ${ownerPath}: symbolic links and non-files are forbidden.`);
  }
  let owner: string;
  try {
    owner = await readFile(ownerPath, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to read identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
  }
  const ownerAfter = await lstatLockPathOrNull(ownerPath);
  if (!ownerAfter || !sameLockSnapshot(ownerBefore.snapshot, ownerAfter.snapshot)) return false;
  if (lockOwnerIsAlive(owner)) return false;

  let currentEntries: string[];
  let currentOwner: string;
  let current: Awaited<ReturnType<typeof lstatLockPathOrNull>>;
  let currentOwnerMetadata: Awaited<ReturnType<typeof lstatLockPathOrNull>>;
  try {
    current = await lstatLockPathOrNull(target);
    currentOwnerMetadata = await lstatLockPathOrNull(ownerPath);
    currentEntries = await readdir(target);
    currentOwner = await readFile(ownerPath, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to revalidate identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
  }
  if (
    !current
    || !currentOwnerMetadata
    || !current.isDirectory
    || current.isSymbolicLink
    || !currentOwnerMetadata.isFile
    || currentOwnerMetadata.isSymbolicLink
    || !sameLockSnapshot(observed.snapshot, current.snapshot)
    || !sameLockSnapshot(ownerAfter.snapshot, currentOwnerMetadata.snapshot)
    || Date.now() - current.snapshot.mtimeMs < IDENTITY_LOCK_STALE_MS
    || currentEntries.length !== 1
    || currentEntries[0] !== entries[0]
    || currentOwner !== owner
    || lockOwnerIsAlive(currentOwner)
  ) {
    return false;
  }

  return claimAndRemoveIdentityRecoveryGate(projectRoot, target, observed, {
    filename: entries[0],
    metadata: ownerAfter,
    content: owner
  }, deadline);
}

async function claimAndRemoveIdentityRecoveryGate(
  projectRoot: string,
  target: string,
  observed: Awaited<ReturnType<typeof lstatLockPathOrNull>> & {},
  owner: {
    filename: string;
    metadata: Awaited<ReturnType<typeof lstatLockPathOrNull>> & {};
    content: string;
  } | null,
  deadline: number
): Promise<boolean> {
  const claimed = join(
    projectRoot,
    `${IDENTITY_RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID()}`
  );
  try {
    await rename(target, claimed);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to claim identity recovery gate ${target}: ${messageFrom(error)}`, { cause: error });
  }

  const claimedMetadata = await lstatLockPathOrNull(claimed);
  if (
    !claimedMetadata
    || !claimedMetadata.isDirectory
    || claimedMetadata.isSymbolicLink
    || !sameLockIdentity(observed.snapshot, claimedMetadata.snapshot)
  ) return false;

  const claimedEntries = (await readdir(claimed)).sort();
  if (owner === null) {
    if (claimedEntries.length !== 0) return false;
  } else {
    if (claimedEntries.length !== 1 || claimedEntries[0] !== owner.filename) return false;
    const claimedOwnerPath = join(claimed, owner.filename);
    const claimedOwner = await lstatLockPathOrNull(claimedOwnerPath);
    if (
      !claimedOwner
      || !claimedOwner.isFile
      || claimedOwner.isSymbolicLink
      || !sameLockIdentity(owner.metadata.snapshot, claimedOwner.snapshot)
      || await readFile(claimedOwnerPath, "utf8") !== owner.content
    ) return false;
    if (!await removeIdentityRecoveryFile(claimedOwnerPath, deadline)) return false;
  }

  return removeIdentityRecoveryDirectory(claimed, deadline);
}

async function lstatLockPathOrNull(path: string): Promise<{
  snapshot: LockFileSnapshot;
  isDirectory: boolean;
  isFile: boolean;
  isSymbolicLink: boolean;
} | null> {
  try {
    const metadata = await lstat(path);
    return {
      snapshot: snapshotLockFile(metadata),
      isDirectory: metadata.isDirectory(),
      isFile: metadata.isFile(),
      isSymbolicLink: metadata.isSymbolicLink()
    };
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return null;
    throw error;
  }
}

async function removeIdentityRecoveryFile(path: string, deadline: number): Promise<boolean> {
  while (true) {
    try {
      await rm(path);
      return true;
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return true;
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      if (isTransientWindowsContention(error)) return false;
      throw error;
    }
  }
}

async function removeIdentityRecoveryDirectory(path: string, deadline: number): Promise<boolean> {
  while (true) {
    try {
      await rmdir(path);
      return true;
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return true;
      if (isNodeError(error, "ENOTEMPTY")) return false;
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      if (isTransientWindowsContention(error)) return false;
      throw error;
    }
  }
}

async function cleanupIdentityRecoveryGateStaging(
  stagingPath: string,
  ownerPath: string,
  deadline: number
): Promise<void> {
  while (true) {
    try {
      await rm(ownerPath, { force: true });
      break;
    } catch (error) {
      if (!isTransientWindowsContention(error) || !await delayBeforeDeadline(deadline)) throw error;
    }
  }
  while (true) {
    try {
      await rmdir(stagingPath);
      return;
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return;
      if (!isTransientWindowsContention(error) || !await delayBeforeDeadline(deadline)) throw error;
    }
  }
}

async function releaseIdentityRecoveryGate(gate: IdentityRecoveryGate): Promise<void> {
  const deadline = Date.now() + IDENTITY_LOCK_WAIT_MS;
  while (true) {
    let content: string;
    try {
      content = await readFile(gate.ownerPath, "utf8");
    } catch (error) {
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to read identity recovery gate ${gate.path} during cleanup: ${messageFrom(error)}`, {
        cause: error
      });
    }

    let token: unknown;
    try {
      token = (JSON.parse(content) as { token?: unknown }).token;
    } catch (error) {
      throw new Error(`Invalid identity recovery gate ${gate.path} during cleanup.`, { cause: error });
    }
    if (token !== gate.token) {
      throw new Error(`Identity recovery gate ownership changed before cleanup at ${gate.path}.`);
    }

    try {
      await rm(gate.ownerPath);
      break;
    } catch (error) {
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to clean identity recovery gate owner ${gate.path}: ${messageFrom(error)}`, {
        cause: error
      });
    }
  }

  while (true) {
    try {
      await rmdir(gate.path);
      return;
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return;
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to clean identity recovery gate ${gate.path}: ${messageFrom(error)}`, { cause: error });
    }
  }
}

function snapshotLockFile(value: {
  birthtimeMs: number;
  ctimeMs: number;
  dev: number;
  ino: number;
  mtimeMs: number;
  size: number;
}): LockFileSnapshot {
  return {
    birthtimeMs: value.birthtimeMs,
    ctimeMs: value.ctimeMs,
    dev: value.dev,
    ino: value.ino,
    mtimeMs: value.mtimeMs,
    size: value.size
  };
}

function sameStaleLock(
  left: Extract<IdentityLockInspection, { state: "stale" }>,
  right: Extract<IdentityLockInspection, { state: "stale" }>
): boolean {
  return left.content === right.content && sameLockSnapshot(left.snapshot, right.snapshot);
}

function sameLockSnapshot(left: LockFileSnapshot, right: LockFileSnapshot): boolean {
  return left.birthtimeMs === right.birthtimeMs
    && left.ctimeMs === right.ctimeMs
    && left.dev === right.dev
    && left.ino === right.ino
    && left.mtimeMs === right.mtimeMs
    && left.size === right.size;
}

function sameLockIdentity(left: LockFileSnapshot, right: LockFileSnapshot): boolean {
  return left.birthtimeMs === right.birthtimeMs
    && left.dev === right.dev
    && left.ino === right.ino;
}

async function delayBeforeDeadline(deadline: number): Promise<boolean> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return false;
  await delay(Math.min(IDENTITY_LOCK_RETRY_MS, remaining));
  return true;
}

function lockOwnerIsAlive(content: string): boolean {
  let pid: unknown;
  try {
    pid = (JSON.parse(content) as { pid?: unknown }).pid;
  } catch {
    return false;
  }
  if (!Number.isSafeInteger(pid) || (pid as number) <= 0) return false;

  try {
    process.kill(pid as number, 0);
    return true;
  } catch (error) {
    return !isNodeError(error, "ESRCH");
  }
}

async function releaseIdentityLock(lock: IdentityLock): Promise<void> {
  const deadline = Date.now() + IDENTITY_LOCK_WAIT_MS;
  while (true) {
    let content: string;
    try {
      content = await readFile(lock.path, "utf8");
    } catch (error) {
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to read project identity lock ${lock.path} during cleanup: ${messageFrom(error)}`, {
        cause: error
      });
    }

    let token: unknown;
    try {
      token = (JSON.parse(content) as { token?: unknown }).token;
    } catch (error) {
      throw new Error(`Invalid project identity lock ${lock.path} during cleanup.`, { cause: error });
    }
    if (token !== lock.token) {
      throw new Error(`Project identity lock ownership changed before cleanup at ${lock.path}.`);
    }

    try {
      await rm(lock.path);
      return;
    } catch (error) {
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to clean project identity lock ${lock.path}: ${messageFrom(error)}`, { cause: error });
    }
  }
}

function isIdentityContentionError(error: unknown): boolean {
  return isNodeError(error, "EEXIST") || isTransientWindowsContention(error);
}

function isIdentityRecoveryGateContentionError(error: unknown): boolean {
  return isIdentityContentionError(error) || isNodeError(error, "ENOTEMPTY");
}

function isTransientWindowsContention(error: unknown): boolean {
  return process.platform === "win32"
    && ["EACCES", "EBUSY", "EPERM"].includes((error as NodeJS.ErrnoException | null)?.code ?? "");
}

function isNodeError(error: unknown, code: string): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
