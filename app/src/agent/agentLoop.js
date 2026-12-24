'use strict';

const fs = require('fs');
const path = require('path');
const { parseArchitectureDoc } = require('../parsers/parseArchitectureDoc');
const { parseArchitectureView } = require('../parsers/parseArchitectureView');
const { buildDeliverableChecklist } = require('../parsers/checklistBuilder');
const { buildInitialMessages } = require('./promptBuilder');
const { createChatCompletion } = require('./deepseekClient');
const { TOOL_SCHEMAS, createToolExecutor } = require('./tools');
const { CostGuard } = require('./costGuard');
const { runConformanceCheck, writeConformanceArtifacts } = require('./conformanceChecker');
const { parseTapTestSummary, writeRunReport } = require('./runReport');

async function runAgentLoop(config) {
  const {
    apiKey,
    archDocPath,
    archViewPath,
    outputDir,
    baseUrl = 'https://api.deepseek.com',
    model = 'deepseek-v4-pro',
    thinkingEffort = 'low',
    budgetLimitUsd = 0.80,
    maxSteps = 38,
    maxTokens = 8192,
    nodeBinary,
    signal,
    retryBaseMs = 700,
    onEvent = () => {}
  } = config;

  const startedMs = Date.now();
  const startedAt = new Date(startedMs).toISOString();

  const emit = (type, data = {}) => {
    try { onEvent({ type, ...data, ts: new Date().toISOString() }); } catch {}
  };

  if (!apiKey || !String(apiKey).trim()) {
    throw new Error('Please paste your DeepSeek API key first.');
  }
  if (!archDocPath || !fs.existsSync(archDocPath)) {
    throw new Error(`Architecture Documentation file not found: ${archDocPath}`);
  }
  if (!archViewPath || !fs.existsSync(archViewPath)) {
    throw new Error(`Architecture View file not found: ${archViewPath}`);
  }
  if (!outputDir || !String(outputDir).trim()) {
    throw new Error('Please choose an Output Directory.');
  }

  const absOut = path.resolve(outputDir);
  fs.mkdirSync(absOut, { recursive: true });

  // Deterministic parsing (zero LLM tokens)
  emit('log', { level: 'info', message: 'Parsing architecture markdown files into JSON (0 LLM tokens)...' });
  const docText = fs.readFileSync(archDocPath, 'utf8');
  const viewText = fs.readFileSync(archViewPath, 'utf8');
  const parsedDoc = parseArchitectureDoc(docText);
  const parsedView = parseArchitectureView(viewText);
  const checklist = buildDeliverableChecklist(parsedDoc, parsedView);

  const parsedDir = path.join(absOut, '.agent_parsed');
  fs.mkdirSync(parsedDir, { recursive: true });
  fs.writeFileSync(path.join(parsedDir, 'parsed_architecture.json'), JSON.stringify(parsedDoc, null, 2), 'utf8');
  fs.writeFileSync(path.join(parsedDir, 'parsed_views.json'), JSON.stringify(parsedView, null, 2), 'utf8');
  fs.writeFileSync(path.join(parsedDir, 'checklist.json'), JSON.stringify(checklist, null, 2), 'utf8');

  emit('parsed', {
    systemName: checklist.systemName,
    isEducationalGame: checklist.isEducationalGame,
    diagramCount: parsedView.diagramCount,
    scenes: checklist.uiScenes.length,
    useCases: checklist.useCases.length,
    classes: checklist.domainClasses.length,
    states: checklist.stateMachine.states.length,
    architectureDeliverables: checklist.architectureDeliverables.length
  });
  emit('log', {
    level: 'info',
    message:
      `Parsed "${checklist.systemName}"${checklist.isEducationalGame ? ' [Educational Game]' : ''}: ` +
      `${parsedView.diagramCount} diagrams, ${checklist.uiScenes.length} scenes, ` +
      `${checklist.useCases.length} use cases, ${checklist.domainClasses.length} classes, ` +
      `${checklist.stateMachine.states.length} states, ${checklist.architectureDeliverables.length} arch deliverables.`
  });

  const messages = buildInitialMessages({ parsedDoc, parsedView, checklist });
  const costGuard = new CostGuard({ budgetLimitUsd, defaultMaxTokens: maxTokens });
  const executeTool = createToolExecutor(absOut, { nodeBinary });

  let testsRan = false;
  let lastTestsPassed = false;
  let lastTestSummary = null;
  let nudgedForTests = false;
  let consecutiveTruncations = 0;
  let repairAttempted = false;
  let beforeConformance = null;
  let afterConformance = null;
  let finalStatus = 'max_steps_reached';
  let finalSteps = 0;
  let finalMessage = '';

  const finalizeArtifacts = () => {
    try {
      if (!beforeConformance) {
        beforeConformance = runConformanceCheck(absOut, parsedDoc, parsedView, checklist);
        writeConformanceArtifacts(absOut, beforeConformance, null);
      } else if (repairAttempted && !afterConformance) {
        afterConformance = runConformanceCheck(absOut, parsedDoc, parsedView, checklist);
        writeConformanceArtifacts(absOut, beforeConformance, afterConformance);
      }
      writeRunReport(absOut, {
        systemName: checklist.systemName,
        status: finalStatus,
        model,
        thinkingEffort,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - startedMs,
        steps: finalSteps,
        maxSteps,
        stats: costGuard.getStats(),
        testsRan,
        lastTestsPassed,
        lastTestSummary,
        repairAttempted,
        beforeConformance,
        afterConformance
      });
    } catch (err) {
      emit('log', { level: 'warn', message: `Could not write run/conformance report: ${err.message}` });
    }
  };

  const buildResult = (extra = {}) => ({
    status: finalStatus,
    steps: finalSteps,
    testsRan,
    lastTestsPassed,
    lastTestSummary,
    repairAttempted,
    beforeConformance,
    afterConformance,
    stats: costGuard.getStats(),
    checklist,
    finalMessage,
    ...extra
  });

  for (let step = 1; step <= maxSteps; step++) {
    finalSteps = step - 1;
    if (signal && signal.aborted) {
      finalStatus = 'stopped';
      emit('log', { level: 'warn', message: 'Run stopped by user.' });
      finalizeArtifacts();
      return buildResult();
    }

    // PRE-CALL COST GUARD CHECK (worst-case Peak rate)
    const pre = costGuard.preCheckCall(messages, TOOL_SCHEMAS, maxTokens);
    if (!pre.allowed) {
      finalStatus = 'budget_stopped';
      emit('log', {
        level: 'warn',
        message:
          `Pre-call Cost Guard stopped BEFORE step ${step}: remaining budget ` +
          `$${pre.remainingUsd.toFixed(4)} cannot cover worst-case input ($${pre.worstCaseInputUsd.toFixed(4)}) + min output tokens.`
      });
      emit('usage', { stats: costGuard.getStats(), step: finalSteps, maxSteps });
      finalizeArtifacts();
      return buildResult({ reason: pre.reason });
    }

    emit('step', { step, maxSteps, safeMaxTokens: pre.safeMaxTokens, clamped: pre.clamped });
    emit('log', {
      level: 'info',
      message:
        `Step ${step}/${maxSteps}: Calling ${model} ` +
        `(max_tokens=${pre.safeMaxTokens}${pre.clamped ? ' clamped for budget' : ''}, worst-case call $${pre.worstCaseCallUsd.toFixed(4)})...`
    });

    let response;
    try {
      response = await createChatCompletion({
        baseUrl,
        apiKey,
        model,
        messages,
        tools: TOOL_SCHEMAS,
        maxTokens: pre.safeMaxTokens,
        thinkingEffort,
        signal,
        retryBaseMs,
        onRetry: (info) => {
          emit('log', {
            level: 'warn',
            message: `Transient API error (attempt ${info.attempt}, ${info.status || info.error}). Retrying in ${info.delayMs} ms...`
          });
        }
      });
    } catch (err) {
      if (err.message === 'Aborted') {
        finalStatus = 'stopped';
        emit('log', { level: 'warn', message: 'Run stopped by user during API call.' });
        finalizeArtifacts();
        return buildResult();
      }
      finalStatus = 'error';
      finalizeArtifacts();
      throw err;
    }

    finalSteps = step;
    const stats = costGuard.recordUsage(response.usage);
    emit('usage', { stats, step, maxSteps });
    emit('log', {
      level: 'info',
      message:
        `Usage: hit=${stats.promptCacheHitTokens}, miss=${stats.promptCacheMissTokens}, out=${stats.completionTokens} | ` +
        `Peak=$${stats.spentPeakUsd.toFixed(4)} / $${stats.budgetLimitUsd.toFixed(2)} (Off-Peak est $${stats.spentOffPeakUsd.toFixed(4)})`
    });

    const choice = response.choices && response.choices[0];
    if (!choice || !choice.message) {
      finalStatus = 'error';
      finalizeArtifacts();
      throw new Error('DeepSeek API returned an empty choices array.');
    }

    const finishReason = choice.finish_reason;
    const msg = choice.message;

    // TRUNCATION RECOVERY: never execute partial tool calls or leave orphan tool_calls in history
    if (finishReason === 'length') {
      consecutiveTruncations += 1;
      emit('log', {
        level: 'warn',
        message:
          `Reply was cut off (finish_reason=length, retry ${consecutiveTruncations}/3). ` +
          'Discarded incomplete tool calls so no broken files were written.'
      });

      if (consecutiveTruncations >= 3) {
        finalStatus = 'truncated_stopped';
        finalizeArtifacts();
        return buildResult();
      }

      if (stats.exceeded) {
        finalStatus = 'budget_stopped';
        emit('log', { level: 'warn', message: `Hard budget limit reached ($${stats.spentPeakUsd.toFixed(4)} >= $${stats.budgetLimitUsd.toFixed(2)}).` });
        finalizeArtifacts();
        return buildResult({ reason: 'BUDGET_POSTCALL_EXCEEDED' });
      }

      messages.push({
        role: 'user',
        content:
          'Your previous reply hit max_tokens and was cut off (finish_reason=length), so NO tool calls were executed and NO files were written from that reply. ' +
          'Please continue by writing ONE smaller file at a time (keep each file concise) so your tool call finishes completely.'
      });
      continue;
    }

    consecutiveTruncations = 0;

    // Preserve reasoning_content for DeepSeek thinking-mode + tool-calls (required by API or HTTP 400!)
    const assistantRecord = { role: 'assistant', content: msg.content || '' };
    if (msg.reasoning_content !== undefined && msg.reasoning_content !== null) {
      assistantRecord.reasoning_content = msg.reasoning_content;
    }
    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
      assistantRecord.tool_calls = msg.tool_calls;
    }
    messages.push(assistantRecord);

    if (msg.content && msg.content.trim()) {
      emit('log', { level: 'assistant', message: msg.content.trim().slice(0, 400) });
    }

    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
      for (const tc of msg.tool_calls) {
        const fnName = tc.function && tc.function.name ? tc.function.name : 'unknown';
        let parsedArgs = null;
        let parseErr = null;
        try {
          parsedArgs = tc.function && tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch (err) {
          parseErr = err.message;
        }

        let toolResult;
        if (parseErr) {
          emit('log', { level: 'warn', message: `Malformed JSON args for ${fnName}: nothing written.` });
          toolResult = {
            ok: false,
            error: `Malformed JSON tool arguments (${parseErr}). Nothing was written. Please retry with valid JSON.`
          };
        } else {
          const argLabel = parsedArgs.path ? ` (${parsedArgs.path})` : '';
          emit('log', { level: 'tool', message: `Tool -> ${fnName}${argLabel}` });
          toolResult = await executeTool(fnName, parsedArgs);

          if (fnName === 'write_file' && toolResult.ok) {
            emit('log', { level: 'ok', message: `  Wrote ${toolResult.path} (${toolResult.bytes} bytes)` });
          } else if (fnName === 'run_tests') {
            testsRan = true;
            lastTestsPassed = Boolean(toolResult.ok);
            lastTestSummary = parseTapTestSummary(toolResult.output) || lastTestSummary;
            emit('log', {
              level: toolResult.ok ? 'ok' : 'warn',
              message:
                `  run_tests ${toolResult.ok ? 'PASSED' : 'FAILED'} ` +
                `(exit=${toolResult.exitCode}${lastTestSummary ? `, ${lastTestSummary.passed}/${lastTestSummary.total} pass` : ''}${toolResult.timedOut ? ', TIMEOUT' : ''})`
            });
          } else if (!toolResult.ok) {
            emit('log', { level: 'warn', message: `  ${fnName} error: ${toolResult.error}` });
          }
        }

        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(toolResult)
        });
      }

      if (stats.exceeded) {
        finalStatus = 'budget_stopped';
        emit('log', { level: 'warn', message: `Hard budget limit reached ($${stats.spentPeakUsd.toFixed(4)} >= $${stats.budgetLimitUsd.toFixed(2)}).` });
        finalizeArtifacts();
        return buildResult({ reason: 'BUDGET_POSTCALL_EXCEEDED' });
      }
      continue;
    }

    // Model sent no tool calls — ensure tests ran at least once first
    if (!testsRan && !nudgedForTests && step < maxSteps && !stats.exceeded) {
      nudgedForTests = true;
      emit('log', { level: 'info', message: 'Nudging agent to run list_dir and run_tests before finishing...' });
      messages.push({
        role: 'user',
        content: 'Before finishing, please call list_dir to confirm all deliverables exist, and call run_tests to verify your tests pass.'
      });
      continue;
    }

    // Deterministic Architecture Conformance Check + ONE Repair Round!
    if (!beforeConformance) {
      beforeConformance = runConformanceCheck(absOut, parsedDoc, parsedView, checklist);
      writeConformanceArtifacts(absOut, beforeConformance, null);
      emit('log', {
        level: beforeConformance.missing.length === 0 ? 'ok' : 'warn',
        message:
          `Conformance check (BEFORE repair): ${beforeConformance.percentage.toFixed(1)}% ` +
          `(${beforeConformance.passedChecks}/${beforeConformance.totalChecks}). Missing: ${beforeConformance.missing.length} items.`
      });

      if (!repairAttempted && (beforeConformance.missing.length > 0 || !lastTestsPassed) && maxSteps - step >= 2 && !stats.exceeded) {
        repairAttempted = true;
        const missingLines = beforeConformance.missing
          .slice(0, 25)
          .map((m, i) => `${i + 1}. [${m.category}] ${m.item} — ${m.note}`)
          .join('\n');

        emit('log', { level: 'info', message: `Starting 1 automatic conformance repair round (${beforeConformance.missing.length} items to improve)...` });
        messages.push({
          role: 'user',
          content:
            `Deterministic architecture conformance check scored **${beforeConformance.percentage.toFixed(1)}%** (${beforeConformance.passedChecks}/${beforeConformance.totalChecks}).\n` +
            'This is your ONE repair round. Fix the missing/incomplete items below cleanly (keep files focused, do not break existing passing tests), then run run_tests and finish:\n\n' +
            (missingLines || '- Tests failed; please inspect and fix failing tests.') +
            '\n\nNote: after you finish, the deterministic conformance checker will re-run and rewrite conformance_report.md and traceability_matrix.csv with Before vs. After scores.'
        });
        continue;
      }
    } else if (repairAttempted) {
      afterConformance = runConformanceCheck(absOut, parsedDoc, parsedView, checklist);
      writeConformanceArtifacts(absOut, beforeConformance, afterConformance);
      const delta = (afterConformance.percentage - beforeConformance.percentage).toFixed(1);
      emit('log', {
        level: 'ok',
        message:
          `Conformance check (AFTER repair): ${afterConformance.percentage.toFixed(1)}% ` +
          `(${afterConformance.passedChecks}/${afterConformance.totalChecks}, ${Number(delta) >= 0 ? '+' : ''}${delta}%).`
      });
    }

    finalStatus = 'completed';
    finalMessage = msg.content || '';
    const finalConf = afterConformance || beforeConformance;
    emit('log', {
      level: 'ok',
      message:
        `Finished in ${step} steps. Tests: ${testsRan ? (lastTestsPassed ? 'PASS' : 'FAIL') : 'NO'}. ` +
        `Conformance: ${finalConf ? finalConf.percentage.toFixed(1) + '%' : 'N/A'}. Peak cost: $${stats.spentPeakUsd.toFixed(4)}.`
    });
    finalizeArtifacts();
    return buildResult();
  }

  finalStatus = 'max_steps_reached';
  finalSteps = maxSteps;
  emit('log', { level: 'warn', message: `Stopped after reaching max steps (${maxSteps}).` });
  finalizeArtifacts();
  return buildResult();
}

module.exports = { runAgentLoop };
