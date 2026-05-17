# oh-my-claudecode — Domain Glossary

Canonical definitions for terms used across agents, skills, documentation, and contributor discussions. When a term appears without qualification, it means what is written here.

---

## Terms

**agent**
A named, role-scoped Claude Code subprocess with a fixed prompt that shapes its behavior (e.g. `executor`, `critic`, `verifier`). Agents are invoked by orchestrators or skills; they do not self-spawn.
_Avoid:_ bot, assistant, worker (use `worker` only in the tmux-CLI context defined below)

**skill**
A slash-command behavior loaded into a Claude Code session via the plugin system. Skills encode a workflow or capability (e.g. `/autopilot`, `/ralph`). They are prompt files, not executable binaries.
_Avoid:_ command, plugin, tool (a tool is a separate concept below)

**tool**
A callable function available to an agent at runtime — either a built-in Claude Code tool (`Bash`, `Read`, `Edit`) or an MCP-registered tool (`lsp_diagnostics`, `state_read`). Tools are invoked inside agents; they are not agents themselves.
_Avoid:_ skill, function, plugin

**team**
The canonical multi-agent orchestration surface since v4.1.7. In-session: `/team` runs a staged pipeline (`team-plan → team-prd → team-exec → team-verify → team-fix`). Terminal: `omc team` spawns tmux CLI worker panes.
_Avoid:_ swarm (removed v4.1.7), crew, squad

**teammate**
A Claude Code native agent spawned inside a `/team` in-session pipeline. Teammates share the session context and communicate via the team task list.
_Avoid:_ worker (reserved for tmux CLI context)

**worker**
A tmux CLI pane spawned by `omc team N:codex|gemini|claude "..."`. Workers are OS processes running an external CLI (`codex`, `gemini`, or `claude`) in a dedicated tmux window. They die when their task completes.
_Avoid:_ teammate (reserved for in-session native team context), agent (too broad)

**executor**
The `oh-my-claudecode:executor` agent role — the implementation agent responsible for writing, editing, and verifying code changes. Also used loosely to mean "the agent that does the work" in orchestration prose.
_Avoid:_ coder, implementer

**pipeline**
The ordered sequence of stages that a `/team` run moves through: `team-plan → team-prd → team-exec → team-verify → team-fix`. The fix stage loops until verification passes or max attempts are exhausted.
_Avoid:_ workflow (too generic), chain

**mode**
An execution model invoked by a workflow skill. The four canonical modes are `autopilot`, `ralph`, `ultrawork`, `team` (see `docs/adr/0001-four-execution-modes.md`).
_Avoid:_ engine, runner

**level**
A frontmatter integer (0-4) on a skill indicating workflow tier. Level 4 = end-to-end orchestration (autopilot, ralph). Level 1 = atomic utility (handoff, zoom-out).
_Avoid:_ priority, tier (use only when quoting frontmatter syntax)

**hook**
A Claude Code lifecycle callback (PreToolUse, PostToolUse, Stop, etc.) configured in `settings.json`. Hooks inject `<system-reminder>` tags into the agent context. OMC uses hooks for keyword detection, state persistence, and notification.
_Avoid:_ trigger, interceptor, middleware

**notepad**
The OMC ephemeral scratchpad at `.omc/notepad.md` (and per-session variants). Agents write working notes here; content is session-scoped and not committed. Distinct from `project-memory`, which is persistent.
_Avoid:_ scratchpad, memo, log (use `log` only for `.omc/logs/`)

**state**
Structured JSON written by agents to `.omc/state/` via `state_read` / `state_write` tools. State persists across tool calls within a session and is used to coordinate multi-step workflows and skill-active slots.
_Avoid:_ memory (use `memory` only for project-memory or session-memory files), context

---

## Relationships

- An **agent** is a member of a **team** and uses **tools** to complete work.
- A **skill** orchestrates one or more **agents** and reads/writes **state** via **hooks**.
- A **pipeline** is the ordered execution contract of a `/team` run; **teammates** traverse it.
- **Workers** (tmux) and **teammates** (in-session) are parallel concepts for the same user intent — coordinated multi-provider execution — but are architecturally distinct runtimes.
- The **notepad** is ephemeral per-session scratch; **state** is structured coordination data; neither is the git-committed codebase.

---

## Flagged ambiguities

**team vs. swarm** — `swarm` was a prior keyword for multi-agent execution. It was removed in v4.1.7 and collapsed entirely into `team`. If you encounter `swarm` in older docs or issues, read it as `team`. See `.out-of-scope/swarm-removal.md`.

**teammate vs. worker** — These are not synonyms. A `teammate` lives inside a Claude Code session (native team API). A `worker` is an OS process in a tmux pane (CLI runtime). Both serve coordinated multi-agent execution but have different lifecycles, communication channels, and failure modes. Do not use them interchangeably.

**tool vs. skill** — A `tool` is a callable function (Bash, lsp_diagnostics). A `skill` is a slash-command workflow (/autopilot, /ralph). An agent *uses* tools; a user *invokes* skills. The distinction matters when describing what an agent can do vs. what a user can trigger.

**pipeline** — has two meanings: the `pipeline:` frontmatter field on a skill (list of prerequisite skills, e.g. `[deep-interview]`) and the `team_pipeline` (team-plan → team-prd → team-exec → team-verify → team-fix loop). Both are valid in context.
