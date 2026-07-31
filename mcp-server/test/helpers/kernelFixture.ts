import { createHash, randomUUID } from "node:crypto";
import {
  appendFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join, relative } from "node:path";
import { canonicalJson, sha256Canonical } from "../../src/kernel/canonicalJson.js";
import { KERNEL_SCHEMA_VERSION } from "../../src/kernel/constants.js";
import {
  LedgerStore,
  type AppendEventResult,
  type LedgerFailpoint
} from "../../src/kernel/ledger.js";
import { MutationService } from "../../src/kernel/mutationService.js";
import {
  initializeProjectIdentity,
  projectStorageRoot,
  type ProjectIdentityDependencies
} from "../../src/kernel/projectIdentity.js";
import { reduceKernelState } from "../../src/kernel/reducers.js";
import type {
  ExpressionIndex,
  KernelIndexPaths,
  KernelState,
  PayloadEnvelope,
  PhenotypeIndex,
  ProjectMarker
} from "../../src/kernel/types.js";

const DEFAULT_PROJECT_ID = "11111111-1111-4111-8111-111111111111";
const DEFAULT_NOW = "2026-07-16T00:00:00.000Z";

export interface KernelFixture {
  workspace_root: string;
  project_root: string;
  data_root: string;
  cleanup: () => Promise<void>;
}

export interface InitializedKernelFixture extends KernelFixture {
  marker: ProjectMarker;
  storage_root: string;
  ledger: () => LedgerStore;
  clear_failpoint: () => void;
  fail_once: (failpoint: LedgerFailpoint) => void;
  fail_index_rename_once: (ordinal: 1 | 2) => void;
  seed_one_event: () => Promise<AppendEventResult>;
  append_raw_ledger_text: (text: string, segment?: string) => Promise<void>;
  write_raw_ledger_segment: (segment: string, text: string) => Promise<void>;
  storage_digest: () => Promise<string>;
  quarantine_files: () => Promise<string[]>;
  payload_files: () => Promise<string[]>;
  write_orphan_payload: (value?: unknown) => Promise<{ hash: string; path: string }>;
  lock_artifacts: () => Promise<string[]>;
  paths: () => KernelIndexPaths;
  write_expression_index: (index: ExpressionIndex) => Promise<void>;
  write_phenotype_index: (index: PhenotypeIndex) => Promise<void>;
}

export interface InitializedGenomeFixture extends InitializedKernelFixture {
  mutations: () => MutationService;
  head_hash: () => Promise<string>;
  state: () => Promise<KernelState>;
  all_storage_text: () => Promise<string>;
}

export async function createKernelFixture(): Promise<KernelFixture> {
  const workspaceRoot = await mkdtemp(join(tmpdir(), "codedna-kernel-"));
  const projectRoot = join(workspaceRoot, "project");
  await mkdir(projectRoot);
  let cleaned = false;

  return {
    workspace_root: workspaceRoot,
    project_root: projectRoot,
    data_root: join(workspaceRoot, "data"),
    cleanup: async () => {
      if (cleaned) return;
      cleaned = true;
      await rm(workspaceRoot, { recursive: true, force: true });
    }
  };
}

