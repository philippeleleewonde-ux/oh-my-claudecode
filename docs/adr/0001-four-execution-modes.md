# Four separate execution-mode skills instead of one unified skill

**Status:** Accepted

## Context

OMC needs to support autonomous task execution across a spectrum of use cases: end-to-end single-shot delivery, persistent retry loops, parallel workloads, and coordinated multi-agent pipelines. A single "run" entry point would have to negotiate between incompatible behavioral contracts — persistence policy, parallelism model, agent count, and verification strategy differ fundamentally between these modes.

## Decision

Maintain `autopilot`, `ralph`, `ultrawork`, and `team` as four independent skills rather than collapsing them into one.

- `autopilot` — end-to-end autonomous execution from idea to working code; fires once, delegates internally.
- `ralph` — self-referential retry loop; persists until the task is done or a kill switch fires; suited for long-running repair/completion work.
- `ultrawork` — parallel workload fan-out; runs multiple sub-tasks concurrently to maximize throughput on decomposable problems.
- `team` — coordinated multi-agent pipeline (`team-plan → team-prd → team-exec → team-verify → team-fix`); the canonical orchestration surface since v4.1.7.

## Consequences

- Users must choose the mode that matches their intent; the tradeoff is explicit, not hidden.
- Each skill can evolve its own behavioral contract (loop bounds, parallelism, pipeline stages) independently.
- Adding a new execution strategy in the future means adding a new skill, not modifying a shared entry point.
- Documentation and keyword triggers (`autopilot:`, `ralph:`, `ulw:`, `/team`) map 1-to-1 to each skill, eliminating ambiguity.

## Considered Alternatives

1. **Unified `/run` skill with `--mode={autopilot|ralph|ultrawork|team}` flag**
   - Pro: single entry point, less surface
   - Con: each mode has fundamentally different state-machine semantics (autopilot=phased, ralph=loop, ultrawork=parallel batch, team=multi-agent coordination). Flag-based dispatch hides these differences from the user, leading to wrong-mode invocations.
   - Verdict: Rejected — separate skills make the contract explicit at the call site.

2. **Two-skill split (`/once` and `/loop`)**
   - Pro: cleaner mental model (one-shot vs persistent)
   - Con: `team` and `ultrawork` aren't trivially classifiable as either. Team can be one-shot or looped via `team ralph`. Ultrawork is batch-parallel, not strictly once nor loop.
   - Verdict: Rejected — fails to capture the multi-agent dimension.

3. **Current 4-mode split** (chosen)
   - Pro: each mode optimizes a distinct execution shape (phased / persistent loop / parallel batch / multi-agent coordination). User decision is informed by the skill name itself.
   - Con: redundant boilerplate across 4 SKILL.md files; cognitive surface for new users.
   - Mitigation: keyword auto-detection routes the common phrasings; CLAUDE.md catalog disambiguates.
