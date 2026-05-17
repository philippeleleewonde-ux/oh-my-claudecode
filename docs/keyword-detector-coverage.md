# Keyword Detector Coverage

All skills wired in `scripts/keyword-detector.mjs`, in priority order.

## Wired Skills (33 total)

| Skill | Trigger regex | Priority order | Anti-collisions |
|---|---|---|---|
| `cancel` | `/\b(cancelomc\|stopomc)\b/i` | 1 | — |
| `ralph` | `/\b(ralph\|don't stop\|must complete\|until done)\b\|(랄프)(?!로렌)/i` | 2 | Korean: excludes "랄프로렌" |
| `autopilot` | `/\b(autopilot\|auto[\s-]?pilot\|full[\s-]?auto)\b\|(오토파일럿)/i` or `handle it all` | 3 | — |
| `ultrawork` | `/\b(ultrawork\|ulw\|uw)\b\|(울트라워크)/i` | 4 | — |
| `ccg` | `/\b(ccg\|claude-codex-gemini)\b\|(씨씨지)/i` | 5 | — |
| `ralplan` | `/\b(ralplan)\b\|(랄플랜)/i` | 6 | Requires explicit invocation context |
| `deep-interview` | `/\b(deep[\s-]interview\|ouroboros)\b\|(딥인터뷰)/i` | 7 | — |
| `ai-slop-cleaner` | explicit slop pattern OR action + smell pattern | 8 | Two-pattern AND gate for action+smell |
| `tdd` | `/\b(tdd)\b\|(테스트\s?퍼스트)/i` or `test first` or `red green` | 9 | — |
| `code-review` | `/\b(code\s+review\|review\s+code)\b\|(코드\s?리뷰)(?!어)/i` | 10 | Skipped if review-seed context |
| `security-review` | `/\b(security\s+review\|review\s+security)\b\|(보안\s?리뷰)(?!어)/i` | 11 | Skipped if review-seed context |
| `ultrathink` | `/\b(ultrathink\|think hard\|think deeply)\b\|(울트라씽크)/i` | 12 | — |
| `deepsearch` | `/\b(deepsearch)\b\|(딥\s?서치)/i` or `search the codebase` or `find in codebase` | 13 | — |
| `analyze` | `/\b(deep[\s-]?analyze\|deepanalyze)\b\|(딥\s?분석)/i` | 14 | Requires "deep" prefix to avoid bare "analyze" |
| `wiki` | `/\b(wiki(?:\s+(?:this\|add\|lint\|query))?)\b/i` | 15 | — |
| `diagnose` | `/\bdiagnose\s+this\b/i` or `/\bdebug\s+this\b/i` | 16 | Takes priority over `debug` skill |
| `debug` | `/\b(debugger?)\b/i` or `/\bdebug\b/i` (not when "debug this" or "diagnose this") | 17 | diagnose checked FIRST; "debug this" routes to diagnose, not debug |
| `plan` | `/\b(plan\s+this\|create\s+a\s+plan\|let'?s\s+plan\|planifie)\b/i` | 18 | Requires explicit phrase; bare "plan" ignored |
| `verify` | `/\b(verify\s+this\|v[eé]rifie\|verify\s+the\|check\s+if\s+it\s+works)\b/i` | 19 | Requires suffix/object |
| `team` | `/\b(spawn\s+team\|coordinate\s+agents\|team\s+mode\|deploy\s+team)\b/i` | 20 | Bare "team" not matched; explicit phrases only |
| `trace` | `/\btrace\s+(this\|the\s+flow\|the\s+execution\|cross[-\s]agent)\b/i` | 21 | Requires "trace + object"; "trace amounts" not matched |
| `learner` | `/\b(learn\s+this\|save\s+this\s+learning\|extract\s+a\s+skill)\b/i` | 22 | Bare "learn" not matched |
| `remember` | `/\bremember\s+(this\|that\|to)\b/i` | 23 | "remember when/where/who" not matched |
| `setup` | `/\b(setup\s+omc\|install\s+omc\|omc\s+setup\|configure\s+omc)\b/i` | 24 | Requires "omc" in phrase |
| `release` | `/\b(cut\s+a\s+release\|ship\s+a\s+version)\b/i` or `/\brelease\b/i` | 25 | Informational context guard applies |
| `ultraqa` | `/\b(ultraqa\|qa\s+cycle\|qa\s+loop)\b/i` | 26 | Bare "QA" or "Q&A" not matched |
| `prototype` | `/\b(prototype\s+this\|let\s+me\s+play\s+with\|try\s+a\s+few\s+designs\|mock\s+up)\b/i` | 27 | Bare "prototype" as noun not matched |
| `zoom-out` | `/\b(zoom\s+out\|bigger\s+picture\|i\s+don'?t\s+know\s+this\s+area\|map\s+this\s+module)\b/i` | 28 | "zoom in/into" not matched |
| `to-issues` | `/\b(to\s+issues\|convertis\s+en\s+issues\|create\s+issues\s+from\|publish\s+to\s+tracker)\b/i` | 29 | "to issue an order" not matched |
| `to-prd` | `/\b(to\s+prd\|draft\s+(?:a\s+)?prd\|[eé]cris\s+le\s+prd\|spec\s+this\s+out)\b/i` | 30 | "from start to product" not matched |
| `deep-dive` | `/\b(deep[\s-]dive(?:\s+into)?\|investigate\s+deeply)\b/i` | 31 | — |
| `handoff` | `/\bhandoff\b/i` or `passation` or `compacte cette conversation` | 32 | — |
| `triage` | `/\btriage\b/i` or `trier les issues` | 33 | — |

## Slash-only Skills (no keyword auto-detection)

These skills are intentionally NOT wired to keyword auto-detection. Invoke them explicitly via `/oh-my-claudecode:<name>`.

| Skill | Reason |
|---|---|
| `ask` | Delegated provider routing — auto-detection would intercept user questions |
| `autoresearch` | Broad enough to conflict with `deepsearch` |
| `configure-notifications` | Config action, no natural keyword |
| `deepinit` | Initialization — always explicit |
| `external-context` | Context loading — always explicit |
| `git-guardrails` | Safety gate — must be opt-in |
| `hud` | UI config — always explicit |
| `mcp-setup` | Setup action — always explicit |
| `omc-doctor` | Diagnostic utility — always explicit |
| `omc-reference` | Reference lookup — always explicit |
| `omc-setup` | Setup action (use `setup omc` trigger for `setup` skill) |
| `omc-teams` | Team configuration — always explicit |
| `project-session-manager` | Session management — always explicit |
| `sciomc` | Scientific mode — always explicit |
| `self-improve` | Self-modification — must be opt-in |
| `skill` | Skill management — always explicit |
| `skillify` | Skill creation — always explicit |
| `visual-verdict` | Visual QA — always explicit |
| `writer-memory` | Memory management — always explicit |
