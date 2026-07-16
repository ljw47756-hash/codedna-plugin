import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  initializeProjectIdentity,
  type ProjectIdentityDependencies
} from "../../src/kernel/projectIdentity.js";
import type { ProjectMarker } from "../../src/kernel/types.js";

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
    return { ...fixture, marker };
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }
}
