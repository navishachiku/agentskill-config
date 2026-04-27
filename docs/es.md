# agentskill-config — Capa Base de Configuración Universal para Agent Skills

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](../LICENSE)
![Node.js](https://img.shields.io/badge/node-%3E%3D14-brightgreen?logo=node.js&logoColor=white)
[![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-blue)](https://agentskills.io)

## ✨ Qué hace

- Una vez instalado, las skills consumidoras solo necesitan una simple declaración en su SKILL.md para obtener soporte de configuración
- Diseño de scope en dos capas (global y project), adaptable a las necesidades de cada skill
- Usa automáticamente el nombre de la skill como clave de configuración para evitar conflictos; también ofrece el mecanismo `_shared` para claves compartidas entre skills
- Diseñado sobre el estándar [Agent Skills](https://agentskills.io), compatible con los principales frameworks de IA

## 🚀 Cómo usarlo

Esta skill no se activa directamente. Es cargada por otras skills que declaran una sección de configuración cuando se ejecutan.

Añade el siguiente bloque al SKILL.md de la skill destino (recomendado antes del flujo de ejecución):

````markdown
## Skill Config

Las reglas de lectura/escritura son proporcionadas por `agentskill-config` — se DEBE cargar esta skill antes de procesar cualquier clave de esta tabla.

| Clave | Significado | Scope |
|---|---|---|
| `your_key` | ... | global |
````

Solo unas pocas líneas para dotar a cualquier skill de capacidad unificada de lectura/escritura de preferencias.

## 🏗️ Arquitectura

```
agentskill-config/
├── SKILL.md
├── README.md
├── references/
│   └── api.md               ← Referencia de la interfaz CLI
└── scripts/
    └── agentskill-config.js ← Implementación Node.js
```

### Storage

Dos capas de archivos JSON con prioridad de sobreescritura por clave: `project` sobreescribe `global`; dentro de la misma capa, `<skill-name>` sobreescribe `_shared`.

| Scope     | Path                                       |
| --------- | ------------------------------------------ |
| `global`  | `$HOME/.agents/skill_config.json`          |
| `project` | `<project-root>/.agents/skill_config.json` |

- `<project-root>` se resuelve con `git rev-parse --show-toplevel`; en entornos sin git, usa cwd como alternativa (warning en stderr)
- La capa `project` debe incluirse en .gitignore (preferencias personales, no para control de versiones del equipo)

### Schema

```json
{
  "<skill-name>": { "<key>": <value> },
  "_shared": { "<key>": <value> }
}
```

- Clave top-level: el `name` del frontmatter de la skill (kebab-case), o el reservado `_shared`
- Clave interna: `lower_snake_case`
- Un archivo inexistente se trata como `{}`

### Namespace `_shared`

`_shared` es una clave top-level reservada que se usa cuando varias skills comparten la misma preferencia conceptual (p. ej., varias skills que gestionan el mismo repo de skills necesitan `repo_path`).

El formato de la clave en la tabla del consumidor determina el namespace:

| Entrada en tabla | Significado | Write target |
|---|---|---|
| `<key>` | Privada de la skill | `<skill-name>.<key>` |
| `_shared.<key>` | Compartida entre skills | `_shared.<key>` |

### Read

Cadena de fallback por clave (`<skill-name>` sobreescribe `_shared`; `project` sobreescribe `global`):

```
1. project.<skill-name>.<key>
2. project._shared.<key>
3. global.<skill-name>.<key>
4. global._shared.<key>
```

Se usa el primer valor no nulo; retorna cadena vacía si no se encuentra ninguno.

### Write

- Escribe en el archivo correspondiente según el scope; los directorios padres se crean automáticamente; el merge idempotente preserva las demás claves del archivo
- Al escribir en `_shared`, el CLI imprime en stderr todas las skills que referencian esa clave (alcance del impacto); el agente debe confirmar con el usuario antes de proceder

### Restricciones

- No incrustar código JSON de lectura/escritura, comandos CLI, rutas de storage ni lógica de ramificación por plataforma en SKILL.md
- No se permiten nombres de scope personalizados (solo `global` / `project`)
- No se permiten nombres de sección personalizados (solo `## Skill Config`)

## 🌐 Multiplataforma y dependencias

- `node` (ya requerido por el CLI de vercel-labs/skills — sin nuevas dependencias)
- Multiplataforma: una única implementación Node.js cubre macOS / Linux / Windows (incluyendo native PowerShell, Git Bash y WSL)
