'use strict';

const fs = require('fs');
const path = require('path');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function csvCell(value) {
  const s = String(value === undefined || value === null ? '' : value);
  if (/[",\r\n]/.test(s)) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function readAllFiles(outputDir) {
  const root = path.resolve(outputDir);
  const files = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const name = entry.name;
      if (name === 'node_modules' || name === '.app-userdata' || name === '.agent_parsed') continue;
      const full = path.join(dir, name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = path.relative(root, full).replace(/\\/g, '/');
        let content = '';
        try {
          content = fs.readFileSync(full, 'utf8');
        } catch {
          content = '';
        }
        files.push({ rel, full, content });
      }
    }
  }

  walk(root);
  return files;
}

function findMatchingFile(files, regex) {
  for (const f of files) {
    if (regex.test(f.content)) return f.rel;
  }
  return null;
}

function parseJsonSafe(content) {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function extractQuestionBank(dataFiles) {
  for (const f of dataFiles) {
    const parsed = parseJsonSafe(f.content);
    if (!parsed) continue;
    if (Array.isArray(parsed.questions)) return { file: f.rel, questions: parsed.questions };
    if (Array.isArray(parsed) && parsed.length > 0 && parsed[0] && parsed[0].prompt) {
      return { file: f.rel, questions: parsed };
    }
  }
  return null;
}

function checkCssOptionColor(cssText) {
  const blocks = cssText.match(/\.option\s*\{[^}]*\}/gi) || [];
  return blocks.some((block) => /(?:^|[;\s])color\s*:/i.test(block));
}

