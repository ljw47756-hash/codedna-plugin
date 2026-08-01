# CodeDNA Troubleshooting

## Codex CLI Returns Access Is Denied

The packaged Windows app executable may not be callable from PowerShell. Install or update CodeDNA through the Codex app plugin screen, then open a new task. This does not indicate that the plugin files are invalid.

## MCP Server Does Not Start

```powershell
cd C:\path\to\codedna-plugin\mcp-server
npm ci
npm run build
npm start
```

Confirm Node.js is version 20 or newer and `.mcp.json` points to `./mcp-server/dist/server.js`. Reinstall the plugin rather than registering a duplicate server manually.

## The Tool List Is Wrong

Version 0.2.0 exposes exactly:

- `codedna_express_genes`
- `codedna_observe_project`
- `codedna_propose_mutation`
- `codedna_decide_mutation`

If older tools remain visible, uninstall the current CodeDNA entry, reinstall the latest marketplace version, and open a new task. Do not delete the older cache until rollback is no longer needed.

## An Ordinary Task Called CodeDNA

Ordinary Codex work makes zero CodeDNA calls. Check the project root `AGENTS.md` for the delimited continuous-inheritance block. If the user explicitly disabled inheritance, remove only that managed block and set `.codedna/project.json` `continuous_inheritance` to `false`.

Do not call observation or mutation tools automatically after a task.

## Expression Returns needs_observation

The project has no usable CodeDNA identity or ledger. Continue with native Codex behavior unless the user explicitly asks to initialize project genetics.

## Expression Returns degraded_pass_through

CodeDNA could not safely read a marker, head, index, payload, or Git lineage. Continue natively. Use explicit `codedna_observe_project` mode `recover` only when the user asks for recovery; recovery does not scan the project or record phenotype observations.

## Expression Returns conflict

Two active genes with the same semantic key have no accepted compatibility or supersession relationship. Present the compact conflict and ask the user which lifecycle change they want. Do not choose a winner automatically.

## A Proposal Does Not Change Behavior

This is intentional. `codedna_propose_mutation` appends an inert proposal. Only `codedna_decide_mutation` may change effective project genetics, and it requires the exact proposal ID, proposal hash, current ledger head, matching decision, and current authority.

## A Decision Reports A Stale Head

Another event advanced the ledger. Do not replay the old decision. Read the current state, verify that the intended proposal is still pending, and make a new exact call with the current head.

## Sensitive Payload Rejected

Remove credentials, tokens, private keys, authorization headers, and password values from the proposed statement or evidence. Store only a bounded summary and an opaque hash when evidence identity is needed.

## Storage Recovery

Use an explicit recovery request:

```text
Recover this project's CodeDNA ledger without scanning the project or proposing new genes.
```

The corresponding `codedna_observe_project` recovery mode acquires the project lock, repairs recoverable ledger state, completes authorized erasure, and returns diagnostics. It does not create a new observation.

## Storage Location

The project marker is `<project>\.codedna\project.json`. Stable data is `%LOCALAPPDATA%\CodeDNA\kernel\projects\<project-id>` unless `CODEDNA_DATA_DIR` overrides the kernel root.
