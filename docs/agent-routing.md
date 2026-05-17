# Agent Routing

## Overview

OMC's `Task(subagent_type=X)` delegation was historically probabilistic: Claude read `CLAUDE.md` and inferred the best agent for each task, with no validation. Agent routing replaces this with a **declarative rule table** at `config/agent-routing.jsonc`. A PreToolUse hook (`scripts/agent-router.mjs`) intercepts every `Task` call, matches the description against priority-sorted regex patterns, and either passes through, emits a reminder, or blocks the call when the proposed agent diverges from the rule's optimal choice.

## Activation (opt-in)

**Default: disabled (`mode: "off"`).** The hook ships installed but inactive.
Sprint 3.1 prerequisites are complete (see ADR-0002): workflow-skill bypass via
state-file detection, log analyzer, and corpus regression test.

To enable advisory mode:
1. Edit `config/agent-routing.jsonc` — set `"mode": "advisory"` and `"logDecisions": true`
2. Collect logs for ~14 days
3. Analyze via `node scripts/agent-routing-analyze.mjs --days 14`
4. If alignment rate >= 95% sustained, tighten to `"mode": "strict"`

Config file presence alone is not enough: even with the file present, `mode: "off"`
means every `Task` call passes through unchanged.

### Analyzing logs

```bash
node scripts/agent-routing-analyze.mjs              # last 7 days (text)
node scripts/agent-routing-analyze.mjs --days 14    # custom window
node scripts/agent-routing-analyze.mjs --json       # machine-readable
node scripts/agent-routing-analyze.mjs --top 10     # top N rules
```

The analyzer reports alignment rate (eligible decisions only — excludes skips
and no-matches), top misaligned rules, top fired rules, and recommendations
tied to the 80% / 95% thresholds.

### Workflow-skill bypass (automatic)

The router skips routing automatically when any workflow skill is active for
the current session. Detection order:

1. `input.parent_skill` field on the Task tool input
2. `OMC_PARENT_SKILL` environment variable
3. State files written by the skill itself:
   - Session-scoped: `.omc/state/sessions/{sessionId}/{skill}-state.json` with `"active": true`
   - Legacy fallback: `.omc/state/{skill}-state.json` with `"active": true`

Skills covered: `autopilot`, `ralph`, `ultrawork`, `team`, `ralplan`,
`deep-interview`, `ultraqa`.

## Modes

| Mode       | Behavior                                                                                          |
|------------|---------------------------------------------------------------------------------------------------|
| `off`      | **Default**. Pass-through, no enforcement. Logs are skipped.                                      |
| `advisory` | Emit reminder via `hookSpecificOutput.additionalContext` when proposed != optimal.                |
| `strict`   | Block via `hookSpecificOutput.permissionDecision='deny'` (exit 0). Claude must retry with the routed agent. |

Set the mode in `config/agent-routing.jsonc` under the top-level `"mode"` key.

## Override

Three override paths, in order of precedence:

1. **`OMC_AGENT_ROUTING_MODE` env var** — accepts `off`, `advisory`, or `strict`. Highest precedence; overrides the config file mode for the current process.
2. **Edit `config/agent-routing.jsonc`** — change the `"mode"` key. Persisted.
3. **`OMC_PARENT_SKILL` env var** — set to a workflow-skill name (e.g. `autopilot`) to bypass routing for the current process. Used internally by workflow skills.

## Caller exceptions

The following skills orchestrate their own agents through internal logic. The router skips them entirely (via `input.parent_skill` or `OMC_PARENT_SKILL`):

- `autopilot`
- `ralph`
- `ultrawork`
- `team`
- `ralplan`
- `deep-interview`
- `ultraqa`

Rationale: imposing the generic routing rules on workflow skills would conflict with their deliberate orchestration choices (e.g. `team` may legitimately send a security task to `executor` as part of a pipeline).

## Adding a new rule

Edit `config/agent-routing.jsonc` and add an entry under `"rules"`:

```jsonc
{
  "id": "kebab-case-rule-id",
  "trigger": { "type": "task_description", "pattern": "/\\bregex\\b/i" },
  "action": { "force_agent": "agent-name", "model_hint": "haiku|sonnet|opus" },
  "priority": 80,
  "notes": "Short rationale."
}
```

Priority guidance:

- **95+** — critical (security, code review)
- **80–90** — standard specialized rules (architecture, debug, verify, test, design)
- **70–79** — research/docs lookups

No catch-all rule exists. If no specialist matches, the hook passes through
silently — `subagent_type` is left untouched. This avoids biasing every
unmatched task toward a generic agent (e.g. `executor`) and lets Claude's own
routing decision stand.

Test the regex in isolation before committing:

```bash
node -e "console.log(/\\bcode\\s*review\\b/i.test('please code review this PR'))"
```

After editing, regenerate the human-readable overview:

```bash
npm run docs:routing
# or directly:
node scripts/generate-agent-routing-doc.mjs
```

This rewrites `agents/_routing.md`. Commit both files together.

## Logs format

When `logDecisions: true` (**opt-in**; default is `false`), each routing
decision appends one line to:

```
.omc/logs/agent-routing-YYYY-MM-DD.jsonl
```

Schema (one JSON object per line):

```jsonc
{
  "timestamp": "2026-05-17T14:23:00.000Z",
  "proposed": "executor",            // what Claude sent
  "optimal": "code-reviewer",        // what the rule says (null on no-match)
  "ruleId": "code-review",           // matching rule (or "no-match")
  "aligned": false,                  // proposed === optimal (null on no-match)
  "mode": "advisory",                // active mode at decision time
  "descriptionPreview": "code review this PR for…"  // first 100 chars
}
```

Logs are best-effort; the hook never fails on log-write errors.

## Troubleshooting

- **"Why aren't reminders showing?"** — `mode: "off"` is the default. Enable in `config/agent-routing.jsonc` or set `OMC_AGENT_ROUTING_MODE=advisory` for the current process.
- **"How do I disable temporarily?"** — Already off by default. If you previously enabled it, set `OMC_AGENT_ROUTING_MODE=off` or revert the config `mode`.
- **"All my `Task` calls are blocked."** — Strict mode is too tight too early. Switch to advisory: `OMC_AGENT_ROUTING_MODE=advisory` or edit `config/agent-routing.jsonc` `"mode": "advisory"`.
- **"My new rule never fires."** — Test the regex in isolation (`node -e "console.log(/your-pattern/.test('your task description'))"`). Remember that a higher-priority rule may match first. Also verify `mode` isn't `"off"`.
- **"`config/agent-routing.jsonc` has a typo — does the hook crash?"** — No. The hook fails-loud to stderr (`CONFIG PARSE ERROR`) and disables routing for the invocation. `Task` calls pass through normally.

## See also

- `config/agent-routing.jsonc` — source of truth
- `agents/_routing.md` — auto-generated rule overview
- `docs/adr/0002-agent-routing.md` — design decision record
