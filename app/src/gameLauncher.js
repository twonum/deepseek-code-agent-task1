'use strict';

const fs = require('fs');
const path = require('path');

function detectRunnableApp(outputDir) {
  if (!outputDir || !String(outputDir).trim()) {
    return { runnable: false, mode: 'none', entryPath: null, reason: 'No output directory selected.' };
  }
  const root = path.resolve(outputDir);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    return { runnable: false, mode: 'none', entryPath: null, reason: 'Output directory does not exist.' };
  }

  const pkgPath = path.join(root, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg && typeof pkg.main === 'string' && pkg.main.trim()) {
        const candidate = path.resolve(root, pkg.main.trim());
        const normRoot = process.platform === 'win32' ? root.toLowerCase() : root;
        const normCand = process.platform === 'win32' ? candidate.toLowerCase() : candidate;
        if (normCand.startsWith(normRoot + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { runnable: true, mode: 'electron-main', entryPath: candidate, reason: `Found package.json main (${pkg.main.trim()})` };
        }
      }
    } catch {
      // Fall through to default file checks
    }
  }

  const mainJs = path.join(root, 'main.js');
  if (fs.existsSync(mainJs) && fs.statSync(mainJs).isFile()) {
    return { runnable: true, mode: 'electron-main', entryPath: mainJs, reason: 'Found main.js' };
  }

  for (const rel of ['renderer/index.html', 'index.html']) {
    const htmlPath = path.join(root, rel);
    if (fs.existsSync(htmlPath) && fs.statSync(htmlPath).isFile()) {
      return { runnable: true, mode: 'html-only', entryPath: htmlPath, reason: `Found ${rel}` };
    }
  }

  return { runnable: false, mode: 'none', entryPath: null, reason: 'No main.js or index.html found yet.' };
}

function buildCleanLaunchEnv() {
  // Clean env for launching generated Electron GUI app: NO API key and NO ELECTRON_RUN_AS_NODE!
  const allowKeys = process.platform === 'win32'
    ? ['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'PATHEXT', 'ComSpec', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE']
    : ['HOME', 'TMPDIR', 'DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR', 'PATH'];

  const env = {};
  for (const k of allowKeys) {
    if (process.env[k] !== undefined) {
      env[k] = process.env[k];
    }
  }
  return env;
}

function runGeneratedAppInCurrentProcess(targetDir, electronApp, BrowserWindow) {
  const absTarget = path.resolve(targetDir);
  const info = detectRunnableApp(absTarget);

  if (!info.runnable) {
    console.error(`[run-app] Cannot launch generated app: ${info.reason}`);
    electronApp.exit(1);
    return;
  }

  try {
    const userDataDir = path.join(absTarget, '.app-userdata');
    fs.mkdirSync(userDataDir, { recursive: true });
    electronApp.setPath('userData', userDataDir);
  } catch (err) {
    console.error('[run-app] Failed to set isolated userData:', err.message);
  }

  process.chdir(absTarget);

  if (info.mode === 'electron-main') {
    try {
      require(info.entryPath);
    } catch (err) {
      console.error('[run-app] Error loading generated main.js:', err.stack || err.message);
      electronApp.exit(1);
    }
    return;
  }

  // Fallback for HTML-only output
  electronApp.whenReady().then(() => {
    const win = new BrowserWindow({
      width: 1000,
      height: 700,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false
      }
    });
    win.loadFile(info.entryPath);
  });

  electronApp.on('window-all-closed', () => {
    electronApp.quit();
  });
}

module.exports = {
  detectRunnableApp,
  buildCleanLaunchEnv,
  runGeneratedAppInCurrentProcess
};
