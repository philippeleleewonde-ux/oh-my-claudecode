---
name: git-guardrails
description: Install a PreToolUse hook that blocks dangerous git commands before Claude executes them. Use when user wants git safety, wants to block dangerous git commands, prevent force push, block git reset --hard, enable git guardrails, add protection git, or block destructive git operations.
triggers:
  - "git guardrails"
  - "block dangerous git"
  - "prevent force push"
  - "git safety"
  - "protection git"
---

# Git Guardrails

Installs a shell hook that intercepts dangerous git commands **before** Claude executes them.
When blocked, Claude receives an exit-2 signal with a clear message — it cannot proceed.

This is the enforcement layer for what CLAUDE.md "Git Safety Protocol" already asks Claude to avoid.
CLAUDE.md sets intent; this hook enforces it at runtime.

<Purpose>
Prevent irreversible git operations (force-push, hard-reset, branch deletion, working-tree wipes)
from being executed by Claude, even when Claude believes the operation is correct.
The hook runs via OMC's PreToolUse lifecycle: exit 2 → Claude sees BLOCKED, stops execution.
</Purpose>

<Use_When>
- User wants a hard safety net against destructive git ops in any project
- Team policy requires no-push or no-force-push from AI agents
- User has been burned by accidental `reset --hard` or `clean -fd` via Claude
- Setting up a new machine or global Claude environment
- Complementing existing CLAUDE.md Git Safety Protocol with runtime enforcement
</Use_When>

<Do_Not_Use_When>
- User explicitly needs Claude to push, reset, or clean as part of a trusted workflow
  (prefer disabling the hook temporarily instead of not installing it)
- Project already has a custom PreToolUse Bash hook that handles git safety
- User only wants soft guidelines, not hard blocks (use CLAUDE.md directives instead)
</Do_Not_Use_When>

## What Gets Blocked

| Command pattern | Why |
|---|---|
| `git push` (all variants) | Prevents unreviewed pushes to remotes |
| `git push --force` / `git push -f` | Force-push can destroy remote history |
| `git reset --hard` | Discards uncommitted work permanently |
| `git clean -f` / `git clean -fd` | Deletes untracked files with no undo |
| `git branch -D` | Hard-deletes branches regardless of merge state |
| `git checkout .` / `git checkout --` | Wipes working-tree changes |
| `git restore .` / `git restore --` | Same as checkout . for staged/unstaged |

## What Is NOT Blocked

Commits, branch creation, fetch, pull (including --rebase), merge, diff, log, status,
stash, tag, remote management, and all read-only operations are unaffected.

<Steps>

### 1. Ask scope

Ask the user: install **globally** (`~/.claude/`) so it applies to all projects,
or **per-project** (`.claude/`) for this repo only?

Default recommendation: **global**, since dangerous git ops are risky everywhere.

### 2. Copy the hook script

The bundled script is at: [scripts/block-dangerous-git.sh](scripts/block-dangerous-git.sh)

Copy it to the appropriate location:

- **Global**: `~/.claude/hooks/block-dangerous-git.sh`
- **Project**: `.claude/hooks/block-dangerous-git.sh`

Make it executable:

```bash
chmod +x ~/.claude/hooks/block-dangerous-git.sh
# or for project scope:
chmod +x .claude/hooks/block-dangerous-git.sh
```

### 3. Register the hook in settings

Merge into the appropriate settings file — do not overwrite existing content.

**Global** (`~/.claude/settings.json`):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "~/.claude/hooks/block-dangerous-git.sh"
          }
        ]
      }
    ]
  }
}
```

**Project** (`.claude/settings.json` or `.claude/settings.local.json`):

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/.claude/hooks/block-dangerous-git.sh"
          }
        ]
      }
    ]
  }
}
```

If `hooks.PreToolUse` already exists, append the new entry to the array — do not replace it.
OMC's own `pre-tool-enforcer.mjs` entry must be preserved.

### 4. Ask about customization

Ask if the user wants to add or remove specific patterns.
Edit the copied script's `DANGEROUS_PATTERNS` array accordingly.

### 5. Verify

Run a quick smoke test:

```bash
echo '{"tool_input":{"command":"git push origin main"}}' | ~/.claude/hooks/block-dangerous-git.sh
# Expected: exits 2 + prints BLOCKED message to stderr

echo '{"tool_input":{"command":"git commit -m test"}}' | ~/.claude/hooks/block-dangerous-git.sh
# Expected: exits 0 silently
```

</Steps>

## How to Disable / Escape

Three options, in order of invasiveness:

1. **Temporarily bypass**: `chmod -x ~/.claude/hooks/block-dangerous-git.sh` before the session,
   restore with `chmod +x` after.
2. **Remove from settings**: Delete the hook entry from `~/.claude/settings.json` (or project settings).
3. **Edit allowed patterns**: Open the script and comment out specific lines in `DANGEROUS_PATTERNS`.

<Examples>

User: "set up git guardrails globally"
→ Copy script to `~/.claude/hooks/`, chmod +x, merge entry into `~/.claude/settings.json`.

User: "add git safety for this project only"
→ Copy script to `.claude/hooks/`, chmod +x, merge entry into `.claude/settings.json`.

User: "I need Claude to be able to push but block everything else"
→ Install hook, then comment out the `"git push"` and `"push --force"` lines in the script.

User: "disable git guardrails temporarily"
→ `chmod -x ~/.claude/hooks/block-dangerous-git.sh` until re-enabled.

</Examples>

<Final_Checklist>
- [ ] Scope confirmed (global vs project)
- [ ] Script copied and `chmod +x` applied
- [ ] Settings file updated with hook entry (existing entries preserved)
- [ ] Smoke test passed (exit 2 for `git push`, exit 0 for `git commit`)
- [ ] User informed of escape options
- [ ] Customizations applied if requested
</Final_Checklist>
