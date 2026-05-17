import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import { writeFileSync, mkdtempSync, rmSync, mkdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const SCRIPT = join(__dirname, '..', '..', 'scripts', 'token-optimizer-router.mjs');

function runHook(input: object, options: { cwd?: string } = {}) {
  const cwd = options.cwd ?? process.cwd();
  const proc = spawnSync('node', [SCRIPT], {
    input: JSON.stringify(input),
    cwd,
    env: {
      ...process.env,
      // Isolate HOME so detection does not bleed into the developer's real
      // ~/.claude.json / ~/.claude/mcp.json during tests.
      HOME: cwd,
      USERPROFILE: cwd
    },
    encoding: 'utf-8'
  });
  return { stdout: proc.stdout, stderr: proc.stderr, exitCode: proc.status };
}

// Helper to set up an enabled config + MCP advertisement in a temp dir.
function setupEnabledDir(opts: { mode?: 'soft' | 'strict' | 'off'; mcp?: object | false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'tor-enabled-'));
  mkdirSync(join(dir, '.claude'));
  const mode = opts.mode ?? 'soft';
  writeFileSync(
    join(dir, '.claude', 'omc.jsonc'),
    JSON.stringify({ tokenOptimizer: { enabled: true, mode } })
  );
  if (opts.mcp !== false) {
    writeFileSync(
      join(dir, '.mcp.json'),
      JSON.stringify(opts.mcp ?? { mcpServers: { 'token-optimizer': {} } })
    );
  }
  return dir;
}

describe('token-optimizer-router', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'tor-'));
  });
  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  // Test 1: pass-through for tools out of scope
  it('passes through Write tool (not in scope)', () => {
    const dir = setupEnabledDir();
    const result = runHook({ tool_name: 'Write', tool_input: { file_path: '/tmp/x.txt' } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    // Pass-through: continue:true with suppressOutput
    const parsed = JSON.parse(result.stdout);
    expect(parsed.continue).toBe(true);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 2: pass-through for small Read
  it('passes through Read on small file (< 10KB)', () => {
    const dir = setupEnabledDir();
    const file = join(tmpDir, 'small.txt');
    writeFileSync(file, 'a'.repeat(5000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 3: pass-through on excluded extension
  it('passes through Read on .png file', () => {
    const dir = setupEnabledDir();
    const file = join(tmpDir, 'big.png');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 4: pass-through on short Grep pattern
  it('passes through Grep with pattern < 3 chars', () => {
    const dir = setupEnabledDir();
    const result = runHook({ tool_name: 'Grep', tool_input: { pattern: 'ab' } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 5: soft mode triggers reminder for big Read
  it('Read > 10KB triggers reminder in soft mode (when MCP available)', () => {
    const dir = setupEnabledDir();
    const file = join(tmpDir, 'big.txt');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('TokenOptimizer');
    expect(result.stdout).toContain('smart_read');
  });

  // Test 6: soft mode triggers reminder for Grep pattern
  it('Grep with pattern > 3 chars triggers reminder (soft mode)', () => {
    const dir = setupEnabledDir();
    const result = runHook({ tool_name: 'Grep', tool_input: { pattern: 'function add' } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('smart_grep');
  });

  // Test 7: MCP not available -> silent pass-through
  it('passes through silently when MCP token-optimizer not in any .mcp.json', () => {
    const dir = setupEnabledDir({ mcp: false });
    const file = join(tmpDir, 'big.txt');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 8: strict mode emits modern permissionDecision (NOT exit 2)
  it('strict mode blocks Read > 10KB with permissionDecision deny', () => {
    const dir = setupEnabledDir({ mode: 'strict' });
    const file = join(tmpDir, 'big.txt');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0); // modern contract uses stdout JSON + exit 0
    const parsed = JSON.parse(result.stdout);
    expect(parsed.continue).toBe(true);
    expect(parsed.hookSpecificOutput.permissionDecision).toBe('deny');
    expect(parsed.hookSpecificOutput.permissionDecisionReason).toContain('smart_read');
    expect(parsed.hookSpecificOutput.permissionDecisionReason).toContain('omc.jsonc');
  });

  // Test 9: off mode passes through everything
  it('off mode passes through even large Read', () => {
    const dir = setupEnabledDir({ mode: 'off' });
    const file = join(tmpDir, 'big.txt');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 10: malformed JSON stdin -> fail-open
  it('handles malformed stdin gracefully', () => {
    const proc = spawnSync('node', [SCRIPT], { input: 'not json', encoding: 'utf-8' });
    expect(proc.status).toBe(0);
  });

  // Test 11: empty stdin
  it('handles empty stdin gracefully', () => {
    const proc = spawnSync('node', [SCRIPT], { input: '', encoding: 'utf-8' });
    expect(proc.status).toBe(0);
  });

  // Test 12: non-existent file in Read -> pass-through (lets Read fail naturally)
  it('passes through Read on non-existent file (lets Read fail naturally)', () => {
    const dir = setupEnabledDir();
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: '/nonexistent/path/file.txt' } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 13: default (no config) is opt-in OFF
  it('passes through when no omc.jsonc present (default: enabled=false)', () => {
    const file = join(tmpDir, 'big.txt');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: tmpDir });
    expect(result.exitCode).toBe(0);
    const parsed = JSON.parse(result.stdout);
    expect(parsed.continue).toBe(true);
    expect(parsed.suppressOutput).toBe(true);
  });

  // Test 14: alias MCP detection (entry key != "token-optimizer" but command/args reference it)
  it('detects token-optimizer registered under an alias', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tor-alias-'));
    mkdirSync(join(dir, '.claude'));
    writeFileSync(
      join(dir, '.claude', 'omc.jsonc'),
      JSON.stringify({ tokenOptimizer: { enabled: true, mode: 'soft' } })
    );
    writeFileSync(
      join(dir, '.mcp.json'),
      JSON.stringify({ mcpServers: { t: { command: 'npx', args: ['token-optimizer-mcp'] } } })
    );
    const file = join(tmpDir, 'big.txt');
    writeFileSync(file, 'a'.repeat(50000));
    const result = runHook({ tool_name: 'Read', tool_input: { file_path: file } }, { cwd: dir });
    rmSync(dir, { recursive: true, force: true });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('TokenOptimizer');
  });
});
