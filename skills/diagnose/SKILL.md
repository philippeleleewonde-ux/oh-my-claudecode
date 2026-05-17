---
name: diagnose
description: Disciplined diagnosis loop for hard bugs and performance regressions. Reproduce first, hypothesise second, fix last. Use when user says "diagnose this", "debug this", "this is failing", "performance regression", "il y a un bug", reports a throw/crash, or describes something broken.
---

<Purpose>
Diagnose implements a six-phase disciplined loop for hard bugs and performance regressions. Its defining constraint: **you must have a fast, deterministic, agent-runnable feedback loop before you are allowed to hypothesise**. Skipping that constraint produces guesswork dressed as diagnosis.

This skill ORCHESTRATES the diagnosis strategy. For implementation changes identified during diagnosis, delegate to the `oh-my-claudecode:debug` agent, which EXECUTES targeted code changes. For complex trace reconstruction across hooks, state, or agent flows, escalate to the `oh-my-claudecode:trace` skill.
</Purpose>

<Use_When>
- User says "diagnose this", "debug this", "this is failing", "it's broken", "something's wrong"
- User reports a throw, crash, error message, or unexpected output
- User describes a performance regression ("it used to be fast", "latency spiked")
- User says "il y a un bug", "ca crash", "ca marche plus"
- Bug is hard — obvious attempts have already failed or no one knows where to look
- Multiple symptoms exist and the root cause is unclear
</Use_When>

<Do_Not_Use_When>
- The fix is already obvious — delegate directly to `oh-my-claudecode:debug` agent
- The issue is an OMC orchestration or session-state problem — use `oh-my-claudecode:debug` agent
- User wants to trace agent flows, hooks, or state transitions — use `oh-my-claudecode:trace` skill
- User wants architectural improvement triggered by a bug finding — use `oh-my-claudecode:plan` skill post-fix
</Do_Not_Use_When>

<Why_This_Exists>
Hard bugs resist brute-force code reading. The failure mode is: stare at code, form one plausible hypothesis, apply a guess, ship. This works for easy bugs and destroys hours on hard ones. Diagnose forces the debugging process into a structure where the feedback loop comes first — before any hypothesis is formed — because a fast pass/fail signal turns every subsequent step into evidence, not opinion.

Adapted from Matt Pocock's disciplined diagnosis methodology, integrated with OMC's agent delegation model.
</Why_This_Exists>

<Steps>

> Decision tree: bug with reproduction needed → diagnose (this skill). Build/compile/type errors → /oh-my-claudecode:debug skill. Cross-agent flow tracing → /oh-my-claudecode:trace skill.

## Phase 1 — Build a feedback loop

**This is the skill.** Everything else is mechanical. A fast, deterministic, agent-runnable pass/fail signal turns bisection, hypothesis-testing, and instrumentation into science. Without one, diagnosis is guesswork.

Spend disproportionate effort here. Be aggressive. Be creative. Try these in order:

1. **Failing test** at whatever seam reaches the bug — unit, integration, e2e.
2. **Curl / HTTP script** against a running dev server.
3. **CLI invocation** with a fixture input, diffing stdout against a known-good snapshot.
4. **Headless browser script** (Playwright / Puppeteer) asserting on DOM/console/network.
5. **Replay a captured trace** — save a real request/payload/event log to disk, replay in isolation.
6. **Throwaway harness** — minimal subset of the system, mocked deps, single function call.
7. **Property / fuzz loop** — if "sometimes wrong output", run 1000 random inputs.
8. **Bisection harness** — if bug appeared between two known states, automate `git bisect run`.
9. **Differential loop** — same input through old-version vs new-version, diff outputs.
10. **HITL bash script** — last resort. If a human must click, use `scripts/hitl-loop.template.sh` so the loop stays structured and captured output feeds back to the agent.

Once you have a loop, improve it: make it faster, sharpen the signal, make it deterministic. A 30-second flaky loop is barely better than no loop. A 2-second deterministic loop is a debugging superpower.

For non-deterministic bugs, the goal is a **higher reproduction rate** — loop 100x, parallelise, inject stress. A 50%-flake is debuggable; 1% is not.

**If you cannot build a loop**: stop and say so. List what you tried. Ask the user for: (a) access to the reproducing environment, (b) a captured artifact (HAR, log dump, core dump, screen recording), or (c) permission to add temporary production instrumentation.

> **Do not proceed to Phase 2 until you have a loop you believe in.**

---

## Phase 2 — Reproduce

Run the loop. Watch the bug appear.

- [ ] The loop produces the failure the **user** described — not a nearby different failure.
- [ ] Failure is reproducible across multiple runs (or at a high enough rate for non-deterministic bugs).
- [ ] Exact symptom is captured (error message, wrong output, timing) so Phase 5 can verify the fix.

