import { describe, it, expect, afterEach } from 'vitest';
import { spawnSync } from 'child_process';
import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const SCRIPT = join(__dirname, '..', '..', 'scripts', 'agent-router.mjs');

function runHook(
  input: object,
  options: { configContent?: string; cwd?: string; env?: Record<string, string> } = {}
) {
  const cwd = options.cwd ?? mkdtempSync(join(tmpdir(), 'ar-'));
  if (options.configContent !== undefined) {
    mkdirSync(join(cwd, 'config'), { recursive: true });
    writeFileSync(join(cwd, 'config', 'agent-routing.jsonc'), options.configContent);
  }
  const proc = spawnSync('node', [SCRIPT], {
    input: JSON.stringify(input),
    cwd,
    // Isolate HOME and clear inherited routing env so the dev machine config
    // never bleeds into tests.
    env: {
      ...process.env,
      HOME: cwd,
      USERPROFILE: cwd,
      OMC_AGENT_ROUTING_MODE: '',
      OMC_PARENT_SKILL: '',
      ...(options.env ?? {})
    },
    encoding: 'utf-8'
  });
  return { stdout: proc.stdout, stderr: proc.stderr, exitCode: proc.status, cwd };
}

// Tests force `mode: 'advisory'` explicitly. The shipped default is "off"
// (see config/agent-routing.jsonc) so production traffic passes through.
const MINIMAL_CONFIG = JSON.stringify({
  version: '1.0.0',
  mode: 'advisory',
  logDecisions: false,
  rules: [
    {
      id: 'test-review',
      trigger: { type: 'task_description', pattern: '/\\bcode review\\b/i' },
      action: { force_agent: 'code-reviewer' },
      priority: 90
    }
  ],
  caller_exceptions: { skip_if_parent_skill_in: ['autopilot'] }
});

// Mirrors the shipped config defaults (mode: off). Used to assert the hook is
// dormant out-of-the-box until users opt in.
const DEFAULT_OFF_CONFIG = JSON.stringify({
  version: '1.0.0',
  mode: 'off',
  logDecisions: false,
  rules: [
    {
      id: 'test-review',
      trigger: { type: 'task_description', pattern: '/\\bcode review\\b/i' },
      action: { force_agent: 'code-reviewer' },
      priority: 90
    }
  ],
  caller_exceptions: { skip_if_parent_skill_in: ['autopilot'] }
});

