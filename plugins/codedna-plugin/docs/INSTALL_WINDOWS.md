# Install CodeDNA On Windows

## Requirements

- Codex with plugin support
- Node.js 20 or newer
- Git when installing from a marketplace repository

Verify Node:

```powershell
node -v
```

## Build And Validate A Local Checkout

```powershell
cd C:\path\to\codedna-plugin\mcp-server
npm ci
npm run build
cd ..
python "$env:USERPROFILE\.codex\skills\.system\plugin-creator\scripts\validate_plugin.py" .
```

The plugin should contain one skill, `codedna-project-genetics`, and these four tools:

- `codedna_express_genes`
- `codedna_observe_project`
- `codedna_propose_mutation`
- `codedna_decide_mutation`

## Install From The Local Marketplace

When the Codex CLI is available:

```powershell
codex plugin marketplace add C:\path\to\codedna-plugin\.agents\plugins
codex plugin add codedna-plugin@codedna-local
```

When the packaged Windows app does not expose a usable CLI, use the Codex app plugin screen to add the marketplace repository and install CodeDNA there. Do not add a second manual MCP registration; the plugin manifest already owns its server.

Open a new Codex task after every install or update so the skill and tool inventory reloads.

## First Check

Run an ordinary task first:

```text
Read package.json and tell me the package name. Do not edit files.
```

Ordinary Codex work makes zero CodeDNA calls. No CodeDNA storage should be created.

Then explicitly initialize a disposable project:

```text
Initialize CodeDNA project genetics here with continuous inheritance disabled.
```

The project should receive `.codedna/project.json`; stable data should appear under `%LOCALAPPDATA%\CodeDNA\kernel\projects\<project-id>`.

## Update

Build and validate the new checkout, update the marketplace cachebuster, reinstall the plugin, and open a new task. Keep the previously installed `0.1.14` cache until `0.2.0` acceptance is complete so rollback remains possible.
