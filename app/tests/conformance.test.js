'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { parseArchitectureDoc } = require('../src/parsers/parseArchitectureDoc');
const { parseArchitectureView } = require('../src/parsers/parseArchitectureView');
const { buildDeliverableChecklist } = require('../src/parsers/checklistBuilder');
const { runConformanceCheck, writeConformanceArtifacts } = require('../src/agent/conformanceChecker');

const INPUT_DIR = path.resolve(__dirname, '..', '..', 'input');
const V1_REAL_RUN = path.resolve(__dirname, '..', '..', 'backup_v1', 'test_output', 'real_run_1');

test('measures real v1 baseline (Space Fractions) honestly and catches real weak points', () => {
  const doc = parseArchitectureDoc(fs.readFileSync(path.join(INPUT_DIR, 'Architecture_Documentation.md'), 'utf8'));
  const view = parseArchitectureView(fs.readFileSync(path.join(INPUT_DIR, 'Architecture_View.md'), 'utf8'));
  const checklist = buildDeliverableChecklist(doc, view);

  assert.equal(checklist.isEducationalGame, true);
  assert.equal(checklist.educationalGameStandards.minQuestions, 20);
  assert.equal(checklist.educationalGameStandards.minDifficultyLevels, 3);

  const report = runConformanceCheck(V1_REAL_RUN, doc, view, checklist);
  assert.ok(report.totalChecks >= 25);
  assert.ok(report.missing.length > 0, 'v1 should have real quality gaps detected');

  const missingItems = report.missing.map((m) => m.item).join(' | ').toLowerCase();
  assert.ok(missingItems.includes('20 questions'), 'should catch <20 questions in v1');
  assert.ok(missingItems.includes('difficulty'), 'should catch missing difficulty levels in v1');
  assert.ok(missingItems.includes('svg'), 'should catch missing SVG visuals in v1');
  assert.ok(missingItems.includes('.option'), 'should catch missing .option color in v1');
  assert.ok(missingItems.includes('score screen'), 'should catch shared game-over/score screen in v1');
  assert.ok(missingItems.includes('admin add/edit'), 'should catch raw-JSON-only admin screen in v1');
});

test('non-game synthetic architecture (Library Manager) does NOT trigger educational game checks', () => {
  const synthDoc = parseArchitectureDoc(`# A. Executive Summary
The Library Manager system is a desktop app for school libraries. The system consists of a catalog search screen and a checkout desk view.

# B. Traceability & Rationale
| Requirement ID | Short Text | Diagram(s) | Component(s) | Artifact filename(s) | Rationale |
| --- | --- | --- | --- | --- | --- |
| FR-1 | Borrow book | UseCaseDiagram | LoanComponent | library_api.yaml | Core flow |

# L. Deliverables
\`\`\`markdown
library_api.yaml
sql/books_ddl.sql
\`\`\`
`);
  const synthView = parseArchitectureView(`\`\`\`plantuml
@startuml UseCaseDiagram
actor Member as "Member"
usecase "Borrow Book" as (BorrowBook)
Member -- (BorrowBook)
@enduml
\`\`\`
\`\`\`plantuml
@startuml ClassDiagram
class Book {
  - isbn: string
  + checkout(): void
}
@enduml
\`\`\`
\`\`\`plantuml
@startuml StateDiagram
state Available
state CheckedOut
Available --> CheckedOut : borrow()
@enduml
\`\`\`
`);
  const checklist = buildDeliverableChecklist(synthDoc, synthView);
  assert.equal(checklist.isEducationalGame, false);
  assert.equal(checklist.educationalGameStandards, null);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lib-conf-'));
  try {
    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'tests'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'sql'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'src', 'domain.js'), 'class Book { checkout() {} borrow() { this.state = "CheckedOut"; return "Available"; } }');
    fs.writeFileSync(path.join(tmp, 'tests', 'app.test.js'), '// Borrow Book Book checkout Available CheckedOut borrow');
    fs.writeFileSync(path.join(tmp, 'library_api.yaml'), 'openapi: 3.0.0\npaths:\n  /books:\n    get: {}\n  /borrow:\n    post: {}\n  /return:\n    post: {}\n  /members:\n    get: {}\ncomponents:\n  schemas:\n    Book: {}\n');
    fs.writeFileSync(path.join(tmp, 'sql', 'books_ddl.sql'), 'CREATE TABLE books (id SERIAL PRIMARY KEY, isbn TEXT NOT NULL, status TEXT NOT NULL CHECK (status IN (\'Available\', \'CheckedOut\')));');
    fs.writeFileSync(path.join(tmp, 'README.md'), 'Desktop adaptation of Library Manager. Run tests with node --test. Security note: runs generated code.');

    const before = runConformanceCheck(tmp, synthDoc, synthView, checklist);
    assert.equal(before.percentage, 100);
    assert.ok(!before.items.some((i) => i.category === 'GameQuality'));

    writeConformanceArtifacts(tmp, before, before);
    const md = fs.readFileSync(path.join(tmp, 'conformance_report.md'), 'utf8');
    const csv = fs.readFileSync(path.join(tmp, 'traceability_matrix.csv'), 'utf8');
    assert.ok(md.includes('Before Repair'));
    assert.ok(md.includes('What This Check Cannot Prove'));
    assert.ok(csv.includes('Library') || csv.includes('BorrowBook'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
