# Simplified Code Agent (DeepSeek V4 Pro)

A portable Windows desktop **Code Agent** (inspired by Claude Code) built with Electron.js and the **official DeepSeek V4 Pro API** (`https://api.deepseek.com`).

It reads architecture documentation (`.md`) and PlantUML views (`.md`), parses them into JSON **with zero LLM tokens**, and generates a standalone **Electron desktop application**, complete architecture contracts, automated tests, a **deterministic conformance report**, and a **run report**.

> **Disclosure:** AI coding tools helped me design, implement, and test this Code Agent. I ran, playtested, reviewed, and verified every deliverable myself.

---

## Repository Structure (At a Glance)

```text
deepseek-code-agent/
├── app/                     # CODING AGENT IMPLEMENTATION (Electron app, parsers, DeepSeek loop, tools, tests)
│   ├── src/
│   │   ├── main.js          # Electron main process, IPC & --run-app launcher
│   │   ├── preload.js       # Secure contextBridge API
│   │   ├── gameLauncher.js  # Detects runnable app & launches with clean env
│   │   ├── renderer/        # Minimal desktop GUI (API key, file/folder pickers, live log, cost meter)
│   │   ├── parsers/         # Deterministic Markdown + PlantUML → JSON + dynamic checklist (0 LLM tokens)
│   │   └── agent/           # agentLoop, deepseekClient, tools (4 sandboxed), costGuard, conformanceChecker, runReport
│   └── tests/               # 17 unit/mock-server tests + Electron runtime smoke test
├── sample_output/           # GENERATED SPACE FRACTIONS DESKTOP GAME + ARCHITECTURE DELIVERABLES (unedited real run)
│   ├── main.js, preload.js  # Generated standalone Electron desktop app (0 runtime deps)
│   ├── src/                 # Pure domain logic (domain.js) + local JSON persistence (store.js)
│   ├── data/store.json      # 21 fraction questions across 3 difficulty levels + hints + scores
│   ├── renderer/            # Intro, Main Menu, Play (SVG visuals + hint), Pause/Resume, Game Over, Scores, Help, Admin form
│   ├── tests/app.test.js    # 23/23 passing automated tests
│   ├── openapi.yaml, internal.proto, sql/, k8s/, Dockerfile, README.md, architecture.md
│   └── conformance_report.md, traceability_matrix.csv, run_report.md, .agent_parsed/
├── input/                   # Sample input architecture files
│   ├── Architecture_Documentation.md
│   └── Architecture_View.md
├── docs/                    # Architecture diagram (architecture.svg) & screenshots
├── REPORT.md                # Technical report (design, real run comparison, limits)
├── PLAN.md                  # Research study of claude-code, how-claude-code-works & claw-code
└── CODE_WALKTHROUGH.md      # Plain-English file-by-file guide & 20 Q&As
```

| Folder | What It Is |
| :--- | :--- |
| **[`app/`](app/)** | **The Coding Agent implementation** (the tool that reads `.md` files and calls `deepseek-v4-pro`). |
| **[`sample_output/`](sample_output/)** | **The Generated Desktop Game (`Space Fractions`)** plus all architecture deliverables and reports from a real run. |
| **[`input/`](input/)** | Sample input architecture `.md` files. |
| **[`docs/`](docs/)** | Architecture diagram and screenshots. |

---

## How to Run Step by Step (No Python, Node.js, or npm Needed)

