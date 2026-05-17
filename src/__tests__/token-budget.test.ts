import { describe, it, expect } from 'vitest';
import { writeFileSync, unlinkSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

// Import from .mjs using dynamic import to handle ESM in tests
const { estimateContextTokens, detectContextLimit, formatTokenBudget, shouldShowTokenBudget } =
  await import('../../scripts/lib/token-budget.mjs');

describe('token-budget', () => {
  it('estimates tokens from a JSONL transcript', () => {
    const dir = mkdtempSync(join(tmpdir(), 'omc-tb-'));
    const path = join(dir, 'transcript.jsonl');
    const content = [
      JSON.stringify({ message: { content: 'a'.repeat(40) } }),
      JSON.stringify({ message: { content: 'b'.repeat(40) } }),
    ].join('\n');
    writeFileSync(path, content);
    expect(estimateContextTokens(path)).toBeGreaterThan(0);
    unlinkSync(path);
  });

  it('returns null for missing transcript', () => {
    expect(estimateContextTokens('/non/existent.jsonl')).toBeNull();
    expect(estimateContextTokens(null)).toBeNull();
  });

  it('detects 1M context window from model id', () => {
    expect(detectContextLimit('claude-opus-4-7[1m]')).toBe(1_000_000);
    expect(detectContextLimit('claude-sonnet-4-6')).toBe(200_000);
    expect(detectContextLimit(undefined)).toBe(200_000);
  });

  it('formats budget with status indicator', () => {
    expect(formatTokenBudget(10_000, 200_000)).toMatch(/🟢/);
    expect(formatTokenBudget(160_000, 200_000)).toMatch(/🟡/);
    expect(formatTokenBudget(190_000, 200_000)).toMatch(/🔴/);
  });

  it('respects asciiOnly option', () => {
    expect(formatTokenBudget(10_000, 200_000, { asciiOnly: true })).toMatch(/\[OK\]/);
  });

  it('returns null when shouldShowTokenBudget is false', () => {
    expect(shouldShowTokenBudget({ enabled: false })).toBe(false);
    expect(shouldShowTokenBudget(undefined)).toBe(true);
    expect(shouldShowTokenBudget({ enabled: true })).toBe(true);
  });
});
