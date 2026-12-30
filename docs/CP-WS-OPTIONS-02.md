# CP-WS-OPTIONS-02 — Workspace options like Monday

## Behaviour

The ⋯ button on Manage workspace opens four options: **Rename workspace**, **Change type**, **Leave workspace** and **Delete workspace**. An option that isn't available is greyed out, and a tooltip says why. It used to list Dashboard, Teams and Settings (account settings).

| Option | Who |
|---|---|
| Add workspace | System Admins and Admins (unchanged) |
| Rename, Change type, Delete | An owner of that workspace, System Admins and Admins |
| Leave | Any member, except the only owner and anyone with no other workspace |

- **Type.** Open: every active member of the main workspace sees it in Browse all and can join as a member. Closed: by invitation. It used to be only a label.
- **Delete.** A workspace with no boards and no other members is deleted at once. Any other asks first. Both offer Undo and 30 days in Trash. An owner sees only what they deleted.
- **Work Management** can't be deleted, left, joined or have its type changed. Personal workspaces can't be joined.

## Apply (Supabase SQL editor), in this order

1. `supabase/migrations/20261230100000_cp_ws_delete_01_trash.sql`
2. `supabase/migrations/20261230200000_cp_ws_options_02_monday.sql`

Each is one transaction and can be run twice. On its first run the second file sets workspaces already labelled Open to Closed, so none becomes joinable without a decision.

### Check (every column should be true)
```sql
select to_regprocedure('public.wm_ws_mgmt_delete(uuid)') is not null as delete_ready,
 to_regprocedure('public.wm_ws_mgmt_leave(uuid)') is not null as leave_ready,
 to_regprocedure('private.ws_mgmt_can_join(uuid,uuid)') is not null as open_join,
 (select count(*)=1 from private.ws_mgmt_protected_workspaces) as main_protected,
 (select count(*)=1 from cron.job where jobname='apsyntra-ws-mgmt-purge') as trash_cleanup,
 not has_function_privilege('anon','public.wm_ws_mgmt_delete(uuid)','execute') as signed_in_only;
```

## Tests
- SQL: `sql/tests/cp-ws-options-02-disposable-*.sql` on an empty PostgreSQL 16.
- Browser: `node scripts/cp-ws-options-02-browser.mjs` (real app, fake server).
