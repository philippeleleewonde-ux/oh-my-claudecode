---
name: team
description: Spawn N coordinated agents on a shared task list using Claude Code native teams. Use when user says "/team", "team mode", "spawn agents", "coordinate N agents", or wants multi-agent parallel execution with inter-agent messaging and task dependencies.
argument-hint: "[N:agent-type] [ralph] <task description>"
aliases: []
level: 4
---

<Internals_See_Also>
- Runtime internals: docs/team/RUNTIME.md
- CLI workers (Codex/Gemini): docs/team/CLI-WORKERS.md
- Worktree isolation: docs/team/WORKTREES.md
- Role routing config: docs/team/ROLE-ROUTING.md
</Internals_See_Also>

# Team Skill

<Purpose>
Spawn N coordinated agents working on a shared task list using Claude Code's native team tools — built-in team management, inter-agent messaging, and task dependencies with no external dependencies. Replaces the legacy `/swarm` skill (the `swarm` compatibility alias was removed in #1131).
</Purpose>

<Use_When>
- User invokes `/team`, `/oh-my-claudecode:team`, or says "team mode", "spawn agents", "coordinate N agents"
- A task naturally decomposes into 2+ independent or partially-ordered subtasks
- Work benefits from parallel execution with inter-agent coordination
- User combines `team` with `ralph` keyword for persistence + multi-agent orchestration
</Use_When>

<Do_Not_Use_When>
- Task is a single-file edit or trivial change (use direct execution or a single `executor` delegate)
- Task is purely advisory/analytical with no code changes (use `architect`, `analyst`, or `critic` directly)
- User asks for a one-shot CLI worker without coordination (use `omc team N:codex|gemini "..."` or `/ccg` instead)
- Caller is itself a team worker (workers must never re-invoke `/team`)
</Do_Not_Use_When>

<Why_This_Exists>
Multi-agent work without team infrastructure devolves into uncoordinated parallel edits with merge conflicts and duplicated effort. The team skill provides:

1. **Decomposition discipline** — the lead must decompose into file/module-scoped subtasks with explicit dependencies before any worker is spawned.
2. **Owner pre-assignment** — there is no atomic claim in the native task store, so the lead assigns owners to prevent races.
3. **Message-driven coordination** — workers report progress via `SendMessage`; the lead reassigns work as tasks complete.
4. **Staged pipeline with verification** — `team-plan → team-prd → team-exec → team-verify → team-fix` with bounded fix loops, so multi-agent runs converge on verified outcomes rather than drifting.
5. **Hybrid execution** — Claude agent teammates plus Codex/Gemini CLI workers in tmux panes, with provider/model routing per canonical role.
</Why_This_Exists>

## Usage

```
/oh-my-claudecode:team N:agent-type "task description"
/oh-my-claudecode:team "task description"
/oh-my-claudecode:team ralph "task description"
```

### Parameters

- **N** — Number of teammate agents (1-20). Optional; defaults to auto-sizing based on task decomposition.
- **agent-type** — OMC agent to spawn for the `team-exec` stage (e.g., executor, debugger, designer, codex, gemini). Optional; defaults to stage-aware routing. Use `codex` or `gemini` to spawn CLI workers (requires the respective CLIs installed — see [docs/team/CLI-WORKERS.md](../../docs/team/CLI-WORKERS.md)).
- **task** — High-level task to decompose and distribute among teammates.
- **ralph** — Optional modifier. Wraps the team pipeline in Ralph's persistence loop (retry on failure, architect verification before completion). See [docs/team/RUNTIME.md#team--ralph-composition](../../docs/team/RUNTIME.md#team--ralph-composition).

## Modes

Two execution modes, chosen automatically based on `agent-type`:

- **Claude-native teammates** — full Claude Code tool access (Read/Write/Edit/Bash/Task), participate in `SendMessage` coordination, support task dependencies and graceful shutdown. Default mode.
- **OMC CLI workers (Codex/Gemini)** — run in tmux panes with filesystem access, autonomous one-shot execution, no `SendMessage` participation (lead reads outboxes). See [docs/team/CLI-WORKERS.md](../../docs/team/CLI-WORKERS.md).

Per-role routing (which provider/model backs each canonical role) is configured in `.claude/omc.jsonc` under `team.roleRouting` — see [docs/team/ROLE-ROUTING.md](../../docs/team/ROLE-ROUTING.md).

## Pipeline (Summary)

`team-plan → team-prd → team-exec → team-verify → team-fix (loop)`

Each stage uses specialized agents (planner/analyst/architect at plan, verifier/code-reviewer/security-reviewer at verify, etc.), not just executors. The user's `N:agent-type` parameter only overrides the `team-exec` worker type. Full stage table, entry/exit criteria, and handoff convention live in [docs/team/RUNTIME.md#staged-pipeline-canonical-team-runtime](../../docs/team/RUNTIME.md#staged-pipeline-canonical-team-runtime).

