import { randomUUID } from "node:crypto";
import {
  mkdir,
  lstat,
  open,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  stat
} from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { LOCK_LEASE_MS } from "./constants.js";

const PROJECT_LOCK_FILENAME = "project.lock";
const RECOVERY_GATE_FILENAME = `${PROJECT_LOCK_FILENAME}.recovery`;
const RECOVERY_GATE_OWNER_PREFIX = ".owner.";
const PROJECT_LOCK_WAIT_MS = 2_000;
const PROJECT_LOCK_RETRY_MS = 10;
const RECOVERY_GATE_STALE_MS = 2_000;
const RECOVERY_STAGING_SCAN_LIMIT = 128;
const RECOVERY_STAGING_PATTERN = /^project\.lock\.recovery\.staging\.([1-9][0-9]*)\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const RECOVERY_OWNER_PATTERN = /^\.owner\.([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i;
const WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES = new Set([
  "EISDIR",
  "EINVAL",
  "ENOSYS",
  "ENOTSUP",
  "EPERM"
]);

interface ProjectLockOwner {
  pid: number;
  nonce: string;
  acquired_at: string;
  expires_at: string;
}

interface HeldProjectLock {
  path: string;
  nonce: string;
}

interface RecoveryGate {
  path: string;
  owner_path: string;
  token: string;
}

interface LockSnapshot {
  birthtimeMs: number;
  ctimeMs: number;
  dev: number;
  ino: number;
  mtimeMs: number;
  size: number;
}

type LockInspection =
  | { state: "missing" }
  | { state: "active" }
  | { state: "retry" }
  | { state: "stale"; raw: string; snapshot: LockSnapshot };

interface ProjectLockFileHandle {
  writeFile(data: string, encoding: BufferEncoding): Promise<void>;
  sync(): Promise<void>;
  close(): Promise<void>;
}

export interface ProjectLockFileOperations {
  open: (path: string, flags: string) => Promise<ProjectLockFileHandle>;
  rm: (path: string, options?: { force?: boolean }) => Promise<void>;
}

export interface ProjectLockOptions {
  file_operations?: Partial<ProjectLockFileOperations>;
}

export class ProjectLock {
  readonly project_storage_root: string;
  private readonly lock_path: string;
  private readonly file_operations: ProjectLockFileOperations;

  constructor(projectStorageRoot: string, options: ProjectLockOptions = {}) {
    this.project_storage_root = resolve(projectStorageRoot);
    this.lock_path = resolveContainedPath(this.project_storage_root, PROJECT_LOCK_FILENAME);
    this.file_operations = {
      open: options.file_operations?.open ?? (async (path, flags) => open(path, flags)),
      rm: options.file_operations?.rm ?? (async (path, rmOptions) => rm(path, rmOptions))
    };
  }

  async withLock<T>(fn: () => Promise<T>): Promise<T> {
    const held = await this.acquire();
    let operationError: unknown;
    let operationFailed = false;

    try {
      return await fn();
    } catch (error) {
      operationError = error;
      operationFailed = true;
      throw error;
    } finally {
      try {
        await this.release(held);
      } catch (cleanupError) {
        if (operationFailed) {
          throw new Error(
            `${messageFrom(operationError)}; project lock cleanup failed: ${messageFrom(cleanupError)}`,
            { cause: operationError }
          );
        }
        throw cleanupError;
      }
    }
  }

  private async acquire(): Promise<HeldProjectLock> {
    await mkdir(this.project_storage_root, { recursive: true });
    const deadline = Date.now() + PROJECT_LOCK_WAIT_MS;

    while (true) {
      const held = await this.tryCreate();
      if (held) return held;

      const reclaimed = await this.tryReclaimExpired(deadline);
      if (reclaimed) return reclaimed;
      if (!await delayBeforeDeadline(deadline)) {
        throw new Error(`Timed out waiting for project lock ${this.lock_path}.`);
      }
    }
  }

  private async tryCreate(): Promise<HeldProjectLock | null> {
    const acquiredAt = new Date();
    const nonce = randomUUID();
    const owner: ProjectLockOwner = {
      pid: process.pid,
      nonce,
      acquired_at: acquiredAt.toISOString(),
      expires_at: new Date(acquiredAt.getTime() + LOCK_LEASE_MS).toISOString()
    };

    let handle;
    try {
      handle = await this.file_operations.open(this.lock_path, "wx");
    } catch (error) {
      if (isContentionError(error)) return null;
      throw new Error(`Failed to acquire project lock ${this.lock_path}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    let publicationError: unknown;
    try {
      await handle.writeFile(JSON.stringify(owner), "utf8");
      await handle.sync();
      await handle.close();
      return { path: this.lock_path, nonce };
    } catch (error) {
      publicationError = error;
    }

    const cleanupErrors: unknown[] = [];
    try {
      await handle.close();
    } catch (error) {
      cleanupErrors.push(error);
    }
    try {
      await this.file_operations.rm(this.lock_path, { force: true });
    } catch (error) {
      cleanupErrors.push(error);
    }
    throw errorWithCleanup(
      `Failed to publish project lock ${this.lock_path}`,
      publicationError,
      "project lock cleanup failed",
      cleanupErrors
    );
  }

  private async tryReclaimExpired(deadline: number): Promise<HeldProjectLock | null> {
    const gate = await acquireRecoveryGate(this.project_storage_root, deadline);
    if (!gate) return null;
    let recoveryError: unknown;

    try {
      while (Date.now() <= deadline) {
        const observed = await inspectLock(this.lock_path);
        if (observed.state === "missing") return this.tryCreate();
        if (observed.state === "active") return null;
        if (observed.state === "retry") {
          if (!await delayBeforeDeadline(deadline)) return null;
          continue;
        }

        const current = await inspectLock(this.lock_path);
        if (current.state === "missing") return this.tryCreate();
        if (current.state === "active") return null;
        if (current.state === "retry") {
          if (!await delayBeforeDeadline(deadline)) return null;
          continue;
        }
        if (!sameStaleLock(observed, current)) continue;

        try {
          await this.file_operations.rm(this.lock_path);
        } catch (error) {
          if (isNodeError(error, "ENOENT")) return this.tryCreate();
          if (isTransientWindowsContention(error)) {
            if (!await delayBeforeDeadline(deadline)) return null;
            continue;
          }
          throw new Error(
            `Failed to reclaim expired project lock ${this.lock_path}: ${messageFrom(error)}`,
            { cause: error }
          );
        }
        return this.tryCreate();
      }
      return null;
    } catch (error) {
      recoveryError = error;
      throw error;
    } finally {
      try {
        await releaseRecoveryGate(gate);
      } catch (cleanupError) {
        if (recoveryError) {
          throw new Error(
            `${messageFrom(recoveryError)}; project lock recovery gate cleanup failed: ${messageFrom(cleanupError)}`,
            { cause: recoveryError }
          );
        }
        throw cleanupError;
      }
    }
  }

  private async release(held: HeldProjectLock): Promise<void> {
    const deadline = Date.now() + PROJECT_LOCK_WAIT_MS;
    while (true) {
      let raw: string;
      try {
        raw = await readFile(held.path, "utf8");
      } catch (error) {
        if (isNodeError(error, "ENOENT")) return;
        if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
        throw new Error(`Failed to inspect owned project lock ${held.path}: ${messageFrom(error)}`, {
          cause: error
        });
      }

      const owner = parseOwner(raw);
      if (!owner || owner.nonce !== held.nonce) return;

      try {
        await this.file_operations.rm(held.path);
        return;
      } catch (error) {
        if (isNodeError(error, "ENOENT")) return;
        if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
        throw new Error(`Failed to release project lock ${held.path}: ${messageFrom(error)}`, {
          cause: error
        });
      }
    }
  }
}

async function inspectLock(path: string): Promise<LockInspection> {
  let before: LockSnapshot;
  try {
    before = snapshot(await stat(path));
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error)) return { state: "retry" };
    throw new Error(`Failed to inspect project lock ${path}: ${messageFrom(error)}`, { cause: error });
  }

  let raw: string;
  try {
    raw = await readFile(path, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error)) return { state: "retry" };
    throw new Error(`Failed to read project lock ${path}: ${messageFrom(error)}`, { cause: error });
  }

  let after: LockSnapshot;
  try {
    after = snapshot(await stat(path));
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return { state: "missing" };
    if (isTransientWindowsContention(error)) return { state: "retry" };
    throw new Error(`Failed to inspect project lock ${path}: ${messageFrom(error)}`, { cause: error });
  }
  if (!sameSnapshot(before, after)) return { state: "retry" };

  const owner = parseOwner(raw);
  if (owner) {
    if (Date.parse(owner.expires_at) > Date.now() || processIsAlive(owner.pid)) {
      return { state: "active" };
    }
    return { state: "stale", raw, snapshot: after };
  }
  if (Date.now() - after.mtimeMs <= LOCK_LEASE_MS) return { state: "active" };
  return { state: "stale", raw, snapshot: after };
}

async function reclaimStaleRecoveryGateStaging(root: string, deadline: number): Promise<boolean> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to scan project lock recovery staging: ${safeErrorCode(error)}`, {
      cause: error
    });
  }

  const candidates = entries
    .filter((entry) => RECOVERY_STAGING_PATTERN.test(entry.name))
    .sort((left, right) => left.name.localeCompare(right.name));
  for (let offset = 0; offset < candidates.length; offset += RECOVERY_STAGING_SCAN_LIMIT) {
    const batch = candidates.slice(offset, offset + RECOVERY_STAGING_SCAN_LIMIT);
    for (const entry of batch) {
      if (Date.now() > deadline) return false;
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      const match = RECOVERY_STAGING_PATTERN.exec(entry.name);
      const pid = match ? Number(match[1]) : Number.NaN;
      if (!Number.isSafeInteger(pid) || pid <= 0 || processIsAlive(pid)) continue;
      if (!await reclaimOneRecoveryStaging(
        root,
        resolveContainedPath(root, entry.name),
        pid,
        deadline
      )) return false;
    }
  }
  return true;
}

async function reclaimOneRecoveryStaging(
  root: string,
  staging: string,
  pid: number,
  deadline: number
): Promise<boolean> {
  try {
    return await reclaimOneRecoveryStagingAttempt(root, staging, pid, deadline);
  } catch (error) {
    if (isTransientWindowsContention(error)) return false;
    throw new Error(`Failed to reclaim project lock recovery staging: ${safeErrorCode(error)}`, {
      cause: error
    });
  }
}

async function reclaimOneRecoveryStagingAttempt(
  root: string,
  staging: string,
  pid: number,
  deadline: number
): Promise<boolean> {
  const observed = await lstatSnapshotOrNull(staging);
  if (!observed || !observed.is_directory || observed.is_symbolic_link) return true;
  if (Date.now() - observed.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS) return true;

  let entries: string[];
  try {
    entries = (await readdir(staging)).sort();
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    throw error;
  }
  if (entries.length === 0) {
    const current = await lstatSnapshotOrNull(staging);
    if (
      !current
      || !current.is_directory
      || current.is_symbolic_link
      || !sameSnapshot(observed.snapshot, current.snapshot)
      || Date.now() - current.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS
      || processIsAlive(pid)
    ) return true;
    let currentEntries: string[];
    try {
      currentEntries = await readdir(staging);
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return true;
      throw error;
    }
    if (currentEntries.length !== 0) return true;
    return claimAndRemoveRecoveryStaging(root, staging, observed, null, deadline);
  }

  if (entries.length !== 1) return true;
  const ownerMatch = RECOVERY_OWNER_PATTERN.exec(entries[0]);
  if (!ownerMatch) return true;
  const ownerPath = resolveContainedPath(staging, entries[0]);
  const ownerBefore = await lstatSnapshotOrNull(ownerPath);
  if (!ownerBefore || !ownerBefore.is_file || ownerBefore.is_symbolic_link) return true;
  let raw: string;
  try {
    raw = await readFile(ownerPath, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    throw error;
  }
  const ownerAfter = await lstatSnapshotOrNull(ownerPath);
  if (!ownerAfter || !sameSnapshot(ownerBefore.snapshot, ownerAfter.snapshot)) return true;
  const owner = parseRecoveryStagingOwner(raw);
  if (
    !owner
    || owner.token !== ownerMatch[1]
    || owner.pid !== pid
    || processIsAlive(owner.pid)
  ) return true;

  const current = await lstatSnapshotOrNull(staging);
  const currentOwner = await lstatSnapshotOrNull(ownerPath);
  let currentEntries: string[];
  let currentRaw: string;
  try {
    currentEntries = (await readdir(staging)).sort();
    currentRaw = await readFile(ownerPath, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    throw error;
  }
  if (
    !current
    || !currentOwner
    || !current.is_directory
    || current.is_symbolic_link
    || !currentOwner.is_file
    || currentOwner.is_symbolic_link
    || !sameSnapshot(observed.snapshot, current.snapshot)
    || !sameSnapshot(ownerAfter.snapshot, currentOwner.snapshot)
    || currentEntries.length !== 1
    || currentEntries[0] !== entries[0]
    || currentRaw !== raw
    || Date.now() - current.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS
    || processIsAlive(pid)
  ) return true;

  return claimAndRemoveRecoveryStaging(root, staging, observed, {
    basename: entries[0],
    metadata: ownerAfter,
    raw
  }, deadline);
}

async function claimAndRemoveRecoveryStaging(
  root: string,
  staging: string,
  observed: Awaited<ReturnType<typeof lstatSnapshotOrNull>> & {},
  owner: {
    basename: string;
    metadata: Awaited<ReturnType<typeof lstatSnapshotOrNull>> & {};
    raw: string;
  } | null,
  deadline: number
): Promise<boolean> {
  const claimed = resolveContainedPath(
    root,
    `${RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID()}`
  );
  while (true) {
    try {
      await rename(staging, claimed);
      break;
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return true;
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      if (isTransientWindowsContention(error)) return false;
      throw error;
    }
  }
  await syncProjectLockDirectory(root);

  const claimedMetadata = await lstatSnapshotOrNull(claimed);
  if (
    !claimedMetadata
    || !claimedMetadata.is_directory
    || claimedMetadata.is_symbolic_link
    || !sameFileIdentity(observed.snapshot, claimedMetadata.snapshot)
  ) return false;

  const claimedEntries = (await readdir(claimed)).sort();
  if (owner === null) {
    if (claimedEntries.length !== 0) return false;
  } else {
    if (claimedEntries.length !== 1 || claimedEntries[0] !== owner.basename) return false;
    const claimedOwnerPath = resolveContainedPath(claimed, owner.basename);
    const claimedOwner = await lstatSnapshotOrNull(claimedOwnerPath);
    if (
      !claimedOwner
      || !claimedOwner.is_file
      || claimedOwner.is_symbolic_link
      || !sameFileIdentity(owner.metadata.snapshot, claimedOwner.snapshot)
      || await readFile(claimedOwnerPath, "utf8") !== owner.raw
    ) return false;
    if (!await removeFileWithRetry(claimedOwnerPath, deadline)) return false;
  }

  if (!await removeEmptyDirectoryWithRetry(claimed, deadline)) return false;
  await syncProjectLockDirectory(root);
  return true;
}

function parseRecoveryStagingOwner(raw: string): {
  token: string;
  pid: number;
  acquired_at: string;
} | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const owner = value as Record<string, unknown>;
  if (Object.keys(owner).sort().join("\0") !== "acquired_at\0pid\0token") return null;
  if (typeof owner.token !== "string" || !RECOVERY_OWNER_PATTERN.test(`.owner.${owner.token}`)) {
    return null;
  }
  if (!Number.isSafeInteger(owner.pid) || Number(owner.pid) <= 0) return null;
  if (typeof owner.acquired_at !== "string" || !Number.isFinite(Date.parse(owner.acquired_at))) {
    return null;
  }
  return {
    token: owner.token,
    pid: Number(owner.pid),
    acquired_at: owner.acquired_at
  };
}

async function lstatSnapshotOrNull(path: string): Promise<{
  snapshot: LockSnapshot;
  is_directory: boolean;
  is_file: boolean;
  is_symbolic_link: boolean;
} | null> {
  try {
    const metadata = await lstat(path);
    return {
      snapshot: snapshot(metadata),
      is_directory: metadata.isDirectory(),
      is_file: metadata.isFile(),
      is_symbolic_link: metadata.isSymbolicLink()
    };
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return null;
    throw error;
  }
}

async function removeFileWithRetry(path: string, deadline: number): Promise<boolean> {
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

async function removeEmptyDirectoryWithRetry(path: string, deadline: number): Promise<boolean> {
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

async function syncProjectLockDirectory(path: string): Promise<void> {
  let handle;
  try {
    handle = await open(path, "r");
    await handle.sync();
  } catch (error) {
    if (!isUnsupportedWindowsDirectorySyncError(error)) throw error;
  } finally {
    await handle?.close();
  }
}

async function acquireRecoveryGate(root: string, deadline: number): Promise<RecoveryGate | null> {
  const target = resolveContainedPath(root, RECOVERY_GATE_FILENAME);
  const token = randomUUID();
  const ownerName = `${RECOVERY_GATE_OWNER_PREFIX}${token}`;
  const content = JSON.stringify({
    token,
    pid: process.pid,
    acquired_at: new Date().toISOString()
  });

  if (!await reclaimStaleRecoveryGateStaging(root, deadline)) return null;

  while (Date.now() <= deadline) {
    let targetMetadata: Awaited<ReturnType<typeof lstatSnapshotOrNull>>;
    try {
      targetMetadata = await lstatSnapshotOrNull(target);
    } catch (error) {
      if (isTransientWindowsContention(error)) return null;
      else throw new Error(`Failed to inspect project lock recovery gate ${target}: ${messageFrom(error)}`, {
        cause: error
      });
    }
    if (targetMetadata) {
      if (!targetMetadata.is_directory || targetMetadata.is_symbolic_link) {
        throw new Error(`Unsafe project lock recovery gate ${target}: symbolic links and non-directories are forbidden.`);
      }
      if (await recoverStaleRecoveryGate(root, target, deadline)) continue;
      return null;
    }

    const staging = resolveContainedPath(
      root,
      `${RECOVERY_GATE_FILENAME}.staging.${process.pid}.${randomUUID()}`
    );
    const stagingOwner = resolveContainedPath(staging, ownerName);
    try {
      await mkdir(staging);
      await writeGateOwner(stagingOwner, content);
    } catch (error) {
      await cleanupGateStaging(staging, stagingOwner, deadline, error);
      if (isContentionError(error)) return null;
      throw new Error(`Failed to stage project lock recovery gate ${target}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    try {
      await rename(staging, target);
      return {
        path: target,
        owner_path: resolveContainedPath(target, ownerName),
        token
      };
    } catch (error) {
      await cleanupGateStaging(staging, stagingOwner, deadline, error);
      if (isGateContentionError(error)) {
        if (await recoverStaleRecoveryGate(root, target, deadline)) continue;
        return null;
      }
      throw new Error(`Failed to publish project lock recovery gate ${target}: ${messageFrom(error)}`, {
        cause: error
      });
    }
  }
  return null;
}

async function writeGateOwner(path: string, content: string): Promise<void> {
  const handle = await open(path, "wx");
  let primaryError: unknown;
  try {
    await handle.writeFile(content, "utf8");
    await handle.sync();
  } catch (error) {
    primaryError = error;
  }
  try {
    await handle.close();
  } catch (cleanupError) {
    if (primaryError) {
      throw new Error(
        `${messageFrom(primaryError)}; recovery gate owner close failed: ${messageFrom(cleanupError)}`,
        { cause: primaryError }
      );
    }
    throw cleanupError;
  }
  if (primaryError) throw primaryError;
}

async function recoverStaleRecoveryGate(
  root: string,
  target: string,
  deadline: number
): Promise<boolean> {
  let observed: Awaited<ReturnType<typeof lstatSnapshotOrNull>>;
  try {
    observed = await lstatSnapshotOrNull(target);
  } catch (error) {
    if (isTransientWindowsContention(error)) return false;
    throw error;
  }
  if (!observed) return true;
  if (!observed.is_directory || observed.is_symbolic_link) {
    throw new Error(`Unsafe project lock recovery gate ${target}: symbolic links and non-directories are forbidden.`);
  }
  if (Date.now() - observed.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS) return false;

  let entries: string[];
  try {
    entries = await readdir(target);
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw error;
  }

  if (entries.length === 0) {
    const current = await lstatSnapshotOrNull(target);
    if (!current) return true;
    if (!current.is_directory || current.is_symbolic_link) {
      throw new Error(`Unsafe project lock recovery gate ${target}: symbolic links and non-directories are forbidden.`);
    }
    if (
      !sameSnapshot(observed.snapshot, current.snapshot)
      || Date.now() - current.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS
    ) return false;
    return claimAndRemoveRecoveryStaging(root, target, observed, null, deadline);
  }

  if (entries.length !== 1 || !entries[0].startsWith(RECOVERY_GATE_OWNER_PREFIX)) {
    throw new Error(`Invalid project lock recovery gate ${target}: unexpected artifacts.`);
  }
  const ownerPath = resolveContainedPath(target, entries[0]);
  const ownerBefore = await lstatSnapshotOrNull(ownerPath);
  if (!ownerBefore) return true;
  if (!ownerBefore.is_file || ownerBefore.is_symbolic_link) {
    throw new Error(`Unsafe project lock recovery gate owner ${ownerPath}: symbolic links and non-files are forbidden.`);
  }
  let raw: string;
  try {
    raw = await readFile(ownerPath, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw error;
  }
  const ownerAfter = await lstatSnapshotOrNull(ownerPath);
  if (!ownerAfter || !sameSnapshot(ownerBefore.snapshot, ownerAfter.snapshot)) return false;
  if (gateOwnerIsAlive(raw)) return false;

  let currentEntries: string[];
  let currentRaw: string;
  let current: Awaited<ReturnType<typeof lstatSnapshotOrNull>>;
  let currentOwner: Awaited<ReturnType<typeof lstatSnapshotOrNull>>;
  try {
    current = await lstatSnapshotOrNull(target);
    currentOwner = await lstatSnapshotOrNull(ownerPath);
    currentEntries = await readdir(target);
    currentRaw = await readFile(ownerPath, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return true;
    if (isTransientWindowsContention(error)) return false;
    throw error;
  }
  if (
    !current
    || !currentOwner
    || !current.is_directory
    || current.is_symbolic_link
    || !currentOwner.is_file
    || currentOwner.is_symbolic_link
    || !sameSnapshot(observed.snapshot, current.snapshot)
    || !sameSnapshot(ownerAfter.snapshot, currentOwner.snapshot)
    || Date.now() - current.snapshot.mtimeMs < RECOVERY_GATE_STALE_MS
    || currentEntries.length !== 1
    || currentEntries[0] !== entries[0]
    || currentRaw !== raw
    || gateOwnerIsAlive(currentRaw)
  ) return false;

  return claimAndRemoveRecoveryStaging(root, target, observed, {
    basename: entries[0],
    metadata: ownerAfter,
    raw
  }, deadline);
}

async function releaseRecoveryGate(gate: RecoveryGate): Promise<void> {
  const deadline = Date.now() + PROJECT_LOCK_WAIT_MS;
  while (true) {
    let raw: string;
    try {
      raw = await readFile(gate.owner_path, "utf8");
    } catch (error) {
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to read project lock recovery gate ${gate.path}: ${messageFrom(error)}`, {
        cause: error
      });
    }
    if (gateToken(raw) !== gate.token) {
      throw new Error(`Project lock recovery gate ownership changed at ${gate.path}.`);
    }
    try {
      await rm(gate.owner_path);
      break;
    } catch (error) {
      if (isTransientWindowsContention(error) && await delayBeforeDeadline(deadline)) continue;
      throw new Error(`Failed to remove project lock recovery gate owner: ${messageFrom(error)}`, {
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
      throw new Error(`Failed to remove project lock recovery gate: ${messageFrom(error)}`, {
        cause: error
      });
    }
  }
}

async function cleanupGateStaging(
  staging: string,
  ownerPath: string,
  deadline: number,
  primaryError: unknown
): Promise<void> {
  try {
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
        await rmdir(staging);
        return;
      } catch (error) {
        if (isNodeError(error, "ENOENT")) return;
        if (!isTransientWindowsContention(error) || !await delayBeforeDeadline(deadline)) throw error;
      }
    }
  } catch (cleanupError) {
    throw new Error(
      `${messageFrom(primaryError)}; project lock recovery staging cleanup failed: ${messageFrom(cleanupError)}`,
      { cause: primaryError }
    );
  }
}

function parseOwner(raw: string): ProjectLockOwner | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const owner = value as Record<string, unknown>;
  if (!Number.isSafeInteger(owner.pid) || Number(owner.pid) <= 0) return null;
  if (typeof owner.nonce !== "string" || owner.nonce.length === 0) return null;
  if (typeof owner.acquired_at !== "string" || !Number.isFinite(Date.parse(owner.acquired_at))) {
    return null;
  }
  if (typeof owner.expires_at !== "string" || !Number.isFinite(Date.parse(owner.expires_at))) {
    return null;
  }
  return {
    pid: Number(owner.pid),
    nonce: owner.nonce,
    acquired_at: owner.acquired_at,
    expires_at: owner.expires_at
  };
}

function gateOwnerIsAlive(raw: string): boolean {
  let pid: unknown;
  try {
    pid = (JSON.parse(raw) as { pid?: unknown }).pid;
  } catch {
    return false;
  }
  return Number.isSafeInteger(pid) && Number(pid) > 0 && processIsAlive(Number(pid));
}

function gateToken(raw: string): unknown {
  try {
    return (JSON.parse(raw) as { token?: unknown }).token;
  } catch {
    return undefined;
  }
}

function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return !isNodeError(error, "ESRCH");
  }
}

function snapshot(value: {
  birthtimeMs: number;
  ctimeMs: number;
  dev: number;
  ino: number;
  mtimeMs: number;
  size: number;
}): LockSnapshot {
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
  left: Extract<LockInspection, { state: "stale" }>,
  right: Extract<LockInspection, { state: "stale" }>
): boolean {
  return left.raw === right.raw && sameSnapshot(left.snapshot, right.snapshot);
}

function sameSnapshot(left: LockSnapshot, right: LockSnapshot): boolean {
  return left.birthtimeMs === right.birthtimeMs
    && left.ctimeMs === right.ctimeMs
    && left.dev === right.dev
    && left.ino === right.ino
    && left.mtimeMs === right.mtimeMs
    && left.size === right.size;
}

function sameFileIdentity(left: LockSnapshot, right: LockSnapshot): boolean {
  return left.birthtimeMs === right.birthtimeMs
    && left.dev === right.dev
    && left.ino === right.ino;
}

async function delayBeforeDeadline(deadline: number): Promise<boolean> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return false;
  await delay(Math.min(PROJECT_LOCK_RETRY_MS, remaining));
  return true;
}

function resolveContainedPath(root: string, name: string): string {
  const target = resolve(root, name);
  const relativePath = relative(root, target);
  if (
    relativePath === ""
    || relativePath === ".."
    || relativePath.startsWith(`..${sep}`)
    || isAbsolute(relativePath)
  ) {
    throw new Error(`Project lock path escapes storage root ${root}.`);
  }
  return target;
}

function isContentionError(error: unknown): boolean {
  return isNodeError(error, "EEXIST") || isTransientWindowsContention(error);
}

function isGateContentionError(error: unknown): boolean {
  return isContentionError(error) || isNodeError(error, "ENOTEMPTY");
}

function isTransientWindowsContention(error: unknown): boolean {
  return process.platform === "win32"
    && ["EACCES", "EBUSY", "EPERM"].includes(
      (error as NodeJS.ErrnoException | null)?.code ?? ""
    );
}

function isUnsupportedWindowsDirectorySyncError(error: unknown): boolean {
  return process.platform === "win32"
    && error instanceof Error
    && "code" in error
    && typeof error.code === "string"
    && WINDOWS_UNSUPPORTED_DIRECTORY_SYNC_CODES.has(error.code);
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function safeErrorCode(error: unknown): string {
  return error instanceof Error && "code" in error && typeof error.code === "string"
    ? error.code.slice(0, 32)
    : "UNKNOWN";
}

function errorWithCleanup(
  prefix: string,
  primaryError: unknown,
  cleanupLabel: string,
  cleanupErrors: unknown[]
): Error {
  const cleanupSuffix = cleanupErrors.length === 0
    ? ""
    : `; ${cleanupLabel}: ${cleanupErrors.map(messageFrom).join("; ")}`;
  return new Error(`${prefix}: ${messageFrom(primaryError)}${cleanupSuffix}`, {
    cause: primaryError
  });
}
