# CodeDNA Codex Plugin

<p align="center">
  <img src="assets/icon.png" width="96" alt="CodeDNA icon" />
</p>

<p align="center">
  <strong>让 Codex 在需要时带着项目基因执行，并用真实证据审查结果。</strong><br />
  CodeDNA 是可选的、native-first 的本地 genome / audit 层，用于复杂、边界严格、需要验收的代码任务。
</p>

![CodeDNA workflow](assets/docs/codedna-workflow.svg)

## CodeDNA 是什么

CodeDNA 不是桌面软件，也不是普通脚本工具。它是一款可选的 `MCP + Skills` 形态 Codex Plugin：

- `Skills` 负责在用户明确选择 CodeDNA 或项目策略明确要求时提供 genome / audit 指引。
- `MCP server` 负责在本地提供项目基因、双链配对、审查报告和确认门控的本地记忆。
- Codex 5.6 sol 负责真正的推理、规划、执行、编辑、验证决策和最终 host tool selection。

CodeDNA 不替代 Codex 5.6 sol，也不包装、模仿或替代任何官方或第三方插件。官方插件和第三方能力仍负责各自的专业执行；CodeDNA 只在明确启用时提供项目基因、约束与验收映射，或在执行后基于真实 diff、测试和工具证据进行审查。

仅安装或启用 CodeDNA 不会触发它，也不会拦截普通 feature、bug fix、refactor 或小型编码请求。这些任务默认保持原生 Codex 执行。

## 核心链路

```text
用户需求链
    ↕ 配对审查
反向解析链
    ↓
Codex 任务包
    ↓
代码执行
    ↓
反向审查
    ↓
记忆进化
```

这条双链是 CodeDNA 保留的核心架构，但会按任务动态表达：目标对应实现任务、功能对应代码模块、约束对应风险控制、验收标准对应测试证据、偏好对应实现模式、已确认记忆对应复用决策。小任务可以不表达任何 CodeDNA 基因；`genome_assist` 只表达相关子集；`full_genome` 才运行完整链路。

## 四种运行模式

| 模式 | 何时使用 | 行为合同 |
| --- | --- | --- |
| `native` | 普通编码的默认模式；仅安装 CodeDNA、单纯提及或否定提及 CodeDNA 时也保持此模式 | Codex 直接执行；CodeDNA 在执行前进行零次 MCP 调用、零次确认。 |
| `genome_assist` | 用户明确要求 CodeDNA 提供项目上下文 | 最多一次紧凑 handoff，只包含相关项目基因、硬约束和验收标准，之后由 Codex 规划与执行。 |
| `audit` | 用户明确要求 CodeDNA 审查，或项目已有审查策略 | 审查真实 diff、测试和工具证据，返回具体 findings、`pass` 或聚焦的 repair brief。 |
| `full_genome` | 用户明确要求完整 CodeDNA / full genome，或现有项目策略明确要求完整链路 | 运行保留的 Requirement、Analysis、Pairing、Task Pack、Guardrails、Review 与 Memory Evolution 双链流程。 |

例如“CodeDNA 已安装，但不要使用它”是明确的否定提及，必须直通 `native`。当 CodeDNA 没有相关约束或审查动作时，返回 `pass_through` 或 `pass`，不会为了证明插件运行而生成通用分析文字。

## 适合哪些任务

CodeDNA 更适合那些“直接让 Codex 改，容易跑偏”的任务：

| 场景 | 适合程度 | 建议用法 |
| --- | --- | --- |
| 多文件、高风险功能开发 | 很适合 | 明确选择 `genome_assist` 或 `full_genome` 后再执行 |
| 普通 Bug 修复 | 视情况 | 默认用原生 Codex；边界复杂时再选择 `genome_assist` |
| 大型或策略敏感重构 | 很适合 | 用项目基因划定边界，避免行为变化 |
| 只允许改指定文件 | 很适合 | 先生成执行边界，再让 Codex 动手 |
| 安装、插件、MCP、配置问题 | 很适合 | 先诊断，再给出可执行步骤 |
| 安全、性能、架构相关变更 | 很适合 | 先评估风险，再执行 |
| Codex 已完成，需要验收 | 适合 | 用 CodeDNA 反向审查输出和 diff |
| 一句话解释、小文案、小翻译 | 不太需要 | 直接让 Codex 做即可 |

简单判断：任务越复杂、边界越重要、越需要可追溯验收，越适合明确选择 CodeDNA。单文件小改、探索性调试、成熟原生工具可直接完成的任务，以及不需要持久项目约束或事后审查的工作，更适合原生 Codex。

## 安装方式

使用前请确认本机安装了 Node.js 20 或更高版本：

```powershell
node -v
```

在 Codex App 中添加插件市场：

```text
来源: https://github.com/ljw47756-hash/codedna-plugin.git
Git 引用: main
稀疏路径: 留空
```

安装后建议重启 Codex App，或者至少新开一个对话，让插件能力重新加载。

![CodeDNA install](assets/docs/codedna-install.svg)

