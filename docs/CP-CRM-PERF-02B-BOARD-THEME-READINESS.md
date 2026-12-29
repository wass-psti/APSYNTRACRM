# CP-CRM-PERF-02B: ordinary Board stylesheet readiness

## Evidence

Signed production desktop on CP-CRM-PERF-02A still had 116.6 ms and 150 ms p95 frame intervals during populated Board navigation/search (82 and 85 intervals); one additional two-interval sample was too sparse. This is frame timing, not keystroke latency. The signed browser session was read-only; the Board search was restored. The last sustained disposable workload passed all three jobs, and all 39 push workflows passed for revision 2b90efca1cd8719b970c58bb3025db0f9997b009. Supabase's last-60-minute summary reported 3% average CPU, 40% RAM and peak 18 connections. The detailed CPU time series did not load, so the peak CPU percentage is unverified.

Local browser tracing of the existing 138-item, 12-column, 261-catalog synthetic full-entry fixture attributed the residual work to native styling/layout rather than application JavaScript: 3,256 ms UpdateLayoutTree, 831 ms Layout, and 111 ms FunctionCall in one traced desktop run. The Board-only essential and Monday stylesheets were parsed after the first large layout, triggering another 1,979 ms style recalculation. This trace is diagnostic, not a production elapsed-time benchmark.

## Candidate scope

Begin loading the same three existing Board-only style files in the same cascade order while the signed ordinary Board entry skeleton is visible. Wait up to 1.8 seconds for their readiness before the populated mount; failures/timeouts fall back to the existing stylesheet path. Re-check the signed route, actor and workspace after awaiting. Do not preload native or protected applications. Unload the styles on route exit. No changes to CSS rules, authorization, RPCs, operational records, database migrations or release checks.

An inactive-media preparation experiment was rejected: it did not reliably avoid the style/layout pass. The active stylesheet preparation above was the measured candidate.

## Controlled paired benchmark

Base: 2b90efca1cd8719b970c58bb3025db0f9997b009. Six alternating pairs per viewport, 24 runs total, using the real CRM entry/controller, actual Chromium with synthetic production-shaped records and modeled signed HTTP responses. No real credentials or production records. The fully styled, scroll-ready metric marks the next animation frame when all three Board stylesheet objects are ready and the rail is scrollable. The first raw DOM row is deliberately delayed until styles are ready; it is not evidence of a painted or correctly styled Board. Frame p95 is measured over a five-second sample and can hide isolated large stalls; report maximum interval separately.

| Metric (median) | Desktop base | Desktop candidate | Mobile width base | Mobile width candidate |
| --- | ---: | ---: | ---: | ---: |
| First raw DOM row (ms) | 152.6 | 605.4 | 200.8 | 429.9 |
| Fully styled, scroll-ready frame (ms) | 4,802.5 | 2,624.6 | 3,725.7 | 2,313.2 |
| Total long-task duration (ms) | 4,912 | 2,495 | 3,706 | 2,326 |
| Frame p95 (ms) | 2,891.5 | 33.4 | 91.7 | 25.1 |
| Maximum frame interval (ms) | 2,891.5 | 1,908.3 | 2,324.9 | 1,808.2 |

The fully styled frame improved 45.3% desktop and 37.9% mobile width, and all 12 paired comparisons improved. Worst candidate frame p95 was 50.1 ms. All 24 runs mounted one populated Board, 56 rows, identical per-width rail ranges and expected narrow pin behavior, with one each of the existing core signed read contracts and no record mutations. Optional existing reads varied with timing; do not claim exact total request equivalence. Large isolated stalls remain, and the local fixture is not a substitute for signed production desktop/mobile acceptance or physical mobile validation.

The final browser regression explicitly delays stylesheet delivery and checks all three are ready at the first populated mount, exact row and rail geometry, and theme removal on overview exit. Unit tests cover shared loaded links, failure, and finite timeout. Release only through required CI and exact hosted asset verification.

Exact final local candidate: 23 focused unit tests passed; both delayed-theme mount layouts passed (three ready styles, 56 rows, 2,211/2,947 px scroll range); eight visual/layout checks passed across 320, 390, 949 and 1440 widths in light/dark; four 250-row/50-update interaction layouts passed with p95 45.4–90.1 ms, no sidebar scans or history encodes. These are controlled local results; genuine signed CI and production certification remain required.
