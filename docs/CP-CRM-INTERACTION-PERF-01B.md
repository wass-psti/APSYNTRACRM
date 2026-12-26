# CP-CRM-INTERACTION-PERF-01B — TimeTracker Reports interaction

## Scope

TimeTracker's native Reports screen, not its signed read or payroll policy. There are no database migrations, new queries, permission changes, model training, or production-record writes. The related platform-wide interaction improvements are already deployed as PR #1851.

## Measured cause

A report search rebuilt every mounted row and the entire application synchronously. With a synthetic authorized snapshot of 860 attendance records (43 people over 20 days), that reproduced noticeable keystroke delays. Profiling isolated the work into repeated date-formatter construction and large report markup, DOM replacement, and post-replacement style/layout.

Formatter reuse alone was insufficient; a 50-row and then a 25-row pagination-only pilot also missed the strict input-latency gate in at least one paired sample. Neither pilot was promoted.

## Implementation

- Mount at most 25 report records at a time. All matching records remain accessible through the page controls; the current page resets on search/filter/sort changes.
- Totals, charts, leave and holiday calculations, and CSV export still operate on the **complete filtered result** using the existing signed snapshot and calculation functions.
- Keep the search field mounted while typing. Coalesce successive inputs into the latest query after 100 ms, with visible filtering feedback and a route/actor/workspace guard. Composition input is committed after composition completes.
- Reconcile the report output only, preserving the shared shell, field focus, and report table scroll. The unchanged native view is used as fallback if the report DOM shape is unexpected.
- Reuse fixed-locale, fixed-time-zone formatters without altering output or accounting rules.

## Acceptance

The dedicated browser script uses real app input/page/export handlers and native report rendering with synthetic data, no production RPCs. It blocks external requests, checks exact full row traversal, metrics, charts, report matching counts and downloaded CSV bytes against the deployed baseline, checks page reset, input identity, IME and stale-route handling, and requires p95 physical input-to-two-frame latency under 100 ms in desktop/mobile light/dark. A narrow search must settle in under 350 ms. The existing frontend/browser, signed database, release and 11 hosted verification gates remain intact.

The test proves the synthetic workload and code paths only; it is not a physical-device or live signed HR measurement.

## Eight paired comparisons — exact deployed baseline f69dc085

| Viewport/theme | Baseline p95, ms (two runs) | Candidate p95, ms (two runs) |
| -------------- | --------------------------: | ---------------------------: |
| 1440 / light   |               1734.9, 979.8 |                   30.1, 30.9 |
| 1440 / dark    |              1520.7, 1148.4 |                   31.1, 31.2 |
| 390 / light    |              1332.8, 1143.6 |                   30.7, 31.3 |
| 390 / dark     |              1471.4, 1037.0 |                   32.0, 32.2 |

All eight candidates passed. Across 224 candidate keystrokes, p95 per run ranged 30.1–32.2 ms; maximum individual sample 120.2 ms (single outlier reported, not excluded). Narrow query settlement ranged 145–335 ms. All 860 ordered record rows, report totals, charts, matching counts and 861-line exported CSV bytes were identical in all paired comparisons. Each candidate preserved input identity, IME end, page reset, and stale-route behavior.
