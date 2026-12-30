# CP-WS-DELETE-01 — Delete, restore and leave workspaces

Monday-style workspace options for System Admins and Admins, with Trash.

## Behaviour

**Options menu** (the chevron next to the workspace title): Browse all workspaces, Add workspace, Manage workspace, Rename workspace, Change type (Open / Closed), Leave workspace, Delete workspace. When an entry is not available it is greyed out, and a tooltip says why.

**Delete** (System Admins and Admins only):
1. A confirmation dialog appears.
2. The workspace disappears for everyone at once.
3. The admin lands back in another workspace and sees "“X” workspace has been deleted".
4. A toast says "We successfully deleted the workspace." with **Undo**.

**Trash** (Browse all workspaces → Trash, admins only): lists deleted workspaces with who deleted them and the days left, and a **Restore** button. Restore brings back exactly the members who had access when it was deleted.

**After 30 days**, a daily job (03:23 UTC) tries a permanent delete. A workspace that still holds records whose database links never auto-delete (audit, HR or order records, for example) is not force-deleted: it stays hidden and inaccessible, and Trash shows "Kept hidden".

**Leave** (any member) is refused:
- for Work Management;
- for your only workspace;
- for the last owner.

**Work Management** is protected: it can't be deleted or left, and its type can't be changed. It can still be renamed.

### How the soft delete works

Every part of APSYNTRA requires an *active* workspace membership. Deleting:
- deactivates the active memberships and remembers them;
- revokes pending invitations;
- clears session choices that point at the workspace.

Boards, app records and audit rows are untouched, which is what makes Undo exact. A delete is refused if any member would be left without another workspace.

The bootstrap-administrator membership guard gets one narrow exception: a membership in a workspace an admin has soft-deleted may go inactive. It comes back on restore.

## Apply (Supabase SQL editor, production `jtlusodorfnyzgyuewkz`)

Apply after `20261229200000_cp_ws_mgmt_01_monday_workspaces.sql`, which is already applied.

### Preflight
```sql
select to_regprocedure('private.ws_mgmt_is_admin(uuid)') is not null as ws_mgmt,
       to_regprocedure('private.apsyntra_bootstrap_workspace_membership_guard()') is not null as guard,
       to_regnamespace('cron') is not null as pg_cron,
       to_regprocedure('public.wm_ws_mgmt_delete(uuid)') is null as not_yet_applied;
-- expect true, true, true, true
```

### Apply
Run `supabase/migrations/20261230100000_cp_ws_delete_01_trash.sql` in full. It is one transaction and safe to re-run.

### Verify
```sql
select to_regprocedure('public.wm_ws_mgmt_delete(uuid)') is not null as delete_rpc,
       to_regprocedure('public.wm_ws_mgmt_restore(uuid)') is not null as restore_rpc,
       to_regprocedure('public.wm_ws_mgmt_trash()') is not null as trash_rpc,
       to_regprocedure('public.wm_ws_mgmt_leave(uuid)') is not null as leave_rpc,
       has_function_privilege('anon','public.wm_ws_mgmt_delete(uuid)','execute') as anon_delete,
       has_function_privilege('authenticated','private.ws_mgmt_purge_due()','execute') as browser_purge,
       (select count(*) from private.ws_mgmt_protected_workspaces) as protected_count,
       (select count(*) from cron.job where jobname = 'apsyntra-ws-mgmt-purge') as purge_job;
-- expect true, true, true, true, false, false, 1, 1
```

### Rollback
Nothing is deleted when the migration is applied. To stop automatic purges:
```sql
select cron.unschedule(jobid) from cron.job where jobname = 'apsyntra-ws-mgmt-purge';
```
Restore any deleted workspace from Trash, or with `select public.wm_ws_mgmt_restore('<workspace id>');` while signed in as an admin.
