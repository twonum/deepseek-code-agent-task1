# Code Walkthrough & Professor Q&A Prep (`CODE_WALKTHROUGH.md`)

Everything in this guide is in plain, simple English.
Use it to understand every file in `app/src/` and prepare for questions Prof. Peng Liang might ask.

---

## 1. End-to-End Flow Diagram

```mermaid
flowchart TD
    U["User clicks Run Agent"] --> M["src/main.js\n(agent:start IPC handler)"]
    M --> L["src/agent/agentLoop.js\nrunAgentLoop()"]
    L --> P1["src/parsers/parseArchitectureDoc.js\nMarkdown -> JSON (0 tokens)"]
    L --> P2["src/parsers/parseArchitectureView.js\nPlantUML -> JSON (0 tokens)"]
    P1 --> C["src/parsers/checklistBuilder.js\nDynamic checklist (no hard-coding)"]
    P2 --> C
    C --> PB["src/agent/promptBuilder.js\nStable prefix (96%+ cache hit)"]
    PB --> Loop{"For step = 1 .. maxSteps (38)"}
    Loop --> CG["src/agent/costGuard.js\npreCheckCall() at PEAK rates"]
    CG -->|fits under $0.80| API["src/agent/deepseekClient.js\nPOST api.deepseek.com"]
    CG -->|too expensive| Stop["Write run_report.md & stop"]
    API -->|finish_reason = length| Trunc["Discard partial calls\nAsk for 1 smaller file"]
    Trunc --> Loop
    API -->|tool_calls| T["src/agent/tools.js\nlist_dir / read_file / write_file / run_tests"]
    T -->|ELECTRON_RUN_AS_NODE=1| Loop
    API -->|done| CC["src/agent/conformanceChecker.js\nStatic check (no LLM)"]
    CC -->|missing & first time| R1["1 automatic repair round"]
    R1 --> Loop
    CC -->|done| RR["src/agent/runReport.js\nconformance_report.md\ntraceability_matrix.csv\nrun_report.md"]
    RR --> G["User clicks Run Generated Game\nsrc/gameLauncher.js (--run-app)"]
```

---

## 2. Every Important File & Function (Plain English)

