# CodeDNA

<p align="center">
  <img src="assets/icon.png" width="96" alt="CodeDNA icon" />
</p>

CodeDNA is a local project genetic-memory plugin for Codex. It preserves confirmed project rules as durable genes, expresses only the genes relevant to current work, and keeps their origin and lifecycle traceable across tasks.

It is deliberately thin. Codex still owns reasoning, planning, coding, testing, UI work, tool selection, and use of official or third-party plugins. CodeDNA does not control other plugins or repeat those jobs.

## Native Boundary

Ordinary Codex work makes zero CodeDNA calls. Installing or enabling the plugin does not scan a project, create storage, ask for confirmation, or slow down an unrelated task.

CodeDNA runs only when:

- the user explicitly requests a genetic-memory action; or
- the root `AGENTS.md` contains the managed continuous-inheritance block for substantive implementation.

Continuous inheritance performs at most one read-only `codedna_express_genes` call before covered edits. It never triggers automatic observation or mutation after the task.

## Genetic Model

```text
bounded observation -> inert mutation proposal -> explicit decision -> active gene
                                  |
                                  +-> reject / supersede / revoke / erase
```

The authoritative state is an append-only SHA-256 ledger. Each event binds the previous event hash. Disposable snapshots and expression indexes can be rebuilt from that ledger; they are never the authority.

Only `codedna_decide_mutation` changes effective genotype state. Project scans, legacy records, and proposals remain phenotype evidence until an exact decision is accepted.

## Four Tools

| Tool | Purpose | Writes effective genes? |
| --- | --- | --- |
| `codedna_express_genes` | Read relevant confirmed genes for one structured task context. | No; fully read-only. |
| `codedna_observe_project` | Initialize, record a bounded milestone, import legacy evidence, or explicitly recover storage. | No. |
| `codedna_propose_mutation` | Append an immutable introduce, supersede, revoke, or erase proposal. | No. |
| `codedna_decide_mutation` | Decide one exact pending proposal with current authority. | Yes, only for an accepted lifecycle decision. |

Expression is model-free, network-free, project-scan-free, deterministic, and bounded to 12 genes and 6,144 serialized bytes.

## Common Requests

Initialize a project and opt in to continuous inheritance:

```text
Initialize CodeDNA project genetics in this project and enable continuous inheritance.
```

Read the relevant genes without changing memory:

```text
Express the CodeDNA genes relevant to this authentication change, then let Codex implement it normally.
```

Persist a confirmed project rule:

```text
Remember this as a CodeDNA project gene: all authentication endpoints must preserve the existing error envelope.
```

Capture a milestone without activating inferred rules:

```text
Observe this project milestone in CodeDNA. Keep every discovered candidate inert.
```

Replace, revoke, or erase a gene by naming it and stating the desired lifecycle action. CodeDNA creates an exact proposal first and applies it only with current-turn authority.

## Storage

The repository stores identity and inheritance settings only:

```text
<project>\.codedna\project.json
```

Authoritative memory stays outside the repository by default:

```text
%LOCALAPPDATA%\CodeDNA\kernel\projects\<project-id>\ledger.jsonl
```

`CODEDNA_DATA_DIR` overrides the `CodeDNA\kernel` root. Do not commit stable storage, local project data, credentials, tokens, or private evidence.

## Install

Requirements: Windows or another Node-supported platform, Node.js 20+, and Codex plugin support.

```powershell
cd C:\path\to\codedna-plugin\mcp-server
npm ci
npm run build
```

Add the repository marketplace in Codex, install `codedna-plugin`, then open a new task so Codex reloads the one skill and four MCP tools. See [Windows installation](docs/INSTALL_WINDOWS.md) and [troubleshooting](docs/TROUBLESHOOTING.md).

## Privacy And Storage

- The kernel runs locally and has no model or network dependency.
- Sensitive payloads are rejected before durable storage.
- Gene erasure removes the authorized private payload closure while preserving an opaque causal tombstone.
- Startup and tool listing perform zero filesystem writes.
- Expression reads the marker, ledger head, index, and selected payloads only.

## Development

```powershell
cd mcp-server
npm test
npm run smoke
npm run benchmark:kernel
```

Release validation also runs the plugin validator, mirror verification, and the installed-host black-box scenarios described in [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).
