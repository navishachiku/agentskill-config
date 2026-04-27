# agentskill-config — Camada Base de Configuração Universal para Agent Skills

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)
![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen?logo=node.js&logoColor=white)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-blue)](https://agentskills.io)

## ✨ O que faz

- Após a instalação, as skills consumidoras precisam apenas de uma declaração simples no seu SKILL.md para obter suporte de configuração
- Design de scope em duas camadas (global e project), adaptável às necessidades de cada skill
- Usa automaticamente o nome da skill como chave de configuração para evitar conflitos; também oferece o mecanismo `_shared` para chaves compartilhadas entre skills
- Projetado sobre o padrão [Agent Skills](https://agentskills.io), compatível com os principais frameworks de IA

## 🚀 Como usar

Esta skill não é acionada diretamente. É carregada por outras skills que declaram uma seção de configuração quando são executadas.

Adicione o seguinte bloco ao SKILL.md da skill alvo (recomendado antes do fluxo de execução):

````markdown
## Skill Config

As regras de leitura/escrita são fornecidas por `agentskill-config` — DEVE carregar esta skill antes de processar qualquer chave desta tabela.

| Chave | Significado | Scope |
|---|---|---|
| `your_key` | ... | global |
````

Apenas algumas linhas para dotar qualquer skill de capacidade unificada de leitura/escrita de preferências.

## 🏗️ Arquitetura

```
agentskill-config/
├── SKILL.md
├── README.md
├── references/
│   └── api.md               ← Referência da interface CLI
└── scripts/
    └── agentskill-config.js ← Implementação Node.js
```

### Storage

Dois níveis de arquivos JSON com prioridade de sobrescrita por chave: `project` sobrescreve `global`; dentro da mesma camada, `<skill-name>` sobrescreve `_shared`.

| Scope     | Path                                       |
| --------- | ------------------------------------------ |
| `global`  | `$HOME/.agents/skill_config.json`          |
| `project` | `<project-root>/.agents/skill_config.json` |

- `<project-root>` é resolvido via `git rev-parse --show-toplevel`; em ambientes sem git, usa cwd como fallback (warning no stderr)
- A camada `project` deve ser adicionada ao .gitignore (preferências pessoais, não para controle de versão da equipe)

### Schema

```json
{
  "<skill-name>": { "<key>": <value> },
  "_shared": { "<key>": <value> }
}
```

- Chave top-level: o `name` do frontmatter da skill (kebab-case), ou o reservado `_shared`
- Chave interna: `lower_snake_case`
- Um arquivo inexistente é tratado como `{}`

### Namespace `_shared`

`_shared` é uma chave top-level reservada usada quando várias skills compartilham a mesma preferência conceitual (ex.: várias skills que gerenciam o mesmo repo de skills precisam de `repo_path`).

O formato da chave na tabela do consumidor determina o namespace:

| Entrada na tabela | Significado | Write target |
|---|---|---|
| `<key>` | Privada da skill | `<skill-name>.<key>` |
| `_shared.<key>` | Compartilhada entre skills | `_shared.<key>` |

### Read

Cadeia de fallback por chave (`<skill-name>` sobrescreve `_shared`; `project` sobrescreve `global`):

```
1. project.<skill-name>.<key>
2. project._shared.<key>
3. global.<skill-name>.<key>
4. global._shared.<key>
```

O primeiro valor não nulo é usado; retorna string vazia se nenhum for encontrado.

### Write

- Escreve no arquivo correspondente conforme o scope; os diretórios pai são criados automaticamente; merge idempotente preserva as demais chaves do arquivo
- Ao escrever em `_shared`, o CLI imprime no stderr todas as skills que referenciam aquela chave (escopo de impacto); o agent deve confirmar com o usuário antes de prosseguir

### Restrições

- Não incorporar código JSON de leitura/escrita, comandos CLI, caminhos de storage ou lógica de ramificação por plataforma no SKILL.md
- Nomes de scope personalizados não são permitidos (apenas `global` / `project`)
- Nomes de seção personalizados não são permitidos (apenas `## Skill Config`)

## 🌐 Multiplataforma e dependências

- `node` (já exigido pelo CLI do vercel-labs/skills — sem novas dependências)
- Multiplataforma: uma única implementação Node.js cobre macOS / Linux / Windows (incluindo native PowerShell, Git Bash e WSL)
