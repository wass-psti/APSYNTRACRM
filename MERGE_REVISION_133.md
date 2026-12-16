# APSYNTRACRM — new main + Revision 133 merge

## Sources and integration
- Base: `APSYNTRACRM-main (1).zip` (the new uploaded main).
- UI source: `APSYNTRACRM-Revision133.zip` (complete revision, not just the last overlay).
- Three-way merge of `frontend/app.js` used `frontend/app.js.before-board-title.bak` from Revision 133 as the pre-redesign reference. Eight conflict blocks were resolved, retaining newer notification, organizational reference, Teams department, session/loading, and Material Sourcing lifecycle code.
- Integrated the custom board presentation, menus, profile, item drawer, direct row-gutter hover, global header offset, light-blue row highlight, earlier board UI helpers and acceptance tests. Added compatible board RPC registrations and item-ID hydration without reverting newer caching code. Kept new main's global loading and deployment configuration. Retained newer shared dropdown lifecycle for noncustom board toolbar surfaces.
- Existing main files were not deleted. The original SQL tree (including migration manifest) is unchanged. No original package dependency or lockfile was changed. No node_modules from the old ZIP is included.
- The three SQL files from the older revision's active migration directory were deliberately placed in `supabase/migration-candidates/`, not registered in automatic replay, because their compatibility with the new production schema/ledger is unverified. The fourth SQL file was already a candidate and remains there. The old acceptance tests' references to these three SQL files were adjusted to their new location; assertions were not removed. Review and test candidates before any application.
- No production connection, GitHub push, deployment, or SQL execution was performed.

## Validation
- `npm run check`: PASS (including registered migration source hashes).
- Static ES module linking: PASS, 395 modules reachable by static imports of frontend/app.js. Dynamic import and runtime execution are not covered.
- CSS bundle source consistency: PASS (91 files).
- Revision board tests: 246/247 pass; original Formula column icon assertion fails.
- Selected main regression tests (14 files): original main 162/162; merged 153/162. Nine remaining failures include original RPC-count and older UI/markup/toolbar implementation expectations. The assertions were retained; functional parity is not certified. See list below.
- Full dependency installation, production build, full repository suite, live authenticated browser and migration replay were not performed. This is a merged source candidate, not a production-certified release.

### Failing selected-main assertions
- reviewed mutation and read RPC contracts remain disjoint
- modal renders named members, roles, owner crown and viewer-only revoke
- mentions remain a local text draft: no posts, notifications or network calls
- rendered board table preserves frozen record column and independent group scroll
- redesigned shared table preserves selection, readable empties and the single compact column control
- toolbar menu selector covers only the ordinary Person/Filter/Sort/Hide/Group controls
- toolbar integration delegates positioning and lifecycle to the shared manager
- board, group and column action menus stay in the delegated click hierarchy
- search suggestions retain input focus and original filtering with top-layer positioning

## Existing main files changed (16)
- `frontend/action-menu-experience.js`
- `frontend/app.js`
- `frontend/board/collaboration/invite.js`
- `frontend/board/collaboration/people.js`
- `frontend/board/columns/column-catalog.js`
- `frontend/board/crud/structure-admin.js`
- `frontend/board/inline/inline-items.js`
- `frontend/board/presentation/activity-ui.js`
- `frontend/board/presentation/group-counts.js`
- `frontend/board/presentation/group-rollups.js`
- `frontend/board/presentation/presentation.js`
- `frontend/board/presentation/toolbar-popovers.js`
- `frontend/board/presentation/window.js`
- `frontend/data.js`
- `frontend/foreground-overlay.js`
- `index.html`

## Added files (before this report)
197 files, comprising the older custom board source, its documentation/tests, and four SQL candidates.

## Use
Extract the full ZIP to a separate directory, or apply the overlay at the root of the exact new uploaded main. Do not run the historical board installers: integration is already included in app.js. Install dependencies using the new main lockfile and run the normal build and staging workflow. Do not execute candidate SQL until independently verified.