describe('agent-router', () => {
  // --- Pass-through cases ---
  it('passes through non-Task tool calls', () => {
    const r = runHook(
      { tool_name: 'Read', tool_input: { file_path: '/tmp/x.txt' } },
      { configContent: MINIMAL_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.continue).toBe(true);
    expect(parsed.suppressOutput).toBe(true);
  });

  it('passes through silently when no config file', () => {
    const r = runHook({
      tool_name: 'Task',
      tool_input: { subagent_type: 'executor', description: 'random work' }
    });
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  it('passes through when mode is off', () => {
    const off = JSON.stringify({ ...JSON.parse(MINIMAL_CONFIG), mode: 'off' });
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review pls' }
      },
      { configContent: off }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  it('default config mode "off" makes everything pass-through (shipped state)', () => {
    // Even a description that would otherwise trigger code-review rule
    // must pass through silently while mode=off.
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review the PR' }
      },
      { configContent: DEFAULT_OFF_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
    expect(parsed.hookSpecificOutput).toBeUndefined();
  });

  it('passes through silently when no rule matches (no catch-all bias)', () => {
    // Description matches no rule -> hook must NOT recommend any agent.
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'do something generic' }
      },
      { configContent: MINIMAL_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
    expect(parsed.hookSpecificOutput).toBeUndefined();
  });

  it('skips routing when parent skill is in caller_exceptions', () => {
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review this' },
        parent_skill: 'autopilot'
      },
      { configContent: MINIMAL_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  it('skips routing via OMC_PARENT_SKILL env var', () => {
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review this' }
      },
      { configContent: MINIMAL_CONFIG, env: { OMC_PARENT_SKILL: 'autopilot' } }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  it('passes through when subagent aligns with rule', () => {
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'code-reviewer', description: 'code review the PR' }
      },
      { configContent: MINIMAL_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // --- Misalignment in advisory mode ---
  it('emits reminder when description matches rule but subagent differs (advisory)', () => {
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review the PR' }
      },
      { configContent: MINIMAL_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.hookSpecificOutput?.additionalContext).toContain('code-reviewer');
    expect(parsed.hookSpecificOutput?.additionalContext).toContain('test-review');
  });

  // --- Strict mode block ---
  it('blocks via permissionDecision deny in strict mode', () => {
    const strict = JSON.stringify({ ...JSON.parse(MINIMAL_CONFIG), mode: 'strict' });
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review the PR' }
      },
      { configContent: strict }
    );
    expect(r.exitCode).toBe(0); // NOT 2 — modern PreToolUse contract
    const parsed = JSON.parse(r.stdout);
    expect(parsed.hookSpecificOutput?.permissionDecision).toBe('deny');
    expect(parsed.hookSpecificOutput?.permissionDecisionReason).toContain('code-reviewer');
  });

  it('env var OMC_AGENT_ROUTING_MODE=advisory overrides strict config', () => {
    const strict = JSON.stringify({ ...JSON.parse(MINIMAL_CONFIG), mode: 'strict' });
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review the PR' }
      },
      { configContent: strict, env: { OMC_AGENT_ROUTING_MODE: 'advisory' } }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.hookSpecificOutput?.permissionDecision).toBeUndefined();
    expect(parsed.hookSpecificOutput?.additionalContext).toBeDefined();
  });

  it('env var OMC_AGENT_ROUTING_MODE=off passes through everything', () => {
    const strict = JSON.stringify({ ...JSON.parse(MINIMAL_CONFIG), mode: 'strict' });
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review the PR' }
      },
      { configContent: strict, env: { OMC_AGENT_ROUTING_MODE: 'off' } }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true);
  });

  // --- Edge cases ---
  it('handles malformed JSONC config (fail-loud + disable)', () => {
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'anything' }
      },
      { configContent: '{ not valid json' }
    );
    expect(r.exitCode).toBe(0); // still pass-through (fail-open)
    expect(r.stderr).toContain('CONFIG PARSE ERROR');
  });

  it('handles empty stdin gracefully', () => {
    const proc = spawnSync('node', [SCRIPT], { input: '', encoding: 'utf-8' });
    expect(proc.status).toBe(0);
  });

  it('handles malformed JSON stdin gracefully', () => {
    const proc = spawnSync('node', [SCRIPT], { input: 'not json', encoding: 'utf-8' });
    expect(proc.status).toBe(0);
  });

  it('normalizes oh-my-claudecode: prefix in subagent_type', () => {
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: {
          subagent_type: 'oh-my-claudecode:code-reviewer',
          description: 'code review the PR'
        }
      },
      { configContent: MINIMAL_CONFIG }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.suppressOutput).toBe(true); // aligned despite prefix
  });

  it('respects priority order (higher priority rule wins)', () => {
    const cfg = JSON.stringify({
      version: '1.0.0',
      mode: 'advisory',
      logDecisions: false,
      rules: [
        {
          id: 'low-pri',
          trigger: { type: 'task_description', pattern: '/\\breview\\b/i' },
          action: { force_agent: 'explore' },
          priority: 30
        },
        {
          id: 'high-pri',
          trigger: { type: 'task_description', pattern: '/\\bcode review\\b/i' },
          action: { force_agent: 'code-reviewer' },
          priority: 90
        }
      ],
      fallback: { force_agent: 'executor' },
      caller_exceptions: { skip_if_parent_skill_in: [] }
    });
    const r = runHook(
      {
        tool_name: 'Task',
        tool_input: { subagent_type: 'executor', description: 'code review the PR' }
      },
      { configContent: cfg }
    );
    expect(r.exitCode).toBe(0);
    const parsed = JSON.parse(r.stdout);
    expect(parsed.hookSpecificOutput?.additionalContext).toContain('code-reviewer');
    expect(parsed.hookSpecificOutput?.additionalContext).toContain('high-pri');
  });

  // --- Sprint 3.1: state-file-based workflow skill detection ---
  describe('Sprint 3.1: workflow skill state-file detection', () => {
    const tmpDirs: string[] = [];

    afterEach(() => {
      for (const dir of tmpDirs) {
        try { rmSync(dir, { recursive: true, force: true }); } catch { /* best-effort */ }
      }
      tmpDirs.length = 0;
    });

    function makeCwd(prefix = 'ar-state-'): string {
      const cwd = mkdtempSync(join(tmpdir(), prefix));
      tmpDirs.push(cwd);
      return cwd;
    }

    it('skips routing when autopilot state file is active (session-scoped) with fresh timestamp', () => {
      const cwd = makeCwd('ar-state-');
      mkdirSync(join(cwd, '.omc', 'state', 'sessions', 'test-session'), { recursive: true });
      writeFileSync(
        join(cwd, '.omc', 'state', 'sessions', 'test-session', 'autopilot-state.json'),
        JSON.stringify({ active: true, current_phase: 'test', updated_at: new Date().toISOString() })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        { configContent: MINIMAL_CONFIG, cwd, env: { CLAUDE_SESSION_ID: 'test-session' } }
      );
      expect(r.exitCode).toBe(0);
      const parsed = JSON.parse(r.stdout);
      expect(parsed.suppressOutput).toBe(true);
      expect(parsed.hookSpecificOutput).toBeUndefined();
    });

    it('skips routing when autopilot state file is active (legacy path, no session id)', () => {
      const cwd = makeCwd('ar-legacy-');
      mkdirSync(join(cwd, '.omc', 'state'), { recursive: true });
      writeFileSync(
        join(cwd, '.omc', 'state', 'autopilot-state.json'),
        JSON.stringify({ active: true })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        { configContent: MINIMAL_CONFIG, cwd }
      );
      expect(r.exitCode).toBe(0);
      const parsed = JSON.parse(r.stdout);
      expect(parsed.suppressOutput).toBe(true);
      expect(parsed.hookSpecificOutput).toBeUndefined();
    });

    it('does NOT skip when state file has active:false', () => {
      const cwd = makeCwd('ar-inactive-');
      mkdirSync(join(cwd, '.omc', 'state'), { recursive: true });
      writeFileSync(
        join(cwd, '.omc', 'state', 'autopilot-state.json'),
        JSON.stringify({ active: false })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        { configContent: MINIMAL_CONFIG, cwd }
      );
      expect(r.exitCode).toBe(0);
      const parsed = JSON.parse(r.stdout);
      // Should emit advisory reminder (not skip).
      expect(parsed.hookSpecificOutput?.additionalContext).toContain('code-reviewer');
    });

    it('session-scoped state with valid sessionId prevents legacy fallback', () => {
      // Sprint 3.1 FIX 1: with a valid sessionId, legacy path is no longer consulted
      // (cross-session leak prevention). Legacy active=true must NOT cause skip when
      // sessionId is present but session-scoped state is absent.
      const cwd = makeCwd('ar-prio-');
      // No session-scoped file.
      mkdirSync(join(cwd, '.omc', 'state'), { recursive: true });
      // Legacy state active=true — must be IGNORED because sessionId is present.
      writeFileSync(
        join(cwd, '.omc', 'state', 'autopilot-state.json'),
        JSON.stringify({ active: true })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        { configContent: MINIMAL_CONFIG, cwd, env: { CLAUDE_SESSION_ID: 'sid-1' } }
      );
      expect(r.exitCode).toBe(0);
      const parsed = JSON.parse(r.stdout);
      // Should emit advisory (NOT skip) because legacy is ignored when sessionId is valid.
      expect(parsed.hookSpecificOutput?.additionalContext).toContain('code-reviewer');
    });

    it('session-scoped active state wins over conflicting legacy state', () => {
      const cwd = makeCwd('ar-sess-wins-');
      mkdirSync(join(cwd, '.omc', 'state', 'sessions', 'sid-1'), { recursive: true });
      // Session state active=true should cause skip.
      writeFileSync(
        join(cwd, '.omc', 'state', 'sessions', 'sid-1', 'autopilot-state.json'),
        JSON.stringify({ active: true, updated_at: new Date().toISOString() })
      );
      // Legacy state active=false (irrelevant; sessionId path is authoritative).
      writeFileSync(
        join(cwd, '.omc', 'state', 'autopilot-state.json'),
        JSON.stringify({ active: false })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        { configContent: MINIMAL_CONFIG, cwd, env: { CLAUDE_SESSION_ID: 'sid-1' } }
      );
      expect(r.exitCode).toBe(0);
      const parsed = JSON.parse(r.stdout);
      expect(parsed.suppressOutput).toBe(true);
      expect(parsed.hookSpecificOutput).toBeUndefined();
    });

    it('treats stale session state (>4h old) as inactive — emits advisory', () => {
      const cwd = makeCwd('ar-stale-');
      mkdirSync(join(cwd, '.omc', 'state', 'sessions', 'sid-stale'), { recursive: true });
      // updated_at 5 hours ago — beyond STALE_STATE_THRESHOLD_MS (4h).
      const fiveHoursAgo = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString();
      writeFileSync(
        join(cwd, '.omc', 'state', 'sessions', 'sid-stale', 'autopilot-state.json'),
        JSON.stringify({ active: true, updated_at: fiveHoursAgo })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        { configContent: MINIMAL_CONFIG, cwd, env: { CLAUDE_SESSION_ID: 'sid-stale' } }
      );
      expect(r.exitCode).toBe(0);
      const parsed = JSON.parse(r.stdout);
      // Stale state must NOT mask routing — advisory must surface.
      expect(parsed.hookSpecificOutput?.additionalContext).toContain('code-reviewer');
    });

    it('rejects malformed CLAUDE_SESSION_ID (path traversal attempt)', () => {
      const cwd = makeCwd('ar-traversal-');
      // Attacker writes a state file the path-traversal session id might point to.
      mkdirSync(join(cwd, '.omc', 'state'), { recursive: true });
      writeFileSync(
        join(cwd, '.omc', 'state', 'autopilot-state.json'),
        JSON.stringify({ active: true })
      );

      const r = runHook(
        {
          tool_name: 'Task',
          tool_input: { subagent_type: 'executor', description: 'code review the PR' }
        },
        // Malformed sessionId: regex guard rejects, falls back to legacy path.
        // Since traversal is rejected (sessionId=null), legacy is consulted and skips.
        // Critical: no crash, exit 0 cleanly.
        { configContent: MINIMAL_CONFIG, cwd, env: { CLAUDE_SESSION_ID: '../../etc' } }
      );
      expect(r.exitCode).toBe(0); // no crash
      // No path traversal happened; behavior matches "no sessionId" case.
    });
  });
});
