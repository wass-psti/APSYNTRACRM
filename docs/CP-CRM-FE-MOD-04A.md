# CP-CRM-FE-MOD-04A — Order Intake React foundation and registry migration

Baseline public main: 0ac8ccea94cf9600a5e8c3e56181da3df67d557f. Previous accepted Fund Tracker release: cb024d14b12cf97d265550c0c1319a57422a6ca9. Material Sourcing runtime closure remains separate.

## M1–M2 scope and contract inventory
The existing application shell, route parser, signed read state, operational registry client, native and historical editors, confirmation modal/PDF and delegated lifecycle/drag handlers remain authoritative. The active and archived sources remain distinct. Signed reads retrieve 100-record batches with identity and stale-response checks; tables display 50 (All Orders) or 25 (Search/Archived) per page. Preserve all filters, four sort modes, CSV, selection, bulk controls and loading/coverage indicators. Preserve original reported historical data, non-destructive corrections, decimal precision, separate native/historical and currency aggregates, unknown values, 8 confirmation currencies, three issuing entities, default 12% VAT and explicit zero. No new API or financial engine; no auth/database changes.

## M3 projection
One structured projection shared by existing native markup and future React view. Reuse existing filtering, sorting, paging and analytics modules. Dashboard projections cover the entire filtered dataset, not just recent orders. Tests use 909 synthetic historical records (not a claim about current live counts), exact fractional values, nulls, eight currencies, all filter/sort modes, selection and partial states.

## Remaining
M4–M6 route-local shared host, dashboard and table React presentation; keep operational controls and native fallback. M7 preserve existing filters, selection, paging and delegated native workflow board drag handlers. M8 commercial parity, M9 editor/confirmation/PDF interoperability, M10 browser/a11y/performance with 909 fixtures, M11 exact CI/merge/Worker delivery, M12 signed acceptance. No production certification until the applicable gates pass.

## M4–M6 — React host and presentation
A route-local, lazy React bundle uses the certified shared CRM runtime provider and React host adapter. React owns the dashboard and visible paginated registry table. Existing filters, navigation, bulk toolbar, page controls, workflow lanes/drag-and-drop, detail drawer, editors, confirmation modal and PDF remain controller-owned. The native renderer and React view consume the same structured projection and shared analytics/pipeline calculations. Partial reads remain native. A delayed bundle cannot replace an interacted-with fallback. Route, scope, snapshot or session changes prevent stale mounting. The Worker asset packager builds and includes the generated self-contained host bundle.

## M7–M10 — parity and acceptance
Existing delegated controls remain in place. React table rows preserve native data-action/data-oi-action selectors, record IDs, selection checkboxes, detail links and row menu structure. Native search, filters, sorting, pagination, CSV, workflow drag-and-drop, historical editor, confirmation and PDF are not reimplemented. The 909-record browser fixture checks 19 pages at 50 rows, 25-row search/archive pages, identity uniqueness, dashboard totals, eight currency buckets, missing-value behavior, responsive layout and controller modal interoperability.

## M11–M12 — delivery gates
The Order Intake pull-request workflow builds the React bundle and runs host, projection, domain, browser and disposable PostgreSQL tests. Production delivery remains gated on required checks, public-main merge, Worker asset fingerprints and actual authenticated production acceptance. No schema migration, new dependency, authorization change or financial-engine change is included.
