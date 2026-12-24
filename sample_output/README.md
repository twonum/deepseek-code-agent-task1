# Space Fractions

Space Fractions is an offline, child-friendly desktop learning game that helps
sixth-grade students improve their fraction-solving skills. It ships as a
standalone Electron application with zero third-party runtime dependencies and
zero external assets (all visuals are inline SVG/CSS).

## Architecture adaptation (cloud → desktop)

The original design was a microservices architecture on cloud infrastructure.
This repository maps each cloud component to a local, offline module while
keeping the complete cloud-oriented deliverables for reference.

| Cloud / microservice component | Desktop offline adaptation |
|--------------------------------|----------------------------|
| GameComponent (game logic API) | `src/domain.js` `Game` class + `renderer/app.js` play flow |
| QuestionComponent (question persistence) | `src/store.js` + `data/store.json` (local JSON store) |
| UserComponent (auth/users) | Local `User`/`Admin` domain classes (no network auth) |
| AdminComponent (question CRUD) | Admin screen in `renderer/index.html` + `main.js` IPC handlers |
| PostgreSQL (question/game tables) | `data/store.json` + `sql/*.sql` DDL reference |
| REST API (Express) | `openapi.yaml` reference + Electron IPC (preload bridge) |
| gRPC services | `internal.proto` reference |
| Kubernetes deployment | `k8s/spacefractions-deployment.yaml` reference |
| Redis/RabbitMQ/Elasticsearch | Not needed offline; replaced by in-memory state |

## Run

```bash
npm install
npm start
```

## Test

```bash
npm test
```

The test suite uses Node's built-in test runner (`node --test`) and covers the
domain model, state machine, seeded-question validation, scoring, persistence,
and deliverable existence.

## Security note

**Important:** Running the test suite (`npm test`) executes model-generated
JavaScript code from this repository (including `tests/app.test.js` and
`src/domain.js`). Review the generated code before running it in a trusted
environment, and never run untrusted code with elevated privileges.
