# CP-CRM-FE-MOD-04A — Order Intake React foundation and registry migration

Baseline public main: 0ac8ccea94cf9600a5e8c3e56181da3df67d557f. Previous accepted Fund Tracker release: cb024d14b12cf97d265550c0c1319a57422a6ca9. Material Sourcing runtime closure remains separate.

## M1–M2 scope and contract inventory
The existing application shell, route parser, signed read state, operational registry client, native and historical editors, confirmation modal/PDF and delegated lifecycle/drag handlers remain authoritative. The active and archived sources remain distinct. Signed reads retrieve 100-record batches with identity and stale-response checks; tables display 50 (All Orders) or 25 (Search/Archived) per page. Preserve all filters, four sort modes, CSV, selection, bulk controls and loading/coverage indicators. Preserve original reported historical data, non-destructive corrections, decimal precision, separate native/historical and currency aggregates, unknown values, 8 confirmation currencies, three issuing entities, default 12% VAT and explicit zero. No new API or financial engine; no auth/database changes.

## M3 projection
One structured projection shared by existing native markup and future React view. Reuse existing filtering, sorting, paging and analytics modules. Dashboard projections cover the entire filtered dataset, not just recent orders. Tests use 909 synthetic historical records (not a claim about current live counts), exact fractional values, nulls, eight currencies, all filter/sort modes, selection and partial states.

## Original remaining scope (before implementation)
M4–M6 route-local shared host, dashboard and table React presentation; keep operational controls and native fallback. M7 preserve existing filters, selection, paging and delegated native workflow board drag handlers. M8 commercial parity, M9 editor/confirmation/PDF interoperability, M10 browser/a11y/performance with 909 fixtures, M11 exact CI/merge/Worker delivery, M12 signed acceptance. No production certification until the applicable gates pass.

## M4–M6 — React host and presentation
A route-local, lazy React bundle uses the certified shared CRM runtime provider and React host adapter. React owns the dashboard and visible paginated registry table. Existing filters, navigation, bulk toolbar, page controls, workflow lanes/drag-and-drop, detail drawer, editors, confirmation modal and PDF remain controller-owned. The native renderer and React view consume the same structured projection and shared analytics/pipeline calculations. Partial reads remain native. A delayed bundle cannot replace an interacted-with fallback. Route, scope, snapshot or session changes prevent stale mounting. The Worker asset packager builds and includes the generated self-contained host bundle.

## M7–M10 — parity and acceptance
Existing delegated controls remain in place. React table rows preserve native data-action/data-oi-action selectors, record IDs, selection checkboxes, detail links and row menu structure. Native search, filters, sorting, pagination, CSV, workflow drag-and-drop, historical editor, confirmation and PDF are not reimplemented. The 909-record browser fixture checks 19 pages at 50 rows, 25-row search/archive pages, identity uniqueness, dashboard totals, eight currency buckets, missing-value behavior, responsive layout and controller modal interoperability.

## M11–M12 — delivery gates
The Order Intake pull-request workflow builds the React bundle and runs host, projection, domain, browser and disposable PostgreSQL tests. Production delivery remains gated on required checks, public-main merge, Worker asset fingerprints and actual authenticated production acceptance. No schema migration, new dependency, authorization change or financial-engine change is included.


## Final implementation and production acceptance — 2026-12-08

**Disposition: COMPLETED — M1–M12 implemented, merged, deployed, and accepted.** This record supersedes the original remaining-scope heading above.

### M4–M10 — React migration and parity

- Route-local React host and generated bundle integrated through the certified shared CRM host and existing runtime provider.
- React owns the dashboard and visible registry table. The existing controller continues to own route state, signed reads, filtering, sorting, pagination, selection, CSV, workflow drag-and-drop, details, editing, confirmation, and PDF actions.
- Native renderer/fallback remains available; stale route, session, workspace, snapshot, and interaction guards are preserved.
- Historical and native data remain separate. Decimal precision, explicit zero, null/unknown values, original currencies, and existing commercial calculations are preserved.
- No backend API, database migration, authentication, authorization, role, or financial-engine change was introduced.

### M10 — verified test evidence

- Order Intake reference regression run 47878375206 passed: 103 tests passed, 0 failed.
- Both workflow jobs passed: order-intake and historical-database.
- Real Chromium React acceptance passed for dashboard, All Orders, Search, and Archived at 1440, 768, and 390-pixel viewport widths in light and dark themes.
- 909-record fixture acceptance traversed all 19 pages and confirmed 909 unique record identities; 50-row All Orders and 25-row Search/Archived page sizes were preserved.
- Confirmation interoperability passed, including stale-revision rejection, PDF-byte generation in the disposable fixture, and preservation of the originating route.
- CSS delivery bundle and real Chromium stylesheet equivalence checks passed.

### M11 — merge and production delivery

- PR #1190 merged into public main; merge commit: e9952d458b3b2f7434cfaa3531d0167cb2b329b3.
- Application release revision deployed: ce0a7df199f06fc80e77bc98c73dcb8c23b58bc6, a descendant of the merge commit.
- Main production workflow run 47895413235 passed: all seven PostgreSQL jobs and the frontend release job succeeded.
- The existing apsyntracrm Cloudflare Worker deployment succeeded. Hosted production asset reconciliation passed against the exact checked-out main commit.
- The release package contained 740 exact public asset fingerprints. The generated Order Intake React host was built at 348,661 bytes and included in the package; the production hosted-asset comparison passed.
- Repository visibility remains public.
- No runtime, development, or optional dependency was added or changed. Only the build:order-intake-react package script was added.

### M12 — authenticated production acceptance

Read-only checks were performed in the existing signed-in production Chromium session. No production record was created, edited, archived, restored, or deleted.

| Production view | Verified result |
|---|---|
| Dashboard | React root mounted; 909 of 909 orders loaded; 4 metric cards; 10 recent rows; 7 pipeline categories |
| All Orders | React root mounted; 50 rows on page 1 of 19; 50 unique identities; 13 columns; filters and selection controls present |
| Archived | React root mounted; 2 archived QA records; 2 unique identities; 13 columns; confirmation and selection controls present |
| React bundle | Loaded from the deployed Worker using the CP-CRM-FE-MOD-04A cache key |
| Browser alerts | No alert/error elements reported in the inspected production views |

The live dashboard preserved original historical figures: PHP 42,495,406.27 across 163 valued orders, USD 185,352.889 across 18 valued orders, and 728 unknown-currency records excluded from currency aggregation. No VAT or FX conversion was inferred.

### Scope and inference-only constraints

- No schema migration, production database write, API contract change, authorization expansion, or unrelated architectural rewrite.
- No gradient descent, backpropagation, training loop, retraining, fine-tuning, model-parameter update, or training dependency was introduced or executed.
- Existing inference-only execution architecture remains unchanged.

### Separate observation — not an Order Intake blocker

At the inspected 837-pixel production browser width, document-level horizontal overflow was traced to the existing global CRM top bar: its top-actions region exceeds its available width. The Order Intake table itself remains contained in its 525-pixel horizontal-scroll region; the 1,378-pixel table is internally scrollable. No global shell change was made because it is outside this implementation's scope.

**Final result:** CP-CRM-FE-MOD-04A is complete. No further implementation phase is required to close this scope.
