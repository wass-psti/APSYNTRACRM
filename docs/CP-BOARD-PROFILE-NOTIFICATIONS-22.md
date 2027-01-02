# CP-BOARD-PROFILE-NOTIFICATIONS-22 — Microsoft Teams and Slack channel delivery

## Setup and use

Open Boards → Profile → Notifications and select Microsoft Teams or Slack in the System notifications header.

- **Slack:** In an organization-approved Slack app, enable Incoming Webhooks, add a webhook to the desired channel, and copy the generated `https://hooks.slack.com/services/…` URL. Follow [Slack's official incoming webhook guide](https://api.slack.com/messaging/webhooks). The URL is a credential, not a channel ID.
- **Teams:** In Microsoft Teams Workflows, create a workflow using the webhook trigger and post an Adaptive Card to the intended chat or channel. Use the **Anyone** authentication option only when permitted by tenant policy; this implementation uses the signed callback URL, not an Entra OAuth access token. Copy the current Power Automate callback URL under `*.environment.api.powerplatform.com`. See [Microsoft's Workflows webhook guide](https://support.microsoft.com/en-us/office/create-incoming-webhooks-with-workflows-for-microsoft-teams-8ae491c7-0394-4861-ba59-055e33f75498). Legacy Office 365 connector and arbitrary URLs are deliberately unsupported.

Paste the URL directly into the masked CRM field; do not post it in chat, commit it, or put it in a screenshot. Confirm authorization, select desired event types (default off), and choose **Connect and send test**. The worker runs once a minute. Refresh status and confirm the actual test message appears at the destination. Connected means provider HTTP acceptance, not proof of downstream rendering. A Teams workflow may accept a request yet fail in its downstream posting action; inspect its run history in that case. An error can be resolved by disconnecting and reconnecting with a valid URL. Each connection is personal and workspace-scoped; it sends to one chosen destination per provider. No OAuth directory sync, app installation, mailbox access, or chat history access is requested or implemented.

## Scope, persistence and privacy

Seven supported events, independent of email and in-app settings: mentions, owned-item updates, followed-item updates, replies to your update, replies in followed threads, primary-assignee changes, and explicitly scheduled reminders. No reactions, account/security notices, automation, or other unsupported event types are implied. Board mutes suppress external activity alerts except explicit reminders. Recipient and event access are rechecked before dispatch. No historical backfill. Only a generic fixed event label and the CRM root URL are sent; no board or item identifiers, titles, personal identifiers, authored content or attachments leave APSYNTRA. Only connect destinations authorized for these notifications. Multiple users may choose the same destination, and alerts are therefore intentionally generic.

Signed RPCs return only provider status, revision, event preferences and last test timestamp; webhook credentials are stored in Supabase Vault and removed on disconnect/replacement/deletion. Caller and workspace are verified by the existing signed profile actor guard. Worker functions require service role plus a short-lived single-use challenge exchanged for a private session. Queue claims use leases, generation checks, deduplication, bounded retry for explicit rate limiting, terminal ambiguity on network/server failures, and 30-day receipt retention. Revoked credentials mark connection as error. Disconnect invalidates unsent claims; an already in-flight provider request cannot be recalled. Secret rotation requires disconnect or new authorized callback. No provider response bodies, URL, or credentials are written to application logs. Provider-level/hosting infrastructure has its own telemetry and retention policies.

## Installation

1. Apply `sql/cp-board-profile-notifications-22/apply.sql` after CP20 and CP21, followed by `teams_callback_compat.sql` (generated regional shard, explicit HTTPS port 443, and trailing slash variants). It is a one-time migration for each project; the production migration is recorded by Supabase.
2. Deploy `apsyntra-board-channels` Edge Function with `verify_jwt=false` because it authenticates its one-time scheduler challenge using a service-role-only RPC; it rejects all other requests. It uses the managed Supabase server secret and does not require a new global provider token.
3. Apply `schedule.sql` for the production project after the Edge deployment. The job targets the production URL; for disposable development projects use their own project URL. Status becomes ready after a successful worker heartbeat.
4. Merge the PR and deploy the frontend using the existing pipeline. The connection UI gracefully reports unavailable signed service when the backend is absent.

## Validation

- Node worker tests: `node --test server/tests/board-channel-worker.test.mjs`
- PostgreSQL: run CP20 fixture, followed by CP22 `verify_fixture.sql` in the same disposable database. The Vault interface is mocked and no real provider URLs or messages are used.
- Browser: existing `cp-board-personal-profile-12-browser.mjs` fixture exercises masked setup, pending state, refresh, persistence, disconnect, and existing notification controls.
- Production acceptance requires a real authorized destination created by an organization administrator/user; verify both test messages in the external providers before opting into activity alerts.