> **Do not proceed to Phase 3 until you have reproduced the exact bug.**

---

## Phase 3 — Hypothesise

Generate **3–5 ranked falsifiable hypotheses** before testing any of them. Single-hypothesis generation anchors on the first plausible idea.

Each hypothesis must state its prediction:

> "If **X** is the cause, then **changing Y** will make the bug disappear / **changing Z** will make it worse."

If you cannot state the prediction, the hypothesis is a vibe — discard or sharpen it.

Show the ranked list to the user before testing. They often have domain knowledge that re-ranks instantly ("we just deployed a change to #3"). Don't block if the user is AFK — proceed with your ranking.

> **Do not test hypotheses before generating all of them.**

---

## Phase 4 — Instrument

Each probe must map to a specific prediction from Phase 3. Change **one variable at a time**.

Tool preference:
1. Debugger / REPL inspection — one breakpoint beats ten logs.
2. Targeted logs at the boundaries that distinguish hypotheses.
3. Never "log everything and grep".

Tag every debug log with a unique prefix, e.g. `[DBG-a4f2]`. Cleanup becomes a single grep. Untagged logs survive; tagged logs die.

For performance regressions: establish a baseline measurement first (timing harness, `performance.now()`, profiler, query plan), then bisect. Measure first, fix second.

> **Do not apply fixes during instrumentation — instrument to confirm one hypothesis, then move to Phase 5.**

---

## Phase 5 — Fix + regression test

Write the regression test **before the fix** — but only if a **correct seam** exists.

A correct seam: the test exercises the real bug pattern as it occurs at the call site. If the only available seam is too shallow (can't replicate the triggering chain), a test there gives false confidence.

If no correct seam exists, that is the finding — note it and flag the architectural gap.

If a correct seam exists:
1. Turn the minimised repro into a failing test at that seam.
2. Watch it fail (RED).
3. Delegate the fix implementation to `oh-my-claudecode:executor` agent (use `model=opus` for complex root causes). The `debug` agent (in `agents/debugger.md`) is for build/compile errors and stack trace analysis; the `trace` skill is for cross-agent flow reconstruction. For pure bug-fixing after the diagnosis converges, route to `executor`.
4. Watch it pass (GREEN).
5. Re-run the Phase 1 loop against the original (un-minimised) scenario.

> **Do not declare fixed until the Phase 1 loop passes.**

---

## Phase 6 — Cleanup + post-mortem

- [ ] Original repro no longer reproduces (re-run the Phase 1 loop)
- [ ] Regression test passes (or absence of seam is documented)
- [ ] All `[DBG-...]` instrumentation removed (grep the prefix)
- [ ] Throwaway prototypes deleted or moved to a clearly-marked debug location
- [ ] Hypothesis that turned out correct is stated in the commit/PR message

Then ask: **what would have prevented this bug?** If the answer involves architectural change (no good test seam, tangled callers, hidden coupling), hand off to `oh-my-claudecode:plan` skill with the specifics. Make the recommendation after the fix is in — you have more information now than when you started.

</Steps>

<Examples>
<Good>
User: "The export button throws a 500 intermittently."
Phase 1: Build a curl script that POSTs the export payload 50x in a loop, captures HTTP status codes.
Phase 2: Confirm 500 appears ~30% of runs — non-deterministic but debuggable.
Phase 3: Hypotheses: (1) race condition on DB connection pool, (2) payload size limit, (3) downstream service timeout.
Phase 4: Add [DBG-e1a2] log at connection acquire, measure p99 latency per run.
Phase 5: Hypothesis 1 confirmed — write regression test using concurrent export calls, delegate fix to debug agent.
Phase 6: Grep [DBG-e1a2], remove all, confirm loop passes 50/50.
</Good>

<Bad>
User: "The export button throws a 500 intermittently."
Agent: "Probably a timeout issue. I'll increase the timeout in the config." [no loop, no repro, single hypothesis, direct fix]
— This is guesswork. The real cause was a connection pool race that the timeout change would not have fixed.
</Bad>
</Examples>

<Final_Checklist>
- [ ] Phase 1 loop exists and is fast + deterministic (or rate is high enough for non-deterministic bugs)
- [ ] Exact user-described symptom is reproduced — not a nearby different failure
- [ ] 3–5 ranked falsifiable hypotheses generated before testing any
- [ ] Each probe mapped to one hypothesis, one variable changed at a time
- [ ] All [DBG-...] tags removed before closing
- [ ] Regression test written at a correct seam (or absence documented)
- [ ] Phase 1 loop re-run after fix and passes
- [ ] Winning hypothesis stated in commit message
- [ ] Post-mortem asked: what would have prevented this?
</Final_Checklist>
