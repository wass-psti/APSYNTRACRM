# CP-WM-INVITATION-WORKFLOW-01 — Workspace email invitation repair

## Root cause (confirmed against production, 2026-12-29)

"Invite people to Work Management" showed **"Invitation history is unavailable for this workspace."**

- The dialog (`frontend/workspace-ui.js`, `openInvites`) loads history through
  `WorkspaceInvitationManagementClient.list` → Edge Function `ws02d-manage` (`operation: 'list'`)
  → `private.ws11_list_invitations` + `private.ws02d_delivery_list`.
- Every piece is deployed: the tables, the RPCs and all three Edge Functions (`ws02d-invite`, `ws02d-accept`, `ws02d-manage`).
  The SQL feature flag is on (`enabled = true`, `advanced_roles_enabled = false`).
- Edge logs show `POST /functions/v1/ws02d-manage` → **403** for the reporting user.
- That user is an active `admin_general_manager` with CRM role `admin` in Work Management, so a board admin and owner of every board.
  `private.ws02d_sender_authorized` accepts only:
  1. a ws01 `owner` relation, or
  2. an advanced-role `admin` (flag off), or
  3. a bootstrap identity.
- **Work Management has no ws01 owner.** Only 2 of its 4 Admins/System Admins (the bootstrap identities) passed the check.
  For the others, `ws11_list_invitations` raised 42501, the Edge Function returned 403, and the UI showed the message above.
  The same check also blocked them from sending.
- The browser also reported a missing Edge route (404) as "denied". Every server refusal at send time
  (already a member, pending duplicate, rate limit) showed as "You cannot send invitations".

## Changes

