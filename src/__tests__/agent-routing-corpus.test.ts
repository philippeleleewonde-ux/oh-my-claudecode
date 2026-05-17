import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
// @ts-expect-error — .mjs is plain JS, type lookup not needed
import { stripJsonComments } from '../../scripts/lib/jsonc.mjs';

function loadRules(): any[] {
  const path = join(__dirname, '..', '..', 'config', 'agent-routing.jsonc');
  const raw = readFileSync(path, 'utf-8');
  return JSON.parse(stripJsonComments(raw)).rules;
}

function evaluateRule(rule: any, description: string): boolean {
  if (rule.trigger?.type !== 'task_description') return false;
  const patternStr = rule.trigger.pattern;
  if (typeof patternStr !== 'string') return false;
  const match = patternStr.match(/^\/(.*)\/([a-z]*)$/);
  if (!match) return false;
  try {
    const re = new RegExp(match[1], match[2]);
    return re.test(description);
  } catch {
    return false;
  }
}

function selectWinningRule(rules: any[], description: string): any {
  const sorted = [...rules].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  for (const rule of sorted) {
    if (evaluateRule(rule, description)) return rule;
  }
  return null;
}

interface CorpusCase {
  desc: string;
  expected: string | null; // null = expect no match
  reason: string;
}

// 55 representative Task() descriptions covering all 18 agents + edge cases.
const CORPUS: CorpusCase[] = [
  // security-reviewer (priority 95)
  { desc: 'security audit for the auth API', expected: 'security-reviewer', reason: 'security keyword' },
  { desc: 'check for OWASP vulnerabilities in the payload handler', expected: 'security-reviewer', reason: 'OWASP keyword' },
  { desc: 'review for SQL injection in the queries', expected: 'security-reviewer', reason: 'injection keyword' },
  { desc: 'XSS vulnerability scan in templates', expected: 'security-reviewer', reason: 'XSS keyword' },

  // code-reviewer (priority 95)
  { desc: 'code review of the new payment service', expected: 'code-reviewer', reason: 'code review explicit' },
  { desc: 'review the code in the auth module', expected: 'code-reviewer', reason: 'review the code' },
  { desc: 'review this PR for the rate limiter changes', expected: 'code-reviewer', reason: 'review this PR' },
  { desc: 'review this pull request', expected: 'code-reviewer', reason: 'review this pull request' },

  // architect (priority 90)
  { desc: 'design the system architecture for the microservices', expected: 'architect', reason: 'system architecture' },
  { desc: 'architectural decision on event-driven vs request-response', expected: 'architect', reason: 'architectural decision' },
  { desc: 'review the module boundaries in the service layer', expected: 'architect', reason: 'module boundaries' },
  { desc: 'deep module design for the payment processor', expected: 'architect', reason: 'deep module' },

  // git-master (priority 90)
  { desc: 'git commit my staged changes with proper trailers', expected: 'git-master', reason: 'git commit' },
  { desc: 'git rebase this branch onto main', expected: 'git-master', reason: 'git rebase' },
  { desc: 'help me atomic commits for these unrelated changes', expected: 'git-master', reason: 'atomic commits' },

  // critic (priority 88)
  { desc: 'critique this plan for the migration', expected: 'critic', reason: 'critique keyword' },
  { desc: 'critic review of Sprint 3 hardening', expected: 'critic', reason: 'critic review' },
  { desc: 'adversarial review of the design doc', expected: 'critic', reason: 'adversarial review' },
  { desc: 'challenge the plan for rolling out the feature', expected: 'critic', reason: 'challenge the plan' },

  // debugger (priority 85)
  { desc: 'fix the build error in webpack config', expected: 'debugger', reason: 'build error' },
  { desc: 'investigate this stack trace from production', expected: 'debugger', reason: 'stack trace' },
  { desc: 'debug the compile error in the typescript module', expected: 'debugger', reason: 'compile error' },

  // tracer (priority 85)
  { desc: 'causal trace investigation of the timeout', expected: 'tracer', reason: 'causal trace' },
  { desc: 'evidence-driven hypothesis testing for the regression', expected: 'tracer', reason: 'evidence-driven' },
  { desc: 'competing hypotheses for the data corruption issue', expected: 'tracer', reason: 'competing hypotheses' },

  // verifier (priority 85)
  { desc: 'verify this fix actually resolves the issue', expected: 'verifier', reason: 'verify this' },
  { desc: 'verification strategy for the migration', expected: 'verifier', reason: 'verification strategy' },
  { desc: 'evidence-based completion check on the sprint', expected: 'verifier', reason: 'evidence-based completion' },

  // planner (priority 82)
  { desc: 'strategic plan for the Q3 release', expected: 'planner', reason: 'strategic plan' },
  { desc: 'implementation plan for the auth refactor', expected: 'planner', reason: 'implementation plan' },
  { desc: 'step-by-step plan for the migration', expected: 'planner', reason: 'step-by-step plan' },

  // analyst (priority 80)
  { desc: 'requirements analysis for the new feature', expected: 'analyst', reason: 'requirements analysis' },
  { desc: 'pre-planning consultant on the integration approach', expected: 'analyst', reason: 'pre-planning' },
  { desc: 'stakeholder ask for the dashboard redesign', expected: 'analyst', reason: 'stakeholder ask' },

  // test-engineer (priority 80)
  { desc: 'test strategy for the payment integration', expected: 'test-engineer', reason: 'test strategy' },
  { desc: 'integration test coverage for the API endpoints', expected: 'test-engineer', reason: 'integration test' },
  { desc: 'flaky test hardening for the e2e suite', expected: 'test-engineer', reason: 'flaky test' },

  // designer (priority 80)
  { desc: 'UI design for the dashboard cards', expected: 'designer', reason: 'UI design' },
  { desc: 'design a frontend component for the user profile', expected: 'designer', reason: 'frontend component' },
  { desc: 'visual design for the login screen', expected: 'designer', reason: 'visual design' },

  // explore (priority 78)
  { desc: 'locate the code that handles webhook deliveries', expected: 'explore', reason: 'locate the code' },
  { desc: 'find files containing the rate limiter logic', expected: 'explore', reason: 'find files containing' },
  { desc: 'where is X defined in the auth middleware', expected: 'explore', reason: 'where is X defined' },

  // document-specialist (priority 78)
  { desc: 'SDK usage for the Stripe Connect API', expected: 'document-specialist', reason: 'SDK usage' },
  { desc: 'external API reference for OAuth2 flows', expected: 'document-specialist', reason: 'external API' },

  // qa-tester (priority 76)
  { desc: 'interactive CLI testing of the migration tool', expected: 'qa-tester', reason: 'interactive CLI' },
  { desc: 'tmux session testing for the deploy flow', expected: 'qa-tester', reason: 'tmux session' },

  // scientist (priority 76)
  { desc: 'data analysis on the conversion funnel', expected: 'scientist', reason: 'data analysis' },
  { desc: 'experiment design for the A/B test', expected: 'scientist', reason: 'experiment design' },
  { desc: 'statistical analysis of the latency metrics', expected: 'scientist', reason: 'statistical analysis' },

  // code-simplifier (priority 75)
  { desc: 'simplify the code in the handler chain', expected: 'code-simplifier', reason: 'simplify the code' },
  { desc: 'reduce complexity in the routing logic', expected: 'code-simplifier', reason: 'reduce complexity' },
  { desc: 'remove dead code from the legacy module', expected: 'code-simplifier', reason: 'dead code' },

  // writer (priority 72)
  { desc: 'write a README for the new package', expected: 'writer', reason: 'write a README' },
  { desc: 'document the API endpoints', expected: 'writer', reason: 'document the API' },
  { desc: 'technical writing for the migration guide', expected: 'writer', reason: 'technical writing' },

  // Edge cases (no match -> expect null)
  { desc: 'do something useful', expected: null, reason: 'too vague, no match' },
  { desc: 'help me out here', expected: null, reason: 'unclear intent, no match' }
];

