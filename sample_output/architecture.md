# Space Fractions — Architecture

## Overview

Space Fractions is an interactive learning tool that helps sixth-grade students
improve their fraction-solving skills. The original design followed a
microservices architecture deployed on cloud infrastructure. This repository
implements the same domain as a **standalone, offline Electron desktop
application** with zero runtime third-party dependencies, while still shipping
the complete, consistent cloud-oriented architecture deliverables
(OpenAPI, protobuf, SQL DDL, Kubernetes manifests, traceability matrix) that
describe how the system would be deployed as microservices.

## Components

| Component | Responsibility |
|-----------|----------------|
| GameComponent | Game logic, scoring, and the play state machine (Playing / Paused / GameOver). |
| QuestionComponent | Question management and durable JSON persistence. |
| UserComponent | User identity and score retrieval. |
| AdminComponent | Question CRUD operations performed by the administrator. |

## Cloud architecture (reference microservices)

The cloud deployment would expose the following services:

- **GameService** — starts a game, accepts answers, returns scores.
- **QuestionService** — lists, creates, updates, and deletes questions.
- **UserService** — manages users and their game history.
- **AdminService** — administrative question management.

See `openapi.yaml` (REST), `internal.proto` (gRPC), `sql/*.sql` (PostgreSQL
schema), and `k8s/*.yaml` (Kubernetes deployment) for full detail.

## State machine

States: `Playing`, `Paused`, `GameOver`.

Transitions:

- `[*] -> Playing` (start)
- `Playing -> Paused` via `pause()`
- `Paused -> Playing` via `resume()`
- `Playing -> GameOver` via `gameOver()`

Pause always clears any pending feedback/auto-advance timer so resuming never
skips a question or corrupts state.

## Use cases

1. **PlayGame** (End User) — play a round of fraction questions.
2. **ViewScore** (End User) — view saved best scores.
3. **UpdateQuestions** (Admin) — add, edit, or delete questions.
4. **ViewHelp** (End User) — view the help screen.

## Domain model

Classes: `Game`, `Question`, `User`, `Admin` (see `src/domain.js`).

Relations:

- `Game` *-- `Question`
- `User` *-- `Game`
- `Admin` *-- `Question`