| Layer | Change |
|---|---|
| SQL `20261229131000_workspace_invite_admin_managers.sql` | `ws02d_sender_authorized` also accepts `private.wm_is_workspace_board_admin(actor, workspace)`, the same Admin / System Admin rule as board ownership (#1903). The selected-workspace check, the active-member check, the existing branches, the private schema and the no-grant rule are all unchanged. |
| Edge `_shared/ws02d-trusted.ts` | Exact SQL refusal messages become a stable `code` in the error body (`INVITATION_MANAGER_REQUIRED`, `INVITATION_ALREADY_MEMBER`, `INVITATION_ALREADY_PENDING`, `INVITATION_RATE_LIMITED`, `INVITATION_FEATURE_DISABLED`, `INVITATION_RECIPIENT_MISMATCH`, `INVITATION_INVALID_OR_EXPIRED`). HTTP statuses are unchanged. Unknown errors stay generic. |
| `workspace-invitation-management.js` | 404 → 503 `INVITATION_BACKEND_NOT_DEPLOYED`. A 403 keeps the server reason. A changed selected workspace reports `WORKSPACE_CONTEXT_CHANGED`. |
| `workspace-invitation-client.js` | A definitive refusal code with its expected status surfaces as "No email was sent", not "outcome unconfirmed". |
| `workspace-ui.js` | Separate messages for each history failure, kept distinct from an empty history. Specific send refusals. The panel no longer sticks on "Loading invitations…" when history is off. |

Unchanged:
- issuance quotas (5 per sender per hour, 2 per email per day);
- duplicate-pending and existing-member refusals;
- acceptance bound to the recipient's verified email (`ws02d_accept`);
- one-time 24-hour tokens;
- board ownership;
- `apsyntra_workspace_people_v1`.

Registered and unregistered recipients use the same email. Registered people sign in and accept. New people request account access from the sign-in page, then accept once activated. The SQL only lets the matching verified email accept.

## Deployment (manual; nothing is applied by this PR)

### 1. Preflight (SQL editor, production `jtlusodorfnyzgyuewkz`)

```sql
select to_regprocedure('private.ws02d_sender_authorized(uuid,uuid)') is not null as sender_check,
       to_regprocedure('private.wm_is_workspace_board_admin(uuid,uuid)') is not null as board_admin_rule,
       to_regprocedure('private.ws11_list_invitations(uuid)') is not null as list_rpc,
       to_regclass('public.apsyntra_role_bootstrap_identities') is not null as bootstrap_table,
       (select enabled from private.ws02d_invitation_flags where id) as sql_enabled;
-- expect true, true, true, true, true
```

### 2. Apply the migration

Run `supabase/migrations/20261229131000_workspace_invite_admin_managers.sql` in full. It is one transaction and safe to re-run.

### 3. Deploy the Edge Functions (shared code changed)

```bash
supabase functions deploy ws02d-manage ws02d-invite ws02d-accept --project-ref jtlusodorfnyzgyuewkz
```

Keep `verify_jwt = true`, as now. No new secrets are needed. Existing secrets:
- `APSYNTRA_INVITES_EDGE_ENABLED=true`
- `APSYNTRA_INVITE_FROM`
- `APSYNTRA_INVITE_TRANSPORT` with SMTP settings, or `RESEND_API_KEY`
- `APSYNTRA_INVITE_APP_URL` (optional)

Note on the invitation link: the deployed shared code still falls back to `https://wass-psti.github.io/APSYNTRACRM/` when `APSYNTRA_INVITE_APP_URL` is unset. `main` falls back to `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/`. Set `APSYNTRA_INVITE_APP_URL` explicitly if a specific host is required.

The frontend works before step 3; it only loses the specific refusal reasons.

### 4. Post-deployment verification

```sql
-- Admins and System Admins of each workspace can now manage invitations; plain members cannot.
select w.name,
       count(*) filter (where private.wm_is_workspace_board_admin(m.user_id, w.id)
                          and public.current_workspace_id(m.user_id) = w.id) as admins_selected,
       count(*) filter (where private.ws02d_sender_authorized(w.id, m.user_id)) as managers,
       count(*) filter (where private.ws02d_sender_authorized(w.id, m.user_id)
                          and not private.wm_is_workspace_board_admin(m.user_id, w.id)
                          and not exists (select 1 from private.ws01_member_roles r
                                          where r.workspace_id = w.id and r.user_id = m.user_id
                                            and r.relation = 'owner')) as unexpected
from public.workspaces w
join public.workspace_members m on m.workspace_id = w.id and m.active
group by w.name, w.id order by 1;
-- expect managers >= admins_selected and unexpected = 0 (Work Management: 4 managers)

select has_function_privilege('anon','private.ws02d_sender_authorized(uuid,uuid)','execute') as anon_sender,
       has_function_privilege('authenticated','private.ws02d_sender_authorized(uuid,uuid)','execute') as auth_sender,
       has_function_privilege('anon','private.ws11_list_invitations(uuid)','execute') as anon_list,
       has_function_privilege('authenticated','private.ws11_list_invitations(uuid)','execute') as auth_list;
-- expect false, false, false, false

-- Regression: earlier fixes intact
select count(*) filter (where m.role is distinct from 'owner') as admins_missing_owner
from public.work_boards b
join public.workspace_members wm on wm.workspace_id = b.workspace_id and wm.active
left join public.work_board_members m on m.board_id = b.id and m.user_id = wm.user_id
where private.wm_is_workspace_board_admin(wm.user_id, b.workspace_id);           -- expect 0
select to_regprocedure('public.apsyntra_workspace_people_v1(uuid)') is not null as people_read,
       has_function_privilege('anon','public.apsyntra_workspace_people_v1(uuid)','execute') as anon_can_read;  -- expect true, false
```

Browser check, signed in as a CRM Admin who is not a bootstrap identity, with Work Management selected:
1. Open Invite people. History shows the list, or "No invitations are recorded for this workspace yet."
2. Invite an existing member. Expect "already a member… No email was sent."
3. Invite a new address. Expect "Invitation sent". It then appears as Pending.
4. Invite the same address again. Expect "pending invitation already exists".
5. Revoke it. It changes to Revoked.
6. As a plain member, history reads "…only workspace owners and admins can view it."
