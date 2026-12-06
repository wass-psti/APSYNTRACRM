# CP-TT-OT-OVERNIGHT-01D.4.4 — Authenticated operational acceptance and 18-finding register

## Scope and release boundary

This checkpoint adds authenticated, disposable Chromium acceptance for the existing TimeTracker overtime UI and signed RPCs. It does not add a production migration, change authorization policy, change the attendance model, or alter production attendance/request/audit rows. The browser fixtures use isolated GoTrue/PostgREST actors and a disposable PostgreSQL database.

The repository remains public. No gradient descent, model training, fine-tuning, parameter-update loop, or training dependency is introduced.

## Production baseline inspected read-only

Project migration ledger: 403 recorded migrations. The cumulative exact-minute migration is already applied as `20261205153336_cp_tt_ot_cumulative_exact_minutes`; this checkpoint does not reapply it.

Current TimeTracker production snapshot:
- 83 overtime requests; 72 Approved.
- 187 audit events; zero null audit actors; immutable audit trigger enabled.
- 27 approved requests are bound to attendance; all 27 resolve to an attendance record; no duplicate attendance-record binding.
- 2 approved requests have explicit interval timestamps; 70 approved requests remain unplaced.
- Zero active overlapping interval pairs.
- The old day-unique indexes are absent. `tt_ot_duration_record` is a non-unique lookup index.
- The active cumulative worker helper iterates all eligible approved duration requests, orders intervals, rejects ambiguous/overlapping sequences, binds each request to the selected attendance record and sums all minutes. It does not use the former one-request `LIMIT 1` behavior.
- The cumulative cutoff function computes the 9-hour threshold plus the approved cumulative minutes; the individual request limit remains 1–480 minutes.
- Three 30-second scheduler jobs are enabled. Four sessions were observed in OVERTIME; each had 480 approved minutes and a cutoff equal to its 9-hour threshold plus 480 minutes, with no recorded session error.

The 70 unplaced approved historical requests are intentionally not assigned guessed timestamps. They require administrator review and entry of the actual historical start time before interval-based reconciliation can be certified for those individual requests.

## 18-finding evidence register

The descriptions below are normalized from the recovered original investigation excerpts. They preserve the recovered F01–F18 numbering and root causes; they are not represented as verbatim quotations where the original full sentence was not retained.

