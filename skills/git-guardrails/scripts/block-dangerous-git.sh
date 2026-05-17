#!/usr/bin/env bash
# block-dangerous-git.sh — OMC git-guardrails PreToolUse hook
# Blocks destructive git operations before Claude executes them.
#
# Adapted from Matt Pocock's git-guardrails-claude-code skill for OMC conventions.
# Source: https://github.com/mattpocock/claude-code-skills
#
# Complements CLAUDE.md "Git Safety Protocol": CLAUDE.md sets intent,
# this hook enforces it at runtime via the PreToolUse lifecycle.
#
# To disable temporarily: chmod -x <path-to-this-script>
# To remove permanently: delete the hook entry from settings.json

set -euo pipefail

# --- Read tool input from stdin, fail closed on parse errors ---
if ! INPUT="$(cat)"; then
  echo "BLOCKED: hook could not read stdin — failing closed" >&2
  exit 2
fi

if ! COMMAND="$(echo "$INPUT" | jq -er '.tool_input.command // ""' 2>/dev/null)"; then
  echo "BLOCKED: hook could not parse tool_input — failing closed" >&2
  exit 2
fi

# Empty command is allowed (no-op hook trigger)
[[ -z "$COMMAND" ]] && exit 0

# --- Reject obfuscation primitives that imply bypass intent ---
if echo "$COMMAND" | grep -qE '\$\(|`|eval[[:space:]]'; then
  echo "BLOCKED: command-substitution / eval is disallowed in git contexts. Run the command manually if intended." >&2
  exit 2
fi

# --- Normalize whitespace for accurate pattern matching ---
NORMALIZED="$(echo "$COMMAND" | tr -s '[:space:]' ' ')"

# --- Dangerous patterns: anchored to shell command-start positions only ---
# Valid command boundaries: start of string (^), or after a shell separator
# (; | & || &&) optionally followed by spaces.
# A plain space is NOT a boundary — this prevents "echo git push" false positives.
BOUNDARY='(^|;[[:space:]]*|\|[[:space:]]*|&[[:space:]]*)'
DANGEROUS_PATTERNS=(
  "${BOUNDARY}git[[:space:]]+push([[:space:]]|\$)"
  "${BOUNDARY}git[[:space:]]+reset[[:space:]]+--hard"
  "${BOUNDARY}git[[:space:]]+clean[[:space:]]+-[a-zA-Z]*f"
  "${BOUNDARY}git[[:space:]]+branch[[:space:]]+-D"
  "${BOUNDARY}git[[:space:]]+checkout[[:space:]]+(\.|--)([[:space:]]|\$)"
  "${BOUNDARY}git[[:space:]]+restore[[:space:]]+(\.|--)([[:space:]]|\$)"
)

for pattern in "${DANGEROUS_PATTERNS[@]}"; do
  if echo "$NORMALIZED" | grep -qE "$pattern"; then
    echo "BLOCKED: dangerous git operation detected." >&2
    echo "  Command: $COMMAND" >&2
    echo "  Pattern: $pattern" >&2
    echo "  Ask the user before running this. Disable the hook (chmod -x or settings.json) to override." >&2
    exit 2
  fi
done

exit 0
