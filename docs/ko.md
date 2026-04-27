# agentskill-config — AI Agent Skill 범용 설정 기반 레이어

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)
![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen?logo=node.js&logoColor=white)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-blue)](https://agentskills.io)

## ✨ 기능 소개

- 설치 후, 다른 Skill은 SKILL.md에 간단한 선언만 추가하면 설정 지원을 사용할 수 있습니다
- Global과 Project 2계층 Scope 설계로 각 Skill의 요구에 유연하게 대응
- Skill 이름을 자동으로 설정 키로 사용하여 충돌 방지；크로스 Skill 공유를 위한 `_shared` 메커니즘도 제공
- 표준 [Agent Skills](https://agentskills.io) 사양을 기반으로 설계되어 주요 AI 프레임워크와 호환

## 🚀 사용 방법

이 Skill은 직접 트리거되지 않습니다. Config가 필요한 다른 Skill이 실행될 때 자동으로 로드됩니다.

대상 Skill의 SKILL.md에 (실행 흐름 시작 전 권장) 다음 블록을 추가하세요：

````markdown
## Skill Config

읽기/쓰기 규칙은 `agentskill-config`가 제공합니다——이 테이블의 키를 처리하기 전에 반드시 해당 Skill을 로드해야 합니다.

| 키 | 의미 | Scope |
|---|---|---|
| `your_key` | ... | global |
````

몇 줄만으로 모든 Skill에 통합된 설정 읽기/쓰기 기능을 부여할 수 있습니다.

## 🏗️ 아키텍처

```
agentskill-config/
├── SKILL.md
├── README.md
├── references/
│   └── api.md               ← CLI 인터페이스 reference
└── scripts/
    └── agentskill-config.js ← Node.js 구현
```

### Storage

2계층 JSON 파일로, per-key 덮어쓰기 우선순위：`project`가 `global`을 덮어쓰고；동일 계층 내에서는 `<skill-name>`이 `_shared`를 덮어씁니다.

| Scope     | Path                                       |
| --------- | ------------------------------------------ |
| `global`  | `$HOME/.agents/skill_config.json`          |
| `project` | `<project-root>/.agents/skill_config.json` |

- `<project-root>`는 `git rev-parse --show-toplevel`로 해결；non-git 환경에서는 cwd로 폴백 (stderr에 warning 출력)
- `project` 계층은 .gitignore에 추가 필수 (개인 설정은 팀 버전 관리에 포함하지 않음)

### Schema

```json
{
  "<skill-name>": { "<key>": <value> },
  "_shared": { "<key>": <value> }
}
```

- Top-level key：Skill의 frontmatter `name`（kebab-case）, 또는 reserved `_shared`
- Inner key：`lower_snake_case`
- 존재하지 않는 파일은 `{}`로 취급

### `_shared` Namespace

`_shared`는 여러 Skill이 동일한 개념의 설정을 공유할 때 사용하는 reserved top-level key입니다 (예：동일 skills repo를 관리하는 여러 Skill이 모두 `repo_path`가 필요한 경우).

Consumer 테이블의 키 형식이 namespace를 결정합니다：

| 테이블 항목 | 의미 | Write target |
|---|---|---|
| `<key>` | 해당 Skill 전용 | `<skill-name>.<key>` |
| `_shared.<key>` | Skill 간 공유 | `_shared.<key>` |

### Read

Per-key 폴백 체인 (`<skill-name>`이 `_shared`를 덮어쓰고；`project`가 `global`을 덮어씁니다)：

```
1. project.<skill-name>.<key>
2. project._shared.<key>
3. global.<skill-name>.<key>
4. global._shared.<key>
```

첫 번째 값을 사용；최종적으로 값이 없으면 빈 문자열을 반환합니다.

### Write

- Scope에 따라 해당 파일에 쓰기；상위 디렉터리는 자동 생성；idempotent merge로 동일 파일의 다른 키 보존
- `_shared`에 쓸 때 CLI가 stderr에 해당 키를 참조하는 모든 Skill을 출력 (영향 범위)；agent는 사용자 확인 후 실행해야 함

### 제한 사항

- SKILL.md에 JSON 읽기/쓰기 코드, CLI 명령, storage 경로 또는 플랫폼 분기 로직을 포함하지 말 것
- 사용자 정의 scope 이름 불가 (`global` / `project`만 허용)
- 사용자 정의 section 이름 불가 (`## Skill Config`만 허용)

## 🌐 크로스 플랫폼 및 의존성

- `node` (vercel-labs/skills CLI에서 이미 요구됨——새로운 의존성 없음)
- 크로스 플랫폼：단일 Node.js 구현으로 macOS / Linux / Windows 커버 (native PowerShell, Git Bash, WSL 포함)
