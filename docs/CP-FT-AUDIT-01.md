# CP-FT-AUDIT-01 — one activity history for Audit Logs

## Problem

"Audit Logs has to retain history of every activity conducted inside the
application" — but the history was split across two tables and the page read one.

| Written by | Into |
|---|---|
| Role Configuration RPCs (`fueltrans_role_assign_v1`), Station Manager RPCs | `public.fueltrans_audit_events` |
| A trigger on `fueltrans_tickets` (`private.fueltrans_record_ticket_event_v2`) — create, status change, assignment, archive, delete | `public.fueltrans_ticket_events_v2` |

Audit Logs read the first only, so every ticket claim, status change, resolution
and deletion was missing from the page that is supposed to be the record of them.

## Change

`supabase/migrations/20261216090000_cp_ft_audit_01_unified_activity_view.sql`
adds a read-only union view, `public.fueltrans_activity_v1`, over both tables,
newest first. Nothing is duplicated and no event payload is copied — the view
reads the existing tables in place, so there is one history and one retention
story rather than two.

Columns: `source` (`ticket` | `audit`), `id` (prefixed, unique across the union
for stable pagination), `workspace_id`, `occurred_at`, `actor_user_id`,
`event_type`, `action`, `subject`, `ticket_id`, `details`.

Ticket events get a readable `action` in SQL — `Open → Under L1 Review`,
`Ticket archived`, `Ticket created` — rather than leaving the browser to
reconstruct it from `before_state` / `after_state`.

### Security

The view is **`security_invoker = true`**, so each base table's own RLS decides
what a caller sees, exactly as today:

- `fueltrans_audit_events` → FuelTrans admins only
- `fueltrans_ticket_events_v2` → admins, or anyone who may view that ticket

The view grants nothing new, and `anon` is revoked. An admin sees both halves; a
non-admin sees only ticket events for tickets already visible to them. This was
verified by execution, not by reading (see Tests).

### Indexes

Neither table was indexed for "newest first in this workspace" — the existing
indexes are `(workspace_id, ticket_id, id desc)` and partial actor/target
indexes. Without a chronological index the view would sort the whole history on
every page, so the migration adds one to each table.

### Frontend

`frontend/fueltrans/activity-audit30.js` projects rows for the table;
`app.js` gains `auditPage30`. The page shows time, source, actor (resolved to a
name through the roster, shown by id when unresolved), event, detail and a link
to the ticket.

**If the view is not installed, the page falls back** to `fueltrans_audit_events`
alone and says so in a notice. Merging the frontend before applying the migration
degrades to today's behaviour rather than breaking — which matters here, since the
migration is applied by hand.

## Applying it

Additive only: no existing table, policy, function, trigger, index or row is
altered or dropped, and it is safe to re-run. One transaction; a failure rolls
back as a whole. The file ends with a six-column verification `select` — expect
one row, all `true`.

A step-by-step handoff for the Supabase SQL Editor is in the project doc
`claude/fueltrans-audit-activity-view-handoff.md`.

## Tests

### Executed against PostgreSQL 16

A throwaway database was built with stand-ins for the production objects — both
tables, their real RLS policies, `auth.uid()`, `private.fueltrans_current_role`
and `private.fueltrans_can_view_ticket` — and seeded with interleaved audit and
ticket events. Results:

| Check | Result |
|---|---|
| Verification row after apply | six columns, all `true` |
| Admin sees both halves, correctly interleaved by time | 5 of 5 rows |
| L1 who may view `tkt-1` only | 2 rows, **0 audit rows**, only `tkt-1` |
| Non-admin with no visible ticket | 0 rows |
| `id` unique across the union | 5 of 5 |
| `action` wording: blank falls back, archive, status transition | correct |
| Pagination non-overlapping across pages | 3 + 2, no repeats |
| `anon` may select | **false** |
| Re-run twice more | all `true` both times |
| Rows and policies after three runs | 2 audit, 3 ticket, 2 policies intact |

### Unit

`frontend/tests/fueltrans-activity-audit30.test.mjs` — 11 cases: missing-view
detection distinguished from a real failure (a 403 must **not** be swallowed as a
missing view), event labelling including unknown types, row projection, unresolved
actors shown by id rather than blanked, system events, blank-action fallback,
unknown source treated as administrative, legacy rows projecting to the same
shape, counts, the collection guard accepting the view while still refusing scope
and sort overrides, and a guard asserting the migration contains no
`drop`/`delete`/`truncate`/`update` and keeps `security_invoker`.

Suite: `node --test frontend/tests/fueltrans-*.test.mjs` — 152 pass.
