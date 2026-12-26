'use strict';

const $ = (id) => document.getElementById(id);

const els = {
  apiKey: $('apiKey'),
  toggleKeyBtn: $('toggleKeyBtn'),
  archDocPath: $('archDocPath'),
  archViewPath: $('archViewPath'),
  outputDir: $('outputDir'),
  runnableHint: $('runnableHint'),
  browseDocBtn: $('browseDocBtn'),
  browseViewBtn: $('browseViewBtn'),
  browseOutBtn: $('browseOutBtn'),
  baseUrl: $('baseUrl'),
  model: $('model'),
  thinkingEffort: $('thinkingEffort'),
  budgetLimitUsd: $('budgetLimitUsd'),
  maxSteps: $('maxSteps'),
  maxTokens: $('maxTokens'),
  runBtn: $('runBtn'),
  stopBtn: $('stopBtn'),
  launchGameBtn: $('launchGameBtn'),
  statusPill: $('statusPill'),
  stepVal: $('stepVal'),
  missVal: $('missVal'),
  hitVal: $('hitVal'),
  outVal: $('outVal'),
  peakCostVal: $('peakCostVal'),
  offPeakVal: $('offPeakVal'),
  costBar: $('costBar'),
  logBox: $('logBox'),
  clearLogBtn: $('clearLogBtn')
};

function appendLog(level, message, ts) {
  const line = document.createElement('div');
  line.className = `log-line log-${level || 'info'}`;
  const timeStr = ts ? new Date(ts).toLocaleTimeString() : new Date().toLocaleTimeString();

  const tsSpan = document.createElement('span');
  tsSpan.className = 'log-ts';
  tsSpan.textContent = `[${timeStr}]`;

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;

  line.appendChild(tsSpan);
  line.appendChild(msgSpan);
  els.logBox.appendChild(line);
  els.logBox.scrollTop = els.logBox.scrollHeight;
}

function setStatus(label, variant) {
  els.statusPill.textContent = label;
  els.statusPill.className = `pill pill-${variant}`;
}

function setRunningUi(running) {
  els.runBtn.disabled = running;
  els.stopBtn.disabled = !running;
}

async function refreshRunnableStatus() {
  const dir = els.outputDir.value.trim();
  if (!dir) {
    els.launchGameBtn.disabled = true;
    els.runnableHint.textContent = '';
    return;
  }
  const info = await window.agentApi.checkOutput(dir);
  els.launchGameBtn.disabled = !info.runnable;
  els.runnableHint.textContent = info.runnable ? `(Ready: ${info.reason})` : `(${info.reason})`;
}

function updateUsageUi(stats, step, maxSteps) {
  if (typeof step === 'number' && typeof maxSteps === 'number') {
    els.stepVal.textContent = `${step} / ${maxSteps}`;
  }
  if (!stats) return;
  els.missVal.textContent = stats.promptCacheMissTokens.toLocaleString();
  els.hitVal.textContent = stats.promptCacheHitTokens.toLocaleString();
  els.outVal.textContent = stats.completionTokens.toLocaleString();
  els.peakCostVal.textContent = `$${stats.spentPeakUsd.toFixed(4)} / $${stats.budgetLimitUsd.toFixed(2)}`;
  els.offPeakVal.textContent = `Off-peak est: $${stats.spentOffPeakUsd.toFixed(4)}`;
  const pct = Math.min(100, (stats.spentPeakUsd / stats.budgetLimitUsd) * 100);
  els.costBar.style.width = `${pct.toFixed(1)}%`;
}

els.toggleKeyBtn.addEventListener('click', () => {
  const hidden = els.apiKey.type === 'password';
  els.apiKey.type = hidden ? 'text' : 'password';
  els.toggleKeyBtn.textContent = hidden ? 'Hide' : 'Show';
});

els.browseDocBtn.addEventListener('click', async () => {
  const p = await window.agentApi.selectFile('Select Architecture_Documentation.md');
  if (p) els.archDocPath.value = p;
});

els.browseViewBtn.addEventListener('click', async () => {
  const p = await window.agentApi.selectFile('Select Architecture_View.md');
  if (p) els.archViewPath.value = p;
});

