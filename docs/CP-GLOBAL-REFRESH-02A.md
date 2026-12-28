# CP-GLOBAL-REFRESH-02A — Shared refresh coordination

## Scope
Keep signed workspace, Board and application reads authoritative. Do not change
write contracts, roles, permissions, database schema, data, or the existing
30-second polling / 90-second Realtime reconciliation / 270-second local audit
bounds. Chatroom and IntraCom keep their existing per-user event handling.

## Reproduced baseline defects
On exact main 876ee08ea18a8d3af9e5c98bba08d487c18d8224:
- Twenty priority changes inside an unchanged 24-channel set opened 21 sockets.
- A visibility and focus transition started two initial reconciliations before
  the necessary post-subscription catch-up.
- A queued cross-tab role refresh was replaced by a later ordinary poll.
- A simulated HTTP 429 with Retry-After 60 seconds permitted 11 consecutive calls.
- The v2 binary-envelope decoder excluded Board broadcasts even though the
  existing signed Board subscription accepts the matching JSON event family.
- Browser-tab hints went directly to reconciliation rather than its single
  in-flight queue. Targeted broadcasts could reset the full polling deadline.

These are deterministic controller tests, not measured production CPU or
physical handset latency. Supabase's documented v2 JSON and binary broadcast
protocol is at https://supabase.com/docs/guides/realtime/protocol.

## Changes
Preserve the connection if the authorized channel set does not change.
Collapse cross-tab and Realtime hints into one 250 ms initial batch and bound
sustained hint dispatches to one per second; very large sets collapse into one
full signed reconciliation. Maintain the stronger queued refresh reason and
retain deferred work until a signed reconciliation succeeds. Resume after a
protected editor releases focus, without replacing an active draft.
Transient signed-read errors use capped exponential backoff and provider
Retry-After (up to five minutes), while explicit manual verification and user
writes remain available. Do not drop the authoritative reconnect catch-up.
Untrusted events remain hints, never source data.

## Acceptance
- Identical subscription set: one connection over twenty changes; actual set
  changes still reconnect. Two initial foreground reads become one.
- 100 cross-tab hints collapse into one read in Chromium at 390 and 1440 px;
  a deferred draft is retained and a later catch-up succeeds.
- No overlapping shared refresh: earlier signed read and queued hint remain
  serialized; stale scopes, hidden/offline windows and stop reject delayed work.
- 11 rate-limited attempts become one during the Retry-After window; automatic
  recovery succeeds, manual verification remains available.
- Existing signed Realtime, Board access, role freshness and native app
  regression suites pass. All 11 hosted release checks and exact assets must
  pass before declaring production certification.

## Next evidence gate
Trace each mounted app's actual data-refresh lifecycle and request count
separately (including Inventory, Order Intake, TimeTracker, Fund Tracker,
TradeLink, role configuration and Chatroom). The shared controller result alone
does not prove each application's own data is fresh. Measure paired idle and
active scenarios before changing any domain polling intervals or cache policies.
Keep the prior CPU safeguards and existing backend unchanged.
