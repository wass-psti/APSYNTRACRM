# Revision 114 — Dedicated Item ID settings (staged database activation)

Base: complete Revision 113 with every preceding overlay applied. This overlay replaces `frontend/app.js` and `frontend/data.js`, among other files; do not overwrite independent main-branch changes without merging. Formula is not included in this revision.

## Architecture

The logical UI type is `item_id`. The physical database `data_type` remains `number` with a server-controlled `config.item_id_v1` marker, preserving existing signed readers and numeric imported cells. A private allocation registry stores the exact number and an independent monotonically increasing ordinal for each item/column pair. Allocation locks a counter row; uniqueness constraints are per column, not global. Existing valid numbers are preserved without renumbering. Custom keys use the ordinal (ordered by creation timestamp, then UUID, at adoption), not a visible row position or imported ID. New numeric IDs begin at the maximum existing number + 1; new custom sequences continue after existing records. Prefix and display settings are column-wide; changing them changes the displayed custom key, not the underlying number or ordinal. The friendly URL is an access-checked CRM item deep link using the stable UUID, not a new custom-key URL resolver.

## Frontend installation

1. Back up the source and database. Apply this overlay to a **staging** copy of Revision 113.
2. Review the included migration with the database administrator and test it on a disposable restored database. **Do not execute it in production until the staging checks below pass.** It is a candidate, not a deployed or executed migration.
3. On staging only after migration activation, use Add column > More columns > Item ID (or search Item ID in the quick picker). For the imported `Item ID (auto generated)` Number column, open column options > Settings > Activate as Item ID, select ID number, and Apply setting. Existing positive unique integers are preserved. Empty cells will be assigned IDs. Adoption is explicit and transactionally rejected for duplicate, noninteger, negative, out-of-range or foreign values; no automatic conversion by name.
4. Reopen Settings > Customize Item ID column. Use ID number or Custom key, enter a prefix (1–8 allowed characters) and leading zeros (0–12), choose copy mode, Apply setting. Refresh to verify persistence. The source does not use a local storage fallback.

## Mandatory staging acceptance before production

- Verify live function and table contracts (particularly `wm_board_schema_mutate`, `private.wm_board_config_session_active`, `work_board_access`, `work_board_log`, the numeric cell schema, and the current board recovery writers). Production state has not been accessed.
- Confirm migration applies atomically and signed API schema cache refreshes. Confirm authenticated manager may create/adopt/configure, viewer cannot, anon cannot, another workspace cannot read or write, and stale board revision rejects. Test signed API receipts and audit records.
- Snapshot all existing numerical IDs for the selected column and compare before/after adoption. Confirm duplicates or noninteger values roll back the entire operation. Verify partial/empty boards and archived records. Concurrently create items with two signed sessions and compare unique IDs and ordinals. Test reorder, archive/restore and deletion, cloning/import, board deletion and recovery in the same staging database. Verify no changes to TimeTracker or other protected modules.
- Test both initial board hydration and additional pages with custom key mode, search/filter/sort, Excel export, URL copy/navigation, browser CSP, mobile, authenticated startup and fresh login.
- The adoption backfill takes table-level locks on board items and cell values to avoid a race with existing insert writers. Schedule in low traffic; review lock impact and deadlock handling. Existing ordinary operations are unaffected when no Item ID column is active, except for the added trigger checks.
- Cross-board moves and removal/conversion of an active Item ID column are deliberately blocked pending a recovery and cross-board allocation contract. Clone/import/cascade delete paths that explicitly modify protected cells may fail closed; these paths require staging validation. No production deployment is claimed.

## Verification performed

- Node: all 149 existing board acceptance tests plus 10 new Item ID tests, including the complete static frontend module-link regression test.
- Chromium isolated fixture: both display modes, invalid-prefix disabling, live previews, leading zeros, copy radio selection, mocked Apply callback and dismissal.
- No PostgreSQL server or authenticated CRM staging session available: migration execution, actual RPC authorization, concurrency, full browser startup and production build remain untested. The SQL assertions in the test file verify source guards only; they are not database execution tests.
