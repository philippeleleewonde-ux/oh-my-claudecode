---
name: zoom-out
description: Map a module's callers, dependencies, and domain role when the user is unfamiliar with an area of code or needs the bigger picture before diving in. Trigger phrases — "I don't know this area", "give me the bigger picture", "zoom out", "map this module", "how does X fit in", "orient me".
argument-hint: "<module, file, or area to map>"
triggers:
  - "zoom out"
  - "I don't know this area"
  - "give me the bigger picture"
  - "map this module"
  - "how does this fit in"
  - "orient me"
---

<Purpose>
Zoom Out produces a structured orientation map of an unfamiliar code area: what the module does, who calls it, what it calls, and where it sits in the domain model. The output uses the project's own vocabulary — not generic descriptions — so the user can immediately read adjacent code with context.

For deep structural analysis or cross-cutting architecture questions, escalate to `oh-my-claudecode:architect` (opus).
</Purpose>

<Use_When>
- User says "I don't know this area", "zoom out", "give me the bigger picture", "map this module", "orient me"
- User is about to make a change in an unfamiliar part of the codebase
- User needs to understand a module's role before debugging or planning
- User asks "how does X fit into the rest of the system"
- Onboarding to a new area: team handoffs, legacy code, acquired codebases
</Use_When>

<Do_Not_Use_When>
- User already knows the area and wants a specific fix — route to `executor` directly
- User has a precise file path and function name and says "just do it"
- User wants root-cause investigation — use `oh-my-claudecode:trace` instead
- User wants requirements gathering — use `oh-my-claudecode:deep-interview` instead
- The area is trivial (< 3 files, single clear purpose) — answer inline without invoking this skill
</Do_Not_Use_When>

<Why_This_Exists>
Jumping into unfamiliar code without a map produces changes that break invariants the author didn't know existed. This skill forces an orientation pass before any implementation work, grounding the user in the project's domain language and the module's actual call graph — not assumptions.
</Why_This_Exists>

<Steps>

## Step 1: Identify the target

Parse `{{ARGUMENTS}}` for the module, file, directory, or concept to map.
If no argument is given and the user's message names an area, use that.
If still ambiguous, ask one clarifying question: "Which file, directory, or concept should I map?"

## Step 2: Explore in parallel

Run these four discovery queries simultaneously (use `Grep`/`Glob`/`Read` — no writes):

1. **Entry points**: What exports/functions/classes does this module expose?
2. **Callers**: Who imports or invokes it? (`grep -r "import.*<module>" --include="*.ts"` or equivalent)
3. **Dependencies**: What does this module import from elsewhere in the project?
4. **Domain vocabulary**: What domain terms appear in names, comments, and types? Cross-reference with any existing glossary (`GLOSSARY.md`, ADRs, `.omc/plans/*.md`).

For deeper structural analysis (> 20 files affected, cross-system), spawn `oh-my-claudecode:architect` (opus) via `Agent(subagent_type="oh-my-claudecode:architect")` with the exploration results as context.

## Step 3: Produce the orientation map

Output a concise structured map — do not paste raw code blocks unless a signature is load-bearing:

```
## Module: <name>
**Role**: <one sentence in the project's domain language>
**Layer**: <e.g., domain service / adapter / UI component / CLI entrypoint>

### Exports
- `<symbol>`: <what it does>

### Callers (who depends on this)
- `<file>`: <why it calls this module>

### Dependencies (what this calls)
- `<module>`: <what it uses from there>

### Domain vocabulary used here
<3-6 key terms from the project glossary, or inferred from naming patterns>

### Invariants / gotchas
<Any non-obvious constraints, side-effects, or coupling found during exploration>

### Where to look next
<1-3 suggested entry points for a deeper read>
```

## Step 4: Escalation offer

If the exploration reveals the area is significantly more complex than a single module (e.g., cross-cutting concern, undocumented system boundary, 5+ callers with divergent usage patterns), offer:

> "This area has significant cross-cutting complexity. Want me to escalate to `architect` (opus) for a deeper structural analysis?"

Do not escalate automatically — always ask first.

</Steps>

<Examples>
<Good>
User: "zoom out — I need to understand the billing module before touching it"

Executor explores: exports (createInvoice, chargeCustomer), callers (OrderService, SubscriptionCron), dependencies (PaymentGatewayAdapter, AuditLogger), domain terms (invoice, charge, idempotency-key).

Output: structured map using project's own names. Flags: "chargeCustomer is called from 3 callers with different idempotency assumptions — gotcha before you change the signature."
</Good>

<Bad>
User: "zoom out on billing"
Agent pastes 200 lines of billing.ts source code.
Why bad: Raw code dump is not orientation. The map should synthesize, not reproduce.
</Bad>

<Bad>
User: "fix the off-by-one in billing/invoiceCalculator.ts line 42"
Agent invokes zoom-out instead of executor.
Why bad: User already knows the area and has a precise target. Zoom-out adds friction, not value.
</Bad>
</Examples>

<Final_Checklist>
- [ ] Target area identified from arguments or user message
- [ ] Four discovery queries run (exports, callers, dependencies, domain vocabulary)
- [ ] Output uses the project's domain vocabulary, not generic descriptions
- [ ] Raw source code NOT pasted unless a specific signature is load-bearing
- [ ] Invariants and gotchas surfaced if found
- [ ] Escalation to architect offered (not forced) when complexity warrants it
- [ ] No writes made — this skill is read-only exploration
</Final_Checklist>
