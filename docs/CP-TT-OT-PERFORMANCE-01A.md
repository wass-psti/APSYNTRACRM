# CP-TT-OT-PERFORMANCE-01A · TimeTracker OT read-path pilot

## Scope

Open the signed Overtime view directly from its bookmark rather than load the remembered Clock or other section and then load OT. Once in OT, omit unrelated department administration and OJT administration reads and the aggregate Overview and Log projections. Retain the signed OT, directory, attendance revision, identity, auto-clock-out, and shared-read contracts. The existing designated shared OJT path still receives the complete snapshot. Opening another section fetches the required projection before showing its data; Log shows loading instead of treating an OT-only snapshot as empty history.

No changes to SQL, RPC functions, roles, authorization, payroll calculations, clock-out policy, approval actions, or write receipts. The front end still checks the signed identity before accepting the snapshot. Background results cannot replace a different view, a different account or workspace, or a newer attendance revision.

## Evidence and acceptance

- Production baseline at main `060f479`: one foreground probe of the correct OT section observed 52 API requests within 6.9 seconds, including shared shell/notification activity. Not all 52 were initiated by OT. The existing OT SQL statement averaged 456.70 ms across 1,460 calls over the assessment window. Neither is a candidate latency measurement.
- Deterministic client regression tests compare full and OT-only reads for System Admin, IT Administrator, HR, Employee, and Supervisor, including unchanged OT record/capability, signed active attendance, revision and clock-out fields. System Admin and IT Administrator omit four RPCs per narrowed snapshot; no narrower server permissions were introduced.
- A before/after signed browser timing distribution, side-by-side production-role coverage, and a separate isolated SQL benchmark remain required for performance claims. This frontend pilot does not make the SQL function execute faster. Use browser counts, usable-view p50/p95, and SQL execution as separate measures; inspect both OT→Log/Clock transitions as well as direct OT entry.
- Qualify any SQL optimization as a separate change, using equivalent signed data and an isolated representative database. Do not load test production or change approval/attendance behavior to meet a latency goal.
