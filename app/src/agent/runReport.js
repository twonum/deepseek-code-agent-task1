'use strict';

const fs = require('fs');
const path = require('path');

function parseTapTestSummary(output) {
  const text = String(output || '');
  const totalM = text.match(/#\s*tests\s+(\d+)/i);
  const passM = text.match(/#\s*pass\s+(\d+)/i);
  const failM = text.match(/#\s*fail\s+(\d+)/i);
  if (!totalM && !passM && !failM) return null;
  return {
    total: totalM ? Number(totalM[1]) : 0,
    passed: passM ? Number(passM[1]) : 0,
    failed: failM ? Number(failM[1]) : 0
  };
}

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function writeRunReport(outputDir, data) {
  const stats = data.stats || {};
  const hit = stats.promptCacheHitTokens || 0;
  const miss = stats.promptCacheMissTokens || 0;
  const out = stats.completionTokens || 0;
  const hitRate = hit + miss > 0 ? ((hit / (hit + miss)) * 100).toFixed(1) + '%' : '0.0%';

  const testsLine = !data.testsRan
    ? 'NOT RUN'
    : data.lastTestSummary
      ? `${data.lastTestsPassed ? 'PASS' : 'FAIL'} (${data.lastTestSummary.passed}/${data.lastTestSummary.total} passed, ${data.lastTestSummary.failed} failed)`
      : (data.lastTestsPassed ? 'PASS' : 'FAIL');

  const beforeConf = data.beforeConformance;
  const afterConf = data.afterConformance;

  const lines = [
    `# Run Report — ${data.systemName || 'Generated Project'}`,
    '',
    '| Metric | Value |',
    '| :--- | :--- |',
    `| Status | \`${data.status}\` |`,
    `| Model | \`${data.model}\` (thinking: \`${data.thinkingEffort}\`) |`,
    `| Started | ${data.startedAt} |`,
    `| Finished | ${data.finishedAt} |`,
    `| Duration | **${formatDuration(data.durationMs)}** |`,
    `| Steps Used | **${data.steps} / ${data.maxSteps}** |`,
    `| Input Tokens (Cache Hit) | ${hit.toLocaleString()} |`,
    `| Input Tokens (Cache Miss) | ${miss.toLocaleString()} |`,
    `| Cache Hit Rate | **${hitRate}** |`,
    `| Output Tokens (incl. thinking) | ${out.toLocaleString()} |`,
    `| Total Tokens | ${(hit + miss + out).toLocaleString()} |`,
    `| Cost — Off-Peak Est. (USD) | **$${(stats.spentOffPeakUsd || 0).toFixed(4)}** |`,
    `| Cost — Peak Worst-Case (USD) | **$${(stats.spentPeakUsd || 0).toFixed(4)}** (hard cap: $${(stats.budgetLimitUsd || 0.8).toFixed(2)}) |`,
    `| Automated Tests (\`ELECTRON_RUN_AS_NODE=1\`) | **${testsLine}** |`,
    `| Repair Round Attempted | ${data.repairAttempted ? 'Yes (1 round)' : 'No'} |`
  ];

  if (beforeConf) {
    lines.push(`| Conformance — Before Repair | **${beforeConf.percentage.toFixed(1)}%** (${beforeConf.passedChecks}/${beforeConf.totalChecks}) |`);
  }
  if (afterConf) {
    const delta = (afterConf.percentage - beforeConf.percentage).toFixed(1);
    const sign = Number(delta) >= 0 ? '+' : '';
    lines.push(`| Conformance — After Repair | **${afterConf.percentage.toFixed(1)}%** (${afterConf.passedChecks}/${afterConf.totalChecks}, ${sign}${delta}%) |`);
  }

  const finalConf = afterConf || beforeConf;
  if (finalConf && finalConf.missing && finalConf.missing.length > 0) {
    lines.push('');
    lines.push('## Remaining Missing Items');
    lines.push('');
    for (const m of finalConf.missing.slice(0, 20)) {
      lines.push(`- **[${m.category}] ${m.item}:** ${m.note}`);
    }
  }

  lines.push('');
  lines.push('## Security Note');
  lines.push('');
  lines.push('Generated tests ran via the bundled Node runtime (`ELECTRON_RUN_AS_NODE=1`, `shell: false`) inside the output folder only, with a timeout and without the API key in the child environment.');
  lines.push('');

  const filePath = path.join(outputDir, 'run_report.md');
  fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
  return filePath;
}

module.exports = { parseTapTestSummary, formatDuration, writeRunReport };
