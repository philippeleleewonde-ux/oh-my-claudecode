#!/usr/bin/env node
/**
 * Token Optimizer Router (PreToolUse Hook)
 * Intercepts Read/Grep tool calls and suggests/forces mcp__token-optimizer__smart_*
 * variants when MCP is available.
 *
 * Modes: strict (deny via modern permissionDecision), soft (advisory reminder), off (pass-through)
 * Default: enabled=false (opt-in). Activate via .claude/omc.jsonc -> tokenOptimizer.enabled = true.
 */

import { existsSync, readFileSync, statSync, mkdirSync, writeFileSync } from 'fs';
import { join, extname, dirname } from 'path';
import { homedir } from 'os';
import { readStdin } from './lib/stdin.mjs';

const SESSION_REMINDER_CAP_DEFAULT = 5;

const DEFAULT_CONFIG = {
  enabled: false, // opt-in: user must flip to true in .claude/omc.jsonc
  mode: 'soft',
  thresholds: {
    readFileSizeBytes: 10000,
    grepPatternLength: 3
  },
  applyToTools: ['Read', 'Grep'],
  excludeExtensions: ['.png', '.jpg', '.jpeg', '.gif', '.pdf', '.webp', '.svg', '.ico', '.bmp', '.tiff'],
  requireMcpAvailable: true,
  maxRemindersPerSession: SESSION_REMINDER_CAP_DEFAULT
};

// --- Config loading with comment-stripping for .jsonc ---
function stripJsonComments(str) {
  // Strip /* block */ comments
  let out = str.replace(/\/\*[\s\S]*?\*\//g, '');
  // Strip // line comments anywhere on a line.
  // Negative lookbehind avoids eating the "://" inside string URLs (approximative; real
  // JSONC parsers handle strings precisely, but this covers the configs we ship).
  out = out.replace(/(?<!:)\/\/[^\n]*/g, '');
  // Strip trailing commas before } or ]
  out = out.replace(/,(\s*[}\]])/g, '$1');
  return out;
}

function loadConfig() {
  const paths = [
    join(process.cwd(), '.claude', 'omc.jsonc'),
    join(homedir(), '.config', 'claude-omc', 'config.jsonc')
  ];
  for (const path of paths) {
    if (!existsSync(path)) continue;
    try {
      const raw = readFileSync(path, 'utf-8');
      const parsed = JSON.parse(stripJsonComments(raw));
      if (parsed.tokenOptimizer) {
        return {
          ...DEFAULT_CONFIG,
          ...parsed.tokenOptimizer,
          thresholds: {
            ...DEFAULT_CONFIG.thresholds,
            ...(parsed.tokenOptimizer.thresholds || {})
          }
        };
      }
    } catch (err) {
      // Loud fail: disable the hook entirely so the user notices, instead of
      // silently sliding back to DEFAULT_CONFIG (which could mask a bad edit).
      process.stderr.write(`[token-optimizer-router] CONFIG PARSE ERROR at ${path}: ${err.message}\n`);
      process.stderr.write(`[token-optimizer-router] Disabling hook for this invocation. Fix the JSONC and retry.\n`);
      return { ...DEFAULT_CONFIG, enabled: false };
    }
  }
  return DEFAULT_CONFIG;
}

// --- MCP availability detection (memoized per process; bounded read) ---
let _mcpCheckResult = null;

