#!/usr/bin/env node
/**
 * Agent Router (PreToolUse Hook)
 * Intercepts Task tool calls and routes `subagent_type` against a declarative
 * rule table at `config/agent-routing.jsonc`.
 *
 * Modes:
 *   - off      : pass-through (DEFAULT — see config rationale)
 *   - advisory : emit reminder via hookSpecificOutput.additionalContext
 *   - strict   : deny via hookSpecificOutput.permissionDecision='deny' (exit 0)
 *
 * No-match policy: if no specialist rule matches the task description, the
 * hook passes through silently. There is no catch-all fallback — emitting a
 * generic recommendation (e.g. "use executor") would bias against specialists.
 *
 * Caller exceptions: workflow skills (autopilot, ralph, ultrawork, team,
 * ralplan, deep-interview, ultraqa) bypass routing entirely. Detected via
 * (in order): `input.parent_skill`, `OMC_PARENT_SKILL` env var, or active
 * state files written by the skills themselves (Sprint 3.1).
 *
 * Logs: `.omc/logs/agent-routing-YYYY-MM-DD.jsonl` (best-effort, never blocks).
 * Only written when `config.logDecisions === true` (opt-in).
 *
 * Fail-open: any internal error -> pass-through with exit 0.
 */

import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { readStdin } from './lib/stdin.mjs';
import { stripJsonComments } from './lib/jsonc.mjs';

const CONFIG_PATH_CANDIDATES = [
  join(process.cwd(), 'config', 'agent-routing.jsonc'),
  join(process.cwd(), '.claude', 'agent-routing.jsonc')
];

// Workflow skills that mark their state via state_write — used to bypass routing
// when one is active for the current session (Sprint 3.1).
// Must match the canonical list in scripts/persistent-mode.cjs:1031-1039.
const WORKFLOW_SKILL_STATE_FILES = [
  'autopilot-state.json',
  'ralph-state.json',
  'ultrawork-state.json',
  'ultrapilot-state.json',
  'ultraqa-state.json',
  'team-state.json',
  'ralplan-state.json',
  'deep-interview-state.json',
  'pipeline-state.json',
  'omc-teams-state.json'
];

// --- Length caps (avoid pathological regex evaluation on huge inputs) ---
const DESCRIPTION_MATCH_LIMIT = 2000;
const PROMPT_MATCH_LIMIT = 500;
const LOG_PREVIEW_LIMIT = 100;

// --- Staleness ---
// State files older than this are treated as inactive (skill crashed without cleanup).
// Matches persistent-mode.cjs's 2h ralph TTL philosophy but uses 4h for the
// router (router is consultative; preferring false-negative skip-skip over a
// stale-state lockout that injects routing into a legitimately-running skill).
const STALE_STATE_THRESHOLD_MS = 4 * 60 * 60 * 1000; // 4 hours

// --- Memoization ---
let _configCache = null;
const _regexCache = new Map(); // ruleId -> RegExp | null

function isStaleState(state) {
  if (!state || typeof state !== 'object') return true;
  const ts = state.updated_at || state.started_at || state._meta?.updatedAt || state.timestamp;
  if (!ts) return false; // No timestamp = trust active:true marker.
  const stateTime = new Date(ts).getTime();
  if (isNaN(stateTime)) return false;
  return (Date.now() - stateTime) > STALE_STATE_THRESHOLD_MS;
}

function loadConfig() {
  if (_configCache !== null) return _configCache;
  for (const path of CONFIG_PATH_CANDIDATES) {
    if (!existsSync(path)) continue;
    try {
      const raw = readFileSync(path, 'utf-8');
      const parsed = JSON.parse(stripJsonComments(raw));
      _configCache = parsed;
      return parsed;
    } catch (err) {
      // Fail-loud (stderr) but disable routing to avoid blocking Task() calls.
      process.stderr.write(`[agent-router] CONFIG PARSE ERROR at ${path}: ${err.message}\n`);
      process.stderr.write(`[agent-router] Disabling routing for this invocation. Fix the JSONC and retry.\n`);
      _configCache = { mode: 'off', rules: [] };
      return _configCache;
    }
  }
  // No config = opt-out, silent.
  _configCache = null;
  return null;
}

function normalizeAgentName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/^oh-my-claudecode:/, '');
}

