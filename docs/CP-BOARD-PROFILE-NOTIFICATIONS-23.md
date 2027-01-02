# CP-BOARD-PROFILE-NOTIFICATIONS-23 — Provider-hosted OAuth

The notification connection controls initiate real provider authorization, not a manual webhook form. The CRM's own app registrations are required. Do not reuse another company's OAuth client ID, and never put secrets in the repository or browser.

## One-time administrator configuration

### Microsoft Teams
1. In [Microsoft Entra admin center](https://entra.microsoft.com/), register a Web app named APSYNTRA Boards Notifications. Select accounts in any organizational directory (work/school tenants), matching the `organizations` authorization endpoint.
2. Register this **Web** redirect URI exactly:
   `https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/apsyntra-board-channel-oauth/teams`
3. Under Microsoft Graph **delegated** permissions, add `Team.ReadBasic.All`, `Channel.ReadBasic.All`, and `ChannelMessage.Send`. The OAuth request also asks for `offline_access` for notification delivery and refresh. Grant consent as required by your organization's policy. Do not add broad application permissions.
4. Create a client secret; save its **value**, not the secret ID, directly in Vault.
5. After user authorization, select a standard channel in a joined team. Notifications are posted as the authorizing user's Microsoft account; this does not install a bot or support private/shared channels or personal Microsoft accounts.

### Slack
1. At [Slack apps](https://api.slack.com/apps), create an app from scratch for APSYNTRA Boards Notifications.
2. Enable Incoming Webhooks and configure OAuth & Permissions with the `incoming-webhook` bot scope and the following exact redirect:
   `https://jtlusodorfnyzgyuewkz.supabase.co/functions/v1/apsyntra-board-channel-oauth/slack`
3. If distributing across workspaces, enable the appropriate app distribution and approvals. Slack prompts the user to select a destination during OAuth; the server retains the resulting webhook, not the OAuth access token. No user manually copies a URL.

### Supabase Vault
Create four named secrets directly from the authorized project's Vault dashboard. Never disclose secret values in chat, PRs, logs or screenshots.

| Secret name | Value |
|---|---|
| apsyntra_board_oauth_teams_client_id | Entra application (client) ID |
| apsyntra_board_oauth_teams_client_secret | Entra client secret value |
| apsyntra_board_oauth_slack_client_id | Slack client ID |
| apsyntra_board_oauth_slack_client_secret | Slack client secret |

The public read RPC reports only provider configuration readiness; it never returns the secrets. The project registration is separate from CRM login / Supabase Auth providers.

## Deployment
- Deploy the new `apsyntra-board-channel-oauth` Edge Function (public callback, validates single-use signed-session-bound state; target operations use one-use signed tickets).
- Deploy the updated `apsyntra-board-channels` Edge Function with its shared OAuth module before the additive SQL migration.
- Apply `sql/cp-board-profile-notifications-23/apply.sql` after CP22 and its Teams compatibility patch.
- Merge the PR and deploy the CRM application. OAuth redirects return to the originating board; opening the self Profile automatically resumes Notifications using the return hint. Signed RPCs determine actual connection status, not callback query parameters.
- Connect, authorize, choose destination, wait for provider test acceptance, and explicitly enable the desired event types. Disconnect removes the locally stored credential; revoke app access at the provider if desired.

Existing CP22 webhook connections and email/in-app settings are preserved. The worker does not backfill events. It sends only generic event alerts and CRM links, respects personal board mutes (except explicit reminders), and avoids retrying an ambiguous delivery. OAuth app credentials and Microsoft tokens stay server-side in Vault. Token rotation is lease-scoped.

## Validation
`node --test server/tests/board-channel-oauth.test.mjs server/tests/board-channel-worker.test.mjs server/tests/board-email-worker.test.mjs` uses synthetic provider replies. The existing profile acceptance workflow now includes the signed OAuth UI and disposable SQL fixtures. Live provider consent and message delivery require the above organization-owned apps and a real authorized account; synthetic tests do not certify real-world delivery.
