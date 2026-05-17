---
name: prototype
description: Build throwaway code that answers a specific design question — either a runnable terminal app for state/logic questions, or multiple radical UI variants toggleable from one route. Trigger phrases — "prototype this", "let me play with it", "try a few designs", "mock up", "sanity-check this model", "explore design options".
argument-hint: "<what question the prototype should answer>"
triggers:
  - "prototype this"
  - "let me play with it"
  - "try a few designs"
  - "mock up"
  - "sanity-check this model"
  - "explore design options"
---

<Purpose>
A prototype is throwaway code that answers one question. The question determines which branch to take: logic/state questions become a tiny runnable terminal app; UI/layout questions become several radically different variants on one route, switchable at runtime. The goal is to learn fast and then delete — not to produce production code.
</Purpose>

<Use_When>
- User says "prototype this", "let me play with it", "try a few designs", "mock up"
- Design question is genuinely ambiguous — multiple valid approaches exist and one needs to be validated
- State machine or data model needs to be pushed through edge cases that are hard to reason about on paper
- UI layout needs several radical variations before committing to one direction
- User wants to explore before writing production code — "sanity-check this model"
</Use_When>

<Do_Not_Use_When>
- User already knows the design and wants implementation — use `executor` directly
- The question is already answered by existing code or tests — point to the evidence
- User says "build this properly" or "production-ready" — prototypes are throwaway by definition
- The "question" is actually a spec: requirements are clear, constraints are known — use `oh-my-claudecode:ralph` or `oh-my-claudecode:autopilot`
</Do_Not_Use_When>

<Why_This_Exists>
Prototypes and production code are built with opposite constraints. A prototype optimizes for speed-of-learning: no tests, no error handling beyond runnability, no abstractions. Invoking `executor` for a prototype produces over-engineered code that is harder to throw away. This skill enforces the throwaway contract from day one, and routes to the right artifact shape based on the question being answered.
</Why_This_Exists>

<Steps>

## Step 1: Identify the question

Parse `{{ARGUMENTS}}` and the surrounding conversation. Answer: **What single question does this prototype need to answer?**

State the question explicitly at the top of the prototype file as a comment:
```
// PROTOTYPE — Question: Does the cart reducer handle concurrent add+remove correctly?
// PROTOTYPE — Delete or absorb after answering. Do not ship.
```

If the question is ambiguous and the user is reachable, ask: "Is this about how it should behave (logic) or how it should look (UI)?" If unreachable, pick the branch that matches the surrounding code (backend module → logic; page or component → UI) and state the assumption.

## Step 2: Pick a branch

### Branch A — Logic / State

**When**: "Does this state model feel right?", "Does this data flow work?", "Can this state machine handle edge case X?"

**Artifact**: One self-contained file, runnable with `node <file>` or `tsx <file>` (prefer `tsx` if the project uses TypeScript).

**Rules**:
- All state in memory — no DB, no network calls unless the question explicitly involves them
- Interactive: accept input via stdin or hardcoded scenario scripts that cycle through cases
- After every action, print the full relevant state so the user sees what changed
- Locate the file next to the module being prototyped (e.g., `src/cart/cart.prototype.ts`), named `*.prototype.ts` / `*.proto.js` so it is obviously not production
- One command to run — document it in the file header comment

**Spawn**: No agent escalation needed. Implement directly via `executor` patterns (smallest viable change).

### Branch B — UI Variants

**When**: "What should this look like?", "Try a few designs", "Mock up the dashboard"

**Artifact**: Several radically different UI components/pages on one route, switchable via a URL search param (`?variant=a|b|c`) and a floating bottom bar that shows the current variant name and toggle buttons.

**Rules**:
- Obey the project's existing routing convention — do not invent a new top-level structure
- Variants must be genuinely different (layout, hierarchy, color treatment) — not minor tweaks
- Floating toggle bar is always visible so the user can switch without editing code
- No tests, no abstraction, no shared component library extractions
- Locate variants next to the real page file (e.g., `src/pages/Dashboard/Dashboard.prototype.tsx`)
- State lives in the URL param — no persistence

**Spawn**: For generating the variant designs, delegate to `oh-my-claudecode:designer` (sonnet) via `Agent(subagent_type="oh-my-claudecode:designer")` with the variant count and design constraints as context. Designer produces the variant markup; executor wires the toggle mechanism.

## Step 3: Build the prototype

Apply these rules to both branches:

1. **Throwaway from day one**: name it `*.prototype.*` or `*.proto.*` — never a production filename
2. **One command to run**: document the run command in the file header
3. **No persistence by default**: state lives in memory unless the question explicitly involves persistence
4. **Skip the polish**: no tests, no error handling beyond what makes it runnable, no abstractions
5. **Surface the state**: print or render full relevant state after every action or variant switch

## Step 4: Capture the answer

When the prototype has answered its question, the answer must be captured somewhere durable before the prototype is deleted. Options (pick the lightest):

- Commit message with `Prototype-answer:` trailer
- ADR if the decision is architectural
- `.omc/plans/` note if it feeds a planning artifact
- A `NOTES.md` next to the prototype file as a placeholder for the user to fill in

Do not leave the prototype rotting in the repo without an answer captured.

## Step 5: Clean up

Remind the user: **delete or absorb** when done. The prototype has served its purpose when the answer is captured. If absorbing validated logic into production code, use `executor` for that pass — do not extend the prototype in place.

</Steps>

<Examples>
<Good>
User: "prototype this — I want to see if the cart reducer handles concurrent add+remove"

Branch A selected (logic/state question).
File: `src/cart/cart.prototype.ts`
Header comment: "// PROTOTYPE — Question: Does concurrent add+remove produce consistent state? Run: tsx src/cart/cart.prototype.ts"
Scenarios: 3 hardcoded cases cycling through add, remove, add+remove simultaneously.
After each: prints full cart state.
Answer captured in commit: "Prototype-answer: reducer is not idempotent on concurrent remove — needs action queue."
</Good>

<Good>
User: "try a few designs for the dashboard landing"

Branch B selected (UI question).
Designer spawned for 3 variants: card-grid, timeline, KPI-first.
Floating toggle bar added.
URL param: `?variant=card-grid|timeline|kpi-first`
File: `src/pages/Dashboard/Dashboard.prototype.tsx`
User picks timeline variant → decision captured in ADR-012.
Prototype deleted.
</Good>

<Bad>
User: "prototype the cart reducer"
Agent adds full test suite, error boundaries, TypeScript generics, and a custom hook.
Why bad: Over-engineered. Prototype rules: no tests, no abstractions, throwaway. This is executor behavior applied to a prototype task.
</Bad>

<Bad>
User: "prototype this" → Agent builds it in `src/prototype/index.ts` (top-level new directory)
Why bad: Violates routing convention. Locate prototype next to the module it prototypes, not in a new top-level structure.
</Bad>
</Examples>

<Final_Checklist>
- [ ] Question stated explicitly in the prototype file header
- [ ] Branch selected (logic/state vs UI) with rationale
- [ ] File named `*.prototype.*` or `*.proto.*` — never a production filename
- [ ] Located next to the module/page being prototyped — not a new top-level directory
- [ ] One-command run instruction in the file header
- [ ] No tests, no abstractions, no persistence (unless question requires it)
- [ ] State surfaced after every action (logic) or variant switch (UI)
- [ ] For UI: designer agent spawned for variant generation, floating toggle bar wired
- [ ] Answer captured somewhere durable before prototype is deleted
- [ ] User reminded to delete or absorb when done
</Final_Checklist>
