# Architecture Conformance Report — Space Fractions

Generated deterministically (no LLM) at `2026-12-24T10:39:33.288Z`.

## Summary

| Passed / Total | Conformance % | Missing Items |
| :---: | :---: | :---: |
| 41 / 42 | **97.6%** | 1 |

## Category Breakdown

| Category | Passed | Total | % |
| :--- | :---: | :---: | :---: |
| UseCase | 4 | 4 | 100.0% |
| Class | 4 | 4 | 100.0% |
| Method | 7 | 7 | 100.0% |
| Relation | 3 | 3 | 100.0% |
| State | 3 | 3 | 100.0% |
| Transition | 3 | 3 | 100.0% |
| Requirement | 2 | 3 | 66.7% |
| Deliverable | 8 | 8 | 100.0% |
| GameQuality | 7 | 7 | 100.0% |

## What Is Missing

- **[Requirement] NFR-1: Performance:** Missing code mapping for NFR-1

## Complete Item-by-Item Check

| Category | Item | Code File | Test File | Artifact | Status | Note |
| :--- | :--- | :--- | :--- | :--- | :---: | :--- |
| UseCase | PlayGame (Play Game) | renderer/app.js | tests/app.test.js | — | PASS | Found in code and tests |
| UseCase | ViewScore (View Score) | main.js | tests/app.test.js | — | PASS | Found in code and tests |
| UseCase | UpdateQuestions (Update Questions) | main.js | tests/app.test.js | — | PASS | Found in code and tests |
| UseCase | ViewHelp (View Help) | renderer/app.js | tests/app.test.js | — | PASS | Found in code and tests |
| Class | Game | src/domain.js | tests/app.test.js | — | PASS | Class implemented and tested |
| Method | Game.play() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Method | Game.viewScore() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Class | Question | src/domain.js | tests/app.test.js | — | PASS | Class implemented and tested |
| Method | Question.getPrompt() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Method | Question.getOptions() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Class | User | src/domain.js | tests/app.test.js | — | PASS | Class implemented and tested |
| Method | User.playGame() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Method | User.viewScore() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Class | Admin | src/domain.js | tests/app.test.js | — | PASS | Class implemented and tested |
| Method | Admin.updateQuestions() | src/domain.js | tests/app.test.js | — | PASS | Method implemented and tested |
| Relation | Game --* Question | src/domain.js | tests/app.test.js | — | PASS | Both classes linked in same module and tested together |
| Relation | User --* Game | src/domain.js | tests/app.test.js | — | PASS | Both classes linked in same module and tested together |
| Relation | Admin --* Question | renderer/app.js | tests/app.test.js | — | PASS | Both classes linked in same module and tested together |
| State | Playing | src/domain.js | tests/app.test.js | — | PASS | State present in code and tests |
| State | Paused | renderer/index.html | tests/app.test.js | — | PASS | State present in code and tests |
| State | GameOver | src/domain.js | tests/app.test.js | — | PASS | State present in code and tests |
| Transition | Playing -> Paused (pause) | src/domain.js | tests/app.test.js | — | PASS | Transition implemented and tested |
| Transition | Paused -> Playing (resume) | src/domain.js | tests/app.test.js | — | PASS | Transition implemented and tested |
| Transition | Playing -> GameOver (gameOver) | src/domain.js | tests/app.test.js | — | PASS | Transition implemented and tested |
| Requirement | FR-1: Play game | renderer/app.js | tests/app.test.js | openapi.yaml | PASS | Requirement artifact and code found |
| Requirement | NFR-1: Performance | — | — | internal.proto | MISSING | Missing code mapping for NFR-1 |
| Requirement | ASR-1: Data durability | renderer/app.js | tests/app.test.js | sql/question_ddl.sql | PASS | Requirement artifact and code found |
| Deliverable | architecture.md | — | — | architecture.md | PASS | Present (2268 bytes) |
| Deliverable | openapi.yaml | — | — | openapi.yaml | PASS | Valid OpenAPI (7 routes + schemas) |
| Deliverable | internal.proto | — | — | internal.proto | PASS | Complete proto3 (8 RPCs, 16 messages) |
| Deliverable | k8s/spacefractions-deployment.yaml | — | — | k8s/spacefractions-deployment.yaml | PASS | Complete K8s manifest (Deployment + Service + probes/resources) |
| Deliverable | sql/game_ddl.sql | — | — | sql/game_ddl.sql | PASS | Complete SQL DDL (12 cols in largest table) |
| Deliverable | traceability_matrix.csv | — | — | traceability_matrix.csv | PASS | Present (1817 bytes) |
| Deliverable | sql/question_ddl.sql | — | — | sql/question_ddl.sql | PASS | Complete SQL DDL (11 cols in largest table) |
| Deliverable | README.md | — | — | README.md | PASS | Complete README (adaptation + tests + security note) |
| GameQuality | >= 20 questions in data store | data/store.json | tests/app.test.js | — | PASS | Found 21 questions in data/store.json |
| GameQuality | >= 3 difficulty levels | data/store.json | tests/app.test.js | — | PASS | Difficulties: easy, medium, hard |
| GameQuality | Hints on all questions | data/store.json | — | — | PASS | All 21 questions have hints |
| GameQuality | Offline inline SVG visuals for questions | renderer/index.html | — | — | PASS | Found inline SVG rendering in renderer/index.html |
| GameQuality | Readable button text color (.option contrast) | renderer/styles.css | — | — | PASS | Explicit text color defined on .option buttons |
| GameQuality | Dedicated Score screen (separate from Game Over) | renderer/index.html | — | — | PASS | Dedicated score scene found |
| GameQuality | Admin Add/Edit form UI (not only raw JSON) | renderer/index.html | — | — | PASS | Friendly admin form found (9 inputs) |

## What This Check Cannot Prove (Honest Limitations)

- **Static presence is not semantic correctness:** Finding a class, method, or state name in code and tests does not prove the logic handles every edge case correctly.
- **Visual quality & UX:** Regex checks catch missing `<svg>` tags or missing `.option { color: }`, but cannot judge visual beauty, layout balance, animation smoothness, or child-friendly usability. A human must play the app.
- **Cloud-scale NFRs:** Throughput, autoscaling, OAuth2, Vault, Istio, and PostgreSQL replication documented in architecture specs cannot be verified inside an offline single-user Electron desktop app.
- **OpenAPI / Proto / K8s full schema validation:** Structural checks verify syntax headers, counts, and required sections, not full compiler validation via `protoc`, `openapi-validator`, or `kubectl --dry-run`.
- **Security of generated code:** Passing conformance does not guarantee the AI-generated JavaScript is free of bugs or unsafe patterns.
