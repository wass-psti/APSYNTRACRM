# Revision 134 — Frontend performance and technical debt reduction

Baseline: APSYNTRACRM-main-Revision133-buildfix.zip. The new main's source and 485 registered migrations are retained. This is a targeted first performance pass, not a full startup or backend refactor.

## Changes
- `frontend/board/presentation/item-experience.js`: coalesces document pointer movement to one latest event per animation frame, cancels work when the scope is inactive or a render/scroll/resize invalidates the row, removes redundant permission and geometry calls, and writes the floating control only when its value changes. Row controls remain opt-in, and menu opening/actions still recheck the original authorization. Native row controls remain available. Direct gutter hover is preserved.
- `frontend/app.js`: extracts the exact active board scope predicate from `activeBoardLayout` so hover eligibility does not reconstruct columns, read layout preferences, or normalize layout. Avoids rewriting unchanged selection toolbar labels and titles. No new authorization authority or persistent cache.
- `frontend/board/presentation/window.js`: performs selection reconciliation only on initial mount and actual virtual window replacement; keyboard window advancement still reconciles selection. Repeated mounts dispose old listeners and pending frames.
- `frontend/board/presentation/toolbar-pin-columns.js`: reads all pinned header widths before writing offsets; only writes changed CSS custom properties.
- `frontend/board/collaboration/people.js`: does not recreate an identical tooltip when a pointer crosses child elements within the same anchor.
- `frontend/application-shell-dom.js`: avoids redundant breadcrumb text and aria-current writes on shell reuse. Keeps existing content replacement and avatar lifecycle unchanged.
- Four automated tests and isolated browser fixture added. No dependencies, CSS, database files, SQL manifests, or package scripts modified. No files deleted.

## Isolated Chromium benchmark
Used real headless Chromium with a 100-row synthetic fixture, loading the exact baseline/new item menu and virtualization modules and their dependencies (relative module import specifiers converted to data URLs because local page navigation is restricted). No signed sessions or production data. Five repetitions of 1,000 synthetic pointer events dispatched within one task; counts measured after the queued frame completed. Dispatch time is only time spent dispatching the burst, not full visual response time, actual mouse-event distribution, FPS, or complete CRM responsiveness. Median dispatch time: 15.9 ms baseline, 6.4 ms revised (59.7% lower); counts per burst: 2,000 -> 1 option calls and 3,000 -> 2 geometry reads. Direct gutter hover opened rows 0, 1, 0 correctly; row 2 remained blocked. Queued cancellation passed. Inactive scope: 2 option calls/3 geometry reads baseline -> 0/0 revised. Ten scroll events with unchanged virtual window: selection callbacks 10 -> 0; actual changed window callback 1 -> 1. These figures are deliberately not extrapolated to whole-app performance.

Reproduce with the isolated fixture at `frontend/tests/fixtures/revision134-performance.html` served by the development server. In the console, use `await revision134.burst()` and `await revision134.hover()`. Run `await revision134.virtual()` last, because it replaces the test DOM. This fixture has no CRM login or real data. For actual application profiling, use Edge/Chrome DevTools Performance (record slow interaction for 5–10 seconds), or the existing account settings performance sample if authorized.

## Validation
- `npm run check`: 86 JS syntax checks, POSIX shell check and migration SHA-256 verification passed (222 recovered + 263 forward migrations, 485 total; three applied-only archive files verified).
- Explicit syntax checks on all changed JS modules passed.
- `node --test frontend/board/acceptance/*.test.mjs`: 250/251 passed (four new tests passed). Original Formula preview assertion remains failing.
- Selected main suites (board-window, application-navigation-in-place, board-background-update, board-bulk-selection, interaction-performance, profile-avatar): 34/35 passed; the board-background-update source assertion about the modal/editor guard was reproduced on Revision 133 unchanged.
- Existing merge report's other failures remain outside scope; no claims of production readiness.
- Full Vite build not rerun here: pinned dependencies are not installed in this environment. User's prior R133 Windows build passed, but R134 requires its own build and authenticated testing.

## Deferred work and limits
No full signed application trace was available. CSS consolidation, startup lazy-loading/code splitting, broad DOM reconciliation, item-array indexing (requires robust mutation invalidation), network and memory profiling are deferred pending representative measurements. No changes to item drawer markup, selection color, menu markup, backend or permission checks. Exact visual parity of all app screens has not been independently verified. Existing production asset warnings are not fixed by this pass.

## Installation
Overlay archive contains only changed/added files at repo root. Apply over the exact Main + Revision 133 Build Fix. Or extract the full archive into a new directory to avoid stale files. Run `npm run check`, `npm run build`, then `npx vite preview`. If using a new directory, first `npm ci --include=dev`; restore only necessary local configuration without copying stale migration files. Never run candidate SQL just to fix a local manifest check. No database migration required.
