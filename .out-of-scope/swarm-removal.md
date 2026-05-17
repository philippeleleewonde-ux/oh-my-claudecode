# `swarm` mode has been removed

**Status:** Resolved — removed in v4.1.7

## Why this is out of scope

The `swarm` keyword and skill were removed in **v4.1.7** when `team` became the canonical orchestration surface. `swarm` and `team` addressed the same need — spinning up multiple coordinated agents on a shared task — but `team` ships with a well-defined staged pipeline (`team-plan → team-prd → team-exec → team-verify → team-fix`), bounded fix loops, and native Claude Code team support. Maintaining two overlapping surfaces for the same use case split documentation, confused routing, and added dead maintenance weight.

Requests to restore `swarm` as a keyword alias, a legacy compatibility shim, or a separate skill are out of scope. The behavioral contract of `swarm` is fully covered by `team`.

## Escape hatch

Use `/team` (in-session native team pipeline) or `omc team` (terminal tmux CLI workers) instead:

```bash
# In-session — native team pipeline
/team 3:executor "fix all TypeScript errors"

# Terminal — tmux CLI workers
omc team 2:codex "review auth module"
```

For single-model parallel fan-out without the full pipeline, use `/ultrawork`.

## Related requests

- README v4.1.7 note: "The legacy `swarm` keyword/skill has been removed; use `team` directly."
- See `docs/adr/0001-four-execution-modes.md` for the rationale behind the four-mode split.