| Finding | Recovered issue / root cause | Current correction and evidence | Closure |
|---|---|---|---|
| F01 | Administrative duration filing used an employee/date active-request gate rather than actual interval conflict evaluation. | The exact-interval administrative RPC path uses the shared interval-conflict helper. Duration-only filing deliberately retains conservative same-date handling when no start time exists. | PARTIAL — placed intervals supported; unplaced duration-only duplicates remain conservative. |
| F02 | Employee duration filing had the same employee/date-only gate. | The exact-interval employee RPC accepts 1–480 whole-minute intervals and validates actual overlap. The duration-only path remains conservative when no interval is supplied. | PARTIAL — placed intervals supported; unplaced duration-only duplicates remain conservative. |
| F03 | Multiple-interval behavior was incomplete for duration-only requests. | Employee and administrative forms can supply an optional AM/PM placement; separate non-overlapping intervals are checked by the same database helper. The new signed Chromium suite submits an exact 47-minute employee interval, an adjacent interval, and an overlapping candidate. | PARTIAL — multiple placed intervals are supported; duration-only requests without placement cannot be proven non-overlapping. |
| F04 | An existing Approved request blocked a different interval/reason on the same date. | Actual placed intervals are compared by timestamp; adjacent boundaries are allowed and overlapping Submitted/Approved intervals are rejected. The cumulative SQL acceptance already verifies adjacency and overlap rejection for the administrative path; this checkpoint adds employee browser-path coverage. | PARTIAL — resolved when both intervals are placed; an unplaced active request remains ambiguous. |
| F05 | Historical duration requests lacked sufficient timestamps for overlap and attendance reconciliation. | The existing administrator `Record actual interval` control and `timetracker_ot_place_request` RPC preserve status, duration, decision and attendance association while recording a verified historical interval and audit event. New Chromium acceptance exercises this control. Production still has 70 Approved requests without interval timestamps. | OPEN — do not manufacture timestamps; the remaining 70 production requests need actual administrator review/placement. |
| F06 | Obsolete daily unique indexes could block multiple intervals. | Production catalog inspection confirms the former day-unique indexes are absent; the remaining interval lookup index is non-unique. | CLOSED |
| F07 | The interval-conflict helper treated unplaced duration requests as same-date conflicts. | The helper now compares actual timestamps for placed intervals and permits adjacent intervals. It intentionally retains same-date ambiguity handling for an unplaced active request rather than guessing its time. | PARTIAL — placed-interval defect resolved; unplaced ambiguity is intentionally retained. |
| F08 | The cumulative worker selected only one approved OT request (`LIMIT 1`). | Production `private.tt_duration_ot_worker_minutes` loops over all eligible approved requests, validates interval ordering and sums their durations. The 815-minute cumulative acceptance and 482-minute worker-cutoff acceptance are recorded in workflow 47533564165; concurrent 815-minute approval acceptance is recorded in 47533899748. | CLOSED |
| F09 | A unique attendance binding prevented multiple approved requests from sharing one attendance record. | Production has no unique `(workspace_id, attendance_record_id)` constraint; `tt_ot_duration_record` is non-unique. The cumulative SQL fixture binds two approved requests to one canonical attendance record. | CLOSED |
| F10 | The cutoff helper applied the 1–480-minute individual request bound as an aggregate ceiling. | The individual request remains 1–480 minutes, while `private.tt_duration_ot_cutoff` adds cumulative minutes to the 540-minute base threshold without an aggregate 480-minute cap. The 815-minute credit and 482-minute worker cutoff are verified in disposable acceptance. | CLOSED |
| F11 | The filing interface did not provide a path to reconcile interval conflicts / unplaced historical requests. | The existing UI exposes the historical `Record actual interval` action and a dedicated AM/PM placement dialog. This checkpoint adds signed administrator Chromium interaction and post-save readback. It does not add a bulk reconciliation screen. | PARTIAL — per-request placement is covered; bulk conflict reconciliation is not implemented. |
| F12 | Conflict errors were insufficiently actionable. | The duration-only database response now directs the filer to place actual intervals or correct the existing request; interval conflicts return an explicit overlap error. The new signed browser acceptance asserts that the employee's signed interval RPC returns an explicit overlap rejection. | PENDING CI — close after the updated hosted signed Chromium workflow passes. |
| F13 | Editing duration could clear `interval_start_at` and `interval_end_at`. | The cumulative migration preserves a placed start and recalculates its end after a duration correction, with conflict validation. The SQL acceptance edits 425 to 424 minutes and restores 425 while checking the resulting interval and attendance contribution. | CLOSED |
| F14 | Duration-only requests and placed intervals had inconsistent individual duration bounds. | Production `tt_ot_policy_shape` permits exact 1–480 whole-minute intervals; both employee and administrative interval RPCs enforce the same bound. SQL acceptance covers 1 minute, 480 minutes, rejection of 481 minutes and fractional-minute rejection. | CLOSED |
| F15 | The cumulative implementation remained unreleased. | PR #1082 merged at `243fde7db19bf9a7cb847591fa77c2b241235208`; the certified migration was applied once in production as `20261205153336`. The live catalog has 403 migrations and 6,227 catalog identities. Full baseline replay passed in workflow 47536384750. | CLOSED |
| F16 | Completed-attendance overtime adjustments were not cumulative across separate requests. | The request-keyed completed-record ledger reconciles all contributions against one verified baseline. Disposable SQL acceptance verifies 815 cumulative minutes, idempotent grants and non-LIFO reversal; the real worker fixture verifies 482 cumulative minutes. | CLOSED |
| F17 | Revocation could deduct attendance time without proving that the request's credit had actually been applied. | `private.tt_ot_reconcile_completed_record` requires the request-specific adjustment key for a revoke; without a proven key it returns `no_proven_applied_credit` and leaves attendance unchanged. The cumulative SQL fixture verifies that an unmarked record is not debited. | CLOSED |
| F18 | The policy-shape constraint rejected exact-minute intervals because it retained the older 30–360-minute / 30-minute-increment rule. | Production `tt_ot_policy_shape` now accepts 1–480 whole minutes with interval duration matching the request; exact-minute and boundary tests are included in the cumulative SQL acceptance. | CLOSED |

