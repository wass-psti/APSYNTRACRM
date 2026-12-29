# CP-CRM-PERF-02A: ordinary Board mount geometry

## Evidence and scope

Production, signed desktop on the previous release exhibited 200.0 and 216.6 ms p95 frame intervals during populated Board navigation. The 138-item, 12-field shape is represented by a synthetic 138-item, 12-field, two-group fixture and a 261-board catalog. No production records or credentials are used in the benchmark. The browser trace identified a redundant full render after a matching saved group preference and synchronous geometry reads in sidebar sizing, horizontal rail, and frozen column / virtual window layout.

The candidate:
- Records authoritative group preference revisions while avoiding a full render if the saved value matches the current default. Actual changes have the existing render behavior.
- Skips repeat sidebar width measurements when its identity, nodes, viewport and collapse state are unchanged.
- Coalesces finite Board rail, pin and virtual-window geometry reads before dependent writes; stale scheduled work is cancelled on disposal.
- Preserves signed read/write contracts, authorization, group counts, selection, scroll range and native app behavior.

## Controlled paired benchmark

Exact base: 7eb2b981c86cb79f1756d528edb6a201e6e9b953. Six alternating pairs per 1440 and 390 CSS-pixel viewport, warmed overview to populated Board, real browser and modeled signed transport. Data shape is synthetic, not production. The timings are medians of six runs per arm, not guaranteed production timings.

| Metric | Desktop baseline | Desktop candidate | Mobile viewport baseline | Mobile viewport candidate |
| --- | ---: | ---: | ---: | ---: |
| First visible row in frame (ms) | 2543.1 | 1068.6 | 1535.8 | 370.3 |
| Total synchronous full render (ms) | 3899.2 | 241.5 | 3204.3 | 190.9 |
| Layout duration (ms) | 814.5 | 433.6 | 733.4 | 487.2 |
| 5-second frame p95 (ms) | 99.9 | 100.0 | 133.3 | 25.1 |
| Total long-task duration (ms) | 5945.5 | 4105.0 | 6970.0 | 3171.5 |

All 12 candidate runs mounted 56 rows with exactly one populated full render; the rail range matched the widest group. The desktop frame p95 remains borderline and is not a certified <100 ms live navigation result. The candidate reduces measured work without declaring the platform-wide performance milestone complete. Existing 250-row, 50-update interaction regression passes below 100 ms p95 across four desktop/mobile light/dark layouts (maximum 66.5 ms).

The new isolated full-entry regression certifies one mount on the matching preference response, exact scroll range, no new write RPC, and desktop/mobile pin behavior. The existing hosted deployment, required CI and rollback gates remain unchanged. Signed production and actual mobile runtime certification follow promotion.
