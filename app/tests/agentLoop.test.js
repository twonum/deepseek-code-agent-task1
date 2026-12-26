'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { runAgentLoop } = require('../src/agent/agentLoop');
const { createChatCompletion } = require('../src/agent/deepseekClient');
const { startMockDeepSeekServer, makeToolCall } = require('./mockDeepSeekServer');

const INPUT_DIR = path.resolve(__dirname, '..', '..', 'input');
const ARCH_DOC = path.join(INPUT_DIR, 'Architecture_Documentation.md');
const ARCH_VIEW = path.join(INPUT_DIR, 'Architecture_View.md');

test('agent loop runs Plan -> Bug -> Test Fail -> Repair -> Pass and echoes reasoning_content', async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-loop-'));
  const mock = await startMockDeepSeekServer([
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Step 1 reasoning token',
        content: 'Plan: create math.js and test.',
        tool_calls: [
          makeToolCall('t1', 'write_file', { path: 'src/math.js', content: 'module.exports = { add: (a, b) => a - b };' }),
          makeToolCall('t2', 'write_file', { path: 'tests/math.test.js', content: 'const test=require("node:test"); const assert=require("node:assert/strict"); const {add}=require("../src/math"); test("add",()=>assert.equal(add(2,3),5));' })
        ]
      }
    },
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Step 2 run tests',
        content: '',
        tool_calls: [makeToolCall('t3', 'run_tests', {})]
      }
    },
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Step 3 fix subtraction bug',
        content: 'Fixing add bug.',
        tool_calls: [makeToolCall('t4', 'write_file', { path: 'src/math.js', content: 'module.exports = { add: (a, b) => a + b };' })]
      }
    },
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Step 4 re-run tests',
        content: '',
        tool_calls: [makeToolCall('t5', 'run_tests', {})]
      }
    },
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Step 5 done',
        content: 'All tests passed!'
      }
    },
    {
      message: {
        role: 'assistant',
        content: 'Acknowledged repair round (minimal unit test fixture).'
      }
    }
  ]);

  try {
    const res = await runAgentLoop({
      apiKey: 'sk-mock-only',
      archDocPath: ARCH_DOC,
      archViewPath: ARCH_VIEW,
      outputDir: tmpOut,
      baseUrl: mock.baseUrl,
      nodeBinary: process.execPath,
      retryBaseMs: 10
    });

    assert.equal(res.status, 'completed');
    assert.equal(res.testsRan, true);
    assert.equal(res.lastTestsPassed, true);

    // Verify reasoning_content was preserved in history on subsequent requests
    const req2Msgs = mock.requests[1].body.messages;
    const prevAssistant = req2Msgs.find((m) => m.role === 'assistant');
    assert.equal(prevAssistant.reasoning_content, 'Step 1 reasoning token');
  } finally {
    await mock.close();
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('finish_reason=length discards incomplete tool call without writing broken file and recovers', async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-trunc-'));
  const mock = await startMockDeepSeekServer([
    {
      finish_reason: 'length',
      message: {
        role: 'assistant',
        reasoning_content: 'Hit token limit',
        content: '',
        tool_calls: [
          {
            id: 'cut1',
            type: 'function',
            function: { name: 'write_file', arguments: '{"path":"broken.js","content":"module.exports = ' }
          }
        ]
      }
    },
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Recovered by writing smaller file',
        content: '',
        tool_calls: [
          makeToolCall('ok1', 'write_file', { path: 'src/ok.js', content: 'module.exports = { ok: true };' }),
          makeToolCall('ok2', 'write_file', { path: 'tests/ok.test.js', content: 'const test=require("node:test"); const assert=require("node:assert/strict"); test("ok",()=>assert.equal(require("../src/ok").ok,true));' })
        ]
      }
    },
    {
      message: {
        role: 'assistant',
        content: '',
        tool_calls: [makeToolCall('ok3', 'run_tests', {})]
      }
    },
    {
      message: { role: 'assistant', content: 'Recovered cleanly.' }
    },
    {
      message: { role: 'assistant', content: 'Acknowledged repair round (minimal unit test fixture).' }
    }
  ]);

  try {
    const res = await runAgentLoop({
      apiKey: 'sk-mock-only',
      archDocPath: ARCH_DOC,
      archViewPath: ARCH_VIEW,
      outputDir: tmpOut,
      baseUrl: mock.baseUrl,
      nodeBinary: process.execPath,
      retryBaseMs: 10
    });

    assert.equal(res.status, 'completed');
    assert.equal(res.lastTestsPassed, true);
    assert.equal(fs.existsSync(path.join(tmpOut, 'broken.js')), false, 'broken.js must NOT be written!');
    assert.equal(fs.existsSync(path.join(tmpOut, 'src', 'ok.js')), true);

    // Ensure no orphan tool_calls were pushed into history on truncation turn
    const req2Msgs = mock.requests[1].body.messages;
    assert.ok(!req2Msgs.some((m) => m.tool_calls && m.tool_calls.some((tc) => tc.id === 'cut1')));
  } finally {
    await mock.close();
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('pre-call budget guard stops BEFORE calling the API when budget is too low', async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-budget-'));
  const mock = await startMockDeepSeekServer([]);

  try {
    const res = await runAgentLoop({
      apiKey: 'sk-mock-only',
      archDocPath: ARCH_DOC,
      archViewPath: ARCH_VIEW,
      outputDir: tmpOut,
      baseUrl: mock.baseUrl,
      budgetLimitUsd: 0.005,
      nodeBinary: process.execPath,
      retryBaseMs: 10
    });

    assert.equal(res.status, 'budget_stopped');
    assert.equal(mock.requests.length, 0, 'API must NOT be called when pre-check fails!');
  } finally {
    await mock.close();
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('retries transient HTTP 429 error and succeeds', async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-retry-'));
  const mock = await startMockDeepSeekServer([
    { status: 429, body: { error: { message: 'Rate limited' } } },
    {
      message: {
        role: 'assistant',
        content: '',
        tool_calls: [makeToolCall('r1', 'write_file', { path: 'tests/r.test.js', content: 'const test=require("node:test"); test("ok",()=>{});' })]
      }
    },
    {
      message: {
        role: 'assistant',
        content: '',
        tool_calls: [makeToolCall('r2', 'run_tests', {})]
      }
    },
    { message: { role: 'assistant', content: 'Done after retry.' } },
    { message: { role: 'assistant', content: 'Acknowledged repair round (minimal unit test fixture).' } }
  ]);

  try {
    const res = await runAgentLoop({
      apiKey: 'sk-mock-only',
      archDocPath: ARCH_DOC,
      archViewPath: ARCH_VIEW,
      outputDir: tmpOut,
      baseUrl: mock.baseUrl,
      nodeBinary: process.execPath,
      retryBaseMs: 10
    });

    assert.equal(res.status, 'completed');
    assert.equal(mock.requests.length, 5);
    assert.equal(res.lastTestsPassed, true);
  } finally {
    await mock.close();
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('runs ONE conformance repair round and records Before -> After improvement plus run_report.md', async () => {
  const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-repair-'));
  const mock = await startMockDeepSeekServer([
    // Initial incomplete build: missing sql/question_ddl.sql & tiny proto/k8s/openapi
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Write initial minimal app',
        content: 'Building app.',
        tool_calls: [
          makeToolCall('p1', 'write_file', { path: 'src/domain.js', content: 'class Game { play() {} viewScore() {} pause() {} resume() {} gameOver() {} } class Question { getPrompt() {} getOptions() {} } class User { playGame() {} viewScore() {} } class Admin { updateQuestions() {} } module.exports = { Game, Question, User, Admin };' }),
          makeToolCall('p2', 'write_file', { path: 'tests/app.test.js', content: 'const test=require("node:test"); test("basic",()=>{ /* Game Question User Admin play viewScore pause resume gameOver getPrompt getOptions playGame updateQuestions Playing Paused GameOver PlayGame ViewScore ViewHelp UpdateQuestions */ });' }),
          makeToolCall('p3', 'write_file', { path: 'README.md', content: 'Desktop adaptation. Run tests. Security note: generated code.' })
        ]
      }
    },
    {
      message: { role: 'assistant', content: '', tool_calls: [makeToolCall('p4', 'run_tests', {})] }
    },
    {
      message: { role: 'assistant', content: 'Initial build complete.' }
    },
    // Repair round triggered automatically by conformanceChecker!
    {
      message: {
        role: 'assistant',
        reasoning_content: 'Repair missing deliverables',
        content: 'Adding missing SQL and proto files.',
        tool_calls: [
          makeToolCall('r1', 'write_file', { path: 'sql/game_ddl.sql', content: 'CREATE TABLE games (id SERIAL PRIMARY KEY, state TEXT NOT NULL, score INT NOT NULL);' }),
          makeToolCall('r2', 'write_file', { path: 'sql/question_ddl.sql', content: 'CREATE TABLE questions (id SERIAL PRIMARY KEY, prompt TEXT NOT NULL, answer TEXT NOT NULL);' }),
          makeToolCall('r3', 'write_file', { path: 'internal.proto', content: 'syntax = "proto3";\npackage sf;\nservice GameService { rpc Play(A) returns (B); rpc Score(A) returns (B); rpc Update(A) returns (B); }\nmessage A { string id = 1; }\nmessage B { string ok = 1; }\nmessage C { string p = 1; }\nmessage D { int32 s = 1; }\n' }),
          makeToolCall('r4', 'run_tests', {})
        ]
      }
    },
    {
      message: { role: 'assistant', content: 'Repair round finished.' }
    }
  ]);

  try {
    const res = await runAgentLoop({
      apiKey: 'sk-mock-only',
      archDocPath: ARCH_DOC,
      archViewPath: ARCH_VIEW,
      outputDir: tmpOut,
      baseUrl: mock.baseUrl,
      nodeBinary: process.execPath,
      retryBaseMs: 10
    });

    assert.equal(res.status, 'completed');
    assert.equal(res.repairAttempted, true);
    assert.ok(res.beforeConformance && res.afterConformance);
    assert.ok(
      res.afterConformance.percentage > res.beforeConformance.percentage,
      `Expected improvement: before=${res.beforeConformance.percentage} after=${res.afterConformance.percentage}`
    );

    const confMd = fs.readFileSync(path.join(tmpOut, 'conformance_report.md'), 'utf8');
    const runMd = fs.readFileSync(path.join(tmpOut, 'run_report.md'), 'utf8');
    const csv = fs.readFileSync(path.join(tmpOut, 'traceability_matrix.csv'), 'utf8');
    assert.ok(confMd.includes('Before Repair') && confMd.includes('After Repair'));
    assert.ok(runMd.includes('Conformance — Before Repair') && runMd.includes('Conformance — After Repair'));
    assert.ok(csv.includes('FR-1') && csv.includes('PlayGame'));

    // Assert the repair prompt actually reached the mock server
    const repairPrompt = mock.requests[3].body.messages.find((m) => m.role === 'user' && m.content.includes('ONE repair round'));
    assert.ok(repairPrompt, 'Expected automated repair round message');
  } finally {
    await mock.close();
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }
});

test('shows clear plain-English errors for wrong key (401), no balance (402), and no internet', async () => {
  const mock401 = await startMockDeepSeekServer([{ status: 401, body: { error: { message: 'Unauthorized' } } }]);
  const mock402 = await startMockDeepSeekServer([{ status: 402, body: { error: { message: 'Insufficient Balance' } } }]);
  try {
    await assert.rejects(
      () => createChatCompletion({ baseUrl: mock401.baseUrl, apiKey: 'sk-bad', messages: [{ role: 'user', content: 'hi' }], retryBaseMs: 5 }),
      /Wrong DeepSeek API key/i
    );
    await assert.rejects(
      () => createChatCompletion({ baseUrl: mock402.baseUrl, apiKey: 'sk-empty', messages: [{ role: 'user', content: 'hi' }], retryBaseMs: 5 }),
      /No balance left/i
    );
    // Unreachable local port simulates offline / no internet
    await assert.rejects(
      () => createChatCompletion({ baseUrl: 'http://127.0.0.1:1', apiKey: 'sk-offline', messages: [{ role: 'user', content: 'hi' }], retryBaseMs: 5 }),
      /No internet connection/i
    );
  } finally {
    await mock401.close();
    await mock402.close();
  }
});
