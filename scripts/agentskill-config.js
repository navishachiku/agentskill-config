#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const VERSION = '1.0.0';

// ---------------------------------------------------------------------------
// Path resolution
// ---------------------------------------------------------------------------

function userConfigPath() {
    return path.join(os.homedir(), '.agents', 'skill_config.json');
}

function projectRoot() {
    try {
        const result = execFileSync('git', ['rev-parse', '--show-toplevel'], {
            stdio: ['ignore', 'pipe', 'ignore'],
            encoding: 'utf8'
        });
        return result.trim();
    } catch (_) {
        const cwd = process.cwd();
        process.stderr.write(
            `WARN: not a git repo, using cwd '${cwd}' as <project-root>.\n` +
                `      To target a different directory, run from inside that git repo.\n`
        );
        return cwd;
    }
}

function projectConfigPath() {
    const root = projectRoot();
    return path.join(root, '.agents', 'skill_config.json');
}

// Display-friendly path: shorten home dir to ~
function displayPath(p) {
    const home = os.homedir();
    if (p.startsWith(home)) {
        return '~' + p.slice(home.length).replace(/\\/g, '/');
    }
    return p.replace(/\\/g, '/');
}

// ---------------------------------------------------------------------------
// JSON I/O
// ---------------------------------------------------------------------------

function readJson(filePath) {
    if (!fs.existsSync(filePath)) return {};
    let raw;
    try {
        raw = fs.readFileSync(filePath, 'utf8');
    } catch (e) {
        process.stderr.write(
            `ERROR: cannot read '${filePath}': ${e.message}\n`
        );
        process.exit(3);
    }
    try {
        return JSON.parse(raw);
    } catch (e) {
        process.stderr.write(
            `ERROR: JSON parse failed for '${filePath}': ${e.message}\n`
        );
        process.exit(2);
    }
}

function writeJsonAtomic(filePath, data) {
    const dir = path.dirname(filePath);
    // mkdir -p
    try {
        fs.mkdirSync(dir, { recursive: true });
    } catch (e) {
        process.stderr.write(
            `ERROR: cannot create directory '${dir}': ${e.message}\n`
        );
        process.exit(3);
    }

    const serialized = JSON.stringify(data, null, 2) + '\n';
    const tmpPath = filePath + '.tmp.' + process.pid;

    try {
        fs.writeFileSync(tmpPath, serialized, 'utf8');
    } catch (e) {
        process.stderr.write(
            `ERROR: cannot write tmp file '${tmpPath}': ${e.message}\n`
        );
        process.exit(3);
    }

    try {
        fs.renameSync(tmpPath, filePath);
    } catch (e) {
        // Cleanup tmp on failure
        try {
            fs.unlinkSync(tmpPath);
        } catch (_) {}
        process.stderr.write(
            `ERROR: cannot rename tmp to '${filePath}': ${e.message}\n`
        );
        process.exit(3);
    }
}

// ---------------------------------------------------------------------------
// Merge helpers
// ---------------------------------------------------------------------------

// Per-key merge: project shadows user, for a single skill entry
function mergeSkillEntry(userEntry, projectEntry) {
    return Object.assign({}, userEntry || {}, projectEntry || {});
}

// Full merged view: all skills
function mergedAll(userJson, projectJson) {
    const allKeys = new Set([
        ...Object.keys(userJson),
        ...Object.keys(projectJson)
    ]);
    const result = {};
    for (const skill of allKeys) {
        result[skill] = mergeSkillEntry(userJson[skill], projectJson[skill]);
    }
    return result;
}

// ---------------------------------------------------------------------------
// _shared namespace helpers
// ---------------------------------------------------------------------------

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Per-layer lookup with _shared fallback.
 * When skillName === '_shared', both lookups resolve to the same object,
 * so there is no redundant lookup — the value is naturally returned once.
 */
function lookupKey(layerData, skillName, key) {
    const fromSkill = layerData?.[skillName]?.[key];
    if (fromSkill !== undefined && fromSkill !== null) return fromSkill;
    const fromShared = layerData?._shared?.[key];
    if (fromShared !== undefined && fromShared !== null) return fromShared;
    return undefined;
}

/**
 * Scan ~/.agents/skills/ for skills that reference _shared.<key>
 * inside their ## Skill Config section.
 * Returns array of skill names, or null if the skills directory cannot be found.
 */
