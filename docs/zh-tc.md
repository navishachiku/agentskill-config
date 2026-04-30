# agentskill-config — AI Agent Skill 通用配置基礎層

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)
![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen?logo=node.js&logoColor=white)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-blue)](https://agentskills.io)

## ✨ 功能簡介

- 安裝後，其他 Skill 只需在 SKILL.md 中簡單宣告，即可獲得偏好配置支援
- 支援 Global 與 Project 兩層 Scope 設計，靈活適應各種 Skill 需求
- 自動以 Skill 名稱作為配置記錄 Key，避免衝突；同時提供跨 Skill 共用的 `_shared` 機制
- 基於標準 [Agent Skills](https://agentskills.io) 規範設計，相容各主流 AI Framework

## 🚀 使用方式

此 Skill 不直接觸發，而是由其他有 Config 需求的 Skill 在執行時自動載入。

在目標 Skill 的 SKILL.md 中（建議於執行流程開始前）加入以下區塊：

````markdown
## Skill Config

**MUST** 使用 `agentskill-config` 技能的 CLI 用法，再讀下方表格進行偏好參數的處理。

| 鍵 | 語意 | Scope |
|---|---|---|
| `your_key` | ... | global |
````

簡單幾行，即可讓任何 Skill 獲得統一的偏好配置讀寫能力。

## 🏗️ 架構

```
agentskill-config/
├── SKILL.md
├── README.md
├── references/
│   └── api.md               ← CLI 介面 reference
└── scripts/
    └── agentskill-config.js ← Node.js 實作
```

### Storage

兩層 JSON 檔，per-key 覆寫優先序：`project` 蓋 `global`、同層內 `<skill-name>` 蓋 `_shared`。

| Scope     | Path                                       |
| --------- | ------------------------------------------ |
| `global`  | `$HOME/.agents/skill_config.json`          |
| `project` | `<project-root>/.agents/skill_config.json` |

- `<project-root>` 由 `git rev-parse --show-toplevel` 取得；non-git 場景 fall back 到 cwd（stderr 印 warning）
- `project` 層必須加入 .gitignore（個人偏好，不進團隊版控）

### Schema

```json
{
  "<skill-name>": { "<key>": <value> },
  "_shared": { "<key>": <value> }
}
```

- Top-level key：Skill 的 frontmatter `name`（kebab-case），或 reserved `_shared`
- Inner key：`lower_snake_case`
- 不存在的檔案視同 `{}`

### `_shared` Namespace

`_shared` 是 reserved top-level key，用於多個 Skill 共享同一概念偏好時（例如多個管理同一 skills repo 的 Skill 都需要 `repo_path`）。

Consumer 表格的 key 形式決定 namespace：

| 表格寫法 | 意義 | Write target |
|---|---|---|
| `<key>` | 該 Skill 私有 | `<skill-name>.<key>` |
| `_shared.<key>` | 跨 Skill 共享 | `_shared.<key>` |

### Read

Per-key fallback chain（`<skill-name>` 蓋 `_shared`；`project` 蓋 `global`）：

```
1. project.<skill-name>.<key>
2. project._shared.<key>
3. global.<skill-name>.<key>
4. global._shared.<key>
```

第一個有值即用；最終無值回空字串。

### Write

- 依 scope 寫對應檔；父目錄自動建立；idempotent merge 保留同檔其他 keys
- 寫到 `_shared` 時 CLI 在 stderr 列出引用此 key 的所有 Skill（影響範圍），agent 應據此跟用戶確認後再執行

### 限制

- 不得在 SKILL.md 嵌讀寫 JSON 程式碼、CLI 命令、storage 路徑或平台分支邏輯
- 不得自定 scope 名稱（只允許 `global` / `project`）
- 不得自創 section 名稱（只允許 `## Skill Config`）

## 🌐 跨平台與依賴

- `node`（vercel-labs/skills CLI 已要求，無新依賴）
- 跨平台：node 一份實作覆蓋 macOS / Linux / Windows（含 native PowerShell、Git Bash 與 WSL）