### Step 1 — Download the Repository and Portable `.exe`
1. On GitHub, click **Code → Download ZIP** and unzip it to a folder on your PC (for example, `C:\deepseek-code-agent\`).
2. Download **`Simplified-Code-Agent-Portable-x64.exe`** from **[GitHub Releases (v1.0.0)](https://github.com/twonum/deepseek-code-agent-task1/releases/tag/v1.0.0)**.

### Step 2 — Launch the Code Agent
- Double-click **`Simplified-Code-Agent-Portable-x64.exe`** (no installer, no admin rights, no Python or Node.js required).

### Step 3 — Fill the 4 Fields in Order
1. **Field 1 — DeepSeek API Key:** Paste your official DeepSeek API key (`sk-...`). *(Kept in memory only — never saved to disk.)*
2. **Field 2 — Architecture Documentation (.md):** Click **Browse** and select `input\Architecture_Documentation.md` from the unzipped folder.
3. **Field 3 — Architecture View (.md — PlantUML):** Click **Browse** and select `input\Architecture_View.md` from the unzipped folder.
4. **Field 4 — Output Directory:** Click **Browse** and pick (or create) any **empty folder** (for example, `my_output`).

### Step 4 — Generate the App
- Click **Run Agent**.
- Watch the live log, token counters, cost guard bar (capped at `$0.80`), automatic tests (`ELECTRON_RUN_AS_NODE=1`), and conformance check (`conformance_report.md`, `traceability_matrix.csv`, `run_report.md`).

### Step 5 — Open and Play the Generated Game
- When the status shows **Done (Tests Pass)**, click **Run Generated Game** to launch the generated **Space Fractions** desktop app right away.

> **Quick 10-Second Preview (No API Key Needed):**
> To open the already-generated Space Fractions game without calling DeepSeek: double-click **`Simplified-Code-Agent-Portable-x64.exe`**, leave the API key blank, select the **`sample_output`** folder as **Output Directory**, and click **Run Generated Game**.

### Option B — Run the Agent from Source (Optional)
```powershell
cd app
npm install
npm start             # Launch Electron GUI
npm test              # Run 17 free unit + mock-server tests ($0.00)
npm run test:electron # Test ELECTRON_RUN_AS_NODE & --run-app in Unicode path
npm run dist          # Build portable x64 .exe into app/dist/
```

---

## Architecture

![Simplified Code Agent Architecture](docs/architecture.svg)

### Why It Needs No Python, Node.js, or npm on the Target PC
- **Running generated tests (`run_tests`):** Never calls `npm test`. Spawns the `.exe`'s own bundled Node runtime (`process.execPath` with `ELECTRON_RUN_AS_NODE=1`, `--test`, `shell: false`, 30s timeout) with a stripped environment excluding the API key.
- **Launching the generated game (`Run Generated Game`):** Spawns the `.exe`'s bundled Electron runtime with `--run-app <outputDir>`, isolates `userData` inside `<outputDir>\.app-userdata`, and loads the pure-CommonJS Electron app directly (zero third-party runtime packages).

---

## Verified Real Run Comparison (`sample_output/` = Real Run #2)

| Metric | Real Run #1 (v1 Baseline) | Real Run #2 (v2 Upgraded, in `sample_output/`) |
| :--- | :---: | :---: |
| Steps Used | `14 / 25` | `30 / 30` *(default raised to `38`)* |
| Tokens (Cache Hit / Miss / Out) | `226,304` / `9,197` / `16,803` (**96.1%**) | `741,248` / `17,126` / `39,667` (**97.7%**) |
| Cost (Off-Peak / Peak Worst-Case) | **`$0.0443`** / **`$0.0886`** | **`$0.1062`** / **`$0.2123`** *(cap: `$0.80`)* |
| Automated Tests (`ELECTRON_RUN_AS_NODE=1`) | **20 / 20 passed** | **23 / 23 passed** (self-repaired from 22/23!) |
| Conformance (42-check run) | **76.2% (`32 / 42`)** | **97.6% (`41 / 42`)** |
| Questions / Difficulties / Hints | `5` Qs · `0` levels · `0` hints | **`21` Qs · `3` levels · `21` hints** |
| Architecture Artifacts | Thin stubs (3 routes, no K8s Service) | `7` OpenAPI routes, `8` RPCs/`16` proto msgs, K8s Deployment+Service, `11–12` col SQL DDL |

---

## Screenshots

### 1. Code Agent GUI (Real Run #2 Summary)
![Simplified Code Agent GUI](docs/screenshots/01-agent-gui.png)

### 2. Space Fractions v2 — Animated Intro Scene
![Space Fractions Intro](docs/screenshots/02-game-intro.png)

### 3. Space Fractions v2 — Play Screen (High Contrast + SVG Visual + Hint)
![Space Fractions Play Screen](docs/screenshots/03-game-play.png)

### 4. Space Fractions v2 — Admin Add/Edit/Delete Form
![Space Fractions Admin Screen](docs/screenshots/04-game-admin.png)

*(Honest note: `sample_output/` is genuine unaltered agent output from Real Run #2. Playtesting noticed the SVG prints the answer text before submission with tight bottom padding, and options are not shuffled. Both are now fixed in the agent's prompt + conformance checker for future runs — never hand-edited in `sample_output/`.)*

---

## Documentation

- [REPORT.md](REPORT.md) — Design, real run comparison, and honest limitations.
- [CODE_WALKTHROUGH.md](CODE_WALKTHROUGH.md) — Every file and function explained in plain English + flow diagram + 19 Q&As.
- [PLAN.md](PLAN.md) — Research study of `claude-code`, `how-claude-code-works`, and `claw-code` + cost maths.
- [DEEPSEEK_API_SETUP.md](DEEPSEEK_API_SETUP.md) — Step-by-step DeepSeek API key guide.

---

## Honest Security & Safety Notice

Both `run_tests` and **Run Generated Game** execute JavaScript code written by the AI model (`deepseek-v4-pro`). Running AI-generated code locally carries residual risk.

Safeguards implemented:
- **Output-folder jail:** `read_file`, `write_file`, and `list_dir` block `..` traversal and outside absolute paths.
- **No arbitrary shell:** Only `node --test` (`shell: false`) on discovered `*.test.js` files.
- **Timeouts:** Test runs stop forcefully after 30 seconds (max 60 seconds).
- **Clean child env (no API key):** `DEEPSEEK_API_KEY` is strictly excluded from child processes.
- **API key hygiene:** Held in memory only — never written to disk, logs, or errors.

Always select a dedicated, empty output folder.

**Author:** Muhammad Taha Saleem (GitHub: [@twonum](https://github.com/twonum))
