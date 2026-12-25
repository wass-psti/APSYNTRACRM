# CP-TT-OT-SNAPSHOT-PERF-01: TimeTracker "statement timeout" fix

## What users saw

The TimeTracker Log (and Reports and Calendar) sometimes failed with a red banner:
"canceling statement due to statement timeout", followed by "Attendance access needs verification".

## Cause

Postgres logs showed that every timeout came from `public.timetracker_ot_snapshot(p_board_id)`, the overtime read that runs alongside the attendance read. For every OT request row, the function re-ran:

- `private.tt_ot_can_decide(...)` up to 7 times;
- `private.tt_ot_can_file_on_behalf(...)` and `private.tt_ot_authority_may_self_decide(...)` several times each, although both depend only on the signed-in user;
- a full parse of the shared attendance JSON (`tt_duration_ot_matching_records`), just to answer `attendanceFound`.

With 160 OT requests and 546 attendance logs, HR took about 13 s and System Admin about 11 s. Signed-in users have an 8 s limit (`authenticated.statement_timeout`). The frontend treated any OT error as fatal, so the whole attendance view failed.

## Fix

1. **Database** (`supabase/migrations/20261225200000_cp_tt_ot_snapshot_perf_01.sql`): the function now computes each answer once and returns the same result.
   - The actor-only checks are read once into variables.
   - `tt_ot_can_decide` runs once per distinct request owner.
   - The attendance JSON is parsed once into (owner, Philippine day) pairs.
   - The migration edits the live definition at fixed anchors. If any anchor has drifted, it refuses and changes nothing. If it has already been applied, it skips. Grants, `SECURITY DEFINER` and `search_path` are unchanged.
2. **Frontend** (`frontend/time-tracker-native.js`, `frontend/time-tracker-ui.js`): if the OT read times out, attendance still loads. A notice reads "Overtime could not be loaded just now…". OT falls back to the own-OT-only defaults, which grant no approval authority. Any other OT error still fails closed.

## Production check (read-only, 2026-12-25)

The old and new functions were built as temporary copies from the live definition and compared for every OT decider plus three request owners:

| Role | Before | After | Same output |
|---|---|---|---|
| HR | 13,601 ms | 737 ms | yes |
| Employee | 12,995 ms | 1,032 ms | yes |
| System Admin | 10,606 ms | 562 ms | yes |
| Employee | 5,707 ms | 303 ms | yes |
| Employee | 5,223 ms | 343 ms | yes |
| System Admin | 4,464 ms | 564 ms | yes |
| Employee | 4,314 ms | 252 ms | yes |
| System Admin | 4,254 ms | 655 ms | yes |

The exact migration file was also dry-run against the live definition, built into a temporary function: every anchor and postflight check passed.

## Apply by hand

Merging deploys only the frontend. The frontend part already prevents the outage, but the database part removes the cause.

1. Open the Supabase SQL editor for project `jtlusodorfnyzgyuewkz`.
2. Paste the whole contents of `supabase/migrations/20261225200000_cp_tt_ot_snapshot_perf_01.sql` and run it.
3. Verify:

   ```sql
   select pg_get_functiondef('public.timetracker_ot_snapshot(uuid)'::regprocedure)
          ~ 'CP-TT-OT-SNAPSHOT-PERF-01' as applied;
   ```

   This should return `true`. Running the migration a second time prints "already optimized; left as is".

**Rollback:** re-run the previous definition of `public.timetracker_ot_snapshot` (from `pg_get_functiondef` before applying, or from the migration that last created it).
