'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseArchitectureDoc } = require('../src/parsers/parseArchitectureDoc');
const { parseArchitectureView } = require('../src/parsers/parseArchitectureView');
const { buildDeliverableChecklist } = require('../src/parsers/checklistBuilder');

const INPUT_DIR = path.resolve(__dirname, '..', '..', 'input');

test('parses real Space Fractions input files and builds full dynamic checklist', () => {
  const docText = fs.readFileSync(path.join(INPUT_DIR, 'Architecture_Documentation.md'), 'utf8');
  const viewText = fs.readFileSync(path.join(INPUT_DIR, 'Architecture_View.md'), 'utf8');

  const parsedDoc = parseArchitectureDoc(docText);
  const parsedView = parseArchitectureView(viewText);
  const checklist = buildDeliverableChecklist(parsedDoc, parsedView);

  assert.equal(parsedDoc.systemName, 'Space Fractions');
  assert.equal(parsedView.diagramCount, 13);

  // Scenes from Executive Summary
  const scenesJoined = checklist.uiScenes.join(' | ').toLowerCase();
  assert.ok(scenesJoined.includes('introductory movie'), 'missing intro scene');
  assert.ok(scenesJoined.includes('main menu'), 'missing main menu');
  assert.ok(scenesJoined.includes('fraction questions'), 'missing fraction questions');
  assert.ok(scenesJoined.includes('ending scene with feedback'), 'missing ending scene');

  // Use cases
  const ucLabels = checklist.useCases.map((u) => u.label);
  assert.ok(ucLabels.includes('Play Game'));
  assert.ok(ucLabels.includes('View Score'));
  assert.ok(ucLabels.includes('View Help'));
  assert.ok(ucLabels.includes('Update Questions'));

  // States & transitions
  assert.deepEqual(checklist.stateMachine.states.sort(), ['GameOver', 'Paused', 'Playing']);
  const events = checklist.stateMachine.transitions.map((t) => t.event).filter(Boolean);
  assert.ok(events.includes('pause()'));
  assert.ok(events.includes('resume()'));
  assert.ok(events.includes('gameOver()'));

  // Classes
  assert.deepEqual(checklist.domainClasses.map((c) => c.name).sort(), ['Admin', 'Game', 'Question', 'User']);

  // Dynamic test requirements include answer checking & persistence & score
  const reqTests = checklist.requiredTests.join(' ').toLowerCase();
  assert.ok(reqTests.includes('answer'), 'missing answer validation test requirement');
  assert.ok(reqTests.includes('score'), 'missing score test requirement');
  assert.ok(reqTests.includes('persistence'), 'missing persistence test requirement');

  // All 7 architecture deliverables including sql/question_ddl.sql from traceability
  for (const expected of [
    'architecture.md',
    'openapi.yaml',
    'internal.proto',
    'k8s/spacefractions-deployment.yaml',
    'sql/game_ddl.sql',
    'sql/question_ddl.sql',
    'traceability_matrix.csv'
  ]) {
    assert.ok(checklist.architectureDeliverables.includes(expected), `Missing deliverable: ${expected}`);
  }
});

test('checklistBuilder is generic and NOT hard-coded for Space Fractions', () => {
  const synthDoc = `# A. Executive Summary
The Library Manager system is a desktop app for school libraries. The system consists of a welcome banner, a catalog search screen, and a checkout desk view.

# B. Traceability & Rationale
| Requirement ID | Short Text | Diagram(s) | Component(s) | Artifact filename(s) | Rationale |
| --- | --- | --- | --- | --- | --- |
| FR-1 | Borrow book | UseCaseDiagram | LoanComponent | library_api.yaml | Core flow |

# L. Deliverables
\`\`\`markdown
library_api.yaml
sql/books_ddl.sql
\`\`\`
`;

  const synthView = `## ScenarioView
\`\`\`plantuml
@startuml UseCaseDiagram
actor Member as "Member"
usecase "Borrow Book" as (BorrowBook)
usecase "Return Book" as (ReturnBook)
Member -- (BorrowBook)
Member -- (ReturnBook)
@enduml
\`\`\`
## LogicView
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
CheckedOut --> Available : returnBook()
@enduml
\`\`\`
`;

  const checklist = buildDeliverableChecklist(parseArchitectureDoc(synthDoc), parseArchitectureView(synthView));
  assert.equal(checklist.systemName, 'Library Manager');
  assert.ok(checklist.architectureDeliverables.includes('library_api.yaml'));
  assert.ok(checklist.architectureDeliverables.includes('sql/books_ddl.sql'));
  assert.deepEqual(checklist.stateMachine.states.sort(), ['Available', 'CheckedOut']);
  assert.ok(!JSON.stringify(checklist).toLowerCase().includes('space fractions'));
});