export async function initializedKernelFixture(options: {
  continuous_inheritance?: boolean;
  agents_content?: string | null;
  project_id?: string;
  now?: string;
  fail_once?: LedgerFailpoint;
  index_rename_fail_once?: 1 | 2;
} = {}): Promise<InitializedKernelFixture> {
  const fixture = await createKernelFixture();
  const agentsContent = options.agents_content === undefined
    ? "# Existing instructions\n"
    : options.agents_content;

  try {
    if (agentsContent !== null) {
      await writeFile(join(fixture.project_root, "AGENTS.md"), agentsContent, "utf8");
    }
    const deps: ProjectIdentityDependencies = {
      random_uuid: () => options.project_id ?? DEFAULT_PROJECT_ID,
      now: () => options.now ?? DEFAULT_NOW
    };
    const marker = await initializeProjectIdentity({
      project_root: fixture.project_root,
      continuous_inheritance: options.continuous_inheritance ?? false
    }, deps);
    const storageRoot = projectStorageRoot(fixture.data_root, marker.project_id);
    let pendingFailpoint = options.fail_once ?? null;
    let pendingIndexFailure = options.index_rename_fail_once ?? null;
    let indexRenameAttempt = 0;
    const createLedger = (withFailpoint = true): LedgerStore => new LedgerStore({
      project_storage_root: storageRoot,
      project_id: marker.project_id,
      index_file_operations: {
        rename: async (source, target) => {
          if (pendingIndexFailure !== null) {
            indexRenameAttempt += 1;
            if (indexRenameAttempt === pendingIndexFailure) {
              pendingIndexFailure = null;
              indexRenameAttempt = 0;
              throw new Error("INJECTED_INDEX_FAILURE");
            }
          }
          await rename(source, target);
        }
      },
      ...(withFailpoint
        ? {
            failpoint: async (name) => {
              if (pendingFailpoint !== name) return;
              pendingFailpoint = null;
              throw new Error(`INJECTED_FAILURE:${name}`);
            }
          }
        : {})
    });

    return {
      ...fixture,
      marker,
      storage_root: storageRoot,
      ledger: () => createLedger(),
      clear_failpoint: () => {
        pendingFailpoint = null;
      },
      fail_once: (failpoint) => {
        pendingFailpoint = failpoint;
      },
      fail_index_rename_once: (ordinal) => {
        pendingIndexFailure = ordinal;
        indexRenameAttempt = 0;
      },
      seed_one_event: async () => {
        const store = createLedger(false);
        const head = await store.readHead();
        return store.append({
          event_type: "project_initialized",
          payload: { marker: "fixture" },
          expected_head: head?.event_hash ?? null,
          git_anchor: null
        });
      },
      append_raw_ledger_text: async (text, segment = "events-000001.jsonl") => {
        const ledgerDirectory = join(storageRoot, "ledger");
        await mkdir(ledgerDirectory, { recursive: true });
        await appendFile(join(ledgerDirectory, segment), text, "utf8");
      },
      write_raw_ledger_segment: async (segment, text) => {
        const ledgerDirectory = join(storageRoot, "ledger");
        await mkdir(ledgerDirectory, { recursive: true });
        await writeFile(join(ledgerDirectory, segment), text, "utf8");
      },
      storage_digest: () => digestStorage(storageRoot),
      quarantine_files: () => listFiles(join(storageRoot, "quarantine")),
      payload_files: () => listFiles(join(storageRoot, "payloads")),
      write_orphan_payload: async (value = { orphan: true }) => {
        const envelope: PayloadEnvelope<unknown> = {
          payload_id: randomUUID(),
          schema_version: KERNEL_SCHEMA_VERSION,
          value
        };
        const hash = sha256Canonical(envelope);
        const payloadDirectory = join(storageRoot, "payloads");
        const path = join(payloadDirectory, `${hash}.json`);
        await mkdir(payloadDirectory, { recursive: true });
        await writeFile(path, `${canonicalJson(envelope)}\n`, "utf8");
        return { hash, path };
      },
      lock_artifacts: async () => (
        await listNames(storageRoot)
      ).filter((name) => name.startsWith("project.lock")),
      paths: () => ({ project_storage_root: storageRoot }),
      write_expression_index: async (index) => {
        const directory = join(storageRoot, "indexes");
        await mkdir(directory, { recursive: true });
        await writeFile(
          join(directory, "expression-v1.json"),
          `${canonicalJson(index)}\n`,
          "utf8"
        );
      },
      write_phenotype_index: async (index) => {
        const directory = join(storageRoot, "indexes");
        await mkdir(directory, { recursive: true });
        await writeFile(
          join(directory, "phenotype-v1.json"),
          `${canonicalJson(index)}\n`,
          "utf8"
        );
      }
    };
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }
}

export async function initializedGenomeFixture(options: {
  continuous_inheritance?: boolean;
  agents_content?: string | null;
  project_id?: string;
  now?: string;
  fail_once?: LedgerFailpoint;
  index_rename_fail_once?: 1 | 2;
} = {}): Promise<InitializedGenomeFixture> {
  const fixture = await initializedKernelFixture(options);
  try {
    await fixture.seed_one_event();
    return {
      ...fixture,
      mutations: () => new MutationService({
        ledger: fixture.ledger(),
        project_id: fixture.marker.project_id
      }),
      head_hash: async () => {
        const head = await fixture.ledger().readHead();
        if (!head) throw new Error("Fixture ledger head is missing.");
        return head.event_hash;
      },
      state: async () => {
        const ledger = fixture.ledger();
        const events = await ledger.readCommittedEvents();
        return reduceKernelState(events, async (hash) => (await ledger.readPayload(hash)).value);
      },
      all_storage_text: async () => {
        const contents = await Promise.all(
          (await recursiveFiles(fixture.storage_root)).map((path) => readFile(path, "utf8"))
        );
        return contents.join("\n");
      }
    };
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }
}

async function digestStorage(root: string): Promise<string> {
  const hash = createHash("sha256");
  for (const path of await recursiveFiles(root)) {
    hash.update(relative(root, path).replaceAll("\\", "/"));
    hash.update("\0");
    hash.update(await readFile(path));
    hash.update("\0");
  }
  return hash.digest("hex");
}

async function recursiveFiles(root: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return [];
    throw error;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) files.push(...await recursiveFiles(path));
    else files.push(path);
  }
  return files.sort();
}

async function listFiles(root: string): Promise<string[]> {
  return (await recursiveFiles(root)).sort((left, right) => (
    basename(left).localeCompare(basename(right))
  ));
}

async function listNames(root: string): Promise<string[]> {
  try {
    return (await readdir(root)).sort();
  } catch (error) {
    if (isNodeError(error, "ENOENT")) return [];
    throw error;
  }
}

function isNodeError(error: unknown, code: string): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error && error.code === code;
}
