# CP-BOARD-PROFILE-NOTIFICATIONS-20 — Boards email delivery

Independent, opt-in email preferences saved through a signed, revision-checked RPC. All seven supported settings are off by default; no historical backfill. The UI allows saving even when the transport is paused, reports that state explicitly, and keeps unsupported events disabled. In-app, desktop, account invitation and Auth preferences stay separate.

## Events and safety

Mentions (item updates/replies and board discussions), owned/followed item updates, own/followed-thread replies, primary-assignee changes, and explicit scheduled reminders. Reactions and unsupported product features do not send email. One queue entry per recipient/event, independently of in-app state. Personal mutes suppress activity; explicit reminders are exempt. A worker heartbeat gates capture; no queue backlog is generated while transport is unavailable. Before claim the worker rechecks opt-in, mute, active membership, ordinary-board access, item/update/reply existence and verified non-banned Auth email. Assignment must still target that recipient. Only a minimal generic message and a signed application navigation link are sent, never update content, board/item titles or attachments. The recipient still needs to sign in. No direct browser access to queue or worker APIs.

## Rollout

1. Apply `sql/cp-board-profile-notifications-20/apply.sql` (requires v19 and existing scheduled-update access helper). Then apply `worker_hardening.sql` before activating the worker. The fixture models the existing signed database contracts.
2. Deploy `apsyntra-board-email` with entrypoint `index.ts`, `handler.mjs`, and `../_shared/ws02d-smtp.mjs`; gateway JWT verification off **only for this worker**, which exchanges a short-lived, single-use challenge for a private session via a service-role-only RPC before any provider operation. No arbitrary send endpoint exists.
3. Apply `schedule.sql` for the production Supabase project; it provisions pg_net and one cron job each minute. Because managed pg_net may expose its transient queue to database roles, it receives only a 55-second one-time challenge; the exchange atomically consumes it and returns the two-minute worker session exclusively through the service-role RPC. A challenge cannot claim or finish mail. No persistent credential travels in pg_net or cron text. For a nonproduction project use the corresponding function URL, never the production URL.
4. Server-only transport settings:
   - Resend (preferred HTTPS): `APSYNTRA_BOARD_EMAIL_TRANSPORT=resend`, `APSYNTRA_BOARD_EMAIL_RESEND_API_KEY`, `APSYNTRA_BOARD_EMAIL_FROM` (verified sender); existing `RESEND_API_KEY` and `WS02D_MAIL_SENDER` / `APSYNTRA_INVITE_FROM` are supported as fallback.
   - SMTP: `APSYNTRA_BOARD_EMAIL_TRANSPORT=smtp`, `APSYNTRA_BOARD_EMAIL_SMTP_HOST`, `APSYNTRA_BOARD_EMAIL_SMTP_PORT=465`, `APSYNTRA_BOARD_EMAIL_SMTP_USER`, `APSYNTRA_BOARD_EMAIL_SMTP_PASSWORD`, `APSYNTRA_BOARD_EMAIL_FROM`. Existing invitation SMTP Edge secrets are supported; Auth SMTP credentials are not automatically exposed to Edge Functions. Port 587 is blocked by hosted Supabase Edge. SMTP requires verified TLS/authentication. If no selection is set, configured Resend takes priority, then SMTP. If neither is available, preferences persist but delivery is paused.
   - Never put credentials in Git, public clients, SQL logs, or issue/PR text.
5. Verify the cron job, worker heartbeat, private queue grants and signed preference RPC; verify actual sending with an authorized test account after configuring the provider. A provider submission is not confirmed inbox delivery. Never use employee addresses for synthetic tests.

## Queue behavior

Bounded claims use row locks and unique leases. Up to five attempts for safe retryable HTTPS results, exponential delay, stable provider idempotency key, 24-hour event age limit. Uncertain SMTP or interrupted claims are never automatically resent. Finished rows are retained 30 days. Provider errors and email addresses are not returned to clients or logged. A configured Resend transport is not proof of sender verification; 401/403 pauses the worker. Readiness is based on recent worker heartbeat and provider configuration/TLS-auth check, not on verified inbox delivery.

To pause dispatch independently of user settings, disable the named cron job and wait for any outstanding request/lease to finish; readiness expires after five minutes. No historical events are replayed after resumption.

## Tests

Disposable SQL fixture tests default off, revision conflicts, sign-in scope, cross-account isolation, independence, mute/opt-out recheck, assignment/reply/reminder capture, queue deduplication, leases, one-time challenge exchange and retries. Browser fixture tests independent toggles and bulk controls, paused status, rejected saves and persistence after reopening. Worker unit tests verify the trusted boundary and safe provider requests. Tests never contact a real email provider.
