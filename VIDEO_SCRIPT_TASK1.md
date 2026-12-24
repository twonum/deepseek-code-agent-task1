# YouTube Video Script — Task 1 Demo (6 to 8 Minutes)

**Target length:** ~7 minutes 00 seconds
**Speaker:** Muhammad Taha Saleem (short, clear, easy sentences — speak calmly)
**Before recording:**
- Copy your DeepSeek API key to clipboard **before** starting (never show Notepad; keep it hidden as dots).
- Create a brand-new empty folder: `E:\LiangTask1\test_output\video_run`.
- Record **after 3:00 PM PKT** or on the weekend (off-peak cost is only ~`$0.10`!).
- Close personal tabs and turn on Windows **Do Not Disturb**.
- Open `https://github.com/twonum/deepseek-code-agent-task1` in your browser and File Explorer at `E:\LiangTask1\app\dist\`.

---

## Shot List Table (Time | What I Click | Exactly What I Say)

| Time | What I Click / Show | Exactly What I Say |
| :--- | :--- | :--- |
| **0:00 – 0:35** | Show GitHub README (`https://github.com/twonum/deepseek-code-agent-task1`) and scroll to `docs/architecture.svg`. | "Hello Professor Liang. My name is Muhammad Taha Saleem. This is my submission for Evaluation Task 1. The task asks for a simplified Code Agent using DeepSeek V4 Pro, delivered as a double-click Windows `.exe`. No Python is required on the target PC." |
| **0:35 – 1:15** | Keep `docs/architecture.svg` on screen. Point mouse to **Parsers**, **Agent Loop**, **Cost Guard**, and **Sandboxed Tools**. | "I studied three Claude Code projects: `claude-code`, `how-claude-code-works`, and `claw-code`. From them, I kept a simple agent loop: Plan, Generate, Test, Conformance Check, and one Repair Round. First, two normal code parsers turn both Markdown files into JSON. That uses zero LLM tokens and works for other architecture files too — not just Space Fractions." |
| **1:15 – 1:50** | Show the **4 tools** box and **Cost Guard** box in the diagram. Briefly show `app/src/agent/tools.js` or stay on diagram. | "The model only gets four tools: `list_dir`, `read_file`, `write_file`, and `run_tests`. There is no general shell tool. For safety, file tools only work inside the output folder and block `..` escapes. `run_tests` runs `node --test` using Electron's own bundled Node, with a 30-second timeout and no API key in the environment. Before every API call, the cost guard checks worst-case peak pricing so the run stops before crossing 80 cents." |
| **1:50 – 2:30** | Double-click `Simplified-Code-Agent-Portable-x64.exe` in `E:\LiangTask1\app\dist\`. Paste your API key (keep hidden as dots!). Select `Architecture_Documentation.md`, `Architecture_View.md`, and empty folder `video_run`. Open **Advanced Settings** briefly, then close it. | "Now I double-click the portable `.exe`. It needs no Python, no Node.js, and no npm. I paste my official DeepSeek API key here. It stays in memory only and is never saved to disk. I select both input files and an empty output folder. Under Advanced Settings, it uses `deepseek-v4-pro`, low thinking effort, a strict 80-cent cap, and 38 max steps." |
| **2:30 – 4:10** | Click **Run Agent**. Watch live log, cache hits, tokens, and cost meter. *(Tip: speed up the middle file-writing steps 2x when editing, then return to 1x when `run_tests` and conformance run.)* | "I click Run Agent. First, it parses the two Markdown files into JSON with zero tokens: 13 PlantUML blocks, 4 scenes, 4 use cases, 4 classes, 3 states, and 7 deliverables. Now DeepSeek V4 Pro writes each file one at a time. Because the system prompt and parsed JSON stay fixed at the front, DeepSeek's disk prompt cache hits over 95 percent of the time. If a reply ever gets cut off, our truncation recovery throws away partial tool calls so no broken file is written. Look at the cost bar at the top right — it stays around 10 to 20 cents, way below the one-dollar limit." |
| **4:10 – 4:45** | Point mouse to **`run_tests PASSED`**, **`Conformance check`**, **`run_report.md`**, and open `video_run` in File Explorer. Briefly open `conformance_report.md` and `traceability_matrix.csv`. | "At the end, the agent runs the generated tests inside `ELECTRON_RUN_AS_NODE` — no npm needed. Then our deterministic conformance checker inspects every use case, class, method, relation, state, requirement, and deliverable without calling the LLM. It writes `conformance_report.md`, a full `traceability_matrix.csv`, and `run_report.md`. If anything is missing, it runs one automatic repair round." |
| **4:45 – 5:10** | Briefly show `openapi.yaml`, `internal.proto`, `sql/`, and `k8s/` inside `video_run`. | "Along with the desktop app, the agent created complete architecture artifacts: OpenAPI routes and schemas, a proto3 contract, PostgreSQL DDL tables, Kubernetes Deployment and Service YAML, a Dockerfile, and a README explaining how the desktop app adapts the microservice design." |
| **5:10 – 6:25** | Return to Code Agent window and click **Run Generated Game**. Show: **Intro scene** → **Main Menu** (difficulty dropdown) → **View Help** → **Play Game** (show SVG picture, click **Hint**, answer 1 right + 1 wrong, click **Pause** then **Resume**, finish game) → **Game Over** stars & feedback → **Scores** screen → **Admin** add/edit form. | "Now I click Run Generated Game. It launches directly using the `.exe`'s bundled Electron runtime. Here is the animated intro scene, then the Main Menu with three difficulty levels. Let me open Help, then start the game. Every question has an inline SVG picture and a Hint button. I can pause and resume cleanly without breaking the timer. At the end, we see stars, feedback, and the saved best score. On the Scores screen, past scores persist in local JSON. In the Admin screen, a teacher can add, edit, or delete questions using a simple form." |
| **6:25 – 7:00** | Show `REPORT.md` briefly (or return to GitHub README). | "Let me end with honest limits. Static conformance checks prove structure and traceability, not every logic edge case or visual polish. You still need a human to playtest the UI. Also, cloud features like OAuth2 and autoscaling are documented in contracts, not executed offline. Thank you very much for your time, Professor Liang! All links are in the description." |

---

## How to Record Screen and Voice on Windows

### Option 1 — OBS Studio (Recommended, Free, Best Quality)
1. Download and install free **OBS Studio**: https://obsproject.com/
2. Open OBS -> under **Sources**, click **`+`** -> **Display Capture** -> OK (select your monitor).
3. Under **Audio Mixer**, make sure **Mic/Aux** moves when you talk (adjust slider so it stays in the green/yellow zone).
4. Go to **Settings -> Output -> Recording**: set **Recording Format** to **`mp4`**.
5. Click **Start Recording**, do the demo, then click **Stop Recording**.
6. Find your `.mp4` file in **File -> Show Recordings** (usually `C:\Users\<You>\Videos`).

### Option 2 — Built-in Windows Snipping Tool (Fast, No Install)
1. Press **`Win + Shift + R`** to open Snipping Tool screen recorder.
2. Select your full screen area.
3. Click the **Microphone icon** at the top so your voice is recorded.
4. Click **Start**, do the demo, then click **Stop** and save the `.mp4`.

---

## How to Upload to YouTube as Unlisted

1. Go to https://studio.youtube.com/ and sign in with your Google account.
2. Top right: click **Create -> Upload videos**.
3. Drag your `.mp4` file in.
4. **Title:** `Simplified Code Agent (DeepSeek V4 Pro, Portable .exe) – Space Fractions Demo | Task 1`
5. **Description:** paste your GitHub repo link (`https://github.com/twonum/deepseek-code-agent-task1`) and Release `.exe` link at the top.
6. Select **"No, it's not made for kids"** -> click **Next** -> **Next** -> **Next**.
7. Under **Visibility**, choose **Unlisted** *(anyone with the link can watch, including Prof. Liang, and it stays hidden from public search)*.
8. Click **Save** and copy the YouTube link. Test it in an incognito window before emailing!
