# Revision 118 — Saved column description indicator

Apply this overlay over Revision 117. It does not replace the Revision 117 description editor or its write migration.

- Render a compact circled information icon beside the title of each visible custom column that has a nonblank saved description. The same metadata appears in each group header. Empty descriptions omit the indicator.
- Hover or focus shows the saved description itself in the existing charcoal board tooltip (above the icon when space permits). Click/tap also shows the tooltip. The accessible name starts with “Show column information.” Descriptions are escaped as text, and long descriptions wrap.
- Reserve room for the three-dot menu, keep title truncation, and exclude the icon from header drag. Canceling inline rename restores the header markup. Remove a detached indicator’s tooltip after a rerender.
- Batch-read metadata for ordinary board item snapshots, refresh and pagination; validate the board ID and eligible column IDs. Do not persist descriptions in local storage. The read request is explicitly registered as read-only in the data client. A confirmed save invalidates the board cache before refreshing the board. Unavailable or invalid metadata fails closed (no icons) without blocking board load.

## Database prerequisite (review required)

1. Validate and install the Revision 117 write migration `supabase/migrations/20261202033600_cp_board_column_description_v1.sql` in staging first, if it is not already installed.
2. Review and validate `supabase/migration-candidates/20261202054500_cp_board_column_description_read_v1.sql`. This is deliberately in the candidate directory, not the automatically applied migration directory. Register it in your migration ledger/manifest according to your deployment process after staging acceptance.
3. The new RPC is read-only, requires an active signed session and board view permission, checks the expected board revision and limits results to visible non-system, non-required custom columns of the selected ordinary active board. The previous manager-only write permission is unchanged. Neither operation changes cell values or Item IDs.
4. Verify on staging with a manager and a view-only account; save, refresh, edit and clear a description, check group headers and pagination, deny cross-board/unauthorized access, and verify missing RPC behavior. No direct production SQL execution or live database validation was performed here.

## Validation

- `node --test frontend/board/acceptance/*.test.mjs`: 180 passed, 0 failed (6 new tests, including safe rendering, signed metadata request contract, malformed/foreign metadata rejection, empty descriptions, integration source checks and migration guard assertions; existing static import linking test passed).
- Isolated Chromium fixture: real board table renderer, styles and tooltip controller; checked hover and focus, placement, sizing, long descriptions, empty description, Escape and detached indicator cleanup. Fixture uses sample descriptions, not production records.
- Live authenticated application, PostgreSQL execution, full production build and migration-ledger integration not tested.
