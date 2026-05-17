---
name: to-issues
description: Convert a plan into issues, convertis en issues, publie ces tâches, create issues from this, publish to tracker — break conversation context or a plan into independently-grabbable vertical-slice issues.
triggers:
  - "to issues"
  - "convertis en issues"
  - "publie ces tâches"
  - "create issues from this"
  - "publish to tracker"
---

<Purpose>
Transform what is already known in the conversation (plan, PRD, spec, prior discussion) into structured issues on the project tracker. Each issue is a thin vertical slice that cuts end-to-end through all integration layers. Do NOT re-interview the user — synthesize from context.
</Purpose>

<Use_When>
- User says "to issues", "convertis en issues", "publie ces tâches", "create issues from this", or "publish to tracker"
- A plan, PRD, or spec exists in conversation context and needs to become actionable tickets
- User passes an issue number/URL as argument (fetch it, break it down into sub-issues)
- After `/oh-my-claudecode:to-prd` or `/oh-my-claudecode:ralplan` produces a plan artifact
</Use_When>

<Do_Not_Use_When>
- No plan or spec exists yet — use `to-prd` first, then come back
- User wants to triage existing issues — use `triage` skill instead
- User wants a single implementation task done now — delegate to executor agent directly
</Do_Not_Use_When>

<Vertical_Slice_Rules>
Each issue must be a tracer-bullet slice: narrow but COMPLETE through every layer (schema, API, UI, tests).
- A completed slice is independently demoable or verifiable
- Prefer many thin slices over few thick ones
- Slices are AFK (agent can complete without human input) or HITL (requires human judgment, design decision, external access)
- Prefer AFK over HITL — if a slice can be broken so the HITL part is separate, do it
- Issue titles and descriptions must use the project's domain glossary (check CONTEXT.md at repo root if present)
- No specific file paths or code snippets in issue bodies — they go stale; exception: decision-encoding prototypes (state machine, schema shape) may be inlined with a note that they came from a prototype
</Vertical_Slice_Rules>

<Steps>
1. **Gather context** — work from whatever is already in the conversation. If the user passed an issue reference, fetch its full body and comments from the tracker. Read `.omc/issue-tracker.json` for tracker type and label vocabulary (if absent, ask before publishing).

2. **Check CONTEXT.md** — if a CONTEXT.md exists at the repo root, read it for domain glossary before writing any issue text.

3. **Draft vertical slices** — decompose the plan into tracer-bullet issues. For each slice identify:
   - Title (short, glossary-consistent)
   - Type: AFK or HITL
   - Blocked by: which slice IDs must complete first (or "None")
   - User stories covered (if source has them)

4. **Present the breakdown** — numbered list of all proposed slices with Title / Type / Blocked by / Stories. Ask the user:
   - Granularity right? (too coarse / too fine)
   - Dependencies correct?
   - Any slices to merge or split?
   - HITL/AFK assignments correct?
   Iterate until approved. Stop condition: user says "looks good", "publish", or equivalent.

5. **Publish** — publish in dependency order (blockers first) so real issue IDs can be referenced.
   - If `gh auth status` succeeds: create via `gh issue create` with the issue template below.
   - If no GitHub auth or tracker is "local": write to `.omc/issues/draft-{timestamp}-{slug}.md`.
   Do NOT close or modify any parent issue.

6. **Confirm** — list every created issue with its ID/path and title. Note any that could not be published and why.
</Steps>

<Issue_Template>
```markdown
## Parent
[Link to parent issue if source was an existing issue — omit otherwise]

## What to build
Concise end-to-end behavior description. Not layer-by-layer. No file paths.

## Acceptance criteria
- [ ] Criterion 1
- [ ] Criterion 2

## Blocked by
- #N — [title] (or "None — can start immediately")
```
</Issue_Template>

<Examples>
Good: User says "publish to tracker" after /to-prd → read PRD from context, draft slices, present list, wait for approval, publish in order.
Good: User says "create issues from #42" → fetch issue #42, break into sub-issues, present, iterate, publish.
Bad (anti-pattern): Re-interviewing user about requirements already captured in conversation — synthesize instead.
Bad (anti-pattern): Creating one large "implement the feature" issue — it must be sliced vertically.
Bad (anti-pattern): Publishing before user approves the breakdown — always wait for explicit approval.
Bad (anti-pattern): Writing file paths into issue bodies — use behavioral descriptions instead.
</Examples>

<Final_Checklist>
- [ ] Context synthesized — no re-interview of the user
- [ ] CONTEXT.md checked for domain glossary
- [ ] .omc/issue-tracker.json loaded for label vocabulary
- [ ] Every slice is independently demoable or verifiable
- [ ] HITL slices isolated to the human-judgment parts only
- [ ] User approved the breakdown before any publishing
- [ ] Issues published in dependency order (blockers first)
- [ ] Parent issue left unmodified
</Final_Checklist>
