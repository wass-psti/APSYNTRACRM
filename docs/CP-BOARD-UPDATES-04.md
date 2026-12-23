# CP-BOARD-UPDATES-04 — update management

The ordinary Board Updates drawer gains an action menu for each signed update.
Author text editing uses the existing plain and rich document validator and
retains the update identity, attachment bytes, recipient chips and replies.
The existing Board author/manager deletion rule is preserved; deletion removes
the discussion and cascades its social state, while registered item files and
private Storage bytes remain available through the existing item file lifecycle.

One update may be pinned per item by an existing Board editor. Pinning is a
desired state, not a blind toggle. A separate, bounded pinned projection keeps
old pinned updates above the ordinary chronological keyset page without
changing its cursor. Bookmarks are personal to each signed viewer (including
read-only members) and can be read in the drawer's Bookmarked updates filter.
Neither bookmarking nor sharing a link changes Board access.

Share links identify Board, item and full bigint update identity; the signed
target lookup works beyond the latest 50 posts, including after login. Deleted,
inaccessible or mismatched targets do not open. Clipboard failure offers a
selectable link. No new permissions, roles, external messages or runtime
dependencies are introduced.

## Acceptance
- One signed history projection, no per-row network calls, unchanged 50-row
  cursor and authoritative item count.
- Edit uses exact timestamp CAS and identical replay is a no-op; stale changed
  content is rejected and user draft retained.
- Pin and bookmark desired states are idempotent; bookmarks isolated per actor;
  reviewed bookmark FK follows group move and cascades on deletion, not copied.
- Delete explicit confirmation, existing authorization, single audit receipt;
  detached file bytes preserved and deleted post request cannot recreate a root.
- Signed owner/editor/viewer tests, desktop/mobile and light/dark browser
  operation, older link across sign-in, existing M1–M3 regressions, all 11 hosted
  checks and exact deployment hashes required before certification.

## Production migration receipt

The exact tested SQL was recorded once as `20261223214134_cp_board_updates_04.sql`. The source hash is `e4e598d9f98c56412a7c8f1a2594015f9b7c7e508317aba54a44da32358a895c`. All five function bodies matched production, the two original update rows and two file rows matched their preflight hashes, and the three Storage objects and existing policy/ACL hashes were unchanged. No production operational records were written during acceptance.
