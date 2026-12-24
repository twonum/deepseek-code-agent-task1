# Technical Report — Simplified Code Agent for Architecture-to-Desktop Synthesis

**Author:** Muhammad Taha Saleem (BS Computer Science Graduate, UET Lahore)
**Submission:** Prof. Peng Liang Evaluation Task 1 (Wuhan University / CSC 2027)
**Model & Endpoint:** `deepseek-v4-pro` via official DeepSeek API (`https://api.deepseek.com`, OpenAI format)

---

## 1. System Design & Quality Pipeline

This project implements a simplified Code Agent packaged as a **portable Windows x64 Electron `.exe`** (no Python, Node.js, or npm required on the target PC). It reads architecture documentation (`Architecture_Documentation.md`) and PlantUML views (`Architecture_View.md`) and generates a standalone Electron desktop application plus complete, consistent architecture deliverables.

### Core Architecture
1. **Deterministic Input Preprocessing (0 LLM Tokens):**
   - `parseArchitectureDoc.js` extracts system name, scenes, architectural style, risks, traceability rows, components, stack, deliverables, and embedded specs.
   - `parseArchitectureView.js` parses all PlantUML blocks (13 blocks / 11 diagram types in the Task 1 input) into structured JSON.
   - `checklistBuilder.js` builds a **generic, non-hard-coded** checklist (verified on both *Space Fractions* and a synthetic non-game *Library Manager* specification). When an input describes an educational/quiz game, it automatically enables general educational-game standards (20+ questions, 3 difficulty levels, hints, offline inline SVG visuals, readable button contrast, dedicated score screen, and admin add/edit/delete form).
