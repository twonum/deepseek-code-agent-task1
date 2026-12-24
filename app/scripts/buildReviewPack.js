'use strict';

// Builds ONE single plain-text file (E:\LiangTask1\REVIEW_PACK.md) for easy review.
// Zero node_modules, zero secrets, never touches input/.
// Usage: node scripts/buildReviewPack.js [--output-dir E:\LiangTask1\test_output\real_run_2]

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const APP_DIR = path.join(ROOT, 'app');
const INPUT_DIR = path.join(ROOT, 'input');

function parseArgOutputDir() {
  const idx = process.argv.indexOf('--output-dir');
  if (idx !== -1 && process.argv[idx + 1]) {
    return path.resolve(process.argv[idx + 1]);
  }
  const testOut = path.join(ROOT, 'test_output');
  if (fs.existsSync(testOut)) {
    const candidates = fs.readdirSync(testOut, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^real_run/i.test(d.name))
      .map((d) => ({
        name: d.name,
        full: path.join(testOut, d.name),
        mtime: fs.statSync(path.join(testOut, d.name)).mtimeMs
      }))
      .sort((a, b) => b.mtime - a.mtime);
    if (candidates.length > 0) return candidates[0].full;
  }
  return path.join(ROOT, 'sample_output');
}

function extractDocxText(docxPath) {
  const psScript = `
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead('${docxPath.replace(/'/g, "''")}')
$entry = $zip.GetEntry('word/document.xml')
$reader = New-Object System.IO.StreamReader($entry.Open())
$xml = $reader.ReadToEnd()
$reader.Close()
$zip.Dispose()
$xml = $xml -replace '</w:p>', "\`n"
$xml = $xml -replace '<[^>]+>', ''
$xml = [System.Net.WebUtility]::HtmlDecode($xml)
Write-Output $xml
`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error('Failed to extract Task1-EN.docx text: ' + (r.stderr || r.stdout));
  }
  return r.stdout.trim();
}

function listFilesRecursive(dir, skipDirs = new Set(['node_modules', 'dist', '.app-userdata', '.git'])) {
  const out = [];
  function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (skipDirs.has(e.name)) continue;
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) out.push(full);
    }
  }
  if (fs.existsSync(dir)) walk(dir);
  return out.sort();
}

function fenceLang(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return 'javascript';
  if (ext === '.json') return 'json';
  if (ext === '.html') return 'html';
  if (ext === '.css') return 'css';
  if (ext === '.yaml' || ext === '.yml') return 'yaml';
  if (ext === '.sql') return 'sql';
  if (ext === '.proto') return 'protobuf';
  if (ext === '.csv') return 'csv';
  if (ext === '.md') return 'markdown';
  return 'text';
}

function addFileSection(sections, heading, filePath, maxChars = 40000) {
  if (!fs.existsSync(filePath)) return;
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.length > maxChars) {
    content = content.slice(0, maxChars) + `\n... [truncated ${content.length - maxChars} chars] ...`;
  }
  const lang = fenceLang(filePath);
  const fence = lang === 'markdown' ? '````' : '```';
  sections.push(`### ${heading}\n\n${fence}${lang}\n${content.trimEnd()}\n${fence}\n`);
}

function main() {
  const genDir = parseArgOutputDir();
  const sections = [];

  sections.push('# REVIEW_PACK — Simplified Code Agent (Task 1)\n');
  sections.push(`Generated at: \`${new Date().toISOString()}\``);
  sections.push(`Generated project included: \`${path.relative(ROOT, genDir).replace(/\\/g, '/') || '.'}\`\n`);
  sections.push('> **Safety check:** This file contains NO `node_modules`, NO `.exe`, and NO API keys.\n');

  // 1. Task1-EN.docx
  sections.push('## 1. Task Description (`input/Task1-EN.docx`)\n');
  sections.push(extractDocxText(path.join(INPUT_DIR, 'Task1-EN.docx')) + '\n');

  // 2. Both Architecture Input Files
  sections.push('## 2. Input Architecture Files\n');
  addFileSection(sections, 'input/Architecture_Documentation.md', path.join(INPUT_DIR, 'Architecture_Documentation.md'));
  addFileSection(sections, 'input/Architecture_View.md', path.join(INPUT_DIR, 'Architecture_View.md'));

  // 3. Agent Source Files
  sections.push('## 3. Agent App Source Files (`app/`)\n');
  addFileSection(sections, 'app/package.json', path.join(APP_DIR, 'package.json'));
  for (const f of listFilesRecursive(path.join(APP_DIR, 'src'))) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    addFileSection(sections, rel, f);
  }

  // 4. Main Files of Generated Project
  sections.push(`## 4. Main Generated Project Files (\`${path.relative(ROOT, genDir).replace(/\\/g, '/')}\`)\n`);
  const preferredRel = [
    'run_report.md',
    'conformance_report.md',
    'traceability_matrix.csv',
    'README.md',
    'package.json',
    'main.js',
    'preload.js',
    'src/domain.js',
    'src/store.js',
    'data/store.json',
    'renderer/index.html',
    'renderer/styles.css',
    'renderer/app.js',
    'tests/app.test.js',
    'architecture.md',
    'openapi.yaml',
    'internal.proto',
    'k8s/spacefractions-deployment.yaml',
    'sql/game_ddl.sql',
    'sql/question_ddl.sql',
    'Dockerfile'
  ];
  for (const rel of preferredRel) {
    const full = path.join(genDir, rel);
    if (fs.existsSync(full)) {
      addFileSection(sections, `${path.relative(ROOT, genDir).replace(/\\/g, '/')}/${rel}`, full);
    }
  }

  // 5. Run Log / Report
  const runReportPath = path.join(genDir, 'run_report.md');
  if (!fs.existsSync(runReportPath)) {
    sections.push('## 5. Run Log Note\n\nNo `run_report.md` exists inside this older v1 output folder yet (run_report.md was added in Stage 1 v2). Run Real Run #2 to generate a full `run_report.md` and `conformance_report.md`, then re-run `node app/scripts/buildReviewPack.js --output-dir E:\\LiangTask1\\test_output\\real_run_2`.\n');
  }

  // 6. Root README
  sections.push('## 6. Repository README (`README.md`)\n');
  addFileSection(sections, 'README.md', path.join(ROOT, 'README.md'));

  const output = sections.join('\n');

  // Hard secret check before writing
  if (/sk-[A-Za-z0-9]{16,}/.test(output)) {
    console.error('ABORTED: Potential API key detected in REVIEW_PACK content!');
    process.exit(1);
  }

  const outPath = path.join(ROOT, 'REVIEW_PACK.md');
  fs.writeFileSync(outPath, output, 'utf8');
  console.log(`WROTE ${outPath} (${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB, 0 secrets)`);
}

main();
