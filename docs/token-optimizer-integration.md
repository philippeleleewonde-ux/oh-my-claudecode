# Token Optimizer Auto-Routing

## Overview

The `token-optimizer-router` is a `PreToolUse` hook that intercepts `Read` and `Grep` tool calls and routes them — either advisory (`soft`) or forced (`strict`) — to the token-efficient variants exposed by the `token-optimizer` MCP server (`mcp__token-optimizer__smart_read`, `mcp__token-optimizer__smart_grep`).

Savings depend on file size and content type. Benchmarks not yet collected — measure before drawing conclusions.

## Activation (opt-in)

The hook is **disabled by default**. To enable it:

1. Install the `token-optimizer` MCP server first (see its own docs). The hook is a no-op until the MCP is registered in one of the scanned config files (`<cwd>/.mcp.json`, `<cwd>/.claude/mcp.json`, `~/.claude/mcp.json`, `~/.claude.json`).
2. Add or update the `tokenOptimizer` block in `.claude/omc.jsonc`:
   ```jsonc
   "tokenOptimizer": {
     "enabled": true
   }
   ```
3. Reload Claude Code (or just run any `Read` / `Grep` — the hook reads config on each invocation).

Without this opt-in, the hook installed in `hooks/hooks.json` runs but immediately pass-throughs — no reminders, no blocks, no overhead beyond a few ms of Node startup.

## Prerequisites

1. The `token-optimizer` MCP server must be installed and registered. The hook auto-detects it by parsing these files and looking for an entry named `token-optimizer` / `token_optimizer`, or any entry whose `command`/`args` reference `token-optimizer`:
   - `<cwd>/.mcp.json`
   - `<cwd>/.claude/mcp.json`
   - `~/.claude/mcp.json`
   - `~/.claude.json`
2. Node 20+ (already required by OMC).

If the MCP is not detected and `requireMcpAvailable: true` (default), the hook silently passes through — no reminders, no blocks.

## Configuration

Copy the snippet from `docs/omc.jsonc.example` into your `.claude/omc.jsonc`:

```jsonc
{
  "tokenOptimizer": {
    "enabled": false,
    "mode": "soft",
    "thresholds": {
      "readFileSizeBytes": 10000,
      "grepPatternLength": 3
    },
    "applyToTools": ["Read", "Grep"],
    "excludeExtensions": [".png", ".jpg", ".jpeg", ".gif", ".pdf", ".webp", ".svg", ".ico"],
    "requireMcpAvailable": true,
    "maxRemindersPerSession": 5
  }
}
```

| Option | Type | Default | Effect |
|---|---|---|---|
| `enabled` | bool | `false` | Master switch. Flip to `true` to opt in. |
| `mode` | `strict` \| `soft` \| `off` | `soft` | See "Modes Behavior" below. |
| `thresholds.readFileSizeBytes` | int | `10000` | Files at or above this size trigger routing for `Read`. |
| `thresholds.grepPatternLength` | int | `3` | Grep patterns at or above this length trigger routing. |
| `applyToTools` | string[] | `["Read", "Grep"]` | Tools the hook acts on. |
| `excludeExtensions` | string[] | binary list | `Read` calls on these extensions pass through. |
| `requireMcpAvailable` | bool | `true` | When `true`, silent pass-through if `token-optimizer` MCP not detected. |
| `maxRemindersPerSession` | int | `5` | Soft-mode reminders cap per session (counter stored under `.omc/state/sessions/{id}/`). |

## Modes Behavior

| Mode | Threshold hit + MCP present | Threshold hit + MCP absent | Below threshold |
|---|---|---|---|
| `strict` | **deny** via `hookSpecificOutput.permissionDecision: "deny"` (modern PreToolUse contract; exit 0 + stdout JSON) | pass-through | pass-through |
| `soft`   | reminder injected via `additionalContext` (rate-limited per session) | pass-through | pass-through |
| `off`    | pass-through | pass-through | pass-through |

### Strict mode

Returns `permissionDecision: "deny"` via `hookSpecificOutput` (modern PreToolUse contract). Claude sees the reason and asks the user. Exit code is `0` — the decision is conveyed through the JSON payload, not the exit status.

### Rate limiting

Soft mode limits reminders to **5 per session** (configurable via `maxRemindersPerSession`). After the cap is reached, the hook stays silent for the rest of the session. The counter persists at `.omc/state/sessions/{sessionId}/token-optimizer-reminders.json` and resets when a new session starts.

## Thresholds

- **`readFileSizeBytes`** — the `Read` payload grows roughly linearly with file size. Below 10 KB the overhead of routing through MCP usually outweighs the savings.
- **`grepPatternLength`** — patterns of 1-2 chars match too much; `smart_grep` shines on real terms (function/symbol names, longer phrases).

Tune upward to reduce reminder frequency, downward to be more aggressive.

## Excluded Extensions

Binary / image files (`.png`, `.jpg`, `.pdf`, `.webp`, `.svg`, `.ico`, `.bmp`, `.tiff`, `.gif`, `.jpeg`) are skipped because `smart_read` does not compress them meaningfully. The Read tool handles them via standard pathways.

## MCP Availability Detection

The detection parses known MCP config files and looks for either:

- a canonical entry: `mcpServers["token-optimizer"]` (or `servers["token-optimizer"]`, or `mcp.servers["token-optimizer"]`);
- an alias entry whose `command` or `args` reference `token-optimizer` (e.g. `"t": { "command": "npx", "args": ["token-optimizer-mcp"] }`).

Entries with `disabled: true` are ignored. The result is memoized per process to avoid repeated I/O. Files larger than 256 KB are skipped (some `~/.claude.json` files grow into the megabytes).

Override:
- Set `requireMcpAvailable: false` to surface reminders even before installing the MCP (useful for previewing behavior).

## Disabling

Three ways, from cheapest to heaviest:

1. **Mode off** — `tokenOptimizer.mode: "off"` in `.claude/omc.jsonc`. Hook short-circuits at the mode check.
2. **Disable flag** — `tokenOptimizer.enabled: false` (this is the default). Same effect, intent slightly different.
3. **Remove hook** — delete the `Read|Grep` entry from `hooks/hooks.json` `PreToolUse` array. Use only if you ship a custom hook bundle.

## Troubleshooting

- **"I see too many reminders"** — raise `thresholds.readFileSizeBytes` (e.g. 25000) or `thresholds.grepPatternLength` (e.g. 5), or lower `maxRemindersPerSession`, or switch `mode` to `"off"` temporarily.
- **"The hook does nothing"** — confirm `enabled: true` is set, and that the `token-optimizer` MCP appears in one of the scanned MCP config files. As a quick test, set `requireMcpAvailable: false` and re-run a large `Read`; you should see the reminder.
- **"Strict mode blocks too aggressively"** — switch to `"soft"`. Strict is reserved for sessions where you want to enforce the optimized path (e.g. low-budget sessions, automated agents).
- **"`additionalContext` reminder not visible"** — Claude Code shows it as a system reminder before the tool runs. Check the transcript or run with `--verbose`.
- **"My JSONC has an error"** — the hook prints a loud `CONFIG PARSE ERROR` to stderr and disables itself for that invocation rather than silently falling back to defaults.

## Performance

- Cold start: ~10-20 ms (Node startup + small JSON parse).
- Hot path (tool out of scope): ~5 ms; exits before any I/O.
- File stat + extension check: < 1 ms.
- MCP-availability file scan: 4 files max, each capped at 256 KB; memoized after first check.

Total overhead well under the 2 s hook timeout configured in `hooks/hooks.json`.
