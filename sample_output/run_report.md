# Run Report — Space Fractions

| Metric | Value |
| :--- | :--- |
| Status | `completed` |
| Model | `deepseek-v4-pro` (thinking: `low`) |
| Started | 2026-12-24T10:33:14.495Z |
| Finished | 2026-12-24T10:39:33.290Z |
| Duration | **6m 19s** |
| Steps Used | **30 / 30** |
| Input Tokens (Cache Hit) | 741,248 |
| Input Tokens (Cache Miss) | 17,126 |
| Cache Hit Rate | **97.7%** |
| Output Tokens (incl. thinking) | 39,667 |
| Total Tokens | 798,041 |
| Cost — Off-Peak Est. (USD) | **$0.1062** |
| Cost — Peak Worst-Case (USD) | **$0.2123** (hard cap: $0.80) |
| Automated Tests (`ELECTRON_RUN_AS_NODE=1`) | **PASS (23/23 passed, 0 failed)** |
| Repair Round Attempted | No |
| Conformance — Before Repair | **97.6%** (41/42) |

## Remaining Missing Items

- **[Requirement] NFR-1: Performance:** Missing code mapping for NFR-1

## Security Note

Generated tests ran via the bundled Node runtime (`ELECTRON_RUN_AS_NODE=1`, `shell: false`) inside the output folder only, with a timeout and without the API key in the child environment.
