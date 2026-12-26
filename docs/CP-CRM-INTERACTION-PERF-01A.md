# CP-CRM-INTERACTION-PERF-01A — populated Board and shared editor input responsiveness

Baseline: production main `60108491084ec5cc22d10e73ec84329290727d75` (M10E live). Production sizing was read-only and aggregate-only: 316 nonempty boards, median 8 items, p90 250.5, largest 4,950 active items, 33,612 total. No operational rows were copied into tests.

## Measured root causes

1. Ordinary board render repeatedly calls `expectedCellValue` for every custom cell. That scans the full values array each time. The 4,950×12 synthetic lookup took 8.44 seconds; one render-local first-receipt map took about 104 ms on the same fixture. Six alternating 1,000×12 pairs returned exactly the same sum; median old 742.91 ms, indexed 16.25 ms. The map never participates in signed CAS custody or is reused across a snapshot. Generated Item ID ordinal key and status definition lookup are hoisted out of the row loop.
2. The global body/html relational CSS selectors make Chromium invalidate the full document during editor mutations. Six keys with 250 mounted rows, 316 sidebar boards and two existing rich updates spent 2,579 ms in style recalculation; an isolated diagnostic removing only body/html relational selectors reduced this to 1.94 ms. Removing only the reference selector family, the other bundle family, or only the Board sheets did not resolve it. Disabling styles entirely was a diagnostic only, not the solution. Equivalent presentation-only marker attributes now replace all nine root-scope predicates, retaining specificity and declarations. The observer checks only relevant app subtrees and direct overlay attributes; not every input or history subtree. No new permissions.
3. The Updates drawer rebuilt every rich history card and its callbacks whenever draft state changed. Memoized history and callbacks retain receipts, filter, action locks and permission dependencies, but do not rebuild the unchanged history for each character.
4. Each signed badge batch used a DOM query per item, including offscreen records; now one visible badge index per batch, existing version/scope checks preserved. Sidebar navigation skips unrelated app/editor mutations. Enhanced Board search updates input immediately, coalesces heavy rendering after a short pause, preserves current caret, IME and scoping, and defers when another editor/modal owns focus.

## Preliminary browser comparison (not a claim about all devices)

Real Chromium on the isolated cloud computer, actual Board entry/controller and generated React host, synthetic records, full Board CSS and shared observers. Input-to-next-painted-frame proxy: keydown through two animation frames. 24 key samples per layout.

| Scenario | Baseline p95 | Candidate p95 |
|---|---:|---:|
| 2 updates, no populated grid | 32.7 ms | 32.2 ms |
| 250 mounted rows, 2 updates, shared enhancers | 418.0 ms | 35.8 ms |
| 250 mounted rows, 50 rich updates (8 paragraphs), 316 sidebar boards, shared enhancers | 486.0 ms | 44.5 ms |

The last candidate activated the drawer in 10.4 ms; baseline 286.6 ms. Exact text/record projection verified. Diagnostic removed rules only to isolate the cause; candidate retains every CSS declaration using explicit scope flags.

## Release gate

- Actual synthetic browser fixture: 250 rows x 12 fields, 50 rich cards, 316 board sidebar, desktop/mobile and light/dark, exact input, no history normalization per key, no sidebar query on unrelated DOM edits, accurate nine marker transitions and no writes while typing.
- Browser p95 <100 ms, total style work <250 ms for 24 keys; maintain existing full-cell editing, no fan-out, existing signed scope, rich updates and attachments, all 11 hosted checks. Evaluate low-power/other app paths subsequently; do not claim all-app latency eliminated from this Board fixture alone.
- No new model, training, SQL, production data, authorization, background timer, dependencies or release changes. Search delay is a foreground input debounce, not polling.
