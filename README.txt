Revision 143A — scoped recovery context correction and source collection

Extract into C:\Dev\APSYNTRACRM-main. From that folder run:
& "C:\Program Files\nodejs\node.exe" ".\scripts\r143a-recovery.mjs" --apply

This replaces exactly one call inside configureBoardRecoveryHosts with
 db.context({expectedWorkspaceId:origin.workspaceId})
The existing bounded same-session retry remains authoritative. All actor,
workspace, route and profile checks remain. Exact V13F app.js and data.js
LF-normalized checksums are required. A backup is written to artifacts before
syntax validation and installation. On checksum mismatch use --collect; do
not overwrite current source with an older revision. To undo, restore app.js
from the backup path (only if no subsequent edits have been made).

Restart the local frontend if needed; test Trash and Archive in an authorized
ordinary board on the disposable local backend. This patch does NOT install a
missing RPC, enable group deletion of populated groups, or implement archiving.

For the complete lifecycle revision run the same script with --collect. It
collects source code only (board modules, app/data, migration manifest and SQL
matching relevant routines), not database records, env files or session tokens.
Review the resulting source directory for any hardcoded secrets before sharing.
The optional read-only SQL under supabase/tests/r143 inventories signatures and
metadata on the disposable local database, not production. No migrations are run.
