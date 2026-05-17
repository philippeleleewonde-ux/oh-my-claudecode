#!/usr/bin/env node
/**
 * Agent Routing Analyzer
 * Reads .omc/logs/agent-routing-*.jsonl and reports adoption metrics.
 *
 * Usage:
 *   node scripts/agent-routing-analyze.mjs              # last 7 days, text
 *   node scripts/agent-routing-analyze.mjs --days 14    # custom range
 *   node scripts/agent-routing-analyze.mjs --json       # JSON output
 *   node scripts/agent-routing-analyze.mjs --top 10     # top N misalignments
 */

import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

function parseArgs(argv) {
  const args = { days: 7, json: false, top: 5 };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--days' && argv[i + 1]) {
      const raw = argv[++i];
      const n = parseInt(raw, 10);
      if (!Number.isFinite(n) || n <= 0) {
        process.stderr.write(`[analyze] invalid --days value: ${raw}\n`);
        process.exit(1);
      }
      args.days = n;
    } else if (argv[i] === '--json') {
      args.json = true;
    } else if (argv[i] === '--top' && argv[i + 1]) {
      const raw = argv[++i];
      const n = parseInt(raw, 10);
      if (!Number.isFinite(n) || n <= 0) {
        process.stderr.write(`[analyze] invalid --top value: ${raw}\n`);
        process.exit(1);
      }
      args.top = n;
    }
  }
  return args;
}

function loadLogs(days) {
  const logsDir = join(process.cwd(), '.omc', 'logs');
  if (!existsSync(logsDir)) return [];

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);

  const decisions = [];
  const files = readdirSync(logsDir).filter(
    (f) => f.startsWith('agent-routing-') && f.endsWith('.jsonl')
  );

  for (const file of files) {
    // Extract date from filename: agent-routing-YYYY-MM-DD.jsonl
    const dateMatch = file.match(/agent-routing-(\d{4}-\d{2}-\d{2})\.jsonl/);
    if (!dateMatch) continue;
    const fileDate = new Date(dateMatch[1]);
    if (fileDate < cutoff) continue;

    try {
      const content = readFileSync(join(logsDir, file), 'utf-8');
      for (const line of content.split('\n')) {
        if (!line.trim()) continue;
        try {
          decisions.push(JSON.parse(line));
        } catch { /* skip malformed line */ }
      }
    } catch { /* skip unreadable file */ }
  }

  return decisions;
}

function analyze(decisions) {
  const total = decisions.length;
  const aligned = decisions.filter((d) => d.aligned === true).length;
  const misaligned = decisions.filter((d) => d.aligned === false).length;
  const skipped = decisions.filter((d) => d.mode === 'skipped' || d.skipped === true).length;
  const noMatch = decisions.filter((d) => d.ruleId === 'no-match').length;

  // Eligible = decisions where alignment was actually evaluated
  const eligible = total - skipped - noMatch;
  const alignmentRate = eligible > 0 ? aligned / eligible : 0;

  // Top misaligned rules
  const misalignedByRule = {};
  for (const d of decisions) {
    if (d.aligned === false && d.ruleId) {
      misalignedByRule[d.ruleId] = (misalignedByRule[d.ruleId] || 0) + 1;
    }
  }
  const topMisaligned = Object.entries(misalignedByRule)
    .sort((a, b) => b[1] - a[1])
    .map(([ruleId, count]) => ({ ruleId, count }));

  // Top fired rules (any match, aligned or not)
  const firedByRule = {};
  for (const d of decisions) {
    if (d.ruleId) firedByRule[d.ruleId] = (firedByRule[d.ruleId] || 0) + 1;
  }
  const topFired = Object.entries(firedByRule)
    .sort((a, b) => b[1] - a[1])
    .map(([ruleId, count]) => ({ ruleId, count }));

  return {
    period: { total, eligible, aligned, misaligned, skipped, noMatch },
    alignmentRate,
    topMisaligned,
    topFired
  };
}

function recommendations(report) {
  const recs = [];
  const rate = report.alignmentRate;

  if (report.period.total === 0) {
    recs.push('No decisions logged. Verify logDecisions:true in config/agent-routing.jsonc.');
    return recs;
  }

  if (rate >= 0.95) {
    recs.push('Alignment rate >= 95% sustained — consider tightening to mode: "strict" in config/agent-routing.jsonc.');
  } else if (rate >= 0.80) {
    recs.push(`Alignment rate ${(rate * 100).toFixed(1)}% is acceptable for advisory mode but below the 95% strict-mode threshold.`);
  } else {
    recs.push(`Alignment rate ${(rate * 100).toFixed(1)}% is below 80% — rules need calibration before enabling strict mode.`);
  }

  if (report.topMisaligned.length > 0) {
    const top = report.topMisaligned[0];
    recs.push(`Top misaligned rule: "${top.ruleId}" (${top.count} misalignments). Consider widening pattern or accepting alternative agents.`);
  }

  // No-match rate as fraction of non-skipped decisions (where rules were evaluated).
  // Skipped decisions don't reach rule evaluation, so excluding them gives a truer signal.
  const ruleEvalDenominator = report.period.eligible + report.period.noMatch;
  if (ruleEvalDenominator > 0 && report.period.noMatch > ruleEvalDenominator * 0.20) {
    const rate = (report.period.noMatch / ruleEvalDenominator) * 100;
    recs.push(`No-match rate ${rate.toFixed(1)}% (of non-skipped decisions) is high — many descriptions don't fit any rule. Consider adding new specialist rules.`);
  }

  return recs;
}

function pct(n, total) {
  return total > 0 ? `${((n / total) * 100).toFixed(1)}%` : '0%';
}

function formatText(report, recs, days, top) {
  const lines = [];
  lines.push('Agent Routing Analysis Report');
  lines.push('=============================');
  lines.push('');
  lines.push(`Period: last ${days} days`);
  lines.push(`Total decisions: ${report.period.total}`);
  lines.push(`  - Aligned: ${report.period.aligned} (${pct(report.period.aligned, report.period.total)})`);
  lines.push(`  - Misaligned: ${report.period.misaligned} (${pct(report.period.misaligned, report.period.total)})`);
  lines.push(`  - Skipped (workflow): ${report.period.skipped} (${pct(report.period.skipped, report.period.total)})`);
  lines.push(`  - No-match: ${report.period.noMatch} (${pct(report.period.noMatch, report.period.total)})`);
  lines.push('');
  lines.push(`Alignment rate: ${(report.alignmentRate * 100).toFixed(1)}% (eligible decisions only)`);
  lines.push('');

  if (report.topMisaligned.length > 0) {
    lines.push(`Top ${top} misaligned rules:`);
    for (const { ruleId, count } of report.topMisaligned.slice(0, top)) {
      lines.push(`  ${ruleId}: ${count} misalignments`);
    }
    lines.push('');
  }

  lines.push(`Top ${top} most-fired rules:`);
  for (const { ruleId, count } of report.topFired.slice(0, top)) {
    lines.push(`  ${ruleId}: ${count} hits`);
  }
  lines.push('');

  lines.push('Recommendations:');
  for (const rec of recs) {
    lines.push(`  - ${rec}`);
  }

  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv);
  const decisions = loadLogs(args.days);
  const report = analyze(decisions);
  const recs = recommendations(report);

  if (args.json) {
    console.log(JSON.stringify({ report, recommendations: recs, days: args.days }, null, 2));
  } else {
    console.log(formatText(report, recs, args.days, args.top));
  }
}

main();
