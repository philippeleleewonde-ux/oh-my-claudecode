# Codex and Gemini MCP server providers removed

**Status:** Resolved — removed in v4.4.0

## Why this is out of scope

**v4.4.0 removes the Codex/Gemini MCP servers** (`x` and `g` providers). These wrappers exposed Codex and Gemini as in-process MCP tool calls, but that design had two compounding problems:

1. **Fragile coupling** — the MCP server shape had to track each provider's CLI evolution independently, producing a permanent per-provider maintenance surface with no shared abstraction.
2. **Redundant surface** — the CLI-first `omc team` runtime already spawns real tmux worker panes for Codex and Gemini. The MCP wrappers duplicated that capability inside the session without the isolation, parallelism, or lifecycle management that tmux workers provide.

Requests to restore the `x`/`g` MCP provider wrappers or add new in-process MCP adapters for Codex, Gemini, or other external providers are out of scope for the same reasons.

## Escape hatches

**For multi-provider work inside a session**, use `/ccg` (routes via `/ask codex` + `/ask gemini`, Claude synthesizes):

```bash
/ccg Review this PR — architecture (Codex) and UI components (Gemini)
```

**For terminal tmux CLI workers**, use `omc team`:

```bash
omc team 2:codex "review auth module for security issues"
omc team 2:gemini "redesign UI components for accessibility"
```

**For single-provider advice**, use `omc ask`:

```bash
omc ask codex "explain this algorithm"
omc ask gemini "suggest a better data structure here"
```

## Related

- README §"tmux CLI Workers — Codex & Gemini (v4.4.0+)" for the full surface comparison table.
