# CP-BOARD-IMPORT-PARITY-01A — existing Board import parity

## Scope and reference

Signed Monday.com ordinary-board import was inspected with a two-record synthetic CSV up to (but not including) final submission. The reference has three steps, group + unmapped-column choices, live mapping counts, Add/Skip/Update, and matching-key selection. The official reference ([Excel import](https://support.monday.com/hc/en-us/articles/360000219209-Import-files-from-Excel)) documents board-wide matching, insert-unmatched Update behavior, blank preservation and explicit clear, and row-level result export. New-board creation was inspected only to the upload entry and is separate.

## Candidate

- React/TypeScript/Lucide import header, upload panel and mapping counters mounted via the existing lazy Board React host. Existing detailed mapping/validation controller, signed services, focus trap, adaptive batching, and conservative recovery are retained. Theme-aware stylesheet loads only on import.
- Existing m143-v1 and m143-v2 writers gain opt-in `matches.scope="board"`; old callers and old recovery markers retain group-scoped behavior. The selected group is the insertion destination, not the matching boundary. Existing matches retain IDs and groups. Numeric and phone matching are available for mapped compatible fields.
- Explicit `<NULL>` is a present JSON null; missing/blank input omits the key. The existing signed column validator remains authoritative, including required-value rules. The prior recognizable Monday checkbox export convention remains intact.
- Exact same-value Update replay is reconciled as unchanged (receipt skipped) only after server verification of the original item revision, title and mapped cells. Changed items are never silently skipped. Stale/ambiguous identity fails atomically.
- CSV summaries expose source row numbers and verified status, never raw source cell contents. The preexisting row-exclusion and bounded recovery review are retained; a board-scope recovery marker retains only verified row numbers/statuses, not values.
- Existing CSV/XLSX support and 20,000 source-row cap remain; historical XLS and direct new-board creation are deliberately separate capability work.

## Release gate

The candidate SQL in `sql/candidates/cp-board-import-parity-01a.sql` is **not activated** by this commit. It must pass both existing disposable PostgreSQL signed-claim writers, browser layouts and recovery, and live function-shape/ACL comparison; then activate the identical tested candidate through the existing Supabase migration process and reconcile migration history before enabling the new frontend on main. Never merge the frontend before compatible DB activation. The production Worker must pass all 11 hosted checks and exact asset verification. No operational data migration, access change, or new database branch is authorized.

Tests include cross-group Update + unmatched insert, numeric/phone matching, blank versus explicit clear, exact replay no-op, skip, add-new, row outcome CSV, stale matches, unchanged signed grants, and interrupted batch recovery. Browser fixture uses synthetic data and simulated signed services; do not represent that alone as genuine signed production acceptance.
