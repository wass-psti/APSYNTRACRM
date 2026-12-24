# CP-BOARD-UPDATES-05 — Scheduled updates, reminders and workspace feed

## Scope
- Schedule ordinary Board item updates (plain / existing rich text, explicit
  individual mentions). Schedule forms use Manila wall-clock time (UTC+08);
  PostgreSQL stores absolute timestamptz. Attachment scheduling is not part of
  this milestone: attachments can still be posted immediately.
- Personal update reminders are available to viewers and editors with current
  item view access. They become recipient-specific bell notifications at due
  time and link to the exact existing update.
- A workspace-wide signed Update Feed provides All, Unread, Mentioned,
  Bookmarked and Scheduled & reminders filters, keyset pagination, open-exact
  update links, personal mark-read/unread and undo. Feed includes accessible
  ordinary Boards, not native application data.
- Scheduled posts and reminders may be edited or cancelled before delivery.
  A changed item/Board membership or unavailable recipient causes an explicit
  failed schedule rather than silently publishing somewhere else.

## Durable delivery
One named pg_cron job runs every minute, selecting at most 25 due jobs with
transaction locks. A schedule uses an immutable client request ID, an
idempotent creation receipt, and revision compare-and-swap for edits/cancel.
The private worker revalidates the stored actor's active workspace membership,
effective role, Board membership, ordinary-Board exclusions and exact current
item scope. It intentionally does not mint a JWT or impersonate an active
browser session. The original genuine signed creation is durable authorization,
so closing the browser does not prevent delivery. Role revocation still does.

Root insert, explicit mentions, audit event and delivery receipt are atomic.
Pending retries do not duplicate published rows. No new public-table grants,
existing roles/RLS/access-policy changes, or dependency that blocks group
copy/move. Reminder state and Feed read markers are private per actor.
Only the new named Cron job is activated; unrelated jobs remain unchanged.

## Acceptance
- Exact disposable SQL and genuine signed browser: owner/viewer, future time,
  replay, stale edit, cancellation, due delivery twice, exactly one root/audit,
  actor/recipient revocation, personal reminder and Feed read state.
- Desktop/mobile in light/dark; one-click composer plus schedule, editable and
  cancellable scheduled entries, signed data, exact update deep link.
- No operational production test records, no separate Supabase branches,
  existing deployment/rollback procedure and all 11 hosted browser checks.
- Register the tested migration exactly once on existing production main, check
  the resulting Cron job and one successful empty run, reconcile the migration
  ledger and rerun all checks before merge.

## Production migration ledger
- Applied once to the existing production project as `20261224004543` after 65/65 candidate workflows passed.
- Exact candidate SHA-256: `2fd4ff6ca6e9cef0b04be96677cf6271422508dc9cfa15b708dcf6b382f925d0`.
- New scheduler only: `wm-board-updates-due-v1`, once per minute. Existing ten jobs, Board update bytes, membership and Storage fingerprints unchanged; no test records were created in production.
