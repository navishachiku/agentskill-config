# agentskill-config — AI Agent Skill 共通設定基盤レイヤー

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)
![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen?logo=node.js&logoColor=white)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-blue)](https://agentskills.io)

## ✨ 機能概要

- インストール後、他の Skill は SKILL.md に簡単な宣言を追加するだけで設定サポートを利用できます
- Global・Project の 2 層 Scope 設計により、各 Skill のニーズに柔軟に対応
- Skill 名を自動的に設定キーとして使用し競合を防止；クロス Skill 共有用の `_shared` 機構も提供
- 標準 [Agent Skills](https://agentskills.io) 仕様に準拠し、主要な AI フレームワークと互換性あり

## 🚀 使い方

この Skill は直接トリガーされません。Config が必要な他の Skill が実行時に自動的に読み込みます。

対象 Skill の SKILL.md に（実行フローの前に）以下のブロックを追加してください：

````markdown
## Skill Config

読み書きルールは `agentskill-config` が提供します——このテーブルのキーを処理する前に必ず該当 Skill を読み込んでください。

| キー | 意味 | Scope |
|---|---|---|
| `your_key` | ... | global |
````

数行追加するだけで、任意の Skill に統一された設定読み書き機能を付与できます。

## 🏗️ アーキテクチャ

```
agentskill-config/
├── SKILL.md
├── README.md
├── references/
│   └── api.md               ← CLI インターフェース reference
└── scripts/
    └── agentskill-config.js ← Node.js 実装
```

### Storage

2 層の JSON ファイルで、per-key 上書き優先度：`project` が `global` を上書き；同一層内では `<skill-name>` が `_shared` を上書き。

| Scope     | Path                                       |
| --------- | ------------------------------------------ |
| `global`  | `$HOME/.agents/skill_config.json`          |
| `project` | `<project-root>/.agents/skill_config.json` |

- `<project-root>` は `git rev-parse --show-toplevel` で解決；non-git 環境では cwd にフォールバック（stderr に warning を出力）
- `project` 層は .gitignore に追加必須（個人設定はチームの版管に含めない）

### Schema

```json
{
  "<skill-name>": { "<key>": <value> },
  "_shared": { "<key>": <value> }
}
```

- Top-level key：Skill の frontmatter `name`（kebab-case）、または reserved `_shared`
- Inner key：`lower_snake_case`
- 存在しないファイルは `{}` として扱う

### `_shared` Namespace

`_shared` は複数の Skill が同じ概念の設定を共有する際に使用する reserved top-level key です（例：同一 skills repo を管理する複数の Skill が `repo_path` を必要とする場合）。

Consumer テーブルのキー形式が namespace を決定します：

| テーブル記述 | 意味 | Write target |
|---|---|---|
| `<key>` | その Skill のプライベート | `<skill-name>.<key>` |
| `_shared.<key>` | Skill 間で共有 | `_shared.<key>` |

### Read

Per-key フォールバックチェーン（`<skill-name>` が `_shared` を上書き；`project` が `global` を上書き）：

```
1. project.<skill-name>.<key>
2. project._shared.<key>
3. global.<skill-name>.<key>
4. global._shared.<key>
```

最初に値が見つかったものを使用；最終的に値がない場合は空文字列を返す。

### Write

- Scope に応じたファイルに書き込み；親ディレクトリは自動作成；idempotent merge で同ファイルの他キーを保持
- `_shared` に書き込む際は CLI が stderr に影響範囲を出力；agent はユーザーに確認後に実行すること

### 制限事項

- SKILL.md に JSON 読み書きコード、CLI コマンド、storage パス、プラットフォーム分岐ロジックを埋め込まないこと
- カスタム scope 名は不可（`global` / `project` のみ許可）
- カスタム section 名は不可（`## Skill Config` のみ許可）

## 🌐 クロスプラットフォームと依存関係

- `node`（vercel-labs/skills CLI が既に要求済み——新規依存なし）
- クロスプラットフォーム：1 つの Node.js 実装で macOS / Linux / Windows をカバー（native PowerShell・Git Bash・WSL を含む）
