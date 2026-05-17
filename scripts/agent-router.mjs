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
 * `input.parent_skill` or `OMC_PARENT_SKILL` env var. Dormant until Sprint 3.1
 * wires injection of OMC_PARENT_SKILL into workflow skills.
 *
 * Logs: `.omc/logs/agent-routing-YYYY-MM-DD.jsonl` (best-effort, never blocks).
 * Only written when `config.logDecisions === true` (opt-in).
 *
 * Fail-open: any internal error -> pass-through with exit 0.
 */

import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { readStdin } from './lib/stdin.mjs';

const CONFIG_PATH_CANDIDATES = [
  join(process.cwd(), 'config', 'agent-routing.jsonc'),
  join(process.cwd(), '.claude', 'agent-routing.jsonc')
];

// --- Length caps (avoid pathological regex evaluation on huge inputs) ---
const DESCRIPTION_MATCH_LIMIT = 2000;
const PROMPT_MATCH_LIMIT = 500;
const LOG_PREVIEW_LIMIT = 100;

// --- Memoization ---
let _configCache = null;
const _regexCache = new Map(); // ruleId -> RegExp | null

// --- JSONC parser (same contract as Sprint 2 token-optimizer-router) ---
function stripJsonComments(str) {
  // Strip /* block */ comments
  let out = str.replace(/\/\*[\s\S]*?\*\//g, '');
  // Strip // line comments anywhere on a line, guarding against URLs like https://
  out = out.replace(/(?<!:)\/\/[^\n]*/g, '');
  // Strip trailing commas before } or ]
  out = out.replace(/,(\s*[}\]])/g, '$1');
  return out;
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

function shouldSkipRouting(input, config) {
  const callerSkill = input?.parent_skill || process.env.OMC_PARENT_SKILL;
  if (!callerSkill) return false;
  const list = config?.caller_exceptions?.skip_if_parent_skill_in;
  if (!Array.isArray(list)) return false;
  return list.includes(callerSkill);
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

  if (shouldSkipRouting(input, config)) {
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
