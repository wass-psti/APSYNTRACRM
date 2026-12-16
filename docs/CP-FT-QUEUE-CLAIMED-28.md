# CP-FT-QUEUE-CLAIMED-28 — claim scope in Ticket Queue; My Claimed Tickets retired

## Problem

**My Claimed Tickets** was a second list page that ran the same query as Ticket
Queue with one extra condition: `assigned_l1 = me OR assigned_l2 = me`. It could
answer "what do *I* hold" and nothing else — there was no way to ask who holds a
given ticket, or to see one engineer's workload, without opening tickets one by
one. The queue's search box matched ticket text only, so typing an engineer's name
returned nothing.

## Change

Ticket Queue gains a **claim scope** control, and My Claimed Tickets is removed
from the navigation.

Scopes: *All Tickets*, *Claimed — any engineer*, *Unassigned*, *Claimed by me*,
and each engineer by name.

The search box now also matches engineer names. Typing `merv` returns tickets whose
text matches **and** tickets Mervin holds — a match widens the search rather than
replacing it. Combined with a scope, the widened search is AND-ed with the scope.

- `frontend/fueltrans/queue-claimed28.js` — new. Scope vocabulary, the claimant
  directory, name matching, the PostgREST clauses and their merge.
- `frontend/fueltrans/queue-view26.js` — `defaultListFilters()` carries `claim`.
- `frontend/fueltrans/refresh-policy25.js` — `my-claimed` dropped from `AUTO_ROUTES25`.
- `frontend/fueltrans/app.js` — nav entry removed, `allowRoute` branch removed, the
  control rendered in the queue filter bar, scope applied to the page and count
  queries, heading and empty state reflect the scope.

### Identity, not names

`assigned_l1` / `assigned_l2` hold user IDs. Names are resolved in the browser
against the Role Configuration roster (`public.fueltrans_role_roster_v1`) and sent
as IDs, so matching is exact and no name is denormalized onto the ticket row. The
directory is restricted to `CLAIMING_ROLES` (admin, L1, L2), enabled members only.

### Old links keep working

`my-claimed` stays a known route and redirects to Ticket Queue with the scope
preset to *Claimed by me*, so existing hash links and bookmarks land somewhere
sensible instead of the dashboard.

## Query shape

PostgREST cannot carry two `or` parameters, so an existing text-search `or` becomes
a term of a single `and`.

| Input | Result |
|---|---|
| Scope only (`mine`) | `or=(assigned_l1.eq.X,assigned_l2.eq.X)` |
| Scope only (`unassigned`) | `and=(and(assigned_l1.is.null,assigned_l2.is.null))` |
| Text search + scope | `and=(or(…text…),or(assigned_l1.eq.X,…))` |
| Text search matching a name | `or=(or(…text…),or(assigned_l1.in.(X),…))` |
| Neither | query returned unchanged |

## Notes

- `fueltrans_role_roster_v1` returns `email` only to admins, so email matching works
  for admins and name matching for everyone else. Client roles cannot read the
  roster at all; for them the control is not rendered and the queue behaves as
  before. The refusal is cached per workspace so it is not retried on every page.
- `restrictToClaimant()` in `queue-view26.js` is left in place with its tests; it is
  no longer on the queue path.

## Tests

`frontend/tests/fueltrans-queue-claimed28.test.mjs` — 14 cases: directory
restricted to enabled claiming roles, malformed roster, two-character minimum for
name search, scope normalization refusing an engineer scope with no engineer, the
clause for each scope, refusal when identity is unverified, non-UUID rejection,
single-term `or` vs `and`, no two `or` parameters, widening vs narrowing, both
together, the untouched no-op, and scope labels.

`fueltrans-queue-view26.test.mjs` updated: it asserted the nav entry and the
`allowRoute` branch that this change removes.

Suite: `node --test frontend/tests/fueltrans-*.test.mjs` — 125 pass. Full frontend
suite: 5,717 pass, 10 failures all pre-existing on `main` (React builds and missing
dependencies, unrelated to FuelTrans; verified by re-running them on a clean tree).
