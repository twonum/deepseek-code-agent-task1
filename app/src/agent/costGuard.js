'use strict';

// Verified deepseek-v4-pro pricing (USD per 1M tokens) from api-docs.deepseek.com
const RATES_PER_MILLION = {
  peak: {
    inputHit: 0.044,
    inputMiss: 1.32,
    output: 3.96
  },
  offPeak: {
    inputHit: 0.022,
    inputMiss: 0.66,
    output: 1.98
  }
};

function calcCost(hitTokens, missTokens, outputTokens, mode) {
  const r = RATES_PER_MILLION[mode] || RATES_PER_MILLION.peak;
  return (
    (hitTokens / 1_000_000) * r.inputHit +
    (missTokens / 1_000_000) * r.inputMiss +
    (outputTokens / 1_000_000) * r.output
  );
}

function estimateInputTokens(messages, tools) {
  const payload = JSON.stringify({ messages: messages || [], tools: tools || [] });
  // Conservative estimate: DeepSeek docs note ~0.3 tokens/char for English; use 0.35 + safety buffer
  return Math.ceil(payload.length * 0.35) + 500;
}

class CostGuard {
  constructor(options = {}) {
    this.budgetLimitUsd = Number(options.budgetLimitUsd) > 0 ? Number(options.budgetLimitUsd) : 0.80;
    this.defaultMaxTokens = Number(options.defaultMaxTokens) > 0 ? Number(options.defaultMaxTokens) : 8192;
    this.minOutputTokens = Number(options.minOutputTokens) > 0 ? Number(options.minOutputTokens) : 1024;

    this.promptCacheHitTokens = 0;
    this.promptCacheMissTokens = 0;
    this.completionTokens = 0;
    this.spentPeakUsd = 0;
    this.spentOffPeakUsd = 0;
    this.apiCalls = 0;
  }

  preCheckCall(messages, tools, desiredMaxTokens = this.defaultMaxTokens) {
    const requestedMax = Math.max(1, Math.floor(Number(desiredMaxTokens) || this.defaultMaxTokens));
    const estInputTokens = estimateInputTokens(messages, tools);
    // Worst-case: assume 100% cache miss at Peak rate
    const worstCaseInputUsd = (estInputTokens / 1_000_000) * RATES_PER_MILLION.peak.inputMiss;
    const remainingUsd = Math.max(0, this.budgetLimitUsd - this.spentPeakUsd);

    if (remainingUsd <= worstCaseInputUsd) {
      return {
        allowed: false,
        reason: 'BUDGET_PRECHECK_EXCEEDED',
        estInputTokens,
        worstCaseInputUsd,
        remainingUsd,
        safeMaxTokens: 0,
        worstCaseCallUsd: worstCaseInputUsd
      };
    }

    const maxAffordableOutputTokens = Math.floor(
      ((remainingUsd - worstCaseInputUsd) / RATES_PER_MILLION.peak.output) * 1_000_000
    );

    if (maxAffordableOutputTokens < this.minOutputTokens) {
      return {
        allowed: false,
        reason: 'BUDGET_PRECHECK_EXCEEDED',
        estInputTokens,
        worstCaseInputUsd,
        remainingUsd,
        safeMaxTokens: maxAffordableOutputTokens,
        worstCaseCallUsd: worstCaseInputUsd + (this.minOutputTokens / 1_000_000) * RATES_PER_MILLION.peak.output
      };
    }

    const safeMaxTokens = Math.min(requestedMax, maxAffordableOutputTokens);
    const worstCaseCallUsd =
      worstCaseInputUsd + (safeMaxTokens / 1_000_000) * RATES_PER_MILLION.peak.output;

    return {
      allowed: true,
      estInputTokens,
      worstCaseInputUsd,
      remainingUsd,
      safeMaxTokens,
      clamped: safeMaxTokens < requestedMax,
      worstCaseCallUsd
    };
  }

  recordUsage(usage) {
    this.apiCalls += 1;
    if (usage && typeof usage === 'object') {
      const promptTotal = Math.max(0, Number(usage.prompt_tokens) || 0);
      const hit = Math.max(0, Number(usage.prompt_cache_hit_tokens) || 0);
      const miss = usage.prompt_cache_miss_tokens !== undefined
        ? Math.max(0, Number(usage.prompt_cache_miss_tokens) || 0)
        : Math.max(0, promptTotal - hit);
      const completion = Math.max(0, Number(usage.completion_tokens) || 0);

      this.promptCacheHitTokens += hit;
      this.promptCacheMissTokens += miss;
      this.completionTokens += completion;

      this.spentPeakUsd = calcCost(
        this.promptCacheHitTokens,
        this.promptCacheMissTokens,
        this.completionTokens,
        'peak'
      );
      this.spentOffPeakUsd = calcCost(
        this.promptCacheHitTokens,
        this.promptCacheMissTokens,
        this.completionTokens,
        'offPeak'
      );
    }
    return this.getStats();
  }

  getStats() {
    return {
      apiCalls: this.apiCalls,
      promptCacheHitTokens: this.promptCacheHitTokens,
      promptCacheMissTokens: this.promptCacheMissTokens,
      completionTokens: this.completionTokens,
      totalTokens: this.promptCacheHitTokens + this.promptCacheMissTokens + this.completionTokens,
      spentPeakUsd: this.spentPeakUsd,
      spentOffPeakUsd: this.spentOffPeakUsd,
      budgetLimitUsd: this.budgetLimitUsd,
      remainingPeakUsd: Math.max(0, this.budgetLimitUsd - this.spentPeakUsd),
      exceeded: this.spentPeakUsd >= this.budgetLimitUsd
    };
  }
}

module.exports = {
  RATES_PER_MILLION,
  calcCost,
  estimateInputTokens,
  CostGuard
};
