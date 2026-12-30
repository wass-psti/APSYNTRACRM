# CP-WS-ACCOUNT-INVITE-06: create employee accounts from Teams

**Who:** platform System Admins who are also owners or admins of the workspace. In **Manage workspace → Teams → New employee accounts**, select **Add employee** and enter:
- full name
- work email
- department
- job title
- workspace role (Member, Admin or Viewer)

## What happens
1. The browser calls the Edge Function `apsyntra-account-invite` with the System Admin's session.
2. The function calls `apsyntra_account_invite_prepare_v1` *with the System Admin's own JWT*. SQL checks the caller, that the email has no account, that the department is valid, and the rate limit (50 per day per System Admin).
3. The function asks Supabase Auth to send its standard **Invite user** email. This is the only step that uses the server secret, which never leaves the Edge runtime.
4. `apsyntra_account_invite_attach_v1` (caller JWT) links the new, unconfirmed Auth user to the invitation.
5. The employee opens the email. The app shows **Set your password**, which uses the same safe flow as password recovery and never installs a session.
6. Opening the link confirms the email. The existing trigger calls `private.ws02_provision_main_workspace`, which now places the person in the invited workspace first:
   - membership
   - CRM tier (Admin → admin, Member → employee, Viewer → viewer)
   - TimeTracker Employee (where TimeTracker runs)
   - department, with an audit row
   - job title

   Everyone else's provisioning is unchanged.
7. **Resend** re-sends Supabase's email, at most once every 2 minutes. **Cancel** works only before the person accepts. The unconfirmed Auth user is deleted (it has no data), so the link stops working. If the delete fails, the user is blocked instead.

OJT interns keep using the shared OJT login.

## Setup (one time)
- Migration `20261230130000_cp_ws_account_invite_06.sql`, applied after `20261230110000`.
- Deploy the Edge Function `apsyntra-account-invite` with JWT verification on. It needs these secrets:
  - `WM_EDGE_ALLOWED_ORIGINS` (the site origins)
  - `WM_SUPABASE_SECRET_KEY`, or the default `SUPABASE_SERVICE_ROLE_KEY`
  - optionally `APSYNTRA_ACCOUNT_INVITE_REDIRECT`
- In Supabase Auth → URL Configuration, add `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/?auth_action=invite` to **Redirect URLs**.
- Check that the Auth email sender (SMTP) and the **Invite user** template are set.
