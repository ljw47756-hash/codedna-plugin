# CodeDNA 0.2.0 Release Checklist

## Kernel Verification

- [ ] Run `npm test` from `mcp-server`.
- [ ] Run `npm run smoke` and confirm the four-tool lifecycle.
- [ ] Run `npm run benchmark:kernel` and confirm 10,000-gene local p95 is at most 500 ms.
- [ ] Run `npm run test:host-blackbox` only after installing the release candidate.
- [ ] Confirm ordinary Codex work makes zero CodeDNA calls and does not change storage.
- [ ] Confirm continuous inheritance makes one pre-edit expression call, no write calls, and no post-task calls.

## Plugin Surface

- [ ] `.codex-plugin/plugin.json` base version is `0.2.0`.
- [ ] `skills/` contains only `codedna-project-genetics`.
- [ ] MCP exposes only `codedna_express_genes`, `codedna_observe_project`, `codedna_propose_mutation`, and `codedna_decide_mutation`.
- [ ] Startup and tool listing create no files.
- [ ] Current docs describe project genetic memory only.
- [ ] The plugin validator passes.

## Package And Mirror

- [ ] `mcp-server/dist` contains only `server.js`.
- [ ] Root and generated marketplace mirror hashes match.
- [ ] Root and mirror manifest versions match exactly.
- [ ] `.agents/plugins/marketplace.json` still points to `./plugins/codedna-plugin`.
- [ ] `node_modules`, local data, raw transcripts, credentials, private project content, and personal paths are absent.
- [ ] The local marketplace cachebuster is newer than the installed candidate.

## Genetic Semantics

- [ ] Observation and legacy import create phenotype evidence only.
- [ ] Proposals are inert and immutable.
- [ ] Only an exact decision changes effective genes.
- [ ] Stale heads and replayed decisions fail closed.
- [ ] Expression is deterministic, bounded, scan-free, network-free, and read-only.
- [ ] Recovery acquires the writer lock and creates no phenotype observation.
- [ ] Sensitive payloads are rejected without echoing secrets.
- [ ] Erasure removes only the authorized payload closure and preserves causal tombstones.

## Installed Acceptance

- [ ] Preserve the installed `0.1.14` cache for rollback until acceptance completes.
- [ ] Install `0.2.0+codex.<UTC>` from `codedna-local`.
- [ ] Open a new Codex task and confirm one skill plus four tools are visible.
- [ ] Run ordinary and continuous-inheritance black-box scenarios.
- [ ] Confirm `codex plugin list` and `codex mcp list` show the intended release.
- [ ] Do not merge, push, or restore the remote marketplace source until the user chooses the integration path.
