# skills/in-progress/

This directory holds **draft skills** that are not yet ready for general use.

## What belongs here

- Skills under active development that are not stable enough for end-users.
- Skills awaiting review, testing, or documentation before promotion.
- Experimental ideas being prototyped before a formal decision is made.

## What does NOT apply here

Skills in this directory are intentionally excluded from:

- `plugin.json` — they are not registered and will not appear in the plugin catalog.
- The README skills catalog — they are not advertised to users.
- Any keyword-trigger routing in hooks.

## Promotion criteria

A skill is ready to move out of `in-progress/` when all of the following are true:

1. The `SKILL.md` prompt is complete and follows the conventions in `docs/` (role, triggers, output format).
2. At least one maintainer has reviewed the skill against real session transcripts.
3. The skill has a clear keyword trigger or slash-command name that does not collide with existing skills.
4. Any required state schema or hook changes are implemented and tested.

## Promotion process

1. Move the skill directory from `skills/in-progress/<name>/` to `skills/<name>/`.
2. Register it in `plugin.json` under the appropriate category.
3. Add it to the README skills catalog with its trigger pattern.
4. Open a PR with the label `skill:promotion`.

Skills that are abandoned rather than promoted should be removed or moved to `skills/deprecated/`.
