# Token Dashboard

Live context-window usage injected into every `PreToolUse` system reminder.

## What it does

At each tool call, the hook reads the current Claude Code session transcript,
estimates how many tokens have been consumed, and prepends a status line such as:

```
🟢 [TOKENS: ~12,400 / 200,000 (6%)]
```

Status indicators:

| Indicator | Meaning          | Default threshold |
|-----------|------------------|-------------------|
| 🟢        | Healthy          | < 50%             |
| 🟡        | Warning          | 50% – 75%         |
| 🟠        | High             | 75% – 90%         |
| 🔴        | Critical         | ≥ 90%             |

## Context window detection

The limit is detected from the active model ID:

- Model ID contains `[1m]` → **1,000,000 tokens** (extended context variants)
- All other models → **200,000 tokens** (Claude 3.5 / Claude 4 default)

Detection reads `CLAUDE_MODEL` then `ANTHROPIC_MODEL` from the environment.

## Configuration

Add a `tokenDashboard` section to `.claude/omc.jsonc` in your project:

```jsonc
{
  "tokenDashboard": {
    "enabled": true,
    "thresholds": { "warning": 0.75, "critical": 0.9 },
    "asciiOnly": false
  }
}
```

| Key                    | Type    | Default | Description                                      |
|------------------------|---------|---------|--------------------------------------------------|
| `enabled`              | boolean | `true`  | Set to `false` to disable the dashboard entirely |
| `thresholds.warning`   | number  | `0.75`  | Fraction at which indicator turns 🟡             |
| `thresholds.critical`  | number  | `0.90`  | Fraction at which indicator turns 🔴             |
| `asciiOnly`            | boolean | `false` | Use `[OK]/[WARN]/[HIGH]/[CRIT]` instead of emoji |

### Disabling

```jsonc
{ "tokenDashboard": { "enabled": false } }
```

## Performance

Token counting uses an **mtime-based in-memory cache**: the transcript file is
re-read only when its modification time changes. In practice this means < 1 ms
overhead on subsequent tool calls in the same Node process lifetime.

Tokens are estimated using the standard Anthropic heuristic of **4 characters
per token**. This is an approximation — system prompts, tool schemas, and
injected context from hooks are not included in the transcript and therefore not
counted. Expect the displayed number to be ~10–30% lower than the true context
usage reported by the API.

## Troubleshooting

**Tokens always show 0 or null**
The hook cannot locate the transcript file. Verify that `transcript_path` is
passed by the Claude Code hook runtime (it is available in PreToolUse payloads
from Claude Code ≥ 1.x). The hook falls back gracefully and skips the line when
the file is missing.

**Number seems too low**
Expected — system prompts and tool schemas are not in the transcript. The
display reflects user/assistant message content only.

**Emoji not rendering**
Set `"asciiOnly": true` in your `tokenDashboard` config.
