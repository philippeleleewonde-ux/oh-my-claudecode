# OMC Planning Chain

OMC offers 5 planning surfaces, each owning a distinct artifact. Pick by intent.

## The canonical flow

```
vague idea
  → /deep-interview        → .omc/specs/deep-interview-{slug}.md     (ambiguity ≤ 20%)
    → /to-prd              → .omc/prds/prd-{date}-{slug}.md          (product-facing PRD)
      → /ralplan           → .omc/plans/ralplan-{slug}.md            (Architect+Critic-validated plan)
        → /to-issues       → .omc/issues/ OR gh issue create         (per-issue tracker entries)
          → /autopilot     → working code                            (skips Phase 0+1 if ralplan exists)
```

## Decision table

| You have... | You want... | Use |
|---|---|---|
| Vague idea, multiple unknowns | Crystallized spec | `/deep-interview` |
| Validated spec | Product-facing PRD | `/to-prd` |
| Spec or PRD | Validated implementation plan | `/ralplan` |
| Plan or conversation | Issues in tracker | `/to-issues` |
| Validated plan | Autonomous execution | `/autopilot` |

## Skipping stages

Each downstream skill detects upstream artifacts and skips redundant phases:
- `autopilot` skips Phase 0 (Expansion) if `.omc/specs/deep-interview-*.md` exists
- `autopilot` skips Phase 0+1 if `.omc/plans/ralplan-*.md` exists
- `to-prd` builds on `.omc/specs/*` if present
- `to-issues` reads `.omc/prds/*` or `.omc/plans/*` for context

## Artifact directories

| Path | Owned by | Lifespan |
|---|---|---|
| `.omc/specs/` | deep-interview | Until promoted to PRD or plan |
| `.omc/prds/` | to-prd | Reference document, long-lived |
| `.omc/plans/` | ralplan, plan | Until execution complete |
| `.omc/issues/` | to-issues (fallback when no `gh`) | Until published to tracker |
| `.omc/handoffs/` | handoff | Single-session, prune ≥ 7 days |
| `.omc/prototypes/` | prototype | Until prototype's question is answered, then delete |
