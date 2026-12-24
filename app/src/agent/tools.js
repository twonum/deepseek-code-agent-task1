'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const MAX_READ_CHARS = 16000;
const MAX_TEST_OUTPUT_CHARS = 8000;
const DEFAULT_TEST_TIMEOUT_MS = 30000;
const MAX_TEST_TIMEOUT_MS = 60000;

const TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'list_dir',
      description: 'List files and directories inside the output directory.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Relative path inside output directory (use "." for root).'
          }
        },
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a UTF-8 text file inside the output directory.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Relative file path inside output directory.'
          }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create or overwrite a UTF-8 file inside the output directory. Parent folders are created automatically.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Relative file path inside output directory.'
          },
          content: {
            type: 'string',
            description: 'Complete file content to write.'
          }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'run_tests',
      description: 'Run all *.test.js / *.test.mjs tests inside the output directory using Node built-in test runner (node --test). Never uses npm.',
      parameters: {
        type: 'object',
        properties: {
          timeout_ms: {
            type: 'integer',
            description: 'Optional timeout in milliseconds (default 30000, max 60000).'
          }
        },
        required: []
      }
    }
  }
];

function resolveSafePath(outputDir, relPath) {
  if (typeof relPath !== 'string') {
    throw new Error('Path must be a string.');
  }
  if (relPath.includes('\0')) {
    throw new Error('Path contains null byte.');
  }
  const root = path.resolve(outputDir);
  const candidate = relPath.trim() === '' ? '.' : relPath.trim();
  const resolved = path.resolve(root, candidate);

  const normRoot = process.platform === 'win32' ? root.toLowerCase() : root;
  const normResolved = process.platform === 'win32' ? resolved.toLowerCase() : resolved;

  if (normResolved !== normRoot && !normResolved.startsWith(normRoot + path.sep)) {
    throw new Error(`Access denied: "${relPath}" is outside the output directory.`);
  }
  return resolved;
}

function buildCleanTestEnv() {
  // Strict allowlist: never leak DEEPSEEK_API_KEY or arbitrary secrets to model-generated tests.
  const allowKeys = process.platform === 'win32'
    ? ['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'PATHEXT', 'ComSpec']
    : ['HOME', 'TMPDIR'];

  const env = {
    ELECTRON_RUN_AS_NODE: '1',
    NODE_ENV: 'test',
    PATH: ''
  };

  for (const k of allowKeys) {
    if (process.env[k] !== undefined) {
      env[k] = process.env[k];
    }
  }
  return env;
}

function discoverTestFiles(outputDir) {
  const root = path.resolve(outputDir);
  const found = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const name = entry.name;
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const full = path.join(dir, name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.test\.(?:c?js|mjs)$/i.test(name)) {
        found.push(path.relative(root, full).replace(/\\/g, '/'));
      }
    }
  }

  walk(root);
  return found.sort();
}

function listDirRecursive(baseDir, currentDir, results) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.app-userdata') continue;
    const full = path.join(currentDir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      results.push({ path: rel + '/', type: 'dir' });
      listDirRecursive(baseDir, full, results);
    } else {
      const stat = fs.statSync(full);
      results.push({ path: rel, type: 'file', bytes: stat.size });
    }
  }
}

function truncateText(text, maxChars) {
  if (!text || text.length <= maxChars) return text || '';
  const half = Math.floor(maxChars / 2) - 40;
  return text.slice(0, half) + `\n... [truncated ${text.length - maxChars} chars] ...\n` + text.slice(-half);
}

function killProcessTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore'
      });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try { child.kill('SIGKILL'); } catch {}
  }
}

function runNodeTests(outputDir, nodeBinary, timeoutMs) {
  const testFiles = discoverTestFiles(outputDir);
  if (testFiles.length === 0) {
    return Promise.resolve({
      ok: false,
      exitCode: -1,
      timedOut: false,
      testFiles: [],
      output: 'No *.test.js or *.test.mjs files found in output directory.'
    });
  }

  const clampedTimeout = Math.min(
    MAX_TEST_TIMEOUT_MS,
    Math.max(500, Math.floor(Number(timeoutMs) || DEFAULT_TEST_TIMEOUT_MS))
  );
  const exe = nodeBinary || process.execPath;

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;

    const child = spawn(exe, ['--test', ...testFiles], {
      cwd: path.resolve(outputDir),
      env: buildCleanTestEnv(),
      shell: false,
      windowsHide: true
    });

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, clampedTimeout);

    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_TEST_OUTPUT_CHARS * 2) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_TEST_OUTPUT_CHARS * 2) stderr += chunk.toString('utf8');
    });

    const finish = (code, errMsg) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const combined = [
        errMsg ? `Spawn error: ${errMsg}` : '',
        timedOut ? `Tests timed out after ${clampedTimeout} ms and were terminated.` : '',
        stdout.trim(),
        stderr.trim() ? `STDERR:\n${stderr.trim()}` : ''
      ].filter(Boolean).join('\n\n');

      resolve({
        ok: !timedOut && !errMsg && code === 0,
        exitCode: typeof code === 'number' ? code : -1,
        timedOut,
        testFiles,
        output: truncateText(combined, MAX_TEST_OUTPUT_CHARS)
      });
    };

    child.on('error', (err) => finish(-1, err.message));
    child.on('close', (code) => finish(code, null));
  });
}

function createToolExecutor(outputDir, options = {}) {
  const root = path.resolve(outputDir);
  const nodeBinary = options.nodeBinary || process.execPath;

  return async function executeTool(name, args = {}) {
    try {
      if (name === 'list_dir') {
        const target = resolveSafePath(root, args.path || '.');
        if (!fs.existsSync(target)) {
          return { ok: false, error: `Directory not found: ${args.path || '.'}` };
        }
        const entries = [];
        listDirRecursive(root, target, entries);
        return { ok: true, count: entries.length, entries: entries.slice(0, 200) };
      }

      if (name === 'read_file') {
        const target = resolveSafePath(root, args.path);
        if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
          return { ok: false, error: `File not found: ${args.path}` };
        }
        const content = fs.readFileSync(target, 'utf8');
        return {
          ok: true,
          path: args.path,
          truncated: content.length > MAX_READ_CHARS,
          content: truncateText(content, MAX_READ_CHARS)
        };
      }

      if (name === 'write_file') {
        if (typeof args.content !== 'string') {
          return { ok: false, error: 'write_file requires string "content".' };
        }
        const target = resolveSafePath(root, args.path);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        // Atomic write so crashes never leave half-written files
        const tmp = target + '.tmp-' + process.pid + '-' + Date.now();
        fs.writeFileSync(tmp, args.content, 'utf8');
        fs.renameSync(tmp, target);
        return {
          ok: true,
          path: args.path,
          bytes: Buffer.byteLength(args.content, 'utf8')
        };
      }

      if (name === 'run_tests') {
        return await runNodeTests(root, nodeBinary, args.timeout_ms);
      }

      return { ok: false, error: `Unknown tool: ${name}` };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  };
}

module.exports = {
  TOOL_SCHEMAS,
  resolveSafePath,
  buildCleanTestEnv,
  discoverTestFiles,
  createToolExecutor
};