function compileRule(rule) {
  if (_regexCache.has(rule.id)) return _regexCache.get(rule.id);
  const patternStr = rule.trigger?.pattern;
  if (typeof patternStr !== 'string') {
    _regexCache.set(rule.id, null);
    return null;
  }
  // Parse /pattern/flags syntax
  const match = patternStr.match(/^\/(.*)\/([a-z]*)$/);
  if (!match) {
    _regexCache.set(rule.id, null);
    return null;
  }
  try {
    const re = new RegExp(match[1], match[2]);
    _regexCache.set(rule.id, re);
    return re;
  } catch {
    _regexCache.set(rule.id, null);
    return null;
  }
}

function evaluateRule(rule, description) {
  if (rule.trigger?.type !== 'task_description') return false;
  const re = compileRule(rule);
  if (!re) return false;
  try {
    return re.test(description);
  } catch {
    return false;
  }
}

function selectWinningRule(rules, description) {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  // Sort by priority desc, then evaluate; first match wins.
  const sorted = [...rules].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  for (const rule of sorted) {
    if (evaluateRule(rule, description)) return rule;
  }
  return null;
}

/**
 * Detect if a workflow skill is currently active for the current session.
 * Reads state files written by workflow skills via the state_write tool.
 * Returns the skill name (e.g. "autopilot") or null.
 *
 * Lookup order:
 *   1. Session-scoped: .omc/state/sessions/{sessionId}/{skill}-state.json
 *   2. Legacy non-session-scoped: .omc/state/{skill}-state.json
 *      (only when CLAUDE_SESSION_ID is missing or malformed — when a valid
 *      sessionId is present we do NOT fall back, to prevent cross-session leaks)
 *
 * Security: CLAUDE_SESSION_ID is treated as untrusted input and validated
 * against a strict allowlist regex to prevent path traversal.
 */
function detectActiveWorkflowSkill() {
  const rawSessionId = process.env.CLAUDE_SESSION_ID || process.env.CLAUDECODE_SESSION_ID;
  const sessionId = rawSessionId && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,255}$/.test(rawSessionId)
    ? rawSessionId
    : null;

  // 1. Session-scoped state (only with validated sessionId)
  if (sessionId) {
    const sessionDir = join(process.cwd(), '.omc', 'state', 'sessions', sessionId);
    if (existsSync(sessionDir)) {
      for (const fileName of WORKFLOW_SKILL_STATE_FILES) {
        const path = join(sessionDir, fileName);
        if (!existsSync(path)) continue;
        try {
          const state = JSON.parse(readFileSync(path, 'utf-8'));
          if (state.active !== true) continue;
          if (isStaleState(state)) continue;
          // If state declares its own session_id, require it match (defense in depth).
          if (state.session_id && state.session_id !== sessionId) continue;
          return fileName.replace('-state.json', '');
        } catch { /* skip unreadable */ }
      }
    }
    // With a valid sessionId present, DO NOT fall back to legacy paths.
    // Cross-session leak prevention: legacy non-scoped state belongs to no session.
    return null;
  }

  // 2. Legacy fallback ONLY when no session ID available (or invalid).
  const legacyDir = join(process.cwd(), '.omc', 'state');
  if (existsSync(legacyDir)) {
    for (const fileName of WORKFLOW_SKILL_STATE_FILES) {
      const path = join(legacyDir, fileName);
      if (!existsSync(path)) continue;
      try {
        const state = JSON.parse(readFileSync(path, 'utf-8'));
        if (state.active !== true) continue;
        if (isStaleState(state)) continue;
        return fileName.replace('-state.json', '');
      } catch { /* skip */ }
    }
  }

  return null;
}

function shouldSkipRouting(input, config) {
  const allowedSkills = config?.caller_exceptions?.skip_if_parent_skill_in;
  if (!Array.isArray(allowedSkills) || allowedSkills.length === 0) {
    return { skip: false };
  }

  // 1. Explicit parent via tool_input
  const explicitParent = input?.parent_skill;
  if (explicitParent && allowedSkills.includes(explicitParent)) {
    return { skip: true, reason: `explicit-parent:${explicitParent}` };
  }

  // 2. Explicit parent via env var
  const envParent = process.env.OMC_PARENT_SKILL;
  if (envParent && allowedSkills.includes(envParent)) {
    return { skip: true, reason: `env-parent:${envParent}` };
  }

  // 3. State-file-based detection of active workflow skill (Sprint 3.1)
  const activeSkill = detectActiveWorkflowSkill();
  if (activeSkill && allowedSkills.includes(activeSkill)) {
    return { skip: true, reason: `active-workflow:${activeSkill}` };
  }

  return { skip: false };
}