2. **Agent Loop & Cost Guard (`agentLoop.js`, `costGuard.js`, `deepseekClient.js`):**
   - Inspired by `anthropics/claude-code`, `Windy3f3f3f3f/how-claude-code-works`, and `ultraworkers/claw-code` (see `PLAN.md`).
   - Stable system prompt + immutable parsed JSON prefix yielded **96.1%–97.7%** DeepSeek disk KV cache hit rates in real runs.
   - Preserves `reasoning_content` across multi-turn thinking-mode tool calls (required by DeepSeek API).
   - **Pre-call Cost Guard:** Checks worst-case call cost at **peak prices** before every API call, clamps `max_tokens` (default `8192`), and stops **before calling** if it cannot fit under **`$0.80` USD**.
   - **Truncation Recovery (proven live in Real Run #2 Step 1!):** On `finish_reason = "length"`, discards partial tool calls so no broken files are written, and prompts the model to write one smaller file per turn.
   - **Clear Error Messages:** Plain-English errors for wrong API key (`401`), empty balance (`402`), rate limit (`429`), and offline/no internet.
3. **Sandboxed Tools & Zero-Dependency Runtime (`tools.js`, `gameLauncher.js`):**
   - 4 tools only: `list_dir`, `read_file`, `write_file` (atomic, output-folder jail), and `run_tests`.
   - `run_tests` never calls `npm test`; it spawns Electron's own bundled Node (`ELECTRON_RUN_AS_NODE=1`, `node --test`, `shell: false`, 30s timeout, stripped env without `DEEPSEEK_API_KEY`).
   - **Run Generated Game** launches the pure-CommonJS desktop app directly via `--run-app <outputDir>` with isolated `userData` and zero `node_modules`.
4. **Deterministic Architecture Conformance Check + 1 Repair Round (`conformanceChecker.js`, `runReport.js`):**
   - Pure JavaScript (no LLM) checks every parsed use case, class, method, relation, state, transition, requirement, deliverable structure, and educational-game standard.
   - Writes `conformance_report.md` (with Before/After table, missing items, and honest "What This Check Cannot Prove"), complete `traceability_matrix.csv`, and `run_report.md` on every run.
   - Automatically triggers **1 targeted repair round** when any check is missing or tests fail.

---

## 2. Real Run Results & Honest Before / After Comparison

### A. Real Run #1 (v1 Baseline) vs. Real Run #2 (v2 Upgraded Agent)
Both outputs were produced by the agent with `deepseek-v4-pro` — **never hand-edited**:

| Metric | Real Run #1 (v1 Baseline) | Real Run #2 (v2 Upgraded Agent) | Change |
| :--- | :---: | :---: | :---: |
| Steps Used / Limit | `14 / 25` | `30 / 30` | +16 steps |
| Duration | `1m 48s` | `6m 19s` | +4m 31s |
| Input Tokens (Cache Hit / Miss) | `226,304` / `9,197` (**96.1%**) | `741,248` / `17,126` (**97.7%**) | **+1.6% hit rate** |
| Output Tokens (incl. thinking) | `16,803` | `39,667` | +22,864 |
| **Cost — Off-Peak Est.** | **`$0.0443`** | **`$0.1062`** | still ~1/9 of `$1` |
| **Cost — Peak Worst-Case** | **`$0.0886`** | **`$0.2123`** | still ~1/5 of `$1` |
| Automated Tests (`ELECTRON_RUN_AS_NODE=1`) | **20 / 20 passed** | **23 / 23 passed** (auto-fixed from 22/23!) | **+3 tests** |
| Conformance (original 42 checks) | **76.2% (`32 / 42`)** | **97.6% (`41 / 42`)** | **+21.4%** |
| Conformance (expanded 44 checks*) | **77.3% (`34 / 44`)** | **95.5% (`42 / 44`)** | **+18.2%** |
| Questions / Difficulties / Hints | `5` Qs · `0` levels · `0` hints | **`21` Qs · `3` levels · `21` hints** | huge jump |
| Inline SVG / Contrast / Score Screen / Admin Form | `0 / 4` | **`4 / 4`** | all fixed |
| OpenAPI / Proto / K8s / SQL DDL | `3` routes, thin proto, no K8s Service | **`7` routes, `8` RPCs/`16` msgs, Deployment+Service, `11–12` col SQL** | complete |

*\*Note: After playtesting Real Run #2, we added 2 new checks to `conformanceChecker.js` (shuffled options + SVG must not print `${answer}` before submission) and relaxed Requirement matching to include component names, giving 44 total checks.*

### B. Notable Live Behaviors Observed in Real Run #2
1. **Live Truncation Recovery:** On Step 1, DeepSeek hit `finish_reason = "length"` (`8,192` output tokens). The agent discarded the incomplete reply without writing any broken file and continued cleanly on Step 2!
2. **Autonomous Self-Repair of Failing Tests:** On Step 23, `run_tests` failed (`22/23 pass`). The agent edited `data/store.json`, re-ran tests (`22/23`), used `read_file` to inspect the exact failing question, fixed `data/store.json`, and passed **`23/23` (`exit=0`)** on Step 28!
3. **Why the 1-Round Conformance Repair Didn't Fire in Run #2:** Real Run #2 reached step `30/30` right when `conformanceChecker.js` finished scoring `97.6%` (`41/42`), leaving 0 steps for the extra repair turn. *(The 1-round conformance repair loop itself IS verified in `tests/agentLoop.test.js`.)* **Agent fix applied in Stage 2:** raised default `maxSteps` from `30` to `38` so future runs have room for the repair round while still hard-stopping at `$0.80`.
4. **Honest Playtest Findings on `sample_output/` (Real Run #2) — Fixed in Agent Prompt & Checker:**
   - In `renderer/app.js`, `renderVisual()` prints `${answer} = ${value}` inside the `<svg>` before the user clicks an option (spoiler), and `y="76"` on an `80`-high `viewBox` causes text to sit close to/below the box edge.
   - Answer options in `data/store.json` were rendered in fixed order (first option is often correct).
   - Per the rule *"never hand-edit generated output"*, `sample_output/` is left 100% genuine as generated; both issues are now fixed in `promptBuilder.js` and caught automatically by `conformanceChecker.js`.

---

## 3. Connection to Recent Research from Prof. Peng Liang's Group

All three arXiv links below were verified HTTP 200 OK:

1. **MAAD: Automate Software Architecture Design through Knowledge-Driven Multi-Agent Collaboration**
   - *Authors:* Ruiyin Li, Yiran Zhang, Xiyu Zhou, Peng Liang, Weisong Sun, Jifeng Xuan, Zhi Jin, Yang Liu (arXiv, July 2025)
   - *Link:* https://arxiv.org/abs/2507.21382
   - *Connection:* MAAD automates upstream software architecture design using structured roles and external knowledge. Our tool moves **one step downstream**: converting structured architecture docs and UML views deterministically into JSON (external knowledge) and generating tested, runnable desktop software plus consistent contracts.

2. **Using LLMs in Generating Design Rationale for Software Architecture Decisions**
   - *Authors:* Xiyu Zhou, Ruiyin Li, Peng Liang, Beiqi Zhang, Mojtaba Shahin, Zengyang Li, Chen Yang (arXiv, April 2025)
   - *Link:* https://arxiv.org/abs/2504.20781
   - *Connection:* Their study evaluates how LLMs reason about architectural decisions and generate design rationale using CoT and agent strategies. Our agent keeps `deepseek-v4-pro`'s thinking mode active (`reasoning_content` preserved across turns) and requires every generated `README.md` to explain the design adaptation rationale from cloud microservices to an offline desktop app.

3. **Designing LLM-based Multi-Agent Systems for Software Engineering Tasks: Quality Attributes, Design Patterns and Rationale**
   - *Authors:* Yangxiao Cai, Ruiyin Li, Peng Liang, Mojtaba Shahin, Zengyang Li, Aldeida Aleti, Chenxing Zhong (arXiv, November 2025)
   - *Link:* https://arxiv.org/abs/2511.08475
   - *Connection:* Their study analyzes quality attributes (QAs) and design patterns in LLM-based SE agents. Instead of complex multi-agent overhead that harms prompt caching and cost, our project deliberately chooses a **single-agent + deterministic verifier** pattern to optimize four QAs: **cost efficiency** (`$0.11–$0.21` vs `$1.00`), **safety** (output-folder jail, stripped env), **portability** (zero Python/Node/npm needed), and **verifiability** (`conformance_report.md`, `traceability_matrix.csv`, `run_report.md`).

---

## 4. Honest Limitations

1. **Static conformance checks are not formal proof:** Presence of classes, methods, states, and YAML/proto headers verifies traceability and structure, not deep correctness of every edge case.
2. **Playtesting is still required:** Automated checks caught missing `.option { color: }`, unshuffled options, and `${answer}` spoilers, but only a human playing the app confirms visual polish, spacing, and fun.
3. **Cloud NFRs cannot run offline:** Autoscaling, OAuth2, Vault, Istio, and PostgreSQL replication are captured in generated contracts/manifests (`openapi.yaml`, `internal.proto`, `sql/*.sql`, `k8s/*.yaml`), not executed inside the offline single-user desktop app.
4. **No bundled external compilers:** `protoc` and `kubectl` are not bundled inside the `.exe`, so `.proto` and K8s YAML checks are structural rather than compiler-verified.
5. **Local execution of AI-generated code:** Both `run_tests` and `Run Generated Game` execute model-generated JavaScript inside the user's chosen output folder (mitigated by output-folder jail, `shell: false`, 30s timeout, and stripped env without the API key).
