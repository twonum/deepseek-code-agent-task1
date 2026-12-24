# Project Plan — Simplified Code Agent (Phase 1)

This plan is written in plain, simple English for Muhammad Taha Saleem.
No source code has been written yet. Code starts only after you type **`GO PHASE 2`**.

---

## 1. Goal, Deadline, and Summary of Input Files

- **Goal:** Build a simplified Code Agent (like Claude Code) as a double-click Windows `.exe`.
- **LLM Required:** `deepseek-v4-pro` via the official DeepSeek API (`https://api.deepseek.com`).
- **Cost Limit (from Prof. Liang's email):** Total token cost under **$1.00 USD** per run.
- **Target Deadline:** **Mon 28 Dec 2026, 18:00 PKT** (hard limit Tue 29 Dec 2026, 17:00 PKT).
- **Today:** Tue 22 Dec 2026.

### What We Read in the 3 Input Files (`E:\LiangTask1\input\`)

1. **`Task1-EN.docx`**
   - Research 3 open-source Claude Code projects (read-only): `ultraworkers/claw-code`, `Windy3f3f3f3f/how-claude-code-works`, and `anthropics/claude-code`.
   - Build a simplified Code Agent using `deepseek-v4-pro` via the official API (no local weights).
   - Deliver a **double-click Windows `.exe`** with **no Python required** on the target PC.
   - Minimal GUI: DeepSeek API-key input, input-file selection, Run button, and output-directory selection.
   - Inputs: `Architecture_Documentation.md` (preprocess into structured JSON) and `Architecture_View.md` (PlantUML UML diagrams).
   - Outputs (non-exhaustive): project directory layout, full source files, dependency manifest (`package.json`), optional `Dockerfile`, `README`, and test cases.
   - Fallback (only if `.exe` truly fails): CLI-launched web app (loses partial engineering points).

2. **`Architecture_Documentation.md`**
   - Describes **Space Fractions**: an interactive learning game for 6th-grade students (intro scene, main menu, fraction questions, ending scene with feedback).
   - Architectural style in doc: Microservices on cloud infrastructure.
   - Main components: `GameComponent`, `QuestionComponent`, `UserComponent`.
   - Stack listed: Node.js 18, Express.js 4, PostgreSQL 14, Redis 6, RabbitMQ 3, Elasticsearch 7, OAuth2, Prometheus 2, Jenkins 2, Docker 20, Terraform 1.
   - Requirements & risks: `FR-1` (Play game), `NFR-1` (Performance), `ASR-1` (Data durability), `ASR-2` (Security).
   - Deliverables listed in Section L:
     - `architecture.md`
     - `openapi.yaml`
     - `internal.proto`
     - `k8s/spacefractions-deployment.yaml`
     - `sql/game_ddl.sql` (plus `sql/question_ddl.sql`, mentioned in the traceability table)
     - `traceability_matrix.csv`

3. **`Architecture_View.md`**
   - Contains **11 numbered PlantUML diagram types** (13 `@startuml` blocks total) across 5 views:
     - **ScenarioView:** `UseCaseDiagram` — actors `EndUser`, `Admin`; use cases `PlayGame`, `ViewScore`, `ViewHelp`, `UpdateQuestions`.
     - **LogicView:** `ClassDiagram` (`Game`, `Question`, `User`, `Admin` with fields, methods, compositions), `ObjectDiagram`, `StateDiagram` (`Playing`, `Paused`, `GameOver` with `pause()`, `resume()`, `gameOver()`).
     - **ProcessView:** `ActivityDiagram`, `SequenceDiagram1` (play & answer loop), `SequenceDiagram2` (admin update), `CollaborationDiagram1`, `CollaborationDiagram2`.
     - **DevelopmentView:** `PackageDiagram` (`Game`, `User`, `Admin`), `ComponentDiagram` (`GameComponent`, `QuestionComponent`, `UserComponent`, `AdminComponent`).
     - **PhysicalView:** `DeploymentDiagram` (`GameServer`, `QuestionServer`, `UserClient`, `AdminClient`), `ContainerDiagram` (`GameContainer`, `QuestionContainer`, `UserContainer`, `AdminContainer`).

### Sensible Defaults Chosen for You

- **Agent app tech stack:** Electron.js + Node.js (`v20.15.0` is already installed on your PC) + `electron-builder` (portable x64 `.exe`, no installer, no code signing, no Python needed).
- **Generated "Space Fractions" game:** A small **standalone Electron desktop app** (matches Prof. Liang's email: desktop app, NOT web-based).
  - Uses local JSON files (`data/questions.json` and `data/scores.json`) for storage.
  - Implements all use cases: **Play Game**, **View Score**, **View Help**, **Admin Update Questions**.
  - Implements all states: **Playing**, **Paused**, **GameOver** (with Pause, Resume, and Game Over transitions).
  - Models all 4 classes: `Game`, `Question`, `User`, `Admin`.
  - Also generates the architecture deliverables listed in the doc (`architecture.md`, `openapi.yaml`, `internal.proto`, `k8s/spacefractions-deployment.yaml`, `sql/game_ddl.sql`, `sql/question_ddl.sql`, `traceability_matrix.csv`, `Dockerfile`, and `README.md` explaining that the game is a desktop adaptation of the microservice design).
- **Generated game tests:** Uses Node's built-in `node:test` runner via our Electron app's own bundled Node (`ELECTRON_RUN_AS_NODE=1`, `shell: false`, never calling `npm test`). That works even when the professor's PC has **no Node.js or npm installed**.
- **Launching the generated game:** A **"Run Generated Game"** button spawns our own bundled Electron executable with `--run-app <outputDir>` so the generated CommonJS desktop app runs with **zero `npm install`, zero Node.js, and zero npm** on the target PC.
- **DeepSeek thinking effort:** `thinking: { type: "enabled" }` with `reasoning_effort: "low"` by default. Good accuracy at low output-token cost.
- **Dynamic deliverable checklist (no hard-coding):** `checklistBuilder.js` builds the feature, UI scene, state, class, test, and deliverable checklist dynamically from the parsed `.md` input files so other architecture files also work.

---

## 2. How the 3 Reference Projects Work (Copy vs. Skip)

### Quick Summary of Each Reference Repo

1. **`anthropics/claude-code`** (official Anthropic CLI agent, 500K+ lines TypeScript)
   - Runs an async multi-turn agent loop until no more tool calls are requested.
   - Runs read-only tools in parallel and file-editing/shell tools one by one to avoid race conditions.
   - Discovers project rules via `CLAUDE.md`.
   - Uses 4 permission modes (`default`, `acceptEdits`, `dontAsk`, `bypassPermissions`) with allow/deny rules.
   - Supports isolated subagents (`Explore`, `Plan`), a Tasks API, MCP external tools, and code checkpoints (`/rewind`).

2. **`Windy3f3f3f3f/how-claude-code-works`** (educational 15+ chapter architecture study)
   - Breaks down `QueryEngine` → `query` main loop, streaming output, and prompt caching.
   - Explains **5-level progressive context compression**: tool result budget, history snip, microcompact, context collapse, and autocompact.
   - Explains **7 layers of security defense**: workspace trust, permission modes, rule lists, 23 Bash AST checks, tool-level checks, and user confirmation.
   - Explains **7 silent error recovery paths** (retry, compact on overflow, raise output token limit, etc.).

3. **`ultraworkers/claw-code`** (clean-room Rust rewrite of the agent harness, ~20K lines)
   - Separates the engine into clean modules: `runtime/` (loop, session, permissions), `api/` (OpenAI & Anthropic adapters), `tools/` (registry & safe execution), and `commands/`.
   - Tracks cost and token usage inside the runtime.
   - Includes a **deterministic mock HTTP server** (`mock-anthropic-service`) so tests run offline at zero cost.

### What We Copy vs. What We Skip

| Mechanism | Decision | Reason |
| :--- | :--- | :--- |
| **Agent loop** | **COPY** iterative LLM → tool call → tool result → repeat loop, with a hard cap (`25` steps). **SKIP** speculative tool pre-execution during streaming. | Simple, predictable, and easy to debug for a student project. |
| **Tools** | **COPY** 4 minimal tools: `read_file`, `write_file`, `list_dir`, `run_tests`. **SKIP** general Bash shell, grep/glob, web fetch, notebook edit, MCP servers. | Fewer tool schemas save tokens and keep the agent safe. |
| **Permissions & safety** | **COPY** strict output-folder jail (file tools reject `..` escapes). `run_tests` runs **only** bundled Node `node --test` (`ELECTRON_RUN_AS_NODE=1`, `shell: false`, no `npm test`) with a 30s timeout and a clean environment **without the API key**. **SKIP** interactive permission popups and 23-check Bash AST parsing. | Works with no Node/npm on the target PC, never runs arbitrary shell commands, and never leaks the API key. |
| **Context handling** | **COPY** deterministic `.md` → JSON preprocessing (0 LLM tokens), stable prompt prefix first (for DeepSeek KV cache), and test-log truncation (max 8,000 chars). **SKIP** 5-level autocompact and `CLAUDE.md` discovery. | DeepSeek `deepseek-v4-pro` has a 1M context window, which easily holds a 15–25 step run. |
| **Planning** | **COPY** explicit 4-stage loop: **Plan → Generate → Self-Check → Repair**. **SKIP** disk-based Tasks API and separate Plan subagent. | Keeps the agent focused without extra API calls. |
| **Sub-tasks / Subagents** | **SKIP** spawning subagents. | Subagents break prompt cache sharing and add token cost. |
| **Error recovery** | **COPY** retry with exponential backoff (up to 3×) on HTTP 429/5xx/network errors; feed failed test output back into Repair stage; clear messages on HTTP 401/402; hard stop on `$0.80` or `25` steps. **SKIP** git `/rewind` and 7 silent recovery paths. | Covers every failure that matters for this task. |
| **Mock test server** (from `claw-code`) | **COPY** a local OpenAI-compatible mock HTTP server. | Lets us test the full loop and GUI for **$0.00**. |

---

## 3. Verified DeepSeek API Facts & Cost Maths

All facts below were verified on `api-docs.deepseek.com` (Dec 2026):

| Item | Verified Value |
| :--- | :--- |
| Model name | `deepseek-v4-pro` (`DeepSeek-V4-Pro-0813`) |
| Base URL (OpenAI format) | `https://api.deepseek.com` (`POST /chat/completions`) |
| Context length | `1M` tokens |
| Max output | `384K` tokens |
| Tool / Function calling | Supported (`✓`, OpenAI `tools` format; parallel tool calls always enabled) |
| Deferred tool loading | Not supported on `deepseek-v4-pro` (not needed — we only have 4 tools) |
| Thinking mode | Enabled by default. Use `thinking: { type: "enabled" }` and `reasoning_effort: "low"` |
| Context caching | Automatic on disk from token 0. `usage` returns `prompt_cache_hit_tokens` and `prompt_cache_miss_tokens` |
| Input price (Cache Hit) | `$0.022 / 1M` off-peak · **`$0.044 / 1M` peak** |
| Input price (Cache Miss) | `$0.66 / 1M` off-peak · **`$1.32 / 1M` peak** |
| Output price | `$1.98 / 1M` off-peak · **`$3.96 / 1M` peak** |
| Peak hours | Mon–Fri 01:00–04:00 & 06:00–10:00 UTC (**06:00–09:00 & 11:00–15:00 PKT**) |
| Off-peak hours | All other hours, including weekends & Chinese public holidays (50% cheaper) |

> **Critical API Rule (Thinking Mode + Tool Calls):**
> When `thinking` is enabled and `tools` are provided, every assistant reply includes `reasoning_content`.
> We **must** send `reasoning_content` back in all previous assistant messages on the next turn.
> If we omit it, DeepSeek returns **`400 Bad Request`**.
> Also, `temperature`, `presence_penalty`, and `frequency_penalty` have no effect in thinking mode (`top_p` is fixed to `0.95` when tools are enabled).

### Cost Maths (Conservative Peak Pricing)

- **Input sizes:** `Architecture_Documentation.md` (10.5 KB) + `Architecture_View.md` (4.2 KB).
- After deterministic JSON parsing + fixed system prompt + 4 tool schemas, the stable prefix is about **4,500 tokens**.
- Because the system prompt and parsed JSON stay identical at the front of `messages`, turns 2–25 get high **cache-hit** discounts.

| Scenario | Cache-Miss Input | Cache-Hit Input | Output (incl. thinking) | Off-Peak Total | **Peak Total (Worst Case)** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Typical run (~15 turns)** | ~25,000 | ~250,000 | ~35,000 | **~$0.09** | **~$0.18** |
| **Worst-case run (~25 turns)** | ~80,000 | ~800,000 | ~120,000 | **~$0.31** | **~$0.616** |

Worst-case peak formula check:
- Cache miss: $0.08 \times \$1.32 = \$0.1056$
- Cache hit: $0.80 \times \$0.044 = \$0.0352$
- Output: $0.12 \times \$3.96 = \$0.4752$
- **Total = $0.6160 USD** (safely under Prof. Liang's **$1.00 USD** limit).

**Hard Stop Rule (Pre-Call + Post-Call):**
1. **Before every API call:** `costGuard.js` estimates the worst-case cost of that call at **PEAK rates** (assumes 100% cache-miss input + `max_tokens` output, safe default `max_tokens: 8192`). It clamps `max_tokens` to fit under **`$0.80` USD** (requiring at least `1024` output tokens), or stops **before calling the API** if it cannot fit.
2. **After every API call:** `costGuard.js` records real usage tokens using **PEAK rates** (even during off-peak hours, to stay conservative). If `spentPeakUsd >= 0.80` **OR** `step >= 25`, the agent stops right away and keeps all files written so far.
3. **Truncation recovery (`finish_reason = "length"`):** If a reply is cut off, the agent does **not** run any partial tool calls (no broken files written) and does **not** add broken `tool_calls` to message history. It asks the model to continue writing one smaller file at a time (up to 3 consecutive truncation retries).

---

## 4. Proposed Agent Application Design (`E:\LiangTask1\app\`)

```mermaid
flowchart TD
    GUI["Renderer GUI (HTML/CSS/JS)\nAPI Key • Files • Output • Run/Stop\nLive Log • Tokens • Cost Meter"]
    IPC["Preload (contextBridge)\nSecure IPC"]
    Main["Electron Main Process\n(src/main.js)"]
    P1["parseArchitectureDoc.js\n(No LLM → JSON)"]
    P2["parseArchitectureView.js\n(No LLM → JSON)"]
    Loop["agentLoop.js\nPlan → Generate → Self-Check → Repair"]
    Client["deepseekClient.js\n(OpenAI format + reasoning_content)"]
    Cost["costGuard.js\n(Hard stop at $0.80 Peak)"]
    Tools["tools.js (Sandboxed)\nread_file • write_file • list_dir • run_tests"]
    API["DeepSeek API\nhttps://api.deepseek.com\n(or Mock Server in tests)"]
    Out["Output Folder\nSpace Fractions Desktop App\n+ Architecture Deliverables"]

    GUI <--> IPC
    IPC <--> Main
    Main --> P1
    Main --> P2
    P1 --> Loop
    P2 --> Loop
    Loop <--> Client
    Client <--> API
    Client --> Cost
    Loop <--> Tools
    Tools <--> Out
    Loop --> IPC
```

### Planned Folder Structure (to be built in Phase 2)

```text
E:\LiangTask1\app\
├── package.json                       # Electron + electron-builder (portable x64 .exe)
├── src\
│   ├── main.js                        # Window, dialogs, IPC, agent loop, --run-app launcher
│   ├── preload.js                     # Safe contextBridge (contextIsolation: true)
│   ├── gameLauncher.js                # Detects runnable app & launches via bundled Electron
│   ├── renderer\
│   │   ├── index.html                 # Minimal GUI + collapsed Advanced settings
│   │   ├── styles.css                 # Clean desktop layout
│   │   └── renderer.js                # Live log, token counters, cost bar, Run Generated Game
│   ├── parsers\
│   │   ├── parseArchitectureDoc.js    # Markdown → structured JSON (no LLM)
│   │   ├── parseArchitectureView.js   # PlantUML (11 diagram types) → JSON (no LLM)
│   │   └── checklistBuilder.js        # Dynamic checklist from parsed inputs (no hard-coding)
│   └── agent\
│       ├── promptBuilder.js           # Stable prefix for KV cache + dynamic checklist
│       ├── deepseekClient.js          # Fetch client, reasoning_content pass-back, retries
│       ├── tools.js                   # read_file, write_file, list_dir, run_tests (ELECTRON_RUN_AS_NODE)
│       ├── costGuard.js               # Pre-call + post-call peak cost math & $0.80 hard stop
│       └── agentLoop.js               # 4-stage loop, truncation recovery, max 25 steps
└── tests\
    ├── mockDeepSeekServer.js          # Local OpenAI-compatible mock API server
    ├── parsers.test.js                # Real Space Fractions + synthetic Library Manager tests
    ├── tools.test.js                  # Sandbox, secret-stripping & run_tests tests
    ├── costGuard.test.js              # Pre-call clamping, cost math & $0.80 stop tests
    ├── agentLoop.test.js              # Full loop, repair, truncation recovery, retry tests
    └── electronRuntimeSmoke.js        # Tests ELECTRON_RUN_AS_NODE & --run-app on real Electron
```

### Minimal GUI Controls
- **DeepSeek API Key:** Password field (kept in memory only, never saved to disk).
- **Architecture Doc input:** File picker (`.md`).
- **Architecture View input:** File picker (`.md`).
- **Output Directory:** Folder picker.
- **Run Agent / Stop / Run Generated Game buttons.** (`Run Generated Game` launches the generated desktop app using our bundled Electron binary — no Node.js or npm needed.)
- **Collapsed Advanced section:** Base URL (defaults to `https://api.deepseek.com`; changeable to local mock server for free tests), Thinking Effort (`low` default), Budget Cap (`$0.80`), Max Steps (`25`), Max Tokens/Call (`8192`).
- **Live Output Panel:** Streaming agent log, token counters (`Cache Miss`, `Cache Hit`, `Output`), and live cost meter (`$0.0000 / $0.80`).
- **Honest Security Note:** Tests and `Run Generated Game` execute JavaScript code written by the AI model inside the chosen output folder, with a clean environment (no API key), `shell: false`, and timeouts.

---

## 5. Test Plan (Zero-Cost First, Up to 5 Real Runs Total Under $3.00)

### Automated Tests — FREE (`$0.00`)
1. **`parsers.test.js`:** Parses the real `Architecture_Documentation.md` and `Architecture_View.md` AND a second synthetic **Library Manager** architecture (proving zero hard-coding). Checks that the Space Fractions dynamic checklist includes: intro scene, main menu, fraction questions with answer-checking tests, ending scene with feedback, view score, view help, admin question update, pause/resume/game over, and all 7 architecture deliverables.
2. **`tools.test.js`:** Verify `write_file`, `read_file`, and `list_dir` work inside the output folder and **block** path traversal (`../outside`). Verify `run_tests` discovers `*.test.js`, runs `node --test` (`ELECTRON_RUN_AS_NODE=1`, `shell: false`), **strips `DEEPSEEK_API_KEY` from the child env**, catches pass/fail exit codes, and enforces timeout.
3. **`costGuard.test.js`:** Check exact Peak and Off-Peak cost maths, **pre-call worst-case check & `max_tokens` clamping**, and hard stop at `$0.80`.
4. **`agentLoop.test.js`:** Spin up `mockDeepSeekServer.js`. Run: (a) **Plan → Generate (with bug) → `run_tests` fails → Repair → `run_tests` passes** (asserting `reasoning_content` is echoed back), (b) **Truncation recovery (`finish_reason = "length"`)** without writing partial/broken files, (c) **Pre-call `$0.80` budget stop**, and (d) HTTP 429 retry.
5. **`electronRuntimeSmoke.js`:** Runs directly on the actual Electron binary to verify both `ELECTRON_RUN_AS_NODE=1` test execution and `--run-app <dir>` GUI launch with **zero `node_modules`** inside the generated app. (Re-tested inside the packaged `.exe` in Phase 3.)

### GUI Smoke Test — FREE (`$0.00`)
- Launch `npm start` in Phase 2.
- Check the mock output folder (`E:\LiangTask1\test_output\mock_run`) and click **Run Generated Game** to verify the desktop app opens without Node/npm.

### Real DeepSeek API Runs — UP TO 5 RUNS TOTAL, TOTAL SPEND UNDER `$3.00` USD
- **Real Run #1 (End of Phase 2):** Run the agent from `npm start` during **off-peak hours** (after 15:00 PKT or weekend) with Taha's key pasted directly into the GUI, outputting to `E:\LiangTask1\test_output\real_run_1`. Purpose: find any real-model issues early before packaging.
- **Real Runs #2–#5 (Phase 3 if needed):** Reserved for prompt fixes, testing the packaged `.exe`, and recording a clean live demo for the YouTube video. Each run still has a strict `$0.80` hard stop.

---

## 6. Updated Changes Log (Fixes Applied Before Phase 2 Build)
1. Replaced `npm test` with Electron's bundled Node (`ELECTRON_RUN_AS_NODE=1`, `node --test`, `shell: false`).
2. Added **Run Generated Game** button launching generated CommonJS Electron apps via `--run-app <outputDir>` (no Node/npm required on target PC).
3. Added **pre-call cost guard**, safe `max_tokens` (`8192`), and **`finish_reason = "length"` truncation recovery** (no partial/broken files written).
4. Removed Space Fractions hard-coding: built dynamic `checklistBuilder.js` from parsed inputs (tested on both Space Fractions and a synthetic Library Manager spec).
5. Verified Space Fractions checklist covers: intro scene, main menu, fraction questions with answer-checking tests, ending scene with feedback, score, help, admin question update, and pause/resume/game over.
6. Added honest README security disclosure: tests and game launcher execute model-generated code inside the output folder only, with a timeout and without the API key in the environment.
7. Updated real-run budget: 1 small real run at end of Phase 2; up to 5 real runs total, total spend under `$3.00` USD.

---

## 6. Delivery Checklist (Phase 3 — Due Mon 28 Dec 2026, 18:00 PKT)

- [ ] Portable Windows x64 `.exe` built with `electron-builder` (double-click, no Python needed) and tested.
- [ ] Generated **Space Fractions** Electron desktop app runs and works:
  - Play Game (fraction questions + answer checking)
  - View Score
  - View Help
  - Admin Update Questions (persisted to local JSON)
  - States: `Playing`, `Paused`, `GameOver`
- [ ] All architecture deliverables generated and valid:
  - `architecture.md`, `openapi.yaml`, `internal.proto`, `k8s/spacefractions-deployment.yaml`, `sql/game_ddl.sql`, `sql/question_ddl.sql`, `traceability_matrix.csv`, `Dockerfile`, `README.md`, and automated tests.
- [ ] Clean GitHub repo prepared:
  - `.gitignore` (excludes `node_modules`, `dist`, `.env`, keys, secrets)
  - `README.md` (1-minute quick start, screenshots, architecture diagram)
  - `sample_output/` folder included
  - Secret scan run and passed (`0` API keys found)
- [ ] Push commands prepared (you push yourself; agent never pushes).
- [ ] GitHub Release created with the portable `.exe` attached (you upload it).
- [ ] `VIDEO_SCRIPT_TASK1.md` written (5–6 minute YouTube shot list in simple English).
- [ ] Draft email to Prof. Liang written (with placeholders for GitHub link, `.exe` Release link, YouTube link).