function logDecision(decision) {
  try {
    const date = new Date().toISOString().slice(0, 10);
    const dir = join(process.cwd(), '.omc', 'logs');
    mkdirSync(dir, { recursive: true });
    appendFileSync(join(dir, `agent-routing-${date}.jsonl`), JSON.stringify(decision) + '\n');
  } catch {
    // best-effort; never fail the hook on log write
  }
}

// --- Output helpers ---
function passThrough() {
  process.stdout.write(JSON.stringify({ continue: true, suppressOutput: true }));
  process.exit(0);
}

function emitReminder(message) {
  process.stdout.write(JSON.stringify({
    continue: true,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: message
    }
  }));
  process.exit(0);
}

function emitDeny(reason) {
  // Modern PreToolUse contract: deny via stdout JSON + exit 0.
  process.stdout.write(JSON.stringify({
    continue: true,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason
    }
  }));
  process.exit(0);
}

// --- Main ---
async function main() {
  let raw;
  try {
    raw = await readStdin();
  } catch {
    passThrough();
    return;
  }
  if (!raw) {
    passThrough();
    return;
  }

  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    passThrough();
    return;
  }

  // Only intercept Task tool calls.
  if (input?.tool_name !== 'Task') {
    passThrough();
    return;
  }

  const config = loadConfig();
  // No config OR config-level mode=off -> pass-through silently.
  if (!config) {
    passThrough();
    return;
  }

  // Env var override for mode (highest precedence).
  const envOverride = process.env.OMC_AGENT_ROUTING_MODE;
  const activeMode = envOverride || config.mode || 'advisory';

  if (activeMode === 'off') {
    passThrough();
    return;
  }

  const skipDecision = shouldSkipRouting(input, config);
  if (skipDecision.skip) {
    if (config.logDecisions === true) {
      logDecision({
        timestamp: new Date().toISOString(),
        proposed: normalizeAgentName(input.tool_input?.subagent_type),
        optimal: null,
        ruleId: 'skipped',
        aligned: null,
        mode: 'skipped',
        skipReason: skipDecision.reason,
        descriptionPreview: String(input.tool_input?.description ?? '').slice(0, LOG_PREVIEW_LIMIT)
      });
    }
    passThrough();
    return;
  }

  const proposed = normalizeAgentName(input.tool_input?.subagent_type);
  const rawDescription = String(input.tool_input?.description ?? '').slice(0, DESCRIPTION_MATCH_LIMIT);
  const rawPrompt = String(input.tool_input?.prompt ?? '').slice(0, PROMPT_MATCH_LIMIT);
  const description = rawDescription + ' ' + rawPrompt;

  const winning = selectWinningRule(config.rules, description);

  // No specialist rule matched -> pass through silently. Do NOT bias toward
  // a generic catch-all (e.g. executor); let Claude's own routing stand.
  if (!winning) {
    if (config.logDecisions === true) {
      logDecision({
        timestamp: new Date().toISOString(),
        proposed,
        optimal: null,
        ruleId: 'no-match',
        aligned: null,
        mode: activeMode,
        descriptionPreview: description.slice(0, LOG_PREVIEW_LIMIT)
      });
    }
    passThrough();
    return;
  }

  const optimal = winning.action?.force_agent;
  const aligned = proposed === optimal;

  // Log decision (best-effort) when logDecisions is enabled.
  if (config.logDecisions === true) {
    logDecision({
      timestamp: new Date().toISOString(),
      proposed,
      optimal,
      ruleId: winning.id,
      aligned,
      mode: activeMode,
      descriptionPreview: description.slice(0, LOG_PREVIEW_LIMIT)
    });
  }

  if (aligned) {
    passThrough();
    return;
  }

  // Misaligned: act per mode.
  if (activeMode === 'strict') {
    emitDeny(
      `[agent-router] Rule "${winning.id}" expects \`oh-my-claudecode:${optimal}\` ` +
      `but Task invoked \`${proposed || '(empty)'}\`. ` +
      `Override: set OMC_AGENT_ROUTING_MODE=advisory|off or edit config/agent-routing.jsonc.`
    );
    return;
  }

  // advisory (default)
  emitReminder(
    `[agent-router] Rule "${winning.id}" suggests ` +
    `\`oh-my-claudecode:${optimal}\` for this task (you invoked \`${proposed || '(empty)'}\`). ` +
    `Continue if intentional.`
  );
}

main().catch((err) => {
  process.stderr.write(`[agent-router] fatal: ${err.message}\n`);
  // Fail-open: never block a Task() call due to internal error.
  process.exit(0);
});
