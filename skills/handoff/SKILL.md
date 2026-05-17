---
name: handoff
description: Compact the current conversation into a structured handoff document so a fresh agent or session can continue the work without re-reading the full history. Trigger phrases — "handoff", "passation", "compacte cette conversation", "prochaine session reprend", "write a handoff", "save my place".
argument-hint: "What will the next session focus on? (optional)"
triggers:
  - "handoff"
  - "passation"
  - "compacte cette conversation"
  - "prochaine session reprend"
  - "write a handoff"
  - "save my place"
output-path: ".omc/handoffs/handoff-{YYYYMMDD-HHMMSS}.md"
---

<Purpose>
Handoff compacts the current conversation into a durable, self-contained document that a fresh agent or session can use to resume work immediately — without re-reading conversation history. It references existing artifacts by path rather than duplicating them, lists in-flight tasks with status, and names the recommended skills for the next session.
</Purpose>

<Use_When>
- User says "handoff", "passation", "compacte cette conversation", "prochaine session reprend"
- Context window is getting long and a fresh session is planned
- Switching between agents or handing off to a teammate
- End of a work session — user wants a resumable checkpoint
- Before running a long autonomous pipeline that might compact context
</Use_When>

<Do_Not_Use_When>
- User wants to save a planning artifact — use `.omc/plans/` directly
- User wants to commit current work — use `oh-my-claudecode:git-master`
- The session just started and there is nothing meaningful to compact
- User wants a full summary for documentation — this is an operational handoff, not a report
</Do_Not_Use_When>

<Steps>

## Step 1: Determine focus

If the user passed `{{ARGUMENTS}}`, treat them as a description of what the next session will focus on. Tailor the handoff document to that focus — emphasize the most relevant context and omit tangents.

If no arguments, capture the full current work state without filtering.

## Step 2: Collect existing artifacts

Before writing anything, scan for artifacts already on disk — do NOT duplicate their content:

- `.omc/plans/*.md` — active plans
- `.omc/specs/*.md` — specs and deep-dive outputs
- `.omc/research/*.md` — research notes
- `ADRs/`, `docs/`, any PRDs mentioned in the conversation
- Recent commits (`git log --oneline -10`) for completed work reference

List each by path. Summarize in one sentence what it contains. Do not paste its contents.

## Step 3: Write the handoff document

Save to `.omc/handoffs/handoff-{YYYYMMDD-HHMMSS}.md` (create the directory if it does not exist).

Use the following structure:

```markdown
# Handoff — {YYYYMMDD-HHMMSS}

## Focus for next session
{What the next session should accomplish — from ARGUMENTS or inferred from current work}

## Current state
{1-3 sentences: what was accomplished in this session, what works, what doesn't}

## In-progress tasks
| Task | Status | Notes |
|------|--------|-------|
| {task} | in-progress / blocked / pending | {brief note} |

## Existing artifacts (reference by path — do not re-read unless needed)
| Path | What it contains |
|------|-----------------|
| `.omc/plans/foo.md` | Plan for X — 3 phases, phase 2 in progress |
| `docs/ADR-003.md` | Decision to use Y for Z |

## Recent commits
{Last 5 commit hashes + subjects — shows what was shipped}

## Recommended skills for next session
- `oh-my-claudecode:<skill>` — why it fits the next focus
- `oh-my-claudecode:<skill>` — why it fits

## Context the next agent needs (not captured elsewhere)
{Anything important that lives ONLY in this conversation — decisions made verbally,
constraints mentioned but not written down, user preferences expressed mid-session.
Keep this section minimal: if it belongs somewhere permanent, write it there instead.}

## Known blockers / open questions
{Anything blocking progress or requiring user input before the next session can proceed}
```

## Step 4: Confirm and report

After writing the file, output:
- The full path of the handoff document
- A one-line summary of what the next session will pick up

Do not print the handoff document contents in full — the user can open the file.

</Steps>

<Examples>
<Good>
User: "handoff — next session will focus on the billing module refactor"

Agent scans: finds `.omc/plans/billing-refactor-2026-05-10.md` (plan, phase 2 in progress), finds ADR-007 (decision to split invoice from payment). Lists both by path. Captures in-progress tasks: "extract InvoiceService — in-progress", "update callers — pending". Recommends `executor` + `code-reviewer` for next session.

Output: `.omc/handoffs/handoff-20260517-143022.md` — "Next session: complete InvoiceService extraction (phase 2 of billing refactor plan)."
</Good>

<Bad>
User: "handoff"
Agent pastes the full content of `.omc/plans/billing-refactor.md` into the handoff document.
Why bad: Duplication — the plan already exists at its path. Reference it, don't copy it.
</Bad>

<Bad>
User: "handoff"
Agent writes handoff to `/tmp/handoff-abc123.md` (Pocock pattern).
Why bad: Files outside `.omc/` are not tracked by OMC state conventions and may be wiped. Use `.omc/handoffs/`.
</Bad>
</Examples>

<Final_Checklist>
- [ ] Existing artifacts listed by path — contents NOT duplicated
- [ ] In-progress tasks listed with status
- [ ] Recent commits captured for context
- [ ] Recommended skills named with rationale
- [ ] Verbal-only decisions and constraints captured in "Context" section
- [ ] File saved to `.omc/handoffs/handoff-{YYYYMMDD-HHMMSS}.md`
- [ ] Full path reported to user after writing
- [ ] Handoff contents NOT printed in full to conversation (file is the artifact)
</Final_Checklist>