Stage handoffs are written to `.omc/handoffs/<stage>.md` (10-20 lines: Decided / Rejected / Risks / Files / Remaining). The next stage's agents read the prior handoff before starting work — this is the only way decision context survives lead context compaction or worker restarts.

## Storage Layout (At a Glance)

Claude Code manages team and task storage under the user config dir:

```
~/.claude/
  teams/{slug}/config.json    # Team metadata + members array
  tasks/{slug}/
    .lock                     # File lock for concurrent access
    {id}.json                 # One file per task (real + internal)
```

OMC state and handoffs live alongside the worktree:

```
.omc/
  state/team-state.json       # current_phase, fix_loop_count, linked_ralph, …
  handoffs/<stage>.md         # Stage transition decision logs
  worktrees/{team}/{worker}/  # Optional per-worker git worktrees
```

Full storage layout, locking model, and v2 event-driven runtime details in [docs/team/RUNTIME.md#architecture-overview](../../docs/team/RUNTIME.md#architecture-overview) and [docs/team/RUNTIME.md#runtime-v2-event-driven](../../docs/team/RUNTIME.md#runtime-v2-event-driven).

<Steps>

### Step 0 — State initialization
Call `state_write(mode="team", active=true, current_phase="team-plan", session_id=<current_session_id>)` before any specialist `Task()` call (including the Step 2 decomposition explore/architect calls). Include an `updated_at` ISO-8601 timestamp and refresh it on every phase transition. This activates the agent-router workflow bypass so the lead's many fan-out delegations do not each trigger advisory routing reminders. Step 3 will refresh state with the team-create payload — Step 0's call is purely the bypass activation.

### Step 1 — Parse input
Extract **N** (validate 1-20), **agent-type** (validate maps to a known OMC subagent), and **task description**.

### Step 2 — Decompose the task
Use `explore` or `architect` to break the task into N subtasks. Each subtask must be:
- File-scoped or module-scoped (no overlapping writes)
- Independent or with clear dependency ordering
- Equipped with a concise `subject` and detailed `description`

### Step 3 — Create the team
Call `TeamCreate` with a slug derived from the task (lowercase letters, numbers, hyphens). The current session becomes `team-lead@{slug}`. Then write OMC state via `state_write(mode="team", active=true, current_phase="team-plan", state={...})`. Full state schema in [docs/team/RUNTIME.md#state-persistence](../../docs/team/RUNTIME.md#state-persistence).

### Step 4 — Create tasks with dependencies
Call `TaskCreate` for each subtask. Use `TaskUpdate` with `addBlockedBy` for dependencies. **Pre-assign owners** via `TaskUpdate(taskId, owner)` before spawning workers — there is no atomic claiming. Task creation reference in [docs/team/RUNTIME.md#task-lifecycle](../../docs/team/RUNTIME.md#task-lifecycle).

### Step 5 — Spawn teammates in parallel
Call `Task(subagent_type, team_name, name, prompt)` for each worker. **Spawn all in parallel — do not wait for one before spawning the next.** Each prompt must include the agent preamble defined in [docs/team/RUNTIME.md#agent-preamble](../../docs/team/RUNTIME.md#agent-preamble), with the worker-type addendum appended.

### Step 6 — Monitor progress
The lead monitors via two channels:
1. **Inbound `SendMessage`** — teammates report task completion or blockers; messages auto-deliver as new turns.
2. **`TaskList` polling** — call periodically (default 30s) to verify state and catch stuck workers.

Coordination actions: unblock teammates with messages, reassign work to idle workers, handle failures by reassigning or spawning replacements. Watchdog rules and outbox auto-ingestion (for CLI workers) in [docs/team/RUNTIME.md#monitor-phase](../../docs/team/RUNTIME.md#monitor-phase).

### Step 7 — Run verify/fix loop
After `team-exec` completes, transition to `team-verify`. If verification fails, transition to `team-fix` and loop back to `team-exec`. Bounded by `max_fix_loops` (default 3). On every transition, update state with `state_write(mode="team", current_phase=..., state={...})` and write a handoff to `.omc/handoffs/<stage>.md`.

### Step 8 — Shutdown and cleanup
When all real (non-internal) tasks are completed or failed:
1. Send `shutdown_request` to each teammate.
2. Wait up to 30s per teammate for `shutdown_response(approve: true)`.
3. Call `TeamDelete` only after all teammates confirmed or timed out.
4. Run the orphan scan (`scripts/cleanup-orphans.mjs --team-name {slug}`).
5. Clear state: `state_clear(mode="team")` (and `state_clear(mode="ralph")` if linked).

Full shutdown protocol, orphan scan details, and linked-mode cancellation in [docs/team/RUNTIME.md#shutdown-protocol-blocking](../../docs/team/RUNTIME.md#shutdown-protocol-blocking) and [docs/team/RUNTIME.md#cancellation](../../docs/team/RUNTIME.md#cancellation).

</Steps>

<Examples>

<Good>
```bash
/team 5:executor "fix all TypeScript errors across the project"
```
Lead decomposes by directory (auth/, api/, utils/, components/, types/), pre-assigns owners, spawns 5 executors in parallel, monitors via `SendMessage`, runs `team-verify` to confirm `tsc --noEmit` passes, cleans up.
</Good>

<Good>
```bash
/team ralph "build a complete REST API for user management"
```
Team pipeline runs inside Ralph's persistence loop. If `team-verify` fails or architect rejects, fix loop kicks in. If fix loop exhausts, Ralph increments iteration and retries the full pipeline.
</Good>

<Good>
```bash
/team 2:codex "review architecture and suggest improvements"
```
Spawns two Codex CLI workers in tmux panes with filesystem access. Lead reads their outboxes, collects results, marks tasks complete. Requires `npm install -g @openai/codex`.
</Good>

<Bad>
```bash
/team 8:executor "fix the typo in README.md"
```
Single-file trivial change — overkill. Use direct execution or a single `executor` delegate. Team mode adds decomposition + monitoring overhead for no parallelism gain.
</Bad>

<Bad>
```bash
/team 3:executor "make the code better"
```
Vague task with no decomposable scope. Lead has nothing to break into file-scoped subtasks. Either refine the task (e.g., "refactor the auth module for testability") or use `/oh-my-claudecode:ralplan` to crystallize requirements first.
</Bad>

<Bad>
A team worker (e.g. `worker-1@some-team`) invokes `/team ...` from inside its own run. Workers must never spawn sub-teams or call orchestration skills — this violates the worker preamble and creates uncontrolled fan-out.
</Bad>

</Examples>

## Per-Role Provider & Model Routing

Configure which provider (`claude`, `codex`, `gemini`) and which model tier backs each canonical role in `.claude/omc.jsonc` under `team.roleRouting`. Routing resolves **once** at team creation and persists in `TeamConfig.resolved_routing` — spawn, scale-up, and restart all use the snapshot. Empty `team.roleRouting` preserves pre-patch behavior (all Claude). Full schema, env override (`OMC_TEAM_ROLE_OVERRIDES`), alias normalization, and missing-CLI fallback in [docs/team/ROLE-ROUTING.md](../../docs/team/ROLE-ROUTING.md).

## Worktree Isolation

CLI workers can operate in isolated git worktrees at `.omc/worktrees/{team}/{worker}` on branch `omc-team/{team}/{worker}`. Merge-back uses `git merge --no-ff` for clear history. Cleanup happens at team shutdown, not individual worker shutdown (preserves post-mortem inspection). API details in [docs/team/WORKTREES.md](../../docs/team/WORKTREES.md).

## Common Gotchas

1. **Internal tasks pollute `TaskList`** — spawned teammates auto-create internal tasks (`metadata._internal: true`). Filter them when counting real tasks.
2. **No atomic claiming** — pre-assign owners via `TaskUpdate(taskId, owner)` before spawning workers; workers only pick tasks assigned to them.
3. **Task IDs are strings** — always pass `"1"`, `"2"`, `"3"` to `taskId`, never integers.
4. **`TeamDelete` requires empty team** — all teammates must be shut down first (the lead is excluded from this check).
5. **`shutdown_response` needs `request_id`** — workers must extract the `request_id` from the incoming request JSON; fabricating it silently fails the shutdown.
6. **Broadcast is expensive** — sends N separate messages. Use `message` (DM) by default; reserve broadcast for truly team-wide alerts.
7. **CLI workers are one-shot** — they cannot use `TaskList`/`TaskUpdate`/`SendMessage`. Lead manages their lifecycle via prompt file + outbox polling.

Full gotcha list (including team-name slug rules, member auto-removal on shutdown, and config.json prompt visibility) in [docs/team/RUNTIME.md#gotchas](../../docs/team/RUNTIME.md#gotchas).

<Final_Checklist>
Before claiming a team run is complete, verify:
- [ ] All real (non-internal) tasks in `TaskList` show `completed` or terminal `failed`
- [ ] `team-verify` stage passed (verifier + any required reviewers approved)
- [ ] All teammates returned `shutdown_response(approve: true)` or timed out
- [ ] `TeamDelete` succeeded (no lingering members in `~/.claude/teams/{slug}/config.json`)
- [ ] Orphan scan (`scripts/cleanup-orphans.mjs --team-name {slug}`) reports zero orphans
- [ ] OMC state cleared: `state_read(mode="team")` returns inactive
- [ ] If linked to Ralph: `state_read(mode="ralph")` also cleared
- [ ] All `.omc/handoffs/<stage>.md` documents written for completed stages
- [ ] If worktrees were used: `cleanupTeamWorktrees` ran and all `omc-team/{slug}/*` branches removed
</Final_Checklist>