// Anti-corpus: phrases that should NOT trigger any specialist rule.
// Guards against overfitting where rule regexes match unrelated natural-language
// usages of the same surface words (e.g. "critic Wong" the person).
const ANTI_CORPUS: CorpusCase[] = [
  { desc: 'critic Wong is a famous reviewer', expected: null, reason: 'proper noun "Wong" not adversarial review' },
  { desc: 'the critic of food is unhappy', expected: null, reason: '"critic of food" unrelated to OMC critic' },
  { desc: 'reviewing the code carefully', expected: null, reason: '"reviewing" gerund not "review the code"' },
  { desc: 'trace amounts of metal in water', expected: null, reason: '"trace amounts" different semantic' },
  { desc: 'planted a tree yesterday', expected: null, reason: 'past tense "planted" unrelated' },
  { desc: 'team norway won the match', expected: null, reason: '"team Norway" not workflow team' },
  { desc: 'verifying the receipt', expected: null, reason: 'mundane verification' },
  { desc: 'I learn fast from mistakes', expected: null, reason: 'learn != learner skill' },
  { desc: 'remember when we played soccer', expected: null, reason: 'remember nostalgia' },
  { desc: 'architect of his own destiny', expected: null, reason: 'architect metaphor' },
  { desc: 'designer handbag for sale', expected: null, reason: 'designer noun unrelated to UI' },
  { desc: 'this prototype is broken', expected: null, reason: 'prototype noun unrelated to design exercise' }
];

describe('agent-router corpus regression', () => {
  const rules = loadRules();

  for (const { desc, expected, reason } of CORPUS) {
    const label = desc.length > 60 ? `"${desc.slice(0, 60)}..."` : `"${desc}"`;
    it(`${label} -> ${expected ?? 'no-match'} (${reason})`, () => {
      const winning = selectWinningRule(rules, desc);
      const got = winning?.action?.force_agent ?? null;
      expect(got).toBe(expected);
    });
  }

  it('alignment rate >= 80% on full corpus (baseline)', () => {
    let aligned = 0;
    let nonNullCases = 0;
    for (const { desc, expected } of CORPUS) {
      if (expected === null) continue;
      nonNullCases++;
      const winning = selectWinningRule(rules, desc);
      if (winning?.action?.force_agent === expected) aligned++;
    }
    const rate = aligned / nonNullCases;
    expect(rate).toBeGreaterThanOrEqual(0.80);
  });

  it('alignment rate metric for strict-mode readiness (informational)', () => {
    let aligned = 0;
    let nonNullCases = 0;
    for (const { desc, expected } of CORPUS) {
      if (expected === null) continue;
      nonNullCases++;
      const winning = selectWinningRule(rules, desc);
      if (winning?.action?.force_agent === expected) aligned++;
    }
    const rate = aligned / nonNullCases;
    // eslint-disable-next-line no-console
    console.log(`Corpus alignment: ${(rate * 100).toFixed(1)}% (${aligned}/${nonNullCases})`);
    // Informational only — strict-mode 95% target is tracked separately.
    expect(rate).toBeGreaterThanOrEqual(0);
  });
});

describe('agent-router anti-corpus (overfitting guard)', () => {
  const rules = loadRules();

  for (const { desc, expected, reason } of ANTI_CORPUS) {
    it(`"${desc}" -> ${expected ?? 'no-match'} (${reason})`, () => {
      const winning = selectWinningRule(rules, desc);
      const got = winning?.action?.force_agent ?? null;
      expect(got).toBe(expected);
    });
  }
});
