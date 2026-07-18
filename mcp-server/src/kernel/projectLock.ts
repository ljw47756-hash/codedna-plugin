import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { LOCK_LEASE_MS } from "./constants.js";

const PROJECT_LOCK_FILENAME = "project.lock";
const PROJECT_LOCK_WAIT_MS = 2_000;
const PROJECT_LOCK_RETRY_MS = 10;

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

      await this.tryReclaimExpired();
      const remaining = deadline - Date.now();
      if (remaining <= 0) {
        throw new Error(`Timed out waiting for project lock ${this.lock_path}.`);
      }
      await delay(Math.min(PROJECT_LOCK_RETRY_MS, remaining));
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
      if (isNodeError(error, "EEXIST")) return null;
      throw new Error(`Failed to acquire project lock ${this.lock_path}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    let publicationError: unknown;
    let publicationFailed = false;
    try {
      await handle.writeFile(JSON.stringify(owner), "utf8");
      await handle.sync();
      await handle.close();
      handle = undefined;
    } catch (error) {
      publicationError = error;
      publicationFailed = true;
    }

    if (!publicationFailed) {
      return { path: this.lock_path, nonce };
    }

    const cleanupErrors: unknown[] = [];
    if (handle) {
      try {
        await handle.close();
      } catch (error) {
        cleanupErrors.push(error);
      }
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

  private async tryReclaimExpired(): Promise<void> {
    let raw: string;
    try {
      raw = await readFile(this.lock_path, "utf8");
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return;
      throw new Error(`Failed to inspect project lock ${this.lock_path}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    const owner = parseOwner(raw);
    if (!owner || Date.parse(owner.expires_at) > Date.now()) return;

    const stalePath = resolveContainedPath(
      this.project_storage_root,
      `${PROJECT_LOCK_FILENAME}.stale.${process.pid}.${randomUUID()}`
    );
    try {
      await rename(this.lock_path, stalePath);
    } catch (error) {
      if (isNodeError(error, "ENOENT") || isNodeError(error, "EEXIST")) return;
      throw new Error(`Failed to reclaim expired project lock ${this.lock_path}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    try {
      await this.file_operations.rm(stalePath);
    } catch (error) {
      throw new Error(`Failed to remove expired project lock ${stalePath}: ${messageFrom(error)}`, {
        cause: error
      });
    }
  }

  private async release(held: HeldProjectLock): Promise<void> {
    let raw: string;
    try {
      raw = await readFile(held.path, "utf8");
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return;
      throw new Error(`Failed to inspect owned project lock ${held.path}: ${messageFrom(error)}`, {
        cause: error
      });
    }

    const owner = parseOwner(raw);
    if (!owner || owner.nonce !== held.nonce) return;

    try {
      await this.file_operations.rm(held.path);
    } catch (error) {
      if (isNodeError(error, "ENOENT")) return;
      throw new Error(`Failed to release project lock ${held.path}: ${messageFrom(error)}`, {
        cause: error
      });
    }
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

function resolveContainedPath(root: string, name: string): string {
  const target = resolve(root, name);
  const relativePath = relative(root, target);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new Error(`Project lock path escapes storage root ${root}.`);
  }
  return target;
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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
