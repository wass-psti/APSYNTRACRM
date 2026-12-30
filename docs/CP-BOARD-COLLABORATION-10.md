# CP-BOARD-COLLABORATION-10

## Scope
- Ordinary board column menus use the type-specific settings and contextual actions; Status-only actions remain Status-only. Existing signed restriction and duplication capability checks remain authoritative. Width controls remain available in supported non-ordinary menus; ordinary columns retain resize handles.
- Compact menu spacing and group/table border correction use the existing board stylesheet.
- Toolbar Save as new view opens a named shared-view manager. Views persist filters, sort, group, visibility/order/width, pinned columns and display options. Existing named view records remain intact. Only editors can create/delete, viewers can apply.
- Board discussion persists plain-text posts, threaded replies and author-only edits/deletions. It uses signed board-scoped RPCs, no direct table access, bounded pagination and idempotent creates. Unsupported attachment/email/reminder/schedule/reaction/rich-format features are not exposed as working controls. This pass does not provide realtime delivery; reopen or refresh the panel to load new messages.
- The new collaboration RPCs deliberately fail closed on protected boards or for actors with hidden-column projections. This prevents a saved view from disclosing restricted column identifiers or filter literals. The current board column access enforcement is unchanged.

## Deployment
Review and execute `sql/cp-board-collaboration-10/apply.sql` against the intended database before enabling this frontend. It is a manual, transactional migration (not an automatically deployed Supabase migration). It fixes the old view reader's unsupported `read` permission, preserves existing records and revokes direct client access to the saved-view table in favor of RPCs. The rollback rehearsal must be run using an authorized SQL connection; it creates transient fixtures and rolls back. No production apply is part of this PR.

The SQL was rehearsed against the production schema in a rollback-only transaction; result: `CP_BOARD_COLLABORATION_10_ROLLBACK_PASS`. This covered saved-view persistence, post/reply persistence, author-only edits, stale revision rejection, viewer write denial, cross-board denial and hidden-column projection denial.
