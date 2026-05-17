/**
 * Token budget estimator and formatter.
 * Reads Claude Code transcript (JSONL), estimates current context tokens, formats reminder.
 */

import { existsSync, readFileSync, statSync } from 'fs';

const CHARS_PER_TOKEN = 4; // Anthropic standard heuristic
const DEFAULT_LIMIT = 200_000; // Claude 3.5/4 default
const EXTENDED_LIMIT = 1_000_000; // [1m] context variants

// Per-session memoization to avoid re-reading huge transcripts
const cache = new Map(); // transcriptPath -> { mtime, tokens }

export function estimateContextTokens(transcriptPath) {
  if (!transcriptPath || !existsSync(transcriptPath)) return null;
  try {
    const stat = statSync(transcriptPath);
    const cached = cache.get(transcriptPath);
    if (cached && cached.mtime === stat.mtimeMs) {
      return cached.tokens;
    }

    const content = readFileSync(transcriptPath, 'utf-8');
    const lines = content.split('\n').filter(Boolean);
    let totalChars = 0;
    for (const line of lines) {
      try {
        const msg = JSON.parse(line);
        const payload = msg.message?.content ?? msg.content ?? msg.text ?? '';
        if (typeof payload === 'string') {
          totalChars += payload.length;
        } else if (Array.isArray(payload)) {
          for (const block of payload) {
            if (typeof block === 'string') totalChars += block.length;
            else if (block?.text) totalChars += block.text.length;
            else totalChars += JSON.stringify(block).length;
          }
        } else if (typeof payload === 'object') {
          totalChars += JSON.stringify(payload).length;
        }
      } catch {
        // Skip malformed lines
      }
    }
    const tokens = Math.ceil(totalChars / CHARS_PER_TOKEN);
    cache.set(transcriptPath, { mtime: stat.mtimeMs, tokens });
    return tokens;
  } catch {
    return null;
  }
}

export function detectContextLimit(modelId) {
  if (!modelId) return DEFAULT_LIMIT;
  if (/\[1m\]/i.test(modelId) || /1[\s-]?million/i.test(modelId)) {
    return EXTENDED_LIMIT;
  }
  return DEFAULT_LIMIT;
}

export function formatTokenBudget(currentTokens, limit = DEFAULT_LIMIT, options = {}) {
  if (currentTokens == null) return null;
  const { warningThreshold = 0.75, criticalThreshold = 0.9, asciiOnly = false } = options;
  const pct = currentTokens / limit;
  const pctStr = Math.round(pct * 100);
  let status;
  if (asciiOnly) {
    status = pct < 0.5 ? '[OK]' : pct < warningThreshold ? '[WARN]' : pct < criticalThreshold ? '[HIGH]' : '[CRIT]';
  } else {
    status = pct < 0.5 ? '🟢' : pct < warningThreshold ? '🟡' : pct < criticalThreshold ? '🟠' : '🔴';
  }
  return `${status} [TOKENS: ~${currentTokens.toLocaleString()} / ${limit.toLocaleString()} (${pctStr}%)]`;
}

export function shouldShowTokenBudget(config) {
  if (!config) return true; // default enabled
  if (config.enabled === false) return false;
  return true;
}
