import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { KERNEL_SCHEMA_VERSION } from "./constants.js";
import type { ProjectMarker } from "./types.js";

const MARKER_RELATIVE_PATH = join(".codedna", "project.json");
const AGENTS_FILENAME = "AGENTS.md";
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
}

interface AgentsUpdate {
  path: string;
  content: string;
}

export function resolveKernelDataRoot(env: NodeJS.ProcessEnv, home: string): string {
  if (env.CODEDNA_DATA_DIR) return resolve(env.CODEDNA_DATA_DIR);
  const local = env.LOCALAPPDATA ? resolve(env.LOCALAPPDATA) : join(resolve(home), "AppData", "Local");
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

  if (!existing || marker !== existing) {
    await writeProjectMarker(projectRoot, marker, existing === null);
  }
  if (agentsUpdate) {
    await writeAgentsUpdate(agentsUpdate);
  }
  return marker;
}

export async function setContinuousInheritance(
  projectRoot: string,
  enabled: boolean
): Promise<ProjectMarker> {
  const resolvedProjectRoot = resolve(projectRoot);
  const existing = await readProjectMarker(resolvedProjectRoot);
  if (!existing) {
    throw new Error(`CodeDNA project is not initialized at ${resolvedProjectRoot}.`);
  }

  const agentsUpdate = await prepareAgentsUpdate(resolvedProjectRoot, enabled);
  const marker = existing.continuous_inheritance === enabled
    ? existing
    : { ...existing, continuous_inheritance: enabled };

  if (marker !== existing) {
    await writeProjectMarker(resolvedProjectRoot, marker, false);
  }
  if (agentsUpdate) {
    await writeAgentsUpdate(agentsUpdate);
  }
  return marker;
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
  createDirectory: boolean
): Promise<void> {
  const target = markerPath(projectRoot);
  const directory = dirname(target);
  const temporary = join(directory, `.project.json.${process.pid}.${randomUUID()}.tmp`);

  try {
    if (createDirectory) {
      await mkdir(directory, { recursive: true });
    }
    await writeFile(temporary, `${JSON.stringify(marker, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
    await rename(temporary, target);
  } catch (error) {
    try {
      await rm(temporary, { force: true });
    } catch (cleanupError) {
      throw new Error(
        `Failed to write project marker ${target}: ${messageFrom(error)}; temporary cleanup failed: ${messageFrom(cleanupError)}`,
        { cause: error }
      );
    }
    throw new Error(`Failed to write project marker ${target}: ${messageFrom(error)}`, { cause: error });
  }
}

async function prepareAgentsUpdate(projectRoot: string, enabled: boolean): Promise<AgentsUpdate | null> {
  const target = join(projectRoot, AGENTS_FILENAME);
  let content: string | null;
  try {
    content = await readFile(target, "utf8");
  } catch (error) {
    if (isNodeError(error, "ENOENT")) {
      content = null;
    } else {
      throw new Error(`Failed to read ${target}: ${messageFrom(error)}`, { cause: error });
    }
  }

  if (content === null) {
    return enabled ? { path: target, content: INHERITANCE_BLOCK } : null;
  }

  const managedRange = locateManagedRange(content, target);
  let nextContent: string;
  if (managedRange) {
    nextContent = enabled
      ? `${content.slice(0, managedRange.start)}${INHERITANCE_BLOCK}${content.slice(managedRange.end)}`
      : `${content.slice(0, managedRange.start)}${content.slice(managedRange.end)}`;
  } else {
    nextContent = enabled ? `${content}${INHERITANCE_BLOCK}` : content;
  }

  return nextContent === content ? null : { path: target, content: nextContent };
}

function locateManagedRange(content: string, target: string): { start: number; end: number } | null {
  const starts = indexesOf(content, INHERITANCE_START);
  const ends = indexesOf(content, INHERITANCE_END);
  if (starts.length === 0 && ends.length === 0) return null;
  if (starts.length !== 1 || ends.length !== 1 || starts[0] >= ends[0]) {
    throw new Error(`Cannot update ${target}: malformed or duplicate managed inheritance delimiters.`);
  }
  return { start: starts[0], end: ends[0] + INHERITANCE_END.length };
}

function indexesOf(content: string, needle: string): number[] {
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

async function writeAgentsUpdate(update: AgentsUpdate): Promise<void> {
  try {
    await writeFile(update.path, update.content, "utf8");
  } catch (error) {
    throw new Error(`Failed to write ${update.path}: ${messageFrom(error)}`, { cause: error });
  }
}

function isNodeError(error: unknown, code: string): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === code;
}

function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
