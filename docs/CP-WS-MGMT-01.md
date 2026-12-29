# CP-WS-MGMT-01 — Monday-style workspace management

Replaces the CP-WS-01/UX-04 workspace popover, details and configuration
dialogs with Monday's workspace flow. Only System Admins and Admins can add
workspaces, rename them or change their privacy, and they can open every
workspace.

## Who is an admin here

`private.ws_mgmt_is_admin(user)` is true for an active profile that is either:

- a **System Admin**: `profiles.platform_role = 'admin_general_manager'`, or
- an **Admin**: an explicit `apsyntra_crm_platform_roles.role = 'admin'` row for a
  workspace the person is an active member of.

The CRM Admin that every owner gets automatically in their own personal Main
Workspace does not count; otherwise every account would qualify.

## What changed

| Area | Before | Now |
|---|---|---|
| Sidebar | Search box above a workspace card with a "Connected workspace" line | Monday header: **Workspace** with `⋯` and search icons; `[tile name ⌄]` trigger and a `+` button (admins) |
| Search | Always visible | Opens from the header search icon; Esc or an empty blur closes it |
| Dropdown | "Workspaces" popover with cards that opened a details dialog | Anchored dropdown: search, **Pinned / Recent / My workspaces**, pin on hover, **Browse all**, **Add workspace** (admins). Choosing a row switches immediately |
| Browse all | Tabs plus details dialog | Monday modal: All / Recent, My workspaces (Owner / Member / Collaborator), **Create workspace** (admins), **Filter** popover (Membership, Privacy), 2-column cards with relation chip, Monday titles and empty states |
| Add workspace | Disabled | Monday "Add new workspace": live letter tile, name prefilled "New Workspace", Open / Closed with Monday's help text. Creates, then opens the new workspace |
| Edit workspace | Draft only, never saved | Admins: name and privacy, saved through `wm_ws_mgmt_update` |
| Manage workspace page | Title only | Chevron next to the title opens the workspace options menu |

Fonts and icons: Figtree for text and Poppins for titles (the CRM pair, same as
Monday), Monday's colour tokens and sizes, Lucide icons only. `pin`,
`chevron-up` and `chevrons-left` were added to the pinned Lucide 0.456 registry.
Light and dark themes, keyboard (arrows, Enter, Esc, focus trap) and phone widths
are covered. No inline `style` attributes (CSP `style-src-attr 'none'`): tile
colours are `.ws-m-tone-N` classes and the dropdown position is one rule in the
same-origin bundle stylesheet, removed on close.

## Server contract (migration `20261229200000_cp_ws_mgmt_01_monday_workspaces.sql`)

| Function | Who | What |
|---|---|---|
| `wm_ws_mgmt_directory()` | any signed member | Admins: every workspace; others: their memberships. Returns `isAdmin`, `canCreate`, `canManage`, and per row `relation`, `isMember`, `privacy`, `active`, `pinned`, `lastOpenedAt` |
| `wm_ws_mgmt_enter(target, expected)` | members; admins for any workspace | Admin not yet a member: refuses a stale `expected` (40001) first, then adds or reactivates an active membership (role `member`), records it in `private.ws_mgmt_admin_access`, then runs the existing `wm_ws01_select`. Records the recent list |
| `wm_ws_mgmt_create(name, privacy, request)` | admins | Wraps the idempotent `wm_ws01_create` |
| `wm_ws_mgmt_update(workspace, name, privacy)` | admins | Rename and privacy, audited |
| `wm_ws_mgmt_pin(workspace, pinned)` | anyone, for workspaces they can see | Personal pin |

Also: authenticated `EXECUTE` on `wm_ws01_create` is revoked, so creating from the
app goes only through `wm_ws_mgmt_create`. New private tables (RLS on, no grants):
`ws_mgmt_pins`, `ws_mgmt_recents`, `ws_mgmt_admin_access`, `ws_mgmt_events`.
"Open" privacy stays metadata; nobody joins a workspace by themselves.

Until the migration is applied, the frontend falls back to `wm_ws01_list` and
`wm_ws01_select`: the new dropdown and browser work for memberships, and the admin
controls stay hidden.

## Apply

1. Back up / confirm PITR.
2. Apply `supabase/migrations/20261229200000_cp_ws_mgmt_01_monday_workspaces.sql`
   as committed (one transaction; its last block checks the grants and rolls
   back on a mismatch).
3. Check:

```sql
select to_regprocedure('public.wm_ws_mgmt_directory()') is not null as directory,
       to_regprocedure('public.wm_ws_mgmt_enter(uuid,uuid)') is not null as enter,
       has_function_privilege('authenticated','public.wm_ws_mgmt_create(text,text,uuid)','execute') as admin_create_rpc,
       has_function_privilege('authenticated','public.wm_ws01_create(text,text,uuid)','execute') as old_create_rpc,
       has_function_privilege('anon','public.wm_ws_mgmt_directory()','execute') as anon_directory;
-- expect true, true, true, false, false

select p.display_name, p.platform_role
from public.profiles p
where private.ws_mgmt_is_admin(p.id)
order by 1; -- the people who will see every workspace and the + button
```

## Rollback

```sql
begin;
revoke execute on function public.wm_ws_mgmt_create(text,text,uuid),
  public.wm_ws_mgmt_update(uuid,text,text) from authenticated;
commit;
```

This removes admin creation and editing; the directory and switching keep working.
To undo admin memberships that opening a workspace created:

```sql
update public.workspace_members m set active = false
from private.ws_mgmt_admin_access a
where a.workspace_id = m.workspace_id and a.user_id = m.user_id;
```

## Tests

- `frontend/tests/cp-ws-mgmt-01.test.mjs` (directory parser, sections, browse
  filters, switcher, lifecycle client, migration, CSS/CSP), plus the updated
  workspace tests.
- `sql/tests/cp-ws-mgmt-01-disposable-setup.sql` +
  `cp-ws-mgmt-01-disposable-acceptance.sql`: PostgreSQL 16 with the shipped
  `ws01` create/select bodies. 11 checks: non-admin scope, create refused on
  both RPCs, foreign open refused, own switch, pin scope, admin sees all, stale
  request changes nothing, admin join-and-switch, create idempotency and name
  validation, rename/privacy, explicit CRM Admin, audit rows and grants.