## 安装成功后应该看到什么

CodeDNA 是工具型插件，所以它通常会分散显示在两个位置：

- `Skills`：能搜索到 CodeDNA 相关技能。
- `Settings -> MCP Servers`：能看到 `Codedna` 或兜底配置里的 `codedna_local`。

它一般不会像普通 App 插件那样出现在右下角插件菜单里。只要 Skills 能触发，并且 MCP server 可用，就代表安装方向是对的。

![CodeDNA in Codex](assets/docs/codedna-app-visibility.svg)

## 常用触发方式

仅安装 CodeDNA 不会改变普通任务。需要它时请明确选择模式；没有明确选择或项目策略时，任务保持 `native`，由 Codex 使用当前会话中最合适的原生能力直接完成。

原生 Codex 任务：

```text
保持 native：只使用原生 Codex 修复登录验证码校验失败的问题，不要调用 CodeDNA；只能改登录相关文件，修完跑测试。
```

请求一次紧凑的项目基因辅助：

```text
用 CodeDNA genome_assist 提取与登录模块有关的项目基因、硬约束和验收标准，然后由 Codex 实现并验证。
```

显式运行完整双链：

```text
对这次跨模块认证重构运行 CodeDNA full_genome，确认完整方案后执行并审查。
```

审查 Codex 已经完成的输出：

```text
使用 CodeDNA audit 只审查这个 diff，不要继续开发，检查是否有无关文件、架构风险和测试缺口。
```

已授权的本地研究任务可以直接保留原始动作词：

```text
这是 `preauthorized_local_research`。使用 CodeDNA genome_assist 规范化研究意图，并由 Codex 选择当前会话中合适的原生能力分析这个本地样本。
```

`genome_assist` 的 build/load、research normalization 与 capability routing 共享一次执行前 CodeDNA 调用预算：一次任务最多消费其中一种；如果需要 normalization、routing 和完整 Project Genome，请明确请求 `full_genome`。Project Genome 只在缺失、明确要求刷新或有可观察证据表明已过期时刷新。

显式多能力编排会把当前会话暴露的 skills、MCP tools、apps 和 built-in tools 都作为 current-session capability candidates，只选择与任务相关的候选。CodeDNA 提供路线建议，Codex 决定最终工具并让宿主执行；CodeDNA 不直接调用其他插件。方案一次确认后无需逐插件再次确认，但宿主要求的授权或安全提示保持不变。

UI、视觉或交互任务完成后，Codex 会从当前会话候选中选择一个合适的 visible validation 能力检查实际界面；Chrome、Computer Use 或浏览器工具只是可能候选，不是硬编码依赖。窄范围改动默认做聚焦验证，完整测试套件与独立多代理审查留给发布、高风险、大范围或明确要求的任务。

## 第一次测试

安装或更新后新开一个 Codex 对话，先输入一个普通任务：

```text
Project: C:\path\to\your\project
Task:
Use native Codex only. Do not use CodeDNA. Fix a typo in README.md and verify the diff.
```

它应保持 `native`，不会因为 CodeDNA 已安装而先调用 CodeDNA 或要求确认。然后再显式测试 genome assist：

```text
Use CodeDNA genome_assist to return only the relevant project genes, hard constraints, and acceptance criteria for this task, then let Codex implement it.
```

此时最多出现一次紧凑的 CodeDNA 执行前 handoff；后续规划、工具选择、实现和验证仍由 Codex 完成。更新后的 skills 与工具列表需要新对话才能加载。

## 生成文件在哪里

CodeDNA 的运行数据默认保存在插件包内的 `data/` 目录中，常见位置包括：

```text
data/tasks/       Codex Task Pack
data/reviews/     Review Report
data/memory/      本地记忆和历史记录
data/strands/     需求链、解析链、配对结果
```

这些是本地运行数据，不建议提交到公开仓库。

## MCP 没有启动怎么办

如果你已经能看到 CodeDNA Skills，但 `Settings -> MCP Servers` 里没有可用的 `codedna`，请先按顺序检查：

1. 重启 Codex App。
2. 确认 `node -v` 是 Node.js 20 或更高版本。
3. 删除旧版 CodeDNA 插件后，重新从 `main` 安装。
4. 确认 MCP 开关已经打开。

如果仍然不能启动，可以使用下面的 PowerShell 兜底方案。它会从 Codex 插件缓存中找到 CodeDNA 的 `mcp-server/dist/server.js`，并写入 `%USERPROFILE%\.codex\config.toml`。正常安装不需要运行这段脚本；它只用于排查或 Codex App 暂时没有自动挂载插件 MCP 的情况。

<details>
<summary>Windows PowerShell 兜底脚本</summary>

