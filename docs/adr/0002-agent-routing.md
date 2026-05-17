# ADR-0002: Declarative Agent Routing via PreToolUse Hook

**Status**: Accepted (2026-05-17) — but **shipped with mode: "off"** until Sprint 3.1.

## Sprint 3.1 prerequisites (gates strict mode adoption)

1. Workflow skills inject `OMC_PARENT_SKILL` env var when spawning agents
2. Log analyzer script (`scripts/agent-routing-analyze.mjs`) provides alignment metrics
3. 14 consecutive days of `advisory` mode with >= 95% alignment rate
4. Regex corpus regression test against ≥ 50 historical Task() descriptions

If these criteria are not met by **2026-07-15** (8 weeks from now), this ADR
should be revisited or retired entirely.

## Context

OMC has 19 specialized agents (analyst, architect, code-reviewer, debugger, executor, etc.). When Claude delegates work via `Task(subagent_type=X)`, the choice of `X` is purely probabilistic — Claude reads `CLAUDE.md` and infers. No mechanism validates the choice.

For ambiguous prompts like "investigate this issue", Claude might pick `debugger`, `tracer`, or `executor` — three plausible choices, one optimal, no enforcement.

## Decision

Introduce a declarative routing table at `config/agent-routing.jsonc` and a PreToolUse hook (`scripts/agent-router.mjs`) that intercepts every `Task` invocation. Rules are priority-sorted regex patterns over the task description. If the proposed `subagent_type` differs from the rule's forced agent:

- **Advisory mode** (default): inject reminder into Claude's context via `hookSpecificOutput.additionalContext`.
- **Strict mode**: block via `hookSpecificOutput.permissionDecision='deny'` (exit 0 — modern contract).
- **Off mode**: pass through.

Workflow skills (`autopilot`, `ralph`, `ultrawork`, `team`, `ralplan`, `deep-interview`, `ultraqa`) bypass routing — they orchestrate their own agents through internal logic.

## Considered Alternatives

1. **Hardcode rules in `pre-tool-enforcer.mjs`** — Rejected: mixes orchestration with routing concerns, hard to evolve, no separate audit lane.
2. **AI-based routing classifier** — Rejected: overkill for the volume; adds non-determinism to a system supposed to reduce it. Deterministic rules suffice.
3. **Status quo (probabilistic)** — Rejected: explicit Sprint 3 root justification per `.omc/plans/sprint3-agent-router.md`.

## Consequences

- **Positive**: Deterministic routing for whitelisted patterns. Logs in `.omc/logs/agent-routing-*.jsonl` enable post-hoc analysis (opt-in via `logDecisions: true`). Easy to evolve (edit JSONC, regenerate doc). Workflow skills unaffected by design.
- **Negative**: Rule maintenance overhead. Risk of false positives if rules are too aggressive — mitigated by shipping `mode: "off"` by default.
- **Migration**: Hook **ships installed but inactive** (`mode: "off"`). Adopters must opt in by editing `config/agent-routing.jsonc` or setting `OMC_AGENT_ROUTING_MODE=advisory`. The Sprint 3.1 prerequisites above gate the path toward enabling `advisory` as the default and eventually tightening to `strict`.
- **No catch-all bias**: When no specialist rule matches, the hook passes through silently (no generic fallback recommendation). Claude's own routing decision stands.

## References

- `config/agent-routing.jsonc` (rule table)
- `scripts/agent-router.mjs` (hook implementation)
- `agents/_routing.md` (auto-generated rule overview)
- `docs/agent-routing.md` (user guide)
- `.omc/plans/sprint3-agent-router.md` (sprint plan)
