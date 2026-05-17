---
name: to-prd
description: Draft a PRD, écris le PRD, convertis en PRD, spec this out, to prd — synthesize conversation context and codebase understanding into a structured Product Requirements Document.
triggers:
  - "to prd"
  - "draft PRD"
  - "écris le PRD"
  - "convertis en PRD"
  - "spec this out"
---

<Purpose>
Synthesize everything already known in the conversation into a structured PRD. Do NOT interview the user — produce the document directly from context, codebase exploration, and any prior artifacts. Output to .omc/prds/prd-{YYYYMMDD}-{slug}.md. The natural follow-up is /oh-my-claudecode:ralplan (planning) then /oh-my-claudecode:autopilot (execution).
</Purpose>

<Use_When>
- User says "to prd", "draft PRD", "écris le PRD", "convertis en PRD", or "spec this out"
- Enough context exists in conversation to describe the problem and desired solution
- User wants a written artifact before breaking work into issues or starting execution
- After a deep-interview session produces a validated spec
</Use_When>

<Do_Not_Use_When>
- No meaningful context exists yet — ask the user to describe the problem first
- User already has a PRD and wants to break it into issues — use `to-issues` skill instead
- User wants immediate execution without a planning artifact — use `autopilot` or delegate to executor
- User wants to triage existing issues — use `triage` skill instead
</Do_Not_Use_When>

<Deep_Module_Principle>
When identifying modules to build or modify, prefer deep modules: those that encapsulate significant functionality behind a simple, stable, testable interface. A deep module changes its interface rarely even as its internals evolve. Shallow modules (thin wrappers, pass-throughs) should be merged into their callers or into a deeper neighbor.
</Deep_Module_Principle>

<Steps>
1. **Explore the repo** (if not already done).
   - Read CONTEXT.md at repo root for domain glossary — use that vocabulary throughout the PRD.
   - Read docs/adr/ for existing architectural decisions — respect them, do not contradict.
   - Read .out-of-scope/*.md — anything listed there must appear in the PRD's Non-goals section.
   - Read .omc/issue-tracker.json if present — note tracker type for the References section.

2. **Identify modules** — list the major modules to build or modify. For each, state:
   - What it encapsulates (the deep interface)
   - Whether it is new or a modification of existing code
   - Whether tests should be written for it (check with the user on this point only)
   Actively look for opportunities to extract deep modules testable in isolation.

3. **Write the PRD** using the template below. Aim for completeness in User Stories — cover all actors and edge cases. Implementation Decisions should capture decisions already made, not reopen them.

4. **Save** to `.omc/prds/prd-{YYYYMMDD}-{slug}.md` where slug is a 2-4 word kebab-case summary.

5. **Present** — show the PRD to the user. Mention that the natural next steps are:
   - `/oh-my-claudecode:ralplan` to create a consensus implementation plan
   - `/oh-my-claudecode:to-issues` to publish the plan as tracker issues
   - `/oh-my-claudecode:autopilot` to execute directly from the plan
</Steps>

<PRD_Template>
```markdown
# PRD: {title}
Date: {YYYYMMDD}
Status: draft

## Context
Brief description of the current state and why this work is needed. Reference relevant ADRs.

## Problem
The problem from the user's perspective — not technical symptoms, but user-facing impact.

## Goals
What success looks like. Measurable where possible.

## Non-goals
Explicitly out of scope. Include anything listed in .out-of-scope/*.md that relates to this area.

## User Stories
Numbered, exhaustive. Cover all actors and edge cases.
1. As a <actor>, I want <feature>, so that <benefit>.

## Approach
High-level solution description. List the deep modules identified in Step 2. No file paths — use module/component names. Exception: decision-encoding prototypes (state machine, schema shape) may be inlined with a note that they came from a prototype.

## Open Questions
Unresolved decisions that block implementation. Each question must have an owner and a target resolution date if known.

## References
- ADRs consulted: docs/adr/XXX
- Out-of-scope items: .out-of-scope/XXX
- Related code areas: [module/package names, no paths]
- Tracker: [type from .omc/issue-tracker.json if present]
```
</PRD_Template>

<Examples>
Good: User says "spec this out" after a long design discussion → read conversation, explore repo, write PRD in one pass, save to .omc/prds/, mention ralplan next step.
Good: After deep-interview session → use validated spec directly as PRD context, skip repo exploration already done.
Bad (anti-pattern): Asking the user "what are your goals?" when they were already discussed in conversation — synthesize instead.
Bad (anti-pattern): Writing file paths into the Approach section — use module names; paths go stale.
Bad (anti-pattern): Contradicting an existing ADR in docs/adr/ without flagging it as an Open Question.
Bad (anti-pattern): Leaving .out-of-scope/ items out of Non-goals — always cross-reference.
</Examples>

<Final_Checklist>
- [ ] CONTEXT.md read — domain glossary used throughout
- [ ] docs/adr/ consulted — no ADR contradicted without an Open Question flagging it
- [ ] .out-of-scope/*.md read — relevant items appear in Non-goals
- [ ] User Stories are exhaustive (all actors, edge cases covered)
- [ ] No file paths in Approach — module names only
- [ ] Modules identified as deep (stable interface, testable in isolation)
- [ ] PRD saved to .omc/prds/prd-{YYYYMMDD}-{slug}.md
- [ ] User informed of next steps: ralplan → to-issues → autopilot
</Final_Checklist>
