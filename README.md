# Simplified Code Agent (DeepSeek V4 Pro) — Evaluation Task 1

A portable Windows desktop **Code Agent** (inspired by Claude Code) built for **Prof. Peng Liang's** CSC 2027 supervision evaluation task at Wuhan University.

It reads architecture documentation (`.md`) and PlantUML views (`.md`), parses them into JSON **with zero LLM tokens**, and uses the **official DeepSeek V4 Pro API** (`https://api.deepseek.com`) to synthesize a standalone **Electron desktop application**, complete architecture contracts, automated tests, a **deterministic conformance report**, and a **run report**.

> **Disclosure:** AI coding tools helped me design, implement, and test this Code Agent. I ran, playtested, reviewed, and verified every deliverable myself.

---

## 1-Minute Quick Start

### Option A — Portable Windows `.exe` (No Python, Node.js, or npm needed)
1. Download **`Simplified-Code-Agent-Portable-x64.exe`** from **[GitHub Releases](https://github.com/twonum/deepseek-code-agent-task1/releases)**.
2. Double-click the `.exe` (no installer, no admin rights needed).
3. Paste your official DeepSeek API key into **DeepSeek API Key** *(memory only — never saved to disk)*.
4. Select `input/Architecture_Documentation.md`, `input/Architecture_View.md`, and an **empty output folder**.
5. Click **Run Agent** and watch the live log, tokens, cost meter, and conformance check.
6. When finished, click **Run Generated Game** to launch the desktop app immediately.

### Option B — Run from Source
```powershell
cd app
npm install
npm start            # Launch Electron GUI
npm test             # Run 17 free unit + mock-server tests ($0.00)
npm run test:electron # Test ELECTRON_RUN_AS_NODE & --run-app in Unicode path
npm run dist         # Build portable x64 .exe into app/dist/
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
| Steps Used | `14 / 25` | `30 / 30` *(default raised to `38` for Stage 2)* |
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

- [REPORT.md](REPORT.md) — Design, real run comparison, honest limits, and connection to 3 recent 2025 papers from Prof. Peng Liang's group.
- [CODE_WALKTHROUGH.md](CODE_WALKTHROUGH.md) — Every file and function explained in plain English + flow diagram + 20 Q&A prep questions.
- [PLAN.md](PLAN.md) — Research study of `claude-code`, `how-claude-code-works`, and `claw-code` + cost maths.
- [VIDEO_SCRIPT_TASK1.md](VIDEO_SCRIPT_TASK1.md) — 6–8 minute YouTube demo table + Windows recording & Unlisted upload guide.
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

**Author:** Muhammad Taha Saleem (BS Computer Science Graduate, UET Lahore · GitHub: [@twonum](https://github.com/twonum))
