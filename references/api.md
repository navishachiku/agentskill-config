# agentskill-config(1)

CLI for skill user preference storage.

## SYNOPSIS

```
agentskill-config <command> [args] [flags]
```

## COMMANDS

```
read <skill> <key>                       read merged value (empty if unset)
write <skill> <key> <value> --scope <s>  persist; <s> = global | project
list [<skill>]                           print merged JSON
clean <skill> [--scope <s>] [--dry-run]  remove entry
```

## FLAGS

```
--scope <global|project>   target storage layer (write requires; clean optional)
--dry-run                  preview only (clean)
--version                  print version
--help                     print usage
```

## EXIT CODES

```
0  ok (incl. read with missing key)
1  invalid arguments
2  malformed JSON
3  permission denied
```

## EXAMPLES

```bash
# write
agentskill-config write skill-solidify repo_path "/path/to/repo" --scope global

# read with shell capture
value=$(agentskill-config read git-open-pr reviewers)

# preview cleanup
agentskill-config clean skill-x --dry-run

# remove from one scope
agentskill-config clean skill-x --scope project
```

## NOTES

- stdout: pure values (shell-capture friendly); stderr: warnings, success messages, errors
- Project root: `git rev-parse --show-toplevel`; non-git falls back to cwd (stderr warning)
- Atomic write via tmp+rename; concurrent writes race (no lock)
- write/clean preserve adjacent skills/keys in the same file
- Value newlines/special chars: caller handles shell escape; CLI does not auto-escape