function checkDeliverableQuality(rel, content) {
  const lower = rel.toLowerCase();
  if (!content || content.trim().length === 0) {
    return { ok: false, note: 'File is empty' };
  }

  if (/openapi\.ya?ml$/.test(lower)) {
    const hasOpenApi = /openapi\s*:\s*['"]?3\./i.test(content);
    const hasPaths = /^paths\s*:/m.test(content);
    const hasSchemas = /components\s*:/i.test(content) && /schemas\s*:/i.test(content);
    const routeCount = (content.match(/^\s{2}\/[A-Za-z0-9_/{}-]+\s*:/gm) || []).length;
    const missing = [];
    if (!hasOpenApi) missing.push('openapi 3.x header');
    if (!hasPaths) missing.push('paths section');
    if (!hasSchemas) missing.push('components.schemas');
    if (routeCount < 4) missing.push(`>=4 routes (found ${routeCount})`);
    return missing.length === 0
      ? { ok: true, note: `Valid OpenAPI (${routeCount} routes + schemas)` }
      : { ok: false, note: `Incomplete OpenAPI: missing ${missing.join(', ')}` };
  }

  if (/\.proto$/.test(lower)) {
    const hasSyntax = /syntax\s*=\s*["']proto3["']/i.test(content);
    const rpcCount = (content.match(/\brpc\s+\w+/g) || []).length;
    const msgCount = (content.match(/\bmessage\s+\w+/g) || []).length;
    const missing = [];
    if (!hasSyntax) missing.push('proto3 syntax');
    if (rpcCount < 3) missing.push(`>=3 rpcs (found ${rpcCount})`);
    if (msgCount < 4) missing.push(`>=4 messages (found ${msgCount})`);
    return missing.length === 0
      ? { ok: true, note: `Complete proto3 (${rpcCount} RPCs, ${msgCount} messages)` }
      : { ok: false, note: `Incomplete proto: missing ${missing.join(', ')}` };
  }

  if (/\.sql$/.test(lower)) {
    const hasTable = /CREATE\s+TABLE/i.test(content);
    const hasPk = /PRIMARY\s+KEY/i.test(content);
    const hasNotNullOrCheck = /NOT\s+NULL|CHECK\s*\(|FOREIGN\s+KEY|REFERENCES/i.test(content);
    const tableBlocks = content.match(/CREATE\s+TABLE[\s\S]*?\);/gi) || [];
    const maxCols = tableBlocks.reduce((acc, b) => {
      const inner = b.slice(b.indexOf('(') + 1, b.lastIndexOf(')'));
      const colLines = inner.split(',').map((s) => s.trim()).filter(Boolean);
      return Math.max(acc, colLines.length);
    }, 0);
    const missing = [];
    if (!hasTable) missing.push('CREATE TABLE');
    if (!hasPk) missing.push('PRIMARY KEY');
    if (maxCols < 3) missing.push(`>=3 columns (found ${maxCols})`);
    if (!hasNotNullOrCheck) missing.push('constraints (NOT NULL/CHECK/FK)');
    return missing.length === 0
      ? { ok: true, note: `Complete SQL DDL (${maxCols} cols in largest table)` }
      : { ok: false, note: `Thin SQL DDL: missing ${missing.join(', ')}` };
  }

  if (lower.includes('k8s/') && /\.ya?ml$/.test(lower)) {
    const hasDeploy = /kind\s*:\s*Deployment/i.test(content);
    const hasService = /kind\s*:\s*Service/i.test(content);
    const hasPort = /containerPort\s*:/i.test(content);
    const hasProbesOrResources = /livenessProbe|readinessProbe|resources\s*:/i.test(content);
    const missing = [];
    if (!hasDeploy) missing.push('kind: Deployment');
    if (!hasService) missing.push('kind: Service');
    if (!hasPort) missing.push('containerPort');
    if (!hasProbesOrResources) missing.push('health probes or resource limits');
    return missing.length === 0
      ? { ok: true, note: 'Complete K8s manifest (Deployment + Service + probes/resources)' }
      : { ok: false, note: `Incomplete K8s YAML: missing ${missing.join(', ')}` };
  }

  if (lower === 'readme.md') {
    const hasAdapt = /adapt|desktop|offline|local json/i.test(content);
    const hasSec = /security|generated/i.test(content);
    const hasTest = /test/i.test(content);
    const missing = [];
    if (!hasAdapt) missing.push('architecture adaptation explanation');
    if (!hasSec) missing.push('security note');
    if (!hasTest) missing.push('test instructions');
    return missing.length === 0
      ? { ok: true, note: 'Complete README (adaptation + tests + security note)' }
      : { ok: false, note: `Incomplete README: missing ${missing.join(', ')}` };
  }

  return { ok: true, note: `Present (${content.length} bytes)` };
}

function runConformanceCheck(outputDir, parsedDoc, parsedView, checklist) {
  const allFiles = readAllFiles(outputDir);
  const fileMap = new Map(allFiles.map((f) => [f.rel.toLowerCase(), f]));

  const codeFiles = allFiles.filter(
    (f) =>
      /^(main|preload)\.js$/i.test(f.rel) ||
      /^src\/.+\.js$/i.test(f.rel) ||
      /^renderer\/.+\.(js|html|css)$/i.test(f.rel)
  );
  const testFiles = allFiles.filter((f) => /\.test\.(c?js|mjs)$/i.test(f.rel));
  const dataFiles = allFiles.filter((f) => /^data\/.+\.json$/i.test(f.rel));
  const jsCodeFiles = codeFiles.filter((f) => /\.js$/i.test(f.rel));
  const htmlFiles = codeFiles.filter((f) => /\.html$/i.test(f.rel));
  const cssFiles = codeFiles.filter((f) => /\.css$/i.test(f.rel));
  const uiFiles = [...htmlFiles, ...codeFiles.filter((f) => /^renderer\/.+\.js$/i.test(f.rel))];

  const items = [];
  const traceRows = [];

  const addCheck = (category, item, codeFile, testFile, artifactFile, passed, note) => {
    items.push({ category, item, codeFile: codeFile || '', testFile: testFile || '', artifactFile: artifactFile || '', passed: Boolean(passed), note: note || '' });
  };

  // 1. Use Cases
  for (const uc of checklist.useCases || []) {
    const words = String(uc.label).split(/\s+/).filter((w) => w.length >= 3);
    const pattern = new RegExp(
      [escapeRegex(uc.id), escapeRegex(uc.label), ...words.map(escapeRegex)].join('|'),
      'i'
    );
    const codeFile = findMatchingFile(codeFiles, pattern);
    const testFile = findMatchingFile(testFiles, pattern);
    const passed = Boolean(codeFile && testFile);
    const note = passed
      ? 'Found in code and tests'
      : !codeFile ? `Missing use case "${uc.label}" in code` : `Use case "${uc.label}" has no matching test`;
    addCheck('UseCase', `${uc.id} (${uc.label})`, codeFile, testFile, '', passed, note);
    traceRows.push({
      type: 'UseCase',
      id: uc.id,
      detail: `${uc.label} [${(uc.actors || []).join('/')}]`,
      codeFile: codeFile || '',
      testFile: testFile || '',
      artifact: '',
      status: passed ? 'PASS' : 'MISSING'
    });
  }

  // 2. Domain Classes & 3. Methods
  for (const cls of checklist.domainClasses || []) {
    const clsDefRegex = new RegExp(`\\b(?:class|function)\\s+${escapeRegex(cls.name)}\\b|\\b${escapeRegex(cls.name)}\\s*=`);
    const clsTestRegex = new RegExp(`\\b${escapeRegex(cls.name)}\\b`);
    const clsCodeFile = findMatchingFile(jsCodeFiles, clsDefRegex);
    const clsTestFile = findMatchingFile(testFiles, clsTestRegex);
    const clsPassed = Boolean(clsCodeFile && clsTestFile);
    addCheck(
      'Class',
      cls.name,
      clsCodeFile,
      clsTestFile,
      '',
      clsPassed,
      clsPassed ? 'Class implemented and tested' : !clsCodeFile ? `Missing class ${cls.name}` : `Class ${cls.name} not referenced in tests`
    );
    traceRows.push({
      type: 'Class',
      id: cls.name,
      detail: `${(cls.fields || []).length} fields, ${(cls.methods || []).length} methods`,
      codeFile: clsCodeFile || '',
      testFile: clsTestFile || '',
      artifact: '',
      status: clsPassed ? 'PASS' : 'MISSING'
    });

    for (const m of cls.methods || []) {
      const mName = m.name || String(m.signature || '').split('(')[0].trim();
      if (!mName) continue;
      const mDefRegex = new RegExp(`\\b${escapeRegex(mName)}\\s*\\(`);
      const mTestRegex = new RegExp(`\\b${escapeRegex(mName)}\\b`);
      const mCodeFile = findMatchingFile(jsCodeFiles, mDefRegex);
      const mTestFile = findMatchingFile(testFiles, mTestRegex);
      const mPassed = Boolean(mCodeFile && mTestFile);
      addCheck(
        'Method',
        `${cls.name}.${mName}()`,
        mCodeFile,
        mTestFile,
        '',
        mPassed,
        mPassed ? 'Method implemented and tested' : !mCodeFile ? `Missing method ${cls.name}.${mName}()` : `Method ${cls.name}.${mName}() not tested`
      );
      traceRows.push({
        type: 'Method',
        id: `${cls.name}.${mName}`,
        detail: `${cls.name}.${mName}(${m.params || ''})`,
        codeFile: mCodeFile || '',
        testFile: mTestFile || '',
        artifact: '',
        status: mPassed ? 'PASS' : 'MISSING'
      });
    }
  }

  // 4. Class Relations
  for (const rel of checklist.classRelations || []) {
    const rFrom = new RegExp(`\\b${escapeRegex(rel.from)}\\b`);
    const rTo = new RegExp(`\\b${escapeRegex(rel.to)}\\b`);
    const codeFile = jsCodeFiles.find((f) => rFrom.test(f.content) && rTo.test(f.content))?.rel || null;
    const testFile = testFiles.find((f) => rFrom.test(f.content) && rTo.test(f.content))?.rel || null;
    const passed = Boolean(codeFile && testFile);
    addCheck(
      'Relation',
      `${rel.from} ${rel.type} ${rel.to}`,
      codeFile,
      testFile,
      '',
      passed,
      passed ? 'Both classes linked in same module and tested together' : !codeFile ? `Missing link between ${rel.from} and ${rel.to}` : `Relation ${rel.from} -> ${rel.to} not covered together in tests`
    );
    traceRows.push({
      type: 'Relation',
      id: `${rel.from}->${rel.to}`,
      detail: `${rel.from} ${rel.type} ${rel.to}`,
      codeFile: codeFile || '',
      testFile: testFile || '',
      artifact: '',
      status: passed ? 'PASS' : 'MISSING'
    });
  }

  // 5. States & Transitions
  for (const st of (checklist.stateMachine && checklist.stateMachine.states) || []) {
    const stRegex = new RegExp(`['"\`]${escapeRegex(st)}['"\`]|\\b${escapeRegex(st)}\\b`);
    const codeFile = findMatchingFile(codeFiles, stRegex);
    const testFile = findMatchingFile(testFiles, stRegex);
    const passed = Boolean(codeFile && testFile);
    addCheck('State', st, codeFile, testFile, '', passed, passed ? 'State present in code and tests' : `Missing state "${st}" in ${!codeFile ? 'code' : 'tests'}`);
    traceRows.push({
      type: 'State',
      id: st,
      detail: 'StateMachine state',
      codeFile: codeFile || '',
      testFile: testFile || '',
      artifact: '',
      status: passed ? 'PASS' : 'MISSING'
    });
  }

  for (const tr of (checklist.stateMachine && checklist.stateMachine.transitions) || []) {
    if (!tr.event || tr.from === '[*]') continue;
    const evName = tr.event.replace(/\(\)\s*$/, '').trim();
    if (!evName) continue;
    const evRegex = new RegExp(`\\b${escapeRegex(evName)}\\s*\\(`);
    const codeFile = findMatchingFile(jsCodeFiles, evRegex);
    const testFile = findMatchingFile(testFiles, new RegExp(`\\b${escapeRegex(evName)}\\b`));
    const passed = Boolean(codeFile && testFile);
    addCheck('Transition', `${tr.from} -> ${tr.to} (${evName})`, codeFile, testFile, '', passed, passed ? 'Transition implemented and tested' : `Missing transition ${evName} in ${!codeFile ? 'code' : 'tests'}`);
    traceRows.push({
      type: 'Transition',
      id: evName,
      detail: `${tr.from} -> ${tr.to}`,
      codeFile: codeFile || '',
      testFile: testFile || '',
      artifact: '',
      status: passed ? 'PASS' : 'MISSING'
    });
  }

  // 6. Requirements from Traceability table
  for (const req of checklist.requirements || []) {
    const artFile = req.artifactFilename ? req.artifactFilename.replace(/\\/g, '/').trim() : '';
    const artObj = artFile ? fileMap.get(artFile.toLowerCase()) : null;
    const artOk = !artFile || Boolean(artObj && artObj.content.trim().length > 0);
    const reqWords = String(req.shortText || '').split(/\s+/).filter((w) => w.length >= 4);
    const compBase = String(req.components || '').replace(/Component\b/gi, '').trim();
    const matchTerms = [req.requirementId, compBase, ...reqWords]
      .filter((t) => t && t.length >= 3)
      .map(escapeRegex);
    const codeMatch = matchTerms.length > 0 ? findMatchingFile(codeFiles, new RegExp(matchTerms.join('|'), 'i')) : (codeFiles[0]?.rel || null);
    const testMatch = matchTerms.length > 0 ? findMatchingFile(testFiles, new RegExp(matchTerms.join('|'), 'i')) : (testFiles[0]?.rel || null);
    const passed = Boolean(artOk && codeMatch);
    addCheck(
      'Requirement',
      `${req.requirementId}: ${req.shortText}`,
      codeMatch,
      testMatch,
      artObj ? artObj.rel : '',
      passed,
      passed ? 'Requirement artifact and code found' : !artOk ? `Missing artifact ${artFile}` : `Missing code mapping for ${req.requirementId}`
    );
    traceRows.push({
      type: 'Requirement',
      id: req.requirementId,
      detail: `${req.shortText} (${req.components || ''})`,
      codeFile: codeMatch || '',
      testFile: testMatch || '',
      artifact: artObj ? artObj.rel : artFile,
      status: passed ? 'PASS' : 'MISSING'
    });
  }

  // 7. Architecture Deliverables & Artifact Quality
  const delivSet = new Set([...(checklist.architectureDeliverables || []), 'README.md']);
  for (const rel of delivSet) {
    const obj = fileMap.get(rel.toLowerCase());
    if (!obj) {
      addCheck('Deliverable', rel, '', '', '', false, `Missing file: ${rel}`);
      traceRows.push({ type: 'Deliverable', id: rel, detail: 'Required artifact', codeFile: '', testFile: '', artifact: rel, status: 'MISSING' });
      continue;
    }
    const q = checkDeliverableQuality(obj.rel, obj.content);
    addCheck('Deliverable', rel, '', '', obj.rel, q.ok, q.note);
    traceRows.push({ type: 'Deliverable', id: obj.rel, detail: q.note, codeFile: '', testFile: '', artifact: obj.rel, status: q.ok ? 'PASS' : 'MISSING' });
  }

  // 8. General Educational Game Quality Checks (ONLY when checklist.isEducationalGame is true)
  if (checklist.isEducationalGame) {
    const bank = extractQuestionBank(dataFiles);
    const qCount = bank ? bank.questions.length : 0;
    const diffs = bank
      ? new Set(bank.questions.map((q) => String(q.difficulty || '').trim().toLowerCase()).filter(Boolean))
      : new Set();
    const withHints = bank
      ? bank.questions.filter((q) => typeof q.hint === 'string' && q.hint.trim().length > 0).length
      : 0;

    addCheck(
      'GameQuality',
      '>= 20 questions in data store',
      bank ? bank.file : '',
      findMatchingFile(testFiles, /validateQuestion|answer|question/i),
      '',
      qCount >= 20,
      qCount >= 20 ? `Found ${qCount} questions in ${bank.file}` : `Found ${qCount} questions (need >= 20)`
    );

    addCheck(
      'GameQuality',
      '>= 3 difficulty levels',
      bank ? bank.file : '',
      findMatchingFile(testFiles, /difficulty/i),
      '',
      diffs.size >= 3,
      diffs.size >= 3 ? `Difficulties: ${Array.from(diffs).join(', ')}` : `Found ${diffs.size} difficulty levels (need >= 3, e.g. easy/medium/hard)`
    );

    addCheck(
      'GameQuality',
      'Hints on all questions',
      bank ? bank.file : '',
      '',
      '',
      qCount > 0 && withHints === qCount,
      qCount > 0 && withHints === qCount ? `All ${qCount} questions have hints` : `${withHints}/${qCount} questions include a non-empty hint`
    );

    const svgFile = findMatchingFile(uiFiles, /<svg|createElementNS\s*\(\s*['"]http:\/\/www\.w3\.org\/2000\/svg/i);
    addCheck(
      'GameQuality',
      'Offline inline SVG visuals for questions',
      svgFile,
      '',
      '',
      Boolean(svgFile),
      svgFile ? `Found inline SVG rendering in ${svgFile}` : 'Missing inline SVG visual diagrams for questions'
    );

    const cssAll = cssFiles.map((f) => f.content).join('\n');
    const optionHasColor = checkCssOptionColor(cssAll);
    const hasOptionClass = /\.option\b/i.test(cssAll);
    const contrastOk = !hasOptionClass || optionHasColor;
    addCheck(
      'GameQuality',
      'Readable button text color (.option contrast)',
      cssFiles[0]?.rel || '',
      '',
      '',
      contrastOk,
      contrastOk ? 'Explicit text color defined on .option buttons' : 'renderer/styles.css .option is missing explicit "color:" (causes dark-on-dark unreadable text)'
    );

    const htmlAll = htmlFiles.map((f) => f.content).join('\n');
    const hasDedicatedScoreScreen = /id\s*=\s*["'][^"']*score[^"']*["'][^>]*class\s*=\s*["'][^"']*scene|class\s*=\s*["'][^"']*scene[^"']*["'][^>]*id\s*=\s*["'][^"']*score/i.test(htmlAll);
    addCheck(
      'GameQuality',
      'Dedicated Score screen (separate from Game Over)',
      htmlFiles[0]?.rel || '',
      '',
      '',
      hasDedicatedScoreScreen,
      hasDedicatedScoreScreen ? 'Dedicated score scene found' : 'Add a dedicated score scene element (e.g. id="scene-scores" class="scene") separate from Game Over'
    );

    const adminFormFile = findMatchingFile(uiFiles, /admin-form|id\s*=\s*["'][^"']*add-question|<form[^>]*admin|edit-question/i);
    const adminInputsCount = (htmlAll.match(/<input\b/gi) || []).length;
    const hasAdminForm = Boolean(adminFormFile && adminInputsCount >= 3);
    addCheck(
      'GameQuality',
      'Admin Add/Edit form UI (not only raw JSON)',
      adminFormFile || htmlFiles[0]?.rel || '',
      '',
      '',
      hasAdminForm,
      hasAdminForm ? `Friendly admin form found (${adminInputsCount} inputs)` : 'Admin screen needs form inputs to add/edit/delete questions (not just a raw JSON textarea)'
    );

    const shuffleFile = findMatchingFile(uiFiles, /shuffle|Math\.random\s*\(/i);
    addCheck(
      'GameQuality',
      'Options shuffled on render (not fixed order)',
      shuffleFile,
      '',
      '',
      Boolean(shuffleFile),
      shuffleFile ? `Option shuffling detected in ${shuffleFile}` : 'Shuffle answer options on render so the correct answer is not always first'
    );

    const rendererJs = codeFiles.filter((f) => /^renderer\/.+\.js$/i.test(f.rel)).map((f) => f.content).join('\n');
    const visualSpoilerMatch = /function\s+renderVisual\s*\(\s*[^)]*\banswer\b[^)]*\)/i.test(rendererJs) &&
      /<svg[\s\S]{0,600}<text[\s\S]{0,200}\$\{\s*answer\s*\}/i.test(rendererJs);
    const spoilerFile = visualSpoilerMatch ? (codeFiles.find((f) => /^renderer\/.+\.js$/i.test(f.rel))?.rel || 'renderer/app.js') : '';
    addCheck(
      'GameQuality',
      'Visual SVG does not spoil answer before submission',
      spoilerFile || svgFile || '',
      '',
      '',
      !visualSpoilerMatch,
      visualSpoilerMatch ? 'renderVisual prints ${answer} inside the SVG before the student answers' : 'SVG visual does not print the answer directly'
    );
  }

  const totalChecks = items.length;
  const passedChecks = items.filter((i) => i.passed).length;
  const percentage = totalChecks === 0 ? 100 : Number(((passedChecks / totalChecks) * 100).toFixed(1));
  const byCategory = {};
  for (const it of items) {
    if (!byCategory[it.category]) byCategory[it.category] = { passed: 0, total: 0 };
    byCategory[it.category].total += 1;
    if (it.passed) byCategory[it.category].passed += 1;
  }

  return {
    checkedAt: new Date().toISOString(),
    systemName: checklist.systemName,
    isEducationalGame: Boolean(checklist.isEducationalGame),
    totalChecks,
    passedChecks,
    percentage,
    byCategory,
    items,
    missing: items.filter((i) => !i.passed),
    traceRows
  };
}

function writeConformanceArtifacts(outputDir, beforeReport, afterReport) {
  const finalReport = afterReport || beforeReport;
  const lines = [];

  lines.push(`# Architecture Conformance Report — ${finalReport.systemName}`);
  lines.push('');
  lines.push(`Generated deterministically (no LLM) at \`${finalReport.checkedAt}\`.`);
  lines.push('');
  lines.push('## Summary');
  lines.push('');
  if (afterReport) {
    const delta = (afterReport.percentage - beforeReport.percentage).toFixed(1);
    const sign = Number(delta) >= 0 ? '+' : '';
    lines.push('| Stage | Passed / Total | Conformance % | Missing Items |');
    lines.push('| :--- | :---: | :---: | :---: |');
    lines.push(`| Before Repair | ${beforeReport.passedChecks} / ${beforeReport.totalChecks} | **${beforeReport.percentage.toFixed(1)}%** | ${beforeReport.missing.length} |`);
    lines.push(`| After Repair | ${afterReport.passedChecks} / ${afterReport.totalChecks} | **${afterReport.percentage.toFixed(1)}%** | ${afterReport.missing.length} |`);
    lines.push(`| **Change** | **${afterReport.passedChecks - beforeReport.passedChecks >= 0 ? '+' : ''}${afterReport.passedChecks - beforeReport.passedChecks}** | **${sign}${delta}%** | **${afterReport.missing.length - beforeReport.missing.length}** |`);
  } else {
    lines.push('| Passed / Total | Conformance % | Missing Items |');
    lines.push('| :---: | :---: | :---: |');
    lines.push(`| ${finalReport.passedChecks} / ${finalReport.totalChecks} | **${finalReport.percentage.toFixed(1)}%** | ${finalReport.missing.length} |`);
  }

  lines.push('');
  lines.push('## Category Breakdown');
  lines.push('');
  lines.push('| Category | Passed | Total | % |');
  lines.push('| :--- | :---: | :---: | :---: |');
  for (const [cat, stat] of Object.entries(finalReport.byCategory)) {
    const pct = stat.total === 0 ? '100.0' : ((stat.passed / stat.total) * 100).toFixed(1);
    lines.push(`| ${cat} | ${stat.passed} | ${stat.total} | ${pct}% |`);
  }

  lines.push('');
  lines.push('## What Is Missing');
  lines.push('');
  if (finalReport.missing.length === 0) {
    lines.push('Nothing — all deterministic conformance checks passed!');
  } else {
    for (const m of finalReport.missing) {
      lines.push(`- **[${m.category}] ${m.item}:** ${m.note}`);
    }
  }

  lines.push('');
  lines.push('## Complete Item-by-Item Check');
  lines.push('');
  lines.push('| Category | Item | Code File | Test File | Artifact | Status | Note |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :---: | :--- |');
  for (const it of finalReport.items) {
    lines.push(`| ${it.category} | ${it.item.replace(/\|/g, '/')} | ${it.codeFile || '—'} | ${it.testFile || '—'} | ${it.artifactFile || '—'} | ${it.passed ? 'PASS' : 'MISSING'} | ${it.note.replace(/\|/g, '/')} |`);
  }

  lines.push('');
  lines.push('## What This Check Cannot Prove (Honest Limitations)');
  lines.push('');
  lines.push('- **Static presence is not semantic correctness:** Finding a class, method, or state name in code and tests does not prove the logic handles every edge case correctly.');
  lines.push('- **Visual quality & UX:** Regex checks catch missing `<svg>` tags or missing `.option { color: }`, but cannot judge visual beauty, layout balance, animation smoothness, or child-friendly usability. A human must play the app.');
  lines.push('- **Cloud-scale NFRs:** Throughput, autoscaling, OAuth2, Vault, Istio, and PostgreSQL replication documented in architecture specs cannot be verified inside an offline single-user Electron desktop app.');
  lines.push('- **OpenAPI / Proto / K8s full schema validation:** Structural checks verify syntax headers, counts, and required sections, not full compiler validation via `protoc`, `openapi-validator`, or `kubectl --dry-run`.');
  lines.push('- **Security of generated code:** Passing conformance does not guarantee the AI-generated JavaScript is free of bugs or unsafe patterns.');
  lines.push('');

  fs.writeFileSync(path.join(outputDir, 'conformance_report.md'), lines.join('\n'), 'utf8');

  const csvLines = ['Type,ID_or_Name,Requirement_or_Detail,Code_File,Test_File,Architecture_Artifact,Status'];
  for (const row of finalReport.traceRows) {
    csvLines.push([
      csvCell(row.type),
      csvCell(row.id),
      csvCell(row.detail),
      csvCell(row.codeFile),
      csvCell(row.testFile),
      csvCell(row.artifact),
      csvCell(row.status)
    ].join(','));
  }
  fs.writeFileSync(path.join(outputDir, 'traceability_matrix.csv'), csvLines.join('\n') + '\n', 'utf8');
}

module.exports = {
  runConformanceCheck,
  writeConformanceArtifacts,
  checkDeliverableQuality,
  checkCssOptionColor
};
