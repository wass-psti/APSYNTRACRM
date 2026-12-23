# CP-TT-OT-OVERNIGHT-01D.2 — Mainline compatibility checkpoint

Status: draft; production activation blocked by intervening OT policy migrations. Do not release frontend before compatible cumulative backend acceptance.

## Baseline reconciliation
- Previous verified PR #1082 head: 0d31080ccc93e8814f9206f8f6d5d2f165771e0d; 47/47 hosted workflows, 675 TimeTracker tests, 116 signed HTTP/SQL checks. Both old staged SQL candidates and their test fixtures remain reachable at that commit.
- Current main baseline: 7913767c7342f78ecefbb37fffe2baedfdadf209. Comparison reports 67 main-only commits, seven PR-only commits. The compatibility merge uses the exact main tree, with both histories retained, then ports the AM/PM form changes and tests. Earlier staged SQL and old cumulative fixtures are deliberately not carried into the new tree because their policy assumptions have been superseded.
- Production read-only inspection (2026-12-03 15:15 UTC): 396 migrations, latest 20261203160000; 71 requests, 60 active, 17 bound; four live scheduler sessions; unique attendance index remains. No production mutations.
- 20261203130000 replaces employee filing/approval and introduces completed attendance adjustment, active-log preference, and reopening of an automatically closed log.
- 20261203150000 adds administrative no-cutoff and active attendance extension, including administrative worker allocation.
- 20261203160000 introduces exact 1–480 minute duration requests, edit and logical delete, and replaces policy-shape and duration-cutoff definitions. Existing interval RPCs still use 30–360 minutes in 30-minute increments. Preserve that distinction; no UI-only change to server policy.
- The prior six-hour, approval-before-cutoff, manual-non-extension worker must not replace the current worker or its adjustment/reopening path.

## This revision
Port optional AM/PM placement to the current exact Hours + Minutes forms and existing interval RPCs, preserving the duration-only date windows, edit/delete controls, OJT path and existing interval RPC validation. Verify exact returned timestamps and retain AM/PM display for existing intervals. This revision does not remove duplicate filing or attendance-binding guards or activate the old staged backend.

## Remaining backend acceptance
- Replace the active-date duplicate gates with actual interval conflict checks when placement is known. Unplaced duration requests retain conservative ambiguity handling until a deterministic placement is available.
- Reconcile shared attendance binding, request-keyed completed-log adjustment and active scheduling for both employee and administrative approvals under the latest no-cutoff semantics. Do not silently restore the former policy or guess a new aggregate cap. Preserve exact minutes, active-log preference, immutable audit, and existing role scope.
- Preserve interval placement during edit or explicitly reconcile a duration conversion before adjustment; no silent overlaps. Verify rejection, correction, deletion, withdrawal, reopening, manual corrections and concurrent filing.
- Establish cumulative policy for separated intervals and an aggregate that exceeds eight hours; do not activate until the business behavior is reconciled with the existing additive attendance adjustment and current cutoff function.
- Test the latest migration sequence (130000/140000/150000/160000) together, including signed disposable approvals, real worker execution and exact replay. The earlier signed browser fixture still exercises the pre-no-cutoff SQL subset, so its success is not proof of the new policy combination.
- Register and apply the compatible forward migration only after exact-head tests and live preflight. No old SQL activation, production DDL or main merge in this checkpoint.
