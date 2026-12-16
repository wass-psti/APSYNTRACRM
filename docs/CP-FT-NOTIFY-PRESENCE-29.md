# CP-FT-NOTIFY-PRESENCE-29 — new-ticket notifications and real Sessions

## Problem

Two tables shipped with full RLS policies, indexes and a page to display them —
and no writer. `public.fueltrans_notifications` and `public.fueltrans_sessions`
were read by Notifications and Sessions, both of which rendered an empty table
because nothing ever inserted a row.

- **Notifications**: raising a ticket told nobody. The only code path touching the
  table was `markNotificationRead`, which could never fire.
- **Sessions**: the page listed raw `user_id` values from a table that was always
  empty, so it could not answer "how many people with access are online".

## Change

**No migration.** Both are writable under the policies already in production.

### Notifications

On ticket creation, the creator inserts one row per recipient. Recipients are the
engineers who could act on it (admin, L1, L2 — the claimant directory), minus the
person who raised it.

One row per recipient rather than a single `recipient_scope='all'` row, because
the update policy admits only `recipient_user_id = auth.uid()` — a broadcast row
could never be marked read by anyone, so the existing `markNotificationRead` path
would be dead on arrival.

The Notifications nav entry gains an unread badge.

The write happens in `afterInsert`, after the ticket is saved, and **every failure
is swallowed**. A ticket that exists must never be reported as failed because a
notification did not send, and the write is never retried automatically.

### Sessions

The mounted app records one session row per browser tab and refreshes
`last_activity` every 60 seconds while the tab is visible. The row is closed on
dispose.

Presence is derived from `last_activity`, **not** from a clean sign-out: a forced
tab close, a crash or a lost connection never sends a goodbye, so presence has to
expire on its own. Online = seen within 5 minutes; idle = within 30.

The page now groups by person — one person with three tabs is one person online,
which is the number being asked for — with name and FuelTrans role from the
roster, presence, last seen, and tab count. Individual session rows remain behind
a disclosure.

## Files

- `frontend/fueltrans/ticket-notify29.js` — new; message formatting, recipient rows.
- `frontend/fueltrans/presence29.js` — new; session state, per-person summary, labels.
- `frontend/fueltrans/supabase-client.js` — `insertTicketNotifications`,
  `startSession29`, `touchSession29`. Each validates an exact field set and the
  caller's own identity; neither accepts caller-supplied field sets.
- `frontend/fueltrans/app.js` — notify on create, presence lifecycle, Sessions page,
  unread badge.

## Limits worth knowing

- The notifications insert policy admits `admin`, `fueltrans`, `watchdog_employee`,
  `global_l1_support`, `local_l2_support`, `call_center_specialist` — **not** the
  client roles. A client-created ticket therefore notifies nobody. Same shape as
  the station-registry gap in CP-FT-STATION-SELECT-27, and deferred with client
  accounts for the same reason.
- `fueltrans_sessions` select admits the owner or an admin, so a non-admin sees
  only their own rows. The Sessions page is already administrator-gated.
- Presence covers people with the app open. Someone signed into APSYNTRA CRM but
  not in FuelTrans is correctly not counted.
- The collection guard (`collection-scope20.js`) permits no filter on
  `terminated_at` or `last_activity`, so the page reads the most recent sessions
  ordered by activity and classifies them in the browser. The guard was not
  loosened — it is a security control, and the page does not need it weakened.

## Still open: Audit Logs

Not addressed here. `fueltrans_audit_events` is written only by the Role
Configuration and Station Manager RPCs; ticket claims, status changes, resolutions
and deletions go to `fueltrans_ticket_events_v2` instead. "Every activity in one
place" needs one of: a trigger mirroring ticket events into the audit table, a
union view, or a browser-side merge of the two sources. The first two need a
migration. See the discussion on the pull request.

## Tests

`frontend/tests/fueltrans-notify-presence29.test.mjs` — 16 cases.

Notifications: message composition from a full and a sparse ticket, truncation to
the column budget, one row per recipient excluding the actor, the exact field set
the insert helper allows, duplicate and malformed recipients dropped, the
recipient cap, cross-workspace and unverified-actor refusals, and the empty case.

Presence: expiry from last activity at both boundaries, terminated sessions,
unparseable timestamps, several tabs collapsing to one person with the liveliest
tab deciding state, a person missing from the directory, malformed rows ignored,
and the label and last-seen wording.

Suite: `node --test frontend/tests/fueltrans-*.test.mjs` — 141 pass.
