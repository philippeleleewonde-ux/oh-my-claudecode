# npm package name diverges from the brand name

**Status:** Resolved — intentional, permanent decision

## Context

The project is branded **oh-my-claudecode** everywhere: repo name, plugin identifier, in-session slash commands (`/autopilot`, `/ralph`, etc.), and the `omc` / `oh-my-claudecode` CLI bin aliases. However, the published npm package is [`oh-my-claude-sisyphus`](https://www.npmjs.com/package/oh-my-claude-sisyphus) — not `oh-my-claudecode`.

```json
{
  "name": "oh-my-claude-sisyphus",
  "bin": {
    "oh-my-claudecode": "bridge/cli.cjs",
    "omc": "bridge/cli.cjs"
  }
}
```

## Why this is out of scope

The npm name `oh-my-claudecode` was not available at the time of first publication. `oh-my-claude-sisyphus` was registered instead and has accumulated download history, version tags, and dependent lock-files under that name. Renaming or migrating the package would break `npm i -g oh-my-claude-sisyphus@latest` upgrade paths for all existing installs with no functional benefit.

The bin aliases (`omc`, `oh-my-claudecode`) ensure the actual CLI experience matches the brand name regardless of what npm calls the package. The README documents the discrepancy explicitly to prevent confusion.

Requests to rename the npm package, publish a parallel `oh-my-claudecode` package as a redirect shim, or deprecate `oh-my-claude-sisyphus` in favour of a new name are out of scope.

## Escape hatch

None needed. Install and upgrade using the npm name; the CLI commands use the brand name:

```bash
npm i -g oh-my-claude-sisyphus@latest   # install / upgrade
omc setup                                # brand-name CLI works immediately
```
