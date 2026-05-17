#!/usr/bin/env node
/**
 * Generate `agents/_routing.md` from `config/agent-routing.jsonc`.
 * Run after each rule edit: node scripts/generate-agent-routing-doc.mjs
 */

import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
const CONFIG_PATH = join(ROOT, 'config', 'agent-routing.jsonc');
const OUT_PATH = join(ROOT, 'agents', '_routing.md');

function stripJsonComments(str) {
  let out = str.replace(/\/\*[\s\S]*?\*\//g, '');
  out = out.replace(/(?<!:)\/\/[^\n]*/g, '');
  out = out.replace(/,(\s*[}\]])/g, '$1');
  return out;
}

function loadConfig() {
  if (!existsSync(CONFIG_PATH)) {
    process.stderr.write(`[generate-agent-routing-doc] config not found: ${CONFIG_PATH}\n`);
    process.exit(1);
  }
  const raw = readFileSync(CONFIG_PATH, 'utf-8');
  return JSON.parse(stripJsonComments(raw));
}

function escapePipe(str) {
  return String(str ?? '').replace(/\|/g, '\\|');
}

function renderRulesTable(rules) {
  const sorted = [...rules].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const header = '| Priority | ID | Trigger Pattern | Forced Agent | Model | Notes |\n|---|---|---|---|---|---|';
  const rows = sorted.map((r) => {
    const pattern = '`' + escapePipe(r.trigger?.pattern ?? '') + '`';
    const agent = r.action?.force_agent ?? '-';
    const model = r.action?.model_hint ?? '-';
    const notes = escapePipe(r.notes ?? '');
    return `| ${r.priority ?? 0} | ${r.id} | ${pattern} | ${agent} | ${model} | ${notes} |`;
  });
  return [header, ...rows].join('\n');
}

function renderAgentsCoverage(rules) {
  const byAgent = new Map();
  for (const rule of rules) {
    const agent = rule.action?.force_agent ?? '(unspecified)';
    if (!byAgent.has(agent)) byAgent.set(agent, []);
    byAgent.get(agent).push(rule);
  }
  const sortedAgents = [...byAgent.keys()].sort();
  const blocks = sortedAgents.map((agent) => {
    const rs = byAgent.get(agent).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    const items = rs.map((r) => `- Triggered by: \`${r.id}\` (priority ${r.priority ?? 0})`).join('\n');
    return `### ${agent}\n${items}`;
  });
  return { markdown: blocks.join('\n\n'), agentCount: sortedAgents.length };
}

function renderCallerExceptions(config) {
  const list = config.caller_exceptions?.skip_if_parent_skill_in ?? [];
  const items = list.map((s) => `- ${s}`).join('\n') || '- _(none configured)_';
  const rationale = config.caller_exceptions?.rationale
    ? `\n\n> ${config.caller_exceptions.rationale}`
    : '';
  return `${items}${rationale}`;
}

function main() {
  const config = loadConfig();
  const rules = config.rules ?? [];
  const rulesTable = renderRulesTable(rules);
  const coverage = renderAgentsCoverage(rules);
  const exceptions = renderCallerExceptions(config);

  const md = `# Agent Routing Map (auto-generated)

> Generated from \`config/agent-routing.jsonc\`. **Do not edit directly.** Regenerate via \`npm run docs:routing\` or \`node scripts/generate-agent-routing-doc.mjs\`.

**Version**: ${config.version ?? 'n/a'}
**Mode**: ${config.mode ?? 'advisory'}
**Total rules**: ${rules.length}

## Rules by priority

${rulesTable}

## Agents coverage

${coverage.markdown}

## Caller exceptions

The following workflow skills bypass agent routing entirely (they orchestrate their own agents):

${exceptions}

## Override mechanisms

- **Environment variable**: \`OMC_AGENT_ROUTING_MODE=off|advisory|strict\` (highest precedence)
- **Config edit**: change \`mode\` in \`config/agent-routing.jsonc\`
- **Parent skill**: set \`OMC_PARENT_SKILL=<workflow_skill_name>\` env var to skip routing
`;

  writeFileSync(OUT_PATH, md);
  process.stdout.write(`Generated agents/_routing.md (${rules.length} rules, ${coverage.agentCount} agents covered)\n`);
}

main();
