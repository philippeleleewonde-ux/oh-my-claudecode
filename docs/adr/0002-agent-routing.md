# ADR-0002: Declarative Agent Routing via PreToolUse Hook

**Status**: Accepted (2026-05-17). Sprint 3.1 prerequisites complete; **shipped with mode: "off"** by default for opt-in safety.

## Sprint 3.1 prerequisites (COMPLETED 2026-05-17)

- [x] Workflow skills bypass via state-file detection — `scripts/agent-router.mjs:detectActiveWorkflowSkill`
- [x] Log analyzer — `scripts/agent-routing-analyze.mjs`
- [x] Corpus regression test (>= 80% alignment baseline) — `src/__tests__/agent-routing-corpus.test.ts`

**Status**: agent-router infrastructure complete. Default mode remains `"off"` for opt-in safety.

To enable manually:
1. Edit `config/agent-routing.jsonc`: change `"mode": "off"` to `"mode": "advisory"` and set `"logDecisions": true`
2. Watch logs for 14 days via `node scripts/agent-routing-analyze.mjs --days 14`
3. If alignment rate >= 95% sustained, consider `"mode": "strict"`

Workflow skills bypass is automatic via state-file detection. The router reads
`.omc/state/sessions/{sessionId}/{skill}-state.json` (and legacy `.omc/state/{skill}-state.json`)
and skips routing when any of `autopilot`, `ralph`, `ultrawork`, `team`, `ralplan`,
`deep-interview`, or `ultraqa` is `active: true`. Explicit `OMC_PARENT_SKILL` env
var and `input.parent_skill` overrides remain supported.

Sunset clause **2026-07-15** remains: if advisory mode is not activated by that
date OR if alignment never reaches 80%, revisit or retire.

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