## New authenticated browser acceptance added by 01D.4.4

The signed disposable Chromium flow now verifies:
1. Employee exact-minute form submission (47 minutes, 09:13–10:00 Philippine time) through the production `TimeTrackerNativeClient` method and signed interval RPC.
2. Adjacent 10:00–10:15 submission succeeds.
3. Overlapping 09:59–10:15 submission is rejected and does not create a request.
4. System Admin sees and uses the existing historical placement action for an unplaced request; the saved start/end are checked against the signed RPC receipt and a fresh signed snapshot.
5. HR approves the employee's exact-minute request in Chromium; status and interval survive signed readback.
6. SQL readback verifies the approval actor, submission/approval audit events, exact interval timestamps, and the historical placement audit event with `attendanceChanged=false`.

The existing cumulative SQL fixture remains the authoritative evidence for completed attendance credit, request-specific reversal, manual override preservation, and the actual cumulative worker. It proves 815 cumulative approved minutes on one completed record and worker closure at the 482-minute cutoff in an isolated rollback-only evaluation-clock fixture.

## Additional production policy blocker discovered during worker verification

The latest explicit user-approved auto-clockout policy remains a nine-hour threshold followed by a 30-minute grace period. An approved overtime request decided before or within that grace period may extend the session; a request decided after grace must not extend it. Pending, rejected and withdrawn requests do not bypass the deadline.

Read-only production function inspection found two incompatible behaviors:

1. `private.tt_process_auto_clockouts()` currently assigns `v_grace_deadline := v_threshold` and `v_cutoff := v_threshold`. The deployed `20261124193000_cp_tt_default_server_auto_clockout_9h` migration explicitly states that grace is zero. This conflicts with the latest approved 30-minute policy.
2. `private.tt_duration_ot_worker_minutes(...)` selects every Approved `duration-v1` / `manual-duration-v1` request with `submitted_at <= decided_at`. It does not filter `decided_at` against the grace deadline. A duration request approved after grace can therefore be included in the cumulative cutoff.

The original `20261119204157_cp_tt_auto_clockout_01_grace_overtime_boundary` migration implements the 30-minute deadline and checks the legacy range decision time against that deadline. The later cumulative helper did not carry that eligibility check forward.

The production snapshot showed two active sessions, both still MONITORING, and neither had a matching approved duration request decided more than 30 minutes after its threshold. This is a read-only observation, not proof that the policy defect is harmless; the worker implementation remains capable of misprocessing a future late approval.

The signed disposable SQL acceptance has been corrected to distinguish approval within grace (`threshold + 1 minute`) from approval after grace (`threshold + 31 minutes`), to expect no-OT clock-out at `threshold + 30 minutes`, and to collect all worker-case failures before reporting them. The current deployed implementation cannot satisfy those approved policy assertions.

**Release status:** 01D.4.4 cannot be closed or merged as a passing acceptance. No production migration or attendance/request/audit mutation was made. A follow-up additive migration is required to restore the approved grace deadline and apply the same decision-time eligibility filter to cumulative duration OT. That migration is outside the approved 01D.4.4 no-new-migration boundary and requires explicit approval.

## Acceptance boundary

- This checkpoint changes acceptance/test code and documentation only; no production migration or production attendance/request/audit mutation is part of it.
- Production current-state evidence is read-only. The new browser workflow uses disposable signed actors; it is not a claim that an actual named production employee/admin session was changed.
- F05 remains open until each historical request's actual time is verified and recorded. No interval is inferred from duration alone.
- F01–F04 and F07 remain scoped/partial for unplaced duration-only requests; the existing conservative rule is intentional and avoids accepting unverified overlap.
- F12 is not closed until the updated hosted workflow passes.