function findSkillsReferencingSharedKey(key) {
    const skillsDir = path.join(os.homedir(), '.agents', 'skills');
    if (!fs.existsSync(skillsDir)) return null;

    let entries;
    try {
        entries = fs.readdirSync(skillsDir, { withFileTypes: true });
    } catch (_) {
        return null;
    }

    const skills = entries.filter((d) => d.isDirectory()).map((d) => d.name);
    const referencing = [];
    const pattern = new RegExp('`_shared\\.' + escapeRegExp(key) + '`');

    for (const skill of skills) {
        if (skill === 'agentskill-config') continue; // skip self
        const skillMd = path.join(skillsDir, skill, 'SKILL.md');
        if (!fs.existsSync(skillMd)) continue;
        let content;
        try {
            content = fs.readFileSync(skillMd, 'utf-8');
        } catch (_) {
            continue;
        }
        // Extract ## Skill Config section (up to next ## or end of file)
        const sectionMatch = content.match(
            /## Skill Config[\s\S]*?(?=\n## |\n---|$)/
        );
        if (sectionMatch && pattern.test(sectionMatch[0])) {
            referencing.push(skill);
        }
    }

    return referencing.length > 0 ? referencing : null;
}

// ---------------------------------------------------------------------------
// Subcommands
// ---------------------------------------------------------------------------

function cmdRead(args) {
    const [skillName, key] = args;
    if (!skillName || !key) {
        process.stderr.write('ERROR: usage: read <skill-name> <key>\n');
        process.exit(1);
    }

    const globalJson = readJson(userConfigPath());
    const projJson = readJson(projectConfigPath());

    // 4-layer fallback per spec:
    // 1. project[skillName][key]
    // 2. project[_shared][key]
    // 3. global[skillName][key]
    // 4. global[_shared][key]
    // When skillName === '_shared', steps 1/2 and 3/4 collapse into the same
    // lookup, which is fine — lookupKey handles it naturally.
    const value =
        lookupKey(projJson, skillName, key) ??
        lookupKey(globalJson, skillName, key);

    if (value === undefined || value === null) {
        // Key not found → empty output, exit 0 (not an error per spec)
        process.stdout.write('');
        process.exit(0);
    }

    if (typeof value === 'string') {
        process.stdout.write(value + '\n');
    } else {
        process.stdout.write(JSON.stringify(value, null, 2) + '\n');
    }
    process.exit(0);
}

function cmdWrite(args) {
    // Parse: <skill-name> <key> <value> --scope <global|project>
    // --scope can appear anywhere after the subcommand
    let skillName, key, value, scope;

    const positional = [];
    let i = 0;
    while (i < args.length) {
        if (args[i] === '--scope') {
            scope = args[i + 1];
            i += 2;
        } else {
            positional.push(args[i]);
            i++;
        }
    }

    [skillName, key, value] = positional;

    if (!skillName || !key) {
        process.stderr.write(
            'ERROR: usage: write <skill-name> <key> <value> --scope <global|project>\n'
        );
        process.exit(1);
    }
    if (value === undefined) {
        process.stderr.write('ERROR: <value> is required\n');
        process.exit(1);
    }
    if (!scope) {
        process.stderr.write(
            'ERROR: --scope is required (use --scope global or --scope project)\n'
        );
        process.exit(1);
    }
    if (scope !== 'global' && scope !== 'project') {
        process.stderr.write(
            `ERROR: --scope must be 'global' or 'project', got '${scope}'\n`
        );
        process.exit(1);
    }

    const filePath =
        scope === 'global' ? userConfigPath() : projectConfigPath();
    const json = readJson(filePath);

    if (!json[skillName]) json[skillName] = {};
    json[skillName][key] = value;

    // Emit _shared warning before writing (does not block)
    if (skillName === '_shared') {
        const affected = findSkillsReferencingSharedKey(key);
        if (affected) {
            process.stderr.write(
                `⚠️ Writing to _shared.${key} affects: ${affected.join(', ')}\n`
            );
        } else {
            process.stderr.write(
                `⚠️ Writing to _shared.${key} affects all skills referencing this key.\n`
            );
        }
    }

    writeJsonAtomic(filePath, json);
    process.stderr.write(
        `✓ Wrote ${skillName}.${key} to ${displayPath(filePath)}\n`
    );
    process.exit(0);
}

