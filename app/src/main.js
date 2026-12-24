'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { runGeneratedAppInCurrentProcess, detectRunnableApp, buildCleanLaunchEnv } = require('./gameLauncher');
const { runAgentLoop } = require('./agent/agentLoop');

// Support launching the generated desktop app using this Electron app's own bundled runtime
const runAppIdx = process.argv.indexOf('--run-app');
if (runAppIdx !== -1 && process.argv[runAppIdx + 1]) {
  runGeneratedAppInCurrentProcess(process.argv[runAppIdx + 1], app, BrowserWindow);
} else {
  initCodeAgentApp();
}

function initCodeAgentApp() {
  let mainWindow = null;
  let activeAbort = null;
  let activeGameProc = null;

  function sendEvent(payload) {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('agent:event', payload);
    }
  }

  function createWindow() {
    mainWindow = new BrowserWindow({
      width: 1120,
      height: 820,
      minWidth: 880,
      minHeight: 680,
      title: 'Simplified Code Agent (DeepSeek V4 Pro)',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
    mainWindow.setMenuBarVisibility(false);

    mainWindow.on('closed', () => {
      if (activeAbort) {
        activeAbort.abort();
        activeAbort = null;
      }
      mainWindow = null;
    });
  }

  function getDefaultPaths() {
    const candidates = [
      path.resolve(__dirname, '..', '..'),
      process.cwd()
    ];
    for (const root of candidates) {
      const docPath = path.join(root, 'input', 'Architecture_Documentation.md');
      const viewPath = path.join(root, 'input', 'Architecture_View.md');
      if (fs.existsSync(docPath) && fs.existsSync(viewPath)) {
        return { archDocPath: docPath, archViewPath: viewPath };
      }
    }
    return { archDocPath: '', archViewPath: '' };
  }

  app.whenReady().then(() => {
    ipcMain.handle('defaults:get', () => getDefaultPaths());

    ipcMain.handle('dialog:selectFile', async (_evt, title) => {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: title || 'Select Markdown File',
        properties: ['openFile'],
        filters: [{ name: 'Markdown Files', extensions: ['md', 'txt'] }, { name: 'All Files', extensions: ['*'] }]
      });
      return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
    });

    ipcMain.handle('dialog:selectDir', async (_evt, title) => {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: title || 'Select Output Directory',
        properties: ['openDirectory', 'createDirectory']
      });
      return res.canceled || res.filePaths.length === 0 ? null : res.filePaths[0];
    });

    ipcMain.handle('output:check', (_evt, outputDir) => {
      return detectRunnableApp(outputDir);
    });

    ipcMain.handle('agent:start', async (_evt, cfg) => {
      if (activeAbort) {
        return { ok: false, error: 'An agent run is already in progress.' };
      }

      activeAbort = new AbortController();
      sendEvent({ type: 'status', status: 'running' });

      try {
        // Note: cfg.apiKey stays strictly in local memory for this call; never saved or logged.
        const result = await runAgentLoop({
          apiKey: cfg.apiKey,
          archDocPath: cfg.archDocPath,
          archViewPath: cfg.archViewPath,
          outputDir: cfg.outputDir,
          baseUrl: cfg.baseUrl || 'https://api.deepseek.com',
          model: cfg.model || 'deepseek-v4-pro',
          thinkingEffort: cfg.thinkingEffort || 'low',
          budgetLimitUsd: Number(cfg.budgetLimitUsd) || 0.80,
          maxSteps: Number(cfg.maxSteps) || 38,
          maxTokens: Number(cfg.maxTokens) || 8192,
          nodeBinary: process.execPath,
          signal: activeAbort.signal,
          onEvent: sendEvent
        });

        sendEvent({ type: 'done', result });
        return { ok: true, result };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        sendEvent({ type: 'log', level: 'error', message: `ERROR: ${msg}` });
        sendEvent({ type: 'status', status: 'error' });
        return { ok: false, error: msg };
      } finally {
        activeAbort = null;
      }
    });

    ipcMain.handle('agent:stop', () => {
      if (activeAbort) {
        activeAbort.abort();
        return { ok: true };
      }
      return { ok: false };
    });

    ipcMain.handle('game:launch', (_evt, outputDir) => {
      const info = detectRunnableApp(outputDir);
      if (!info.runnable) {
        return { ok: false, error: info.reason };
      }

      const absOut = path.resolve(outputDir);
      const args = app.isPackaged
        ? ['--run-app', absOut]
        : [path.resolve(__dirname, '..'), '--run-app', absOut];

      sendEvent({
        type: 'log',
        level: 'info',
        message: `Launching generated app from ${absOut} (${info.reason}) using bundled Electron runtime...`
      });

      try {
        const child = spawn(process.execPath, args, {
          cwd: absOut,
          env: buildCleanLaunchEnv(),
          windowsHide: false,
          stdio: ['ignore', 'pipe', 'pipe']
        });
        activeGameProc = child;

        child.stdout.on('data', (chunk) => {
          const text = chunk.toString('utf8').trim();
          if (text) sendEvent({ type: 'log', level: 'info', message: `[Game] ${text.slice(0, 400)}` });
        });
        child.stderr.on('data', (chunk) => {
          const text = chunk.toString('utf8').trim();
          if (text) sendEvent({ type: 'log', level: 'warn', message: `[Game stderr] ${text.slice(0, 400)}` });
        });
        child.on('error', (err) => {
          sendEvent({ type: 'log', level: 'error', message: `[Game error] ${err.message}` });
        });
        child.on('close', (code) => {
          sendEvent({ type: 'log', level: 'info', message: `[Game] Window closed (exit code ${code}).` });
          if (activeGameProc === child) activeGameProc = null;
        });

        return { ok: true, mode: info.mode, entryPath: info.entryPath };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    });

    createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
