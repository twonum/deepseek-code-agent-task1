# Simplified Code Agent (DeepSeek V4 Pro)

A Windows desktop Code Agent built with Electron.js for Prof. Peng Liang's Task 1 evaluation.
It reads architecture documentation (`.md`) and PlantUML views (`.md`), parses them into JSON **without** using the LLM, and generates a working standalone Electron desktop application plus all required architecture deliverables.

---

## Quick Start (Dev Mode)

```powershell
cd E:\LiangTask1\app
npm install
npm start
```

1. Paste your DeepSeek API key into the **DeepSeek API Key** field (memory only — never saved to disk).
2. Pick `Architecture_Documentation.md` and `Architecture_View.md`.
3. Pick an empty Output Directory.
4. Click **Run Agent**.
5. When it finishes, click **Run Generated Game** to open the generated desktop app.

---

## Tests (Free — $0.00)

```powershell
cd E:\LiangTask1\app
npm test
npm run test:electron
```

- `npm test` runs all unit tests and mock-server integration tests using Node's built-in test runner.
- `npm run test:electron` tests `ELECTRON_RUN_AS_NODE=1` test execution and `--run-app` desktop launching using the real bundled Electron binary.

---

## Package Portable `.exe` (Phase 3)

```powershell
cd E:\LiangTask1\app
npm run dist
```

Output: `E:\LiangTask1\app\dist\Simplified-Code-Agent-Portable-x64.exe` (x64 portable, no installer, no code signing, no Python or Node.js required on the target PC).

---

## How It Works Without Node.js or npm on the Target PC

- **Running tests (`run_tests`):** The agent does **not** call `npm test`. It runs `process.execPath` (our Electron app's own bundled executable) with `ELECTRON_RUN_AS_NODE=1` and `--test <testFiles>` (`shell: false`).
- **Running the generated app (`Run Generated Game`):** The button spawns our own Electron executable with `--run-app <outputDir>`. It isolates `userData` inside `<outputDir>\.app-userdata`, changes working directory to `<outputDir>`, and loads the generated pure-CommonJS Electron app directly (zero third-party runtime packages needed).

---

## Honest Security & Safety Notice

**Important:** Both `run_tests` and **Run Generated Game** execute JavaScript code written by the AI model (`deepseek-v4-pro`). Running AI-generated code locally always carries some risk.

To reduce risk, this app applies these safeguards:
- **Output-folder jail:** `read_file`, `write_file`, and `list_dir` block `..` path traversal and absolute paths outside your chosen output folder.
- **No arbitrary shell:** There is no general Bash/PowerShell tool. `run_tests` runs only `node --test` (`shell: false`) on discovered `*.test.js` files inside the output folder.
- **Timeouts:** Every test run is stopped automatically after 30 seconds (max 60 seconds).
- **Clean environment (no API key):** Both `run_tests` and **Run Generated Game** pass only a small allowlist of basic OS variables. Your `DEEPSEEK_API_KEY` is **never** passed into child processes.
- **API key hygiene:** The API key is held in memory only during the run. It is never written to disk and never printed in logs or errors.

Always choose a dedicated, empty output folder when running the agent.

---

## Cost Guard & Truncation Recovery

- **Model:** `deepseek-v4-pro` (`https://api.deepseek.com`, OpenAI format).
- **Pre-call check:** Before every API call, the app estimates the worst-case cost at **peak prices** (cache-miss input + `max_tokens` output) and clamps `max_tokens` (safe default `8192`) so it stays under the `$0.80` budget cap. If it cannot fit at least `1024` output tokens, the run stops **before** calling the API.
- **Post-call check:** Records actual `prompt_cache_hit_tokens`, `prompt_cache_miss_tokens`, and `completion_tokens`, stopping if cumulative peak cost reaches `$0.80`.
- **Truncation recovery:** If DeepSeek returns `finish_reason = "length"`, no partial tool calls are executed (so no broken files are written), broken `tool_calls` are not kept in history, and the model is asked to write one smaller file per turn.