| File | Key Function(s) | What It Does |
| :--- | :--- | :--- |
| [main.js](file:///E:/LiangTask1/app/src/main.js) | Top `--run-app` check, `initCodeAgentApp()` | Electron main process. If started with `--run-app <dir>`, it runs the generated game directly. Otherwise it opens the Code Agent window and handles IPC (`agent:start`, `agent:stop`, `game:launch`, file/folder dialogs). |
| [preload.js](file:///E:/LiangTask1/app/src/preload.js) | `contextBridge.exposeInMainWorld('agentApi', ...)` | Safe bridge between the GUI and main process (`contextIsolation: true`, `nodeIntegration: false`). |
| [gameLauncher.js](file:///E:/LiangTask1/app/src/gameLauncher.js) | `detectRunnableApp()`, `buildCleanLaunchEnv()`, `runGeneratedAppInCurrentProcess()` | Finds `package.json` `main` (or `main.js` / `index.html`), strips secrets & `ELECTRON_RUN_AS_NODE` from env, isolates `userData` inside `<outputDir>\.app-userdata`, and loads the generated CommonJS app with zero `node_modules`. |
| [parseArchitectureDoc.js](file:///E:/LiangTask1/app/src/parsers/parseArchitectureDoc.js) | `parseArchitectureDoc()` | Normal code (no LLM). Extracts system name, summary, scenes, style, risks, QA table, traceability table, components, stack, deliverables, and embedded specs. |
| [parseArchitectureView.js](file:///E:/LiangTask1/app/src/parsers/parseArchitectureView.js) | `parseArchitectureView()` | Normal code (no LLM). Parses all PlantUML blocks (use case, class, object, state, activity, sequence, collaboration, package, component, deployment, container) into JSON. |
| [checklistBuilder.js](file:///E:/LiangTask1/app/src/parsers/checklistBuilder.js) | `detectEducationalGame()`, `buildDeliverableChecklist()` | Builds a generic checklist from parsed JSON (no Space Fractions hard-coding). Turns on educational-game standards only when the spec describes an educational/quiz game. |
| [promptBuilder.js](file:///E:/LiangTask1/app/src/agent/promptBuilder.js) | `SYSTEM_PROMPT`, `buildInitialMessages()` | Builds the immutable prompt prefix (`messages[0]` + `messages[1]`) so DeepSeek's disk KV cache hits >95%. Instructs pure CommonJS, zero runtime deps, complete contracts, SVG rules, and shuffled options. |
| [costGuard.js](file:///E:/LiangTask1/app/src/agent/costGuard.js) | `preCheckCall()`, `recordUsage()` | Holds verified Peak/Off-Peak prices for `deepseek-v4-pro`. Before every API call, assumes 100% cache-miss Peak cost, clamps `max_tokens`, and stops before calling if remaining budget can't fit `1024` output tokens. |
| [deepseekClient.js](file:///E:/LiangTask1/app/src/agent/deepseekClient.js) | `createChatCompletion()`, `isNetworkError()` | Calls `https://api.deepseek.com/chat/completions` in OpenAI format. Retries 429/5xx up to 3×. Gives plain-English errors for wrong key (401), no balance (402), rate limit (429), and offline/no internet. Redacts the API key from errors. |
| [tools.js](file:///E:/LiangTask1/app/src/agent/tools.js) | `resolveSafePath()`, `buildCleanTestEnv()`, `runNodeTests()`, `createToolExecutor()` | Implements 4 sandboxed tools. `resolveSafePath()` blocks `..` and outside paths. `write_file` writes atomically (temp file + rename). `run_tests` runs `process.execPath` with `ELECTRON_RUN_AS_NODE=1` and `--test` (`shell: false`, 30s timeout, no API key). |
| [conformanceChecker.js](file:///E:/LiangTask1/app/src/agent/conformanceChecker.js) | `runConformanceCheck()`, `writeConformanceArtifacts()` | Normal code (no LLM). Checks use cases, classes, methods, relations, states, transitions, requirements, deliverable structure, and educational-game rules. Writes `conformance_report.md` and complete `traceability_matrix.csv`. |
| [runReport.js](file:///E:/LiangTask1/app/src/agent/runReport.js) | `parseTapTestSummary()`, `writeRunReport()` | Writes `run_report.md` after every run with steps, tokens, cache hit %, Peak/Off-Peak cost, duration, test counts, and conformance %. |
| [agentLoop.js](file:///E:/LiangTask1/app/src/agent/agentLoop.js) | `runAgentLoop()` | Runs the main loop (up to 38 steps), preserves `reasoning_content` across turns, handles `finish_reason = "length"` truncation recovery, nudges for tests, triggers conformance check + 1 repair round, and always writes `run_report.md`. |
| [renderer.js](file:///E:/LiangTask1/app/src/renderer/renderer.js) | Event listeners & IPC | Drives the GUI: API key show/hide, file/folder pickers, Run/Stop/Run Generated Game buttons, live token/cost counters, and live scrolling log. |

---

## 3. Twenty Questions Prof. Peng Liang May Ask (Short TRUE Answers)

1. **Q: How is your agent inspired by `claude-code`, `how-claude-code-works`, and `claw-code`?**
   **A:** I copied the iterative tool-calling loop, minimal tool registry, strict safety boundary, prompt caching prefix, error retries, and `claw-code`'s deterministic mock HTTP server for zero-cost testing. I skipped subagents, MCP, general Bash, and 5-level autocompact because a 1M context window easily holds a 14–30 step run. *(Ref: `PLAN.md` §2)*

2. **Q: How do you avoid spending tokens parsing the Markdown inputs?**
   **A:** Two deterministic JavaScript parsers convert `Architecture_Documentation.md` and all 13 PlantUML blocks in `Architecture_View.md` into structured JSON locally before the first API call — using 0 LLM tokens. *(Ref: `parseArchitectureDoc.js`, `parseArchitectureView.js`)*

3. **Q: Is your Code Agent hard-coded for Space Fractions?**
   **A:** No. `checklistBuilder.js` builds everything dynamically from the parsed JSON. Our unit test feeds a synthetic non-game *Library Manager* architecture and verifies `isEducationalGame === false` and zero mention of Space Fractions. *(Ref: `checklistBuilder.js:detectEducationalGame`, `tests/conformance.test.js`)*

4. **Q: How does DeepSeek V4 Pro's thinking mode affect tool calling?**
   **A:** When thinking mode is enabled with `tools`, every assistant reply includes `reasoning_content`. You must send it back on later turns or DeepSeek returns HTTP 400. `agentLoop.js` explicitly copies `msg.reasoning_content` into `assistantRecord`. *(Ref: `agentLoop.js:244`)*

5. **Q: How did you get a 96%–97.7% prompt cache hit rate?**
   **A:** `promptBuilder.js` puts the fixed system prompt (`messages[0]`) and immutable parsed JSON (`messages[1]`) first, never changing them across turns. DeepSeek's automatic disk cache reuses that prefix every turn. *(Ref: `promptBuilder.js:buildInitialMessages`)*

6. **Q: How do you guarantee a run stays under $1.00 USD?**
   **A:** `costGuard.js` runs a **pre-call** check before every API call at worst-case **peak** prices (assuming 100% cache miss + `max_tokens` output). It clamps `max_tokens` if remaining budget is tight and stops before calling if it can't fit under `$0.80`. *(Ref: `costGuard.js:preCheckCall`)*

7. **Q: What happens if DeepSeek's reply hits `max_tokens` and gets cut off?**
   **A:** When `finish_reason === 'length'`, `agentLoop.js` discards all incomplete tool calls (no partial/broken file is written), does not put orphan `tool_calls` into history, and asks the model to write one smaller file per turn (up to 3 retries). This actually saved Step 1 of Real Run #2! *(Ref: `agentLoop.js:211`)*

8. **Q: How do `run_tests` and `Run Generated Game` work if the professor's PC has NO Python, Node.js, or npm?**
   **A:** `run_tests` spawns the `.exe`'s own bundled Electron binary (`process.execPath`) with `ELECTRON_RUN_AS_NODE=1` and `--test`. `Run Generated Game` spawns it with `--run-app <outputDir>` to load the pure-CommonJS desktop app directly with zero `node_modules`. *(Ref: `tools.js:runNodeTests`, `gameLauncher.js:runGeneratedAppInCurrentProcess`)*

9. **Q: How did you test that it works with Chinese characters and spaces in folder paths?**
   **A:** Both `tests/tools.test.js` and `tests/electronRuntimeSmoke.js` create a real temp folder named `测试 项目 Space 1` and run file tools, `ELECTRON_RUN_AS_NODE=1` tests, and `--run-app` launching inside it — all passed. *(Ref: `tests/electronRuntimeSmoke.js`)*

10. **Q: How do you keep the user's API key safe?**
    **A:** It lives in memory only during a run, is never written to disk, is redacted from error messages, and `buildCleanTestEnv()` / `buildCleanLaunchEnv()` use a small OS allowlist so `DEEPSEEK_API_KEY` never leaks into child processes. *(Ref: `deepseekClient.js:sanitizeErrorMessage`, `tools.js:buildCleanTestEnv`)*

11. **Q: How do you prevent the agent from deleting or editing files outside the output folder?**
    **A:** `resolveSafePath()` resolves every path against the output root and throws if it escapes via `..` or absolute paths. There is no Bash or PowerShell tool exposed. *(Ref: `tools.js:resolveSafePath`)*

12. **Q: Wait — running `run_tests` executes code written by an LLM. Isn't that risky?**
    **A:** Yes, honestly. Running AI-generated JavaScript always has residual local risk. We state this clearly in `README.md`, `app/README.md`, and the GUI footer, and reduce risk using the output-folder jail, `shell: false`, 30s timeout, and stripped env without the API key. *(Ref: `README.md`)*

13. **Q: What is the difference between your `run_tests` and your `conformanceChecker.js`?**
    **A:** `run_tests` executes the generated game's unit tests (behavior of classes, states, answers, persistence). `conformanceChecker.js` is our agent's own deterministic static checker (no LLM) verifying that every parsed UML element, requirement, deliverable structure, and game-quality rule exists in code and tests. *(Ref: `conformanceChecker.js:runConformanceCheck`)*

14. **Q: What can `conformanceChecker.js` NOT prove?**
    **A:** It cannot prove deep semantic correctness of every edge case, visual polish/layout quality, offline execution of cloud NFRs (like OAuth2 or autoscaling), full `protoc`/`kubectl` schema compilation, or security of generated code. *(Ref: `conformanceChecker.js:writeConformanceArtifacts`)*

15. **Q: Why did Real Run #2 fail `22/23` tests on Step 23 and then pass `23/23` on Step 28?**
    **A:** Because the generated test caught a real bug in `data/store.json`! The agent read the failing test result, inspected `data/store.json`, fixed the question data, and re-ran tests until all `23/23` passed — proving the self-repair loop works live. *(Ref: `test_output/real_run_2/run_report.md`)*

16. **Q: Why didn't the 1-round conformance repair trigger at the end of Real Run #2?**
    **A:** Real Run #2 finished at step `30/30` right when conformance scored `97.6%` (`41/42`), leaving zero steps for the extra repair turn. We verified the repair round in `tests/agentLoop.test.js` and raised default `maxSteps` to `38` for future runs. *(Ref: `agentLoop.js:25`)*

17. **Q: What real bugs did you find when playtesting Real Run #2?**
    **A:** First, `renderVisual()` displayed `${answer} = ${value}` inside the SVG before answering (spoiler) and put text near `y="76"` on an `80`-high `viewBox` (tight/overflowing). Second, options were not shuffled. Instead of hand-editing `sample_output/`, I fixed the agent's prompt and added both checks to `conformanceChecker.js`. *(Ref: `promptBuilder.js`, `conformanceChecker.js`)*

18. **Q: What happens if someone enters a wrong key, has no balance, or has no internet?**
    **A:** `deepseekClient.js` maps HTTP 401 to `"Wrong DeepSeek API key"`, HTTP 402 to `"No balance left... top up"`, HTTP 429 (after 3 retries) to rate-limit advice, and network errors (`ENOTFOUND`, `ECONNREFUSED`, `fetch failed`) to `"No internet connection"`. *(Ref: `deepseekClient.js:createChatCompletion`)*

19. **Q: How does your work connect to Prof. Liang's group's research?**
    **A:** It sits one step downstream of *MAAD* (`arXiv:2507.21382`, 2025) by synthesizing runnable code from structured architecture docs; it uses thinking mode and adaptation rationale aligned with *Design Rationale with LLMs* (`arXiv:2504.20781`, 2025); and it picks a single-agent + deterministic verifier pattern to balance cost, safety, portability, and verifiability as studied in *LLM-based Multi-Agent Systems* (`arXiv:2511.08475`, 2025). *(Ref: `REPORT.md` §3)*

20. **Q: Did you use AI tools when building this project?**
    **A:** Yes, honestly. AI coding tools helped me design, implement, and test the Code Agent. I ran the builds, tested the portable `.exe`, executed the real DeepSeek API runs, playtested the generated games, reviewed the results, and disclosed this clearly in `README.md`. *(Ref: `README.md`)*

---

**Practice anytime:** Type **`QUIZ ME`** in chat and I will ask you these 20 questions one at a time and correct your answers!
