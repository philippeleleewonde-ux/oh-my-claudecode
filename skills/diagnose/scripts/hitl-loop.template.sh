#!/usr/bin/env bash
# Human-in-the-loop reproduction loop for the diagnose skill.
#
# Use when the bug cannot be reproduced by the agent alone (requires a
# browser click, a physical device, an authenticated session, or a
# production environment the agent cannot reach).
#
# HOW TO USE:
#   1. Copy this file into your project: cp hitl-loop.template.sh hitl-loop.sh
#   2. Edit the "--- edit below ---" section to match your reproduction steps.
#   3. Run: bash hitl-loop.sh
#   4. Follow the prompts in your terminal.
#   5. Paste the "--- Captured ---" output back to the agent.
#
# Two helpers:
#   step "<instruction>"       — show instruction, wait for Enter
#   capture VAR "<question>"   — show question, read response into VAR
#
# The agent reads the KEY=VALUE block at the end to continue diagnosis.

set -euo pipefail

# ── colours (safe fallback if terminal does not support them) ────────────────
RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; NC='\033[0m'

step() {
  printf "\n${YELLOW}>>> %s${NC}\n" "$1"
  read -r -p "    [Press Enter when done] " _
}

capture() {
  local var="$1" question="$2" answer
  printf "\n${YELLOW}>>> %s${NC}\n" "$question"
  read -r -p "    > " answer
  printf -v "$var" '%s' "$answer"
}

# ── meta ─────────────────────────────────────────────────────────────────────
printf "${GREEN}=== HITL Reproduction Loop ===${NC}\n"
printf "Bug being reproduced: %s\n" "${BUG_DESCRIPTION:-<set BUG_DESCRIPTION env var or edit this script>}"
printf "Started at: %s\n" "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"

# --- edit below --------------------------------------------------------------
#
# Replace the example steps with your actual reproduction sequence.
# APP_URL is read from the environment so this script stays portable:
#   APP_URL=https://staging.example.com bash hitl-loop.sh
#
APP_URL="${APP_URL:-http://localhost:3000}"

step "Open ${APP_URL} in your browser and sign in with a test account."

step "Navigate to the page or feature where the bug occurs."

capture REPRODUCED "Did the bug appear? (y/n)"

capture SYMPTOM "Describe what you saw (error message, wrong value, blank screen, etc.):"

capture CONSOLE_ERRORS "Open DevTools → Console. Any red errors? Paste them (or 'none'):"

capture NETWORK_ERRORS "Open DevTools → Network. Any failed requests (4xx/5xx)? Paste URLs + status codes (or 'none'):"

capture STEPS_TO_REPRO "List the exact steps you took, one per line (or 'same as above'):"

# --- edit above --------------------------------------------------------------

printf "\n${GREEN}--- Captured ---${NC}\n"
printf 'REPRODUCED=%s\n'       "$REPRODUCED"
printf 'SYMPTOM=%s\n'          "$SYMPTOM"
printf 'CONSOLE_ERRORS=%s\n'   "$CONSOLE_ERRORS"
printf 'NETWORK_ERRORS=%s\n'   "$NETWORK_ERRORS"
printf 'STEPS_TO_REPRO=%s\n'   "$STEPS_TO_REPRO"
printf 'TIMESTAMP=%s\n'        "$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
printf "${GREEN}--- End ---${NC}\n"
printf "\nPaste the block above back to the agent to continue diagnosis.\n"