els.browseOutBtn.addEventListener('click', async () => {
  const p = await window.agentApi.selectDir('Select Output Directory');
  if (p) {
    els.outputDir.value = p;
    await refreshRunnableStatus();
  }
});

els.outputDir.addEventListener('change', refreshRunnableStatus);
els.outputDir.addEventListener('blur', refreshRunnableStatus);

els.clearLogBtn.addEventListener('click', () => {
  els.logBox.innerHTML = '';
});

els.runBtn.addEventListener('click', async () => {
  const cfg = {
    apiKey: els.apiKey.value.trim(),
    archDocPath: els.archDocPath.value.trim(),
    archViewPath: els.archViewPath.value.trim(),
    outputDir: els.outputDir.value.trim(),
    baseUrl: els.baseUrl.value.trim(),
    model: els.model.value.trim(),
    thinkingEffort: els.thinkingEffort.value,
    budgetLimitUsd: Number(els.budgetLimitUsd.value) || 0.80,
    maxSteps: Number(els.maxSteps.value) || 38,
    maxTokens: Number(els.maxTokens.value) || 8192
  };

  if (!cfg.apiKey) {
    appendLog('error', 'Please paste your DeepSeek API key first.');
    return;
  }
  if (!cfg.archDocPath || !cfg.archViewPath) {
    appendLog('error', 'Please select both input markdown files.');
    return;
  }
  if (!cfg.outputDir) {
    appendLog('error', 'Please choose an Output Directory.');
    return;
  }

  updateUsageUi(
    {
      promptCacheMissTokens: 0,
      promptCacheHitTokens: 0,
      completionTokens: 0,
      spentPeakUsd: 0,
      spentOffPeakUsd: 0,
      budgetLimitUsd: cfg.budgetLimitUsd
    },
    0,
    cfg.maxSteps
  );
  setRunningUi(true);
  setStatus('Running', 'running');
  appendLog('info', 'Starting agent run...');

  const res = await window.agentApi.startAgent(cfg);
  setRunningUi(false);

  if (!res.ok) {
    setStatus('Error', 'error');
  }
  await refreshRunnableStatus();
});

els.stopBtn.addEventListener('click', async () => {
  await window.agentApi.stopAgent();
  appendLog('warn', 'Stop requested...');
});

els.launchGameBtn.addEventListener('click', async () => {
  const dir = els.outputDir.value.trim();
  const res = await window.agentApi.launchGame(dir);
  if (!res.ok) {
    appendLog('error', `Could not launch generated app: ${res.error}`);
  }
});

window.agentApi.onAgentEvent((ev) => {
  if (ev.type === 'log') {
    appendLog(ev.level, ev.message, ev.ts);
  } else if (ev.type === 'status') {
    if (ev.status === 'running') setStatus('Running', 'running');
    if (ev.status === 'error') setStatus('Error', 'error');
  } else if (ev.type === 'step') {
    els.stepVal.textContent = `${ev.step} / ${ev.maxSteps}`;
  } else if (ev.type === 'usage') {
    updateUsageUi(ev.stats, ev.step, ev.maxSteps);
  } else if (ev.type === 'done') {
    const status = ev.result && ev.result.status;
    if (status === 'completed') {
      setStatus(ev.result.lastTestsPassed ? 'Done (Tests Pass)' : 'Done', 'done');
    } else if (status === 'budget_stopped') {
      setStatus('Budget Limit', 'warn');
    } else if (status === 'stopped') {
      setStatus('Stopped', 'warn');
    } else if (status === 'truncated_stopped' || status === 'max_steps_reached') {
      setStatus('Stopped Early', 'warn');
    } else {
      setStatus('Done', 'done');
    }
    if (ev.result && ev.result.stats) {
      updateUsageUi(ev.result.stats, ev.result.steps, Number(els.maxSteps.value) || 38);
    }
    refreshRunnableStatus();
  }
});

(async () => {
  const defaults = await window.agentApi.getDefaults();
  if (defaults.archDocPath && !els.archDocPath.value) els.archDocPath.value = defaults.archDocPath;
  if (defaults.archViewPath && !els.archViewPath.value) els.archViewPath.value = defaults.archViewPath;
  appendLog('info', 'Ready. Paste your DeepSeek API key and select an empty output folder to start.');
})();