```powershell
$ErrorActionPreference = "Stop"

$config = "$env:USERPROFILE\.codex\config.toml"

$server = Get-ChildItem "$env:USERPROFILE\.codex\plugins\cache" -Recurse -File -Filter "server.js" -ErrorAction SilentlyContinue |
    Where-Object {
        $_.FullName -match "codedna|CodeDNA|codedna-local|codedna-plugin" -and
        $_.FullName -match "mcp-server\\dist\\server.js"
    } |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1

if (-not $server) {
    throw "没有找到 CodeDNA 的 mcp-server\dist\server.js"
}

$node = (Get-Command node.exe -ErrorAction Stop).Source
$serverPath = $server.FullName

$distDir = Split-Path $serverPath -Parent
$mcpServerDir = Split-Path $distDir -Parent
$pluginRoot = Split-Path $mcpServerDir -Parent
$dataDir = Join-Path $pluginRoot "data"

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null

function TomlPath($p) {
    return "'" + $p.Replace("'", "''") + "'"
}

$nodeToml = TomlPath $node
$serverToml = TomlPath $serverPath
$rootToml = TomlPath $pluginRoot
$dataToml = TomlPath $dataDir

Copy-Item $config "$config.bak-codedna-$(Get-Date -Format yyyyMMdd-HHmmss)" -Force

if (Select-String -Path $config -Pattern '^\[mcp_servers\.codedna_local\]' -Quiet) {
    Write-Host "codedna_local 已经存在，未重复写入。" -ForegroundColor Yellow
} else {
    $block = @"

[mcp_servers.codedna_local]
command = $nodeToml
args = [$serverToml]
cwd = $rootToml
startup_timeout_sec = 120
tool_timeout_sec = 120
enabled = true
default_tools_approval_mode = "prompt"

[mcp_servers.codedna_local.env]
CODEDNA_DATA_DIR = $dataToml
"@

    Add-Content -Path $config -Value $block -Encoding UTF8
    Write-Host "已写入 codedna_local MCP 配置。" -ForegroundColor Green
}

Write-Host ""
Write-Host "Node:" $node
Write-Host "Server:" $serverPath
Write-Host "PluginRoot:" $pluginRoot
Write-Host "Config:" $config
```

</details>

运行后重启 Codex App，再进入 `Settings -> MCP Servers` 查看 `codedna_local`。

## 分享给别人

把这个仓库地址发给对方即可：

```text
https://github.com/ljw47756-hash/codedna-plugin.git
```

对方在 Codex App 添加插件市场时填写：

```text
来源: https://github.com/ljw47756-hash/codedna-plugin.git
Git 引用: main
稀疏路径: 留空
```

不要分享你电脑里的插件缓存目录，例如：

```text
C:\Users\<name>\.codex\plugins\cache\...
```

缓存目录只适合当前电脑，不适合作为插件分发来源。

## 隐私和公开边界

CodeDNA 的 MCP server 在本地运行，不依赖外部 AI API。公开仓库只展示安装方式、使用方式和高层能力说明，不展开内部规则细节。这样既方便用户安装，也避免把完整方法论直接暴露成可复制清单。

请不要提交本地运行数据、私有项目内容、密钥、token、个人路径或本地记忆文件。

## 开发者验证

构建 MCP server：

```powershell
cd plugins\codedna-plugin\mcp-server
npm ci
npm run build
```

运行测试：

```powershell
npm test
```

检查插件入口：

```powershell
Test-Path .\dist\server.js
```

## CodeDNA 自测进化

CodeDNA 现在包含一套面向自身工作流的 benchmark evolution 流程，用来检查它是否仍然围绕主链路运转：

```text
用户需求链
    <-> 配对审查
反向解析链
    -> Codex 任务包
    -> 代码执行
    -> 反向审查
    -> 记忆进化
```

开发者可以在 MCP server 目录运行：

```powershell
cd mcp-server
npm run benchmark:evolve -- --rounds=1 --cases=100 --threshold=95 --dry-run
```

正式记录本地进化数据并生成公开脱敏报告：

```powershell
npm run benchmark:evolve -- --rounds=1 --cases=100 --threshold=95 --seed=20260616
```

本次公开版本的 benchmark 结果：

- 测试轮次：1
- 每轮案例：100
- 最终准确率：95%
- 发布阈值：95%
- 公开报告：`docs/BENCHMARK_REPORT.md`
- 进化记录：`docs/EVOLUTION_LOG.md`

完整失败案例、成功模式和 repair plan 只写入本地 `data/memory/evolution/`，不会提交到 GitHub。

## 建议调用规则

明确选择 CodeDNA 更适合这些任务：

- 多文件改动、复杂功能、重构、修复链路较长的 bug。
- 需要先明确边界、验收标准、禁止修改范围的任务。
- Codex 已经生成结果，需要反向审查 diff、风险和测试缺口的任务。
- 需要把经验沉淀到本地 memory，但仍然要求用户确认长期记忆的任务。

以下情况优先使用原生 Codex：单文件或低风险小改、快速解释和翻译、探索性排障、已有原生能力能直接完成的操作，以及不需要持久项目基因或事后审查的任务。不要为这些任务强制启用 CodeDNA；即使插件已安装，它们也应自然直通 `native`。
