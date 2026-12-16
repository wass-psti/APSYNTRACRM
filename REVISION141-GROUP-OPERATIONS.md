# Revision 141 — Group operations and destination picker (staging candidate)

Baseline: APSYNTRACRM Main + Revision 140. All original registered migrations remain unchanged (222 baseline + 263 forward = 485).

## Frontend
- Excludes the custom picker from global search and input enhancements (`data-aps-search-native`, `data-aps-input-native`), preventing duplicate search adornments.
- Uses current signed catalog candidate IDs, excludes known protected/native boards, and checks actual destination eligibility through `wm_group_destinations_v1` on opening the board picker, not during startup. Shows colored initial tiles, focus and hover styles, full-name tooltips and keyboard/search controls. Real board-avatar images or private lock metadata are not fabricated; the current catalog does not expose these consistently.
- Duplicate items and Duplicate items & updates call `wm_group_operation_v1` directly from the group menu with the expected group revision. A missing backend generates an explicit activation error, not fake local success.
- Cross-board move requires source manager permission, a destination selected from server-verified IDs, user confirmation and a validated signed mutation receipt. The RPC itself rechecks authorization and compatibility; client filtering alone is not a security boundary.
- Mutation commits invalidate affected source and destination caches; no background polling interval or sync controller change.

## Backend candidate
`supabase/migration-candidates/20261212190000_cp_board_group_operations_v1.sql`

The migration is intentionally outside `supabase/migrations`. PostgreSQL was not available here. It is not registered or deployed and must pass disposable/staging execution and security review before production activation.

Operations are transactional. Duplicate active items, typed cell values, supported extended references and, if the R135 table exists, active subitems. The second mode also copies text updates with original attribution/timestamps, subject to the existing workspace-read EXECUTE contract. New item and group UUIDs are generated. Persisted group accent_color is copied, but the legacy group renderer still derives a visual tone from the group ID and local preview palette; exact visual color matching of duplicates is not guaranteed. Archived items/subitems are excluded from duplication. Generated Item ID values are skipped only when an enabled allocator trigger exists; otherwise the operation is rejected. Copy is inserted below its source; source revision advances to reject stale duplicate submissions.

Transfer preserves IDs and moves the entire group including archived records and text updates, within the same workspace. The first release requires manage permission on both boards, equivalent column definitions and identical membership user/role sets, and at least one group remaining in the source. No generated Item ID columns or unsupported types on transfer. Column IDs are mapped by matching names after schema verification. Source group-view preferences are removed for the transferred group. Both boards receive audit events and updated timestamps.

Groups containing file records or other unreviewed FK-linked records are rejected, rather than silently losing or exposing them. Max 200 items and 2,000 text updates per operation. Cross-board conversion between different schemas or membership audiences, attachment storage copy, full update collaboration parity, and persistent color UI are not implemented. The optional R135 subitem SQL is still a separate candidate. Existing authorization helper and current production schema must be verified. Additional relationships not represented by foreign keys require review before release.

## Validation
- `npm run check`: passed (88 JS syntax checks, POSIX shell syntax, 485 active migration manifest entries).
- Node board acceptance: 261/262 passed; six new R141 tests pass. Only the existing Formula-column preview assertion fails. Two historical group-menu test fixtures were updated for intentional changes to filtering and function boundaries; disabled defaults and prior R140 behaviors remain tested.
- New tests validate markup, opt-out, both RPC dispatch modes, destination permission and confirmation, missing backend, invalid receipts, cache invalidation source code, SQL guard source code. These are frontend/mock and static tests, NOT SQL execution tests.
- Chromium fixture navigation was blocked by administrator policy; actual browser rendering, keyboard behavior and production build were not verified here. No production database connection or mutation occurred.

## Staging acceptance gate
1. Use an isolated Supabase project/clone with no production data at risk. Review schema and deployed helper definitions; run the read-only prerequisite query in `sql/tests/r141-group-operations-preflight.sql`.
2. Apply only the candidate SQL in staging after review. Verify transactional creation and explicit authenticated-only function grants. If dependencies or existing contracts differ, stop and reconcile; do not bypass guards.
3. Create ordinary staging boards with identical schemas and membership; source needs two groups. Test empty group duplication, a populated group with custom cells, and duplication with and without text updates. Verify order, new UUIDs, original unchanged and source revision advancement. Test optional subitems only if their own migration has been validated.
4. Move a test group between compatible boards; verify source removal, destination insertion, original IDs, values, updates and audit events. Test denial for viewer, mismatched columns or memberships, protected board, cross-workspace board, last group, attachments, stale revision and repeated submission. Compare database row counts before/after rejected operations.
5. Test both Vite dev and production preview, including search icon, keyboard navigation, tooltip and duplicate options with an authenticated staging session. Confirm no extra requests at startup and no sync regressions.
6. Only after these pass, review migration manifest registration and production rollout separately. Do not run `supabase db push` with this unregistered candidate.

Install overlay over R140, `npm run check`, `npm run build`, `npx vite preview`, hard refresh. Existing package files and active database migrations are unchanged.
