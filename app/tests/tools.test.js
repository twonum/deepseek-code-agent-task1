'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createToolExecutor, resolveSafePath, buildCleanTestEnv } = require('../src/agent/tools');

test('resolveSafePath blocks path traversal and outside absolute paths', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-jail-'));
  try {
    assert.ok(resolveSafePath(tmp, 'src/domain.js').startsWith(path.resolve(tmp)));
    assert.throws(() => resolveSafePath(tmp, '../outside.txt'));
    assert.throws(() => resolveSafePath(tmp, 'a/../../outside.txt'));
    const outsideAbs = path.resolve(tmp, '..', 'evil.txt');
    assert.throws(() => resolveSafePath(tmp, outsideAbs));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('write_file, read_file, list_dir work and run_tests passes with clean env (no API key)', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-tools-'));
  const prevKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'sk-should-never-leak-to-tests';

  try {
    const cleanEnv = buildCleanTestEnv();
    assert.equal(cleanEnv.ELECTRON_RUN_AS_NODE, '1');
    assert.equal(cleanEnv.DEEPSEEK_API_KEY, undefined);

    const exec = createToolExecutor(tmp, { nodeBinary: process.execPath });
    const wr = await exec('write_file', {
      path: 'tests/check.test.js',
      content: `
        const test = require('node:test');
        const assert = require('node:assert/strict');
        test('api key is not leaked', () => {
          assert.equal(process.env.DEEPSEEK_API_KEY, undefined);
          assert.equal(2 + 2, 4);
        });
      `
    });
    assert.equal(wr.ok, true);

    const rd = await exec('read_file', { path: 'tests/check.test.js' });
    assert.equal(rd.ok, true);
    assert.ok(rd.content.includes('api key is not leaked'));

    const ls = await exec('list_dir', { path: '.' });
    assert.equal(ls.ok, true);
    assert.ok(ls.entries.some((e) => e.path === 'tests/check.test.js'));

    const tr = await exec('run_tests', {});
    assert.equal(tr.ok, true, tr.output);
    assert.equal(tr.timedOut, false);
  } finally {
    if (prevKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevKey;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('run_tests reports failures and kills hanging tests on timeout', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-timeout-'));
  try {
    const exec = createToolExecutor(tmp, { nodeBinary: process.execPath });

    await exec('write_file', {
      path: 'tests/fail.test.js',
      content: `const test = require('node:test'); const assert = require('node:assert/strict'); test('fails', () => assert.equal(1, 2));`
    });
    const failRes = await exec('run_tests', { timeout_ms: 10000 });
    assert.equal(failRes.ok, false);
    assert.equal(failRes.timedOut, false);

    await exec('write_file', {
      path: 'tests/fail.test.js',
      content: `setInterval(() => {}, 1000);`
    });
    const timeoutRes = await exec('run_tests', { timeout_ms: 800 });
    assert.equal(timeoutRes.ok, false);
    assert.equal(timeoutRes.timedOut, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('works cleanly in folder paths with spaces and Chinese characters', async () => {
  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'unicode-test-'));
  const unicodeDir = path.join(baseTmp, '测试 项目 Space 1');
  fs.mkdirSync(unicodeDir, { recursive: true });
  try {
    const exec = createToolExecutor(unicodeDir, { nodeBinary: process.execPath });
    const wr = await exec('write_file', {
      path: 'tests/unicode.test.js',
      content: `const test = require('node:test'); const assert = require('node:assert/strict'); test('unicode path', () => assert.equal(3 * 4, 12));`
    });
    assert.equal(wr.ok, true);
    const rd = await exec('read_file', { path: 'tests/unicode.test.js' });
    assert.equal(rd.ok, true);
    const ls = await exec('list_dir', { path: '.' });
    assert.equal(ls.ok, true);
    const tr = await exec('run_tests', {});
    assert.equal(tr.ok, true, tr.output);
  } finally {
    fs.rmSync(baseTmp, { recursive: true, force: true });
  }
});
