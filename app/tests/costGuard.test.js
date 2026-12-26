'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CostGuard, calcCost } = require('../src/agent/costGuard');

test('calculates exact Peak and Off-Peak deepseek-v4-pro costs', () => {
  const peak = calcCost(800_000, 80_000, 120_000, 'peak');
  assert.ok(Math.abs(peak - 0.616) < 1e-6, `Expected 0.616, got ${peak}`);

  const offPeak = calcCost(800_000, 80_000, 120_000, 'offPeak');
  assert.ok(Math.abs(offPeak - 0.308) < 1e-6, `Expected 0.308, got ${offPeak}`);
});

test('preCheckCall clamps max_tokens when remaining budget is tight', () => {
  const guard = new CostGuard({ budgetLimitUsd: 0.80, defaultMaxTokens: 8192, minOutputTokens: 1024 });
  // Spend $0.785 already; remaining = $0.015
  guard.recordUsage({ prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 0, completion_tokens: 198_232 });
  const stats = guard.getStats();
  assert.ok(stats.remainingPeakUsd < 0.02);

  const pre = guard.preCheckCall([{ role: 'user', content: 'hi' }], [], 8192);
  assert.equal(pre.allowed, true);
  assert.equal(pre.clamped, true);
  assert.ok(pre.safeMaxTokens < 8192 && pre.safeMaxTokens >= 1024);
  assert.ok(stats.spentPeakUsd + pre.worstCaseCallUsd <= 0.80 + 1e-6);
});

test('preCheckCall stops BEFORE calling API when remaining budget cannot fit minimum call', () => {
  const guard = new CostGuard({ budgetLimitUsd: 0.05, defaultMaxTokens: 8192, minOutputTokens: 1024 });
  guard.recordUsage({ prompt_cache_hit_tokens: 0, prompt_cache_miss_tokens: 0, completion_tokens: 12_000 });
  const pre = guard.preCheckCall([{ role: 'user', content: 'x'.repeat(1000) }], [], 8192);
  assert.equal(pre.allowed, false);
  assert.equal(pre.reason, 'BUDGET_PRECHECK_EXCEEDED');
});
