# agentskill-config — AI Agent Skill 通用配置基础层

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)
![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen?logo=node.js&logoColor=white)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-blue)](https://agentskills.io)

## ✨ 功能简介

- 安装后，其他 Skill 只需在 SKILL.md 中简单声明，即可获得偏好配置支持
- 支持 Global 与 Project 两层 Scope 设计，灵活适应各种 Skill 需求
- 自动以 Skill 名称作为配置记录 Key，避免冲突；同时提供跨 Skill 共用的 `_shared` 机制
- 基于标准 [Agent Skills](https://agentskills.io) 规范设计，兼容各主流 AI Framework

## 🚀 使用方式

此 Skill 不直接触发，而是由其他有 Config 需求的 Skill 在执行时自动加载。

在目标 Skill 的 SKILL.md 中（建议于执行流程开始前）加入以下区块：

````markdown
## Skill Config

**MUST** 使用 `agentskill-config` 技能的 CLI 用法，再读下方表格进行偏好参数的处理。

| 键 | 语义 | Scope |
|---|---|---|
| `your_key` | ... | global |
````

简单几行，即可让任何 Skill 获得统一的偏好配置读写能力。

## 🏗️ 架构

```
agentskill-config/
├── SKILL.md
├── README.md
├── references/
│   └── api.md               ← CLI 接口 reference
└── scripts/
    └── agentskill-config.js ← Node.js 实现
```

### Storage

两层 JSON 文件，per-key 覆写优先序：`project` 覆盖 `global`、同层内 `<skill-name>` 覆盖 `_shared`。

| Scope     | Path                                       |
| --------- | ------------------------------------------ |
| `global`  | `$HOME/.agents/skill_config.json`          |
| `project` | `<project-root>/.agents/skill_config.json` |

- `<project-root>` 由 `git rev-parse --show-toplevel` 获取；non-git 场景 fall back 到 cwd（stderr 打印 warning）
- `project` 层必须加入 .gitignore（个人偏好，不进团队版控）

### Schema

```json
{
  "<skill-name>": { "<key>": <value> },
  "_shared": { "<key>": <value> }
}
```

- Top-level key：Skill 的 frontmatter `name`（kebab-case），或 reserved `_shared`
- Inner key：`lower_snake_case`
- 不存在的文件视同 `{}`

### `_shared` Namespace

`_shared` 是 reserved top-level key，用于多个 Skill 共享同一概念偏好时（例如多个管理同一 skills repo 的 Skill 都需要 `repo_path`）。

Consumer 表格的 key 形式决定 namespace：

| 表格写法 | 含义 | Write target |
|---|---|---|
| `<key>` | 该 Skill 私有 | `<skill-name>.<key>` |
| `_shared.<key>` | 跨 Skill 共享 | `_shared.<key>` |

### Read

Per-key fallback chain（`<skill-name>` 覆盖 `_shared`；`project` 覆盖 `global`）：

```
1. project.<skill-name>.<key>
2. project._shared.<key>
3. global.<skill-name>.<key>
4. global._shared.<key>
```

第一个有值即用；最终无值返回空字符串。

### Write

- 依 scope 写对应文件；父目录自动创建；idempotent merge 保留同文件其他 keys
- 写到 `_shared` 时 CLI 在 stderr 列出引用此 key 的所有 Skill（影响范围），agent 应据此跟用户确认后再执行

### 限制

- 不得在 SKILL.md 嵌读写 JSON 代码、CLI 命令、storage 路径或平台分支逻辑
- 不得自定 scope 名称（只允许 `global` / `project`）
- 不得自创 section 名称（只允许 `## Skill Config`）

## 🌐 跨平台与依赖

- `node`（vercel-labs/skills CLI 已要求，无新依赖）
- 跨平台：node 一份实现覆盖 macOS / Linux / Windows（含 native PowerShell、Git Bash 与 WSL）