function cmdList(args) {
    const skillName = args[0]; // optional

    const userJson = readJson(userConfigPath());
    const projJson = readJson(projectConfigPath());
    const merged = mergedAll(userJson, projJson);

    let output;
    if (skillName) {
        output = merged[skillName] || {};
    } else {
        output = merged;
    }

    process.stdout.write(JSON.stringify(output, null, 2) + '\n');
    process.exit(0);
}

function cmdClean(args) {
    let skillName;
    let scope = null; // null means both
    let dryRun = false;

    const positional = [];
    let i = 0;
    while (i < args.length) {
        if (args[i] === '--scope') {
            scope = args[i + 1];
            i += 2;
        } else if (args[i] === '--dry-run') {
            dryRun = true;
            i++;
        } else {
            positional.push(args[i]);
            i++;
        }
    }

    skillName = positional[0];
    if (!skillName) {
        process.stderr.write(
            'ERROR: usage: clean <skill-name> [--scope <global|project>] [--dry-run]\n'
        );
        process.exit(1);
    }
    if (scope && scope !== 'global' && scope !== 'project') {
        process.stderr.write(
            `ERROR: --scope must be 'global' or 'project', got '${scope}'\n`
        );
        process.exit(1);
    }

    // Determine which files to target
    const targets = [];
    if (scope === 'global' || scope === null) {
        targets.push({ label: 'global', filePath: userConfigPath() });
    }
    if (scope === 'project' || scope === null) {
        targets.push({ label: 'project', filePath: projectConfigPath() });
    }

    if (dryRun) {
        let anyFound = false;
        for (const { filePath } of targets) {
            const json = readJson(filePath);
            const entry = json[skillName];
            const keyCount = entry ? Object.keys(entry).length : 0;
            const dp = displayPath(filePath);
            process.stdout.write(
                `[dry-run] Would remove:\n  ${dp}: ${skillName} (${keyCount} key${keyCount !== 1 ? 's' : ''})\n`
            );
            if (keyCount > 0) anyFound = true;
        }
        if (!anyFound) {
            process.stdout.write(`(no entries found for '${skillName}')\n`);
        }
        process.exit(0);
    }

    // Real clean
    for (const { filePath } of targets) {
        const json = readJson(filePath);
        const entry = json[skillName];
        const keyCount = entry ? Object.keys(entry).length : 0;
        const dp = displayPath(filePath);

        if (keyCount === 0) {
            process.stderr.write(
                `✓ Removed ${skillName} from ${dp} (0 keys, no-op)\n`
            );
            continue;
        }

        delete json[skillName];
        writeJsonAtomic(filePath, json);
        process.stderr.write(
            `✓ Removed ${skillName} from ${dp} (${keyCount} key${keyCount !== 1 ? 's' : ''})\n`
        );
    }

    process.exit(0);
}

// ---------------------------------------------------------------------------
// Help / version
// ---------------------------------------------------------------------------

function printHelp() {
    process.stdout.write(
        `agentskill-config v${VERSION}

Usage:
  node agentskill-config.js <command> [args] [flags]

Commands:
  read   <skill-name> <key>
         Read effective merged value for a single key (project shadows user).
         Outputs empty string (exit 0) if key not found.

  write  <skill-name> <key> <value> --scope <global|project>
         Write / update a single key. --scope is required.

  list   [<skill-name>]
         List merged effective config for one skill or all skills (JSON).

  clean  <skill-name> [--scope <global|project>] [--dry-run]
         Remove a skill entry. Omit --scope to clean both scopes.
         --dry-run previews without writing.

Global flags:
  --version   Print version
  --help      Print this help

Storage:
  User scope:    ~/.agents/skill_config.json
  Project scope: <git-root>/.agents/skill_config.json
                 (falls back to cwd with a warning if not in a git repo)

Exit codes:
  0  Success (including key-not-found for 'read')
  1  Argument error
  2  JSON parse failure
  3  Permission denied
`
    );
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);

if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h') {
    printHelp();
    process.exit(0);
}

if (argv[0] === '--version' || argv[0] === '-v') {
    process.stdout.write(`${VERSION}\n`);
    process.exit(0);
}

const [command, ...rest] = argv;

switch (command) {
    case 'read':
        cmdRead(rest);
        break;
    case 'write':
        cmdWrite(rest);
        break;
    case 'list':
        cmdList(rest);
        break;
    case 'clean':
        cmdClean(rest);
        break;
    default:
        process.stderr.write(
            `ERROR: unknown command '${command}'. Run --help for usage.\n`
        );
        process.exit(1);
}
