# CP-TT-OT-OVERNIGHT-01B — Multiple Non-Overlapping Intervals

## Approved behavior

Allow one employee to hold multiple active overtime requests on the same Philippine work date when their actual intervals do not overlap. Intervals that only touch at an endpoint are allowed. A true overlap is rejected. The check also compares actual timestamps across adjacent work dates so a previous work date's overnight interval cannot overlap a request filed against the next work date.

## Existing architecture retained

- `public.timetracker_ot_requests` remains the canonical request store.
- `public.timetracker_ot_audit` remains the immutable audit trail.
- Existing employee and administrator interval RPCs remain the submission entry points.
- Existing duration-only RPCs remain supported and retain one active request per employee/date because they do not provide enough information to prove non-overlap.
- Existing approval, rejection, withdrawal, decision correction, signed snapshot and frontend projection contracts remain in place.
- Existing workspace/employee advisory transaction locks remain the concurrency serialization mechanism.

## Database change

The staged migration is:

`supabase/pending-migrations/20261203120000_cp_tt_ot_overnight_01b_multiple_intervals.sql`

It removes the two active employee/day unique indexes that currently prevent separate duration-policy intervals, adds a non-unique lookup index, and introduces a private interval-conflict predicate. It updates the existing interval submission RPCs (including legacy interval entry points) to reject overlapping active requests. It also prevents a rejected request from being re-approved if its interval now overlaps another active request.

The overlap predicate:
- checks Submitted and Approved requests only;
- compares timestamp ranges using half-open interval semantics (`new_start < existing_end AND new_end > existing_start`);
- permits adjacent intervals;
- compares timestamped intervals on adjacent Philippine work dates;
- preserves the existing contract that an interval's start date is its `ot_date`; an interval may end after midnight, and a subsequent interval starting after midnight belongs to the next work date and is still checked against the prior overnight interval;
- converts legacy same-day ranges to Philippine timestamps;
- treats duration-only requests without timestamps as conflicting on their own work date;
- leaves Rejected and Withdrawn requests out of the active conflict set.

The migration contains preflight checks for the expected deployed RPC/index contract and for existing overlapping active timestamp intervals. It aborts rather than silently rewriting historical records.

## Acceptance coverage added

- Adjacent administrative intervals on the same work date.
- Employee interval immediately following an administrative interval.
- True overlap rejected with SQLSTATE `23P01`.
- An approved interval continues to block overlapping submissions.
- Cross-work-date overlap detection for an overnight interval.
- Frontend projection and metrics preserve two separate same-date requests.

## Deployment and verification boundary

This migration is intentionally staged outside `supabase/migrations` and is not registered in `supabase/migration-source-manifest.json` yet. The repository's M45 replay validator requires every registered production migration to exist in the production migration ledger. Registering this unapplied migration would make the existing exact-ledger replay check fail.

No production schema, data, index, role, or permission has been changed by this checkpoint. Do not move the migration into the replay directory or register its checksum until it has been validated in an isolated disposable database and then applied through the approved production migration sequence.

## Remaining acceptance gates

1. Run the SQL acceptance fixture against a disposable database containing the current production schema.
2. Verify all dynamic function-source patch markers and migration replay behavior in PostgreSQL.
3. Run `node --test frontend/tests/time-tracker-overtime.test.mjs`.
4. Run the full TimeTracker OT regression suite and M45 migration replay.
5. After all checks pass, apply the migration through the controlled production migration sequence, register its exact bytes/SHA-256 in the source manifest, and deploy the corresponding validated application revision.
6. Verify employee and System Admin submissions, approval/rejection, same-date adjacent intervals, overlap rejection, overnight cross-date overlap, refresh persistence, and desktop/mobile rendering.
