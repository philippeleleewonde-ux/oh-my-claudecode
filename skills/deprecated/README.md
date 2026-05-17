# skills/deprecated/

This directory holds **retired skills** kept for historical reference.

## What belongs here

- Skills that have been superseded by a newer skill or surface.
- Skills removed from the active catalog but whose code may be useful for archaeology, migration guidance, or rollback context.

## What does NOT apply here

Skills in this directory have been removed from:

- `plugin.json` — they are not registered and will not load.
- The README skills catalog — they are not advertised to users.
- Any keyword-trigger routing in hooks.

The code is preserved intentionally. Do not delete it; the git history alone is not sufficient for understanding *why* a skill was retired.

## Deprecation convention

Each deprecated skill's `SKILL.md` must begin with a deprecation header:

```
> **DEPRECATED** as of vX.Y.Z — superseded by `<replacement-skill>`.
> This skill no longer loads. See `skills/<replacement>/SKILL.md` for the current behavior.
```

## When to deprecate vs. delete

- **Deprecate** (move here) when the skill had real usage and its logic may inform future work or help users understand migration paths.
- **Delete outright** only when the skill was never shipped to users (e.g. it lived in `in-progress/` and was abandoned before promotion).

## Examples

- `swarm/` — retired v4.1.7; superseded by `team`. See `.out-of-scope/swarm-removal.md`.