function isTokenOptimizerAvailable() {
  if (_mcpCheckResult !== null) return _mcpCheckResult;

  const MAX_FILE_BYTES = 256 * 1024; // 256 KB cap; ~/.claude.json can be multi-MB
  const candidates = [
    join(process.cwd(), '.mcp.json'),
    join(process.cwd(), '.claude', 'mcp.json'),
    join(homedir(), '.claude', 'mcp.json'),
    join(homedir(), '.claude.json')
  ];

  for (const path of candidates) {
    if (!existsSync(path)) continue;
    try {
      const stat = statSync(path);
      if (stat.size > MAX_FILE_BYTES) continue;

      const content = readFileSync(path, 'utf-8');
      let parsed;
      try {
        parsed = JSON.parse(stripJsonComments(content));
      } catch {
        // Fallback: precise substring check if JSONC parse fails
        if (/["']token-optimizer["']\s*:/.test(content) || /["']token_optimizer["']\s*:/.test(content)) {
          _mcpCheckResult = true;
          return true;
        }
        continue;
      }

      const containers = [parsed.mcpServers, parsed.servers, parsed.mcp?.servers];
      for (const container of containers) {
        if (!container || typeof container !== 'object') continue;

        // Direct key check on canonical names
        for (const key of ['token-optimizer', 'token_optimizer']) {
          if (key in container) {
            const entry = container[key];
            if (!entry || typeof entry !== 'object' || entry.disabled !== true) {
              _mcpCheckResult = true;
              return true;
            }
          }
        }

        // Alias scan: any entry whose command/args reference token-optimizer
        for (const entry of Object.values(container)) {
          if (!entry || typeof entry !== 'object') continue;
          if (entry.disabled === true) continue;
          const fingerprint = JSON.stringify([entry.command, entry.args]);
          if (/token[-_]optimizer/i.test(fingerprint)) {
            _mcpCheckResult = true;
            return true;
          }
        }
      }
    } catch {
      // skip unreadable file
    }
  }

  _mcpCheckResult = false;
  return false;
}

// --- Session reminder counter (rate limiting) ---
function getReminderCounterPath() {
  const sessionId = process.env.CLAUDE_SESSION_ID || process.env.CLAUDECODE_SESSION_ID;
  if (!sessionId) return null;
  const root = join(process.cwd(), '.omc', 'state', 'sessions', sessionId);
  return join(root, 'token-optimizer-reminders.json');
}

function readReminderCount() {
  const path = getReminderCounterPath();
  if (!path || !existsSync(path)) return 0;
  try {
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    return typeof data.count === 'number' ? data.count : 0;
  } catch {
    return 0;
  }
}

function incrementReminderCount() {
  const path = getReminderCounterPath();
  if (!path) return;
  const current = readReminderCount();
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify({ count: current + 1, lastAt: new Date().toISOString() }));
  } catch {
    // best-effort; never fail the hook on counter write
  }
}

// --- Decision logic ---
function evaluateRead(input, config) {
  const filePath = input.tool_input?.file_path;
  if (!filePath || typeof filePath !== 'string') return null;

  const ext = extname(filePath).toLowerCase();
  if (config.excludeExtensions.includes(ext)) return null;

  if (!existsSync(filePath)) return null;
  let size;
  try {
    size = statSync(filePath).size;
  } catch {
    return null;
  }

  if (size < config.thresholds.readFileSizeBytes) return null;
  return {
    reason: `Read of ${(size / 1024).toFixed(1)} KB file. mcp__token-optimizer__smart_read returns compressed output and avoids re-reading cached content.`,
    sizeBytes: size,
    suggestedTool: 'mcp__token-optimizer__smart_read'
  };
}

function evaluateGrep(input, config) {
  const pattern = input.tool_input?.pattern;
  if (!pattern || typeof pattern !== 'string') return null;
  if (pattern.length < config.thresholds.grepPatternLength) return null;
  return {
    reason: `Grep with pattern "${pattern.slice(0, 30)}${pattern.length > 30 ? '...' : ''}". mcp__token-optimizer__smart_grep returns indexed + cached results across sessions.`,
    suggestedTool: 'mcp__token-optimizer__smart_grep'
  };
}

// --- Helpers ---
function passThrough() {
  process.stdout.write(JSON.stringify({ continue: true, suppressOutput: true }));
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

  const config = loadConfig();
  if (!config.enabled || config.mode === 'off') {
    passThrough();
    return;
  }

  const tool = input.tool_name;
  if (!config.applyToTools.includes(tool)) {
    passThrough();
    return;
  }

  let decision;
  if (tool === 'Read') decision = evaluateRead(input, config);
  else if (tool === 'Grep') decision = evaluateGrep(input, config);

  if (!decision) {
    passThrough();
    return;
  }

  // MCP availability gate — silent pass-through when token-optimizer not installed.
  if (config.requireMcpAvailable && !isTokenOptimizerAvailable()) {
    passThrough();
    return;
  }

  if (config.mode === 'strict') {
    // Modern PreToolUse contract: deny via hookSpecificOutput.permissionDecision.
    // Claude Code reads STDOUT JSON on exit 0; exit 2 + stdout JSON would be silently ignored.
    process.stdout.write(JSON.stringify({
      continue: true,
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `${decision.reason} Use ${decision.suggestedTool} instead. Override: set tokenOptimizer.mode="soft" or "off" in .claude/omc.jsonc.`
      }
    }));
    process.exit(0);
    return;
  }

  // soft mode: rate-limited advisory reminder via hookSpecificOutput.additionalContext
  const cap = typeof config.maxRemindersPerSession === 'number'
    ? config.maxRemindersPerSession
    : SESSION_REMINDER_CAP_DEFAULT;
  const reminderCount = readReminderCount();
  if (reminderCount >= cap) {
    passThrough();
    return;
  }
  incrementReminderCount();

  process.stdout.write(JSON.stringify({
    continue: true,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: `[TokenOptimizer] ${decision.reason}`
    }
  }));
  process.exit(0);
}

main().catch((err) => {
  process.stderr.write(`[token-optimizer-router] fatal: ${err.message}\n`);
  process.exit(0); // fail-open: never block on internal error
});
