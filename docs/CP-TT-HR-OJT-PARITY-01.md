# CP-TT-HR-OJT-PARITY-01 — HR OJT attendance parity

## Objective

Include signed OJT intern attendance in the existing TimeTracker HR Log, Reports, exports and derived counts while preserving HR's existing full attendance projection and all existing role capabilities.

## Confirmed source behavior

- System Admin and IT Administrator use the existing OJT administrative attendance read.
- Roles without full attendance access use the existing signed workspace shared-read projection.
- HR has full attendance access through the existing attendance projection, but is intentionally outside both of those OJT read paths.
- The existing `timetracker_shared_read_snapshot` RPC already returns a validated `internAttendance` projection for active TimeTracker workspace members. No server contract or database change is required.

## Implementation

1. Only the existing `HR` TimeTracker module role performs an additional call to the existing signed shared-read RPC during a full (non-Clock-only) snapshot.
2. The HR snapshot retains its current `log`, `overview`, employee directory, attendance write capability and OT capability fields. Only the returned `internAttendance` array is retained as `ojtSharedAttendance`.
3. The existing `timeTrackerLogRowsForSnapshot` projection merges those intern rows with HR's existing standard attendance rows. The existing Log, Reports, Calendar and CSV consumers continue to use this single projection.
4. A failed optional OJT read leaves HR's existing attendance view available and omits only intern rows. A Clock-only snapshot does not issue this additional request.
5. HR sees OJT rows as read-only in the ordinary Log; the existing System Admin / IT Administrator OJT correction controls remain available.
6. When the optional OJT read fails, Log, Reports and Calendar disclose that intern attendance is temporarily unavailable while retaining standard HR attendance.
7. Existing System Admin / IT Administrator and public shared-reader paths remain unchanged.

## Scope boundaries

- No new RPC, SQL function, migration, grant, role, permission, authentication, RLS or production database change.
- No change to attendance writes, OJT administration, GPS, auto-clockout, overtime, Clock identity, or employee directory behavior.
- No new dependencies.
- No gradient descent, backpropagation, training, retraining, fine-tuning, iterative weight updates or model-parameter modification.

## Milestones and acceptance

| Milestone | Deliverable | Measurable acceptance |
| --- | --- | --- |
| M1 | Role/read-path reconciliation | HR identified as the only role missing the OJT read path; existing RPC contract verified |
| M2 | HR signed read integration | Exactly one existing shared-read call for a full HR snapshot; no call in Clock-only mode |
| M3 | Unified attendance projection | HR standard attendance and OJT rows appear together in the common Log row projection used by Reports and exports |
| M4 | Failure isolation | Failed optional OJT read does not block the existing HR snapshot or hide standard attendance; Log, Reports and Calendar show a degraded-data warning |
| M5 | Regression coverage | HR success/failure, ordinary employee path, System Admin path and unchanged role routing covered |
| M6 | Release verification | Focused tests, full frontend CI, exact mainline merge, Worker deployment and hosted asset verification pass |

## Release disposition

This branch is a frontend-only candidate. Merge and deployment are contingent on exact-revision CI and hosted acceptance. Genuine signed HR account acceptance remains a separate operational confirmation if the available browser session is not an HR account.
