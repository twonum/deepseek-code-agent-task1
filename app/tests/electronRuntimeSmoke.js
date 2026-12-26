'use strict';

// Verifies Fixes 1 & 2 AND Unicode/Chinese+spaces paths on the ACTUAL Electron binary:
// 1. run_tests executes node --test via Electron's own process.execPath with ELECTRON_RUN_AS_NODE=1
// 2. --run-app launches a generated CommonJS Electron desktop app with zero node_modules!

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const { app } = require('electron');
const { createToolExecutor } = require('../src/agent/tools');
const { buildCleanLaunchEnv } = require('../src/gameLauncher');

async function runSmoke() {
  const baseTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'electron-smoke-'));
  const tmpDir = path.join(baseTmp, '测试 项目 Space 1');
  fs.mkdirSync(tmpDir, { recursive: true });
  const appRoot = path.resolve(__dirname, '..');
  const prevKey = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'sk-must-not-leak-in-electron';

  try {
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'smoke-game', main: 'main.js' }, null, 2));
    fs.mkdirSync(path.join(tmpDir, 'tests'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'tests', 'smoke.test.js'),
      `
      const test = require('node:test');
      const assert = require('node:assert/strict');
      test('runs inside ELECTRON_RUN_AS_NODE without API key (Unicode path)', () => {
        assert.equal(process.env.DEEPSEEK_API_KEY, undefined);
        assert.equal(1 + 2, 3);
      });
      `
    );
    fs.writeFileSync(
      path.join(tmpDir, 'index.html'),
      `<!DOCTYPE html><html><body><h1 id="t">Smoke OK</h1></body></html>`
    );
    fs.writeFileSync(
      path.join(tmpDir, 'main.js'),
      `
      const path = require('path');
      const { app, BrowserWindow } = require('electron');
      app.whenReady().then(() => {
        const hasSecret = Boolean(process.env.DEEPSEEK_API_KEY);
        const win = new BrowserWindow({
          width: 400, height: 300, show: false,
          webPreferences: { contextIsolation: true, nodeIntegration: false }
        });
        win.webContents.on('did-finish-load', () => {
          console.log('SMOKE_LOADED secretLeaked=' + hasSecret);
          app.exit(hasSecret ? 2 : 0);
        });
        win.loadFile(path.join(__dirname, 'index.html'));
      });
      `
    );

    // 1. Test ELECTRON_RUN_AS_NODE=1 via real Electron binary in Chinese + spaces folder
    const exec = createToolExecutor(tmpDir, { nodeBinary: process.execPath });
    const testRes = await exec('run_tests', {});
    assert.equal(testRes.ok, true, `run_tests failed: ${testRes.output}`);
    console.log('PASS [1/2]: ELECTRON_RUN_AS_NODE run_tests passed in Chinese+spaces folder (no API key leaked).');

    // 2. Test --run-app launch via real Electron binary in Chinese + spaces folder with ZERO node_modules
    const launchRes = await new Promise((resolve) => {
      const child = spawn(process.execPath, [appRoot, '--run-app', tmpDir], {
        cwd: tmpDir,
        env: buildCleanLaunchEnv(),
        windowsHide: true
      });
      let out = '';
      let err = '';
      const timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch {}
        resolve({ code: -1, out, err: err + '\nTIMEOUT' });
      }, 20000);
      child.stdout.on('data', (d) => { out += d.toString('utf8'); });
      child.stderr.on('data', (d) => { err += d.toString('utf8'); });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ code, out, err });
      });
    });

    assert.equal(launchRes.code, 0, `Launch failed (code=${launchRes.code})\nOUT: ${launchRes.out}\nERR: ${launchRes.err}`);
    assert.ok(launchRes.out.includes('SMOKE_LOADED secretLeaked=false'), `Unexpected stdout: ${launchRes.out}`);
    console.log('PASS [2/2]: --run-app launched generated Electron app in Chinese+spaces folder (ZERO node_modules, no API key).');

    app.exit(0);
  } catch (err) {
    console.error('ELECTRON SMOKE FAILED:', err);
    app.exit(1);
  } finally {
    if (prevKey === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = prevKey;
    fs.rmSync(baseTmp, { recursive: true, force: true });
  }
}

app.whenReady().then(runSmoke);
