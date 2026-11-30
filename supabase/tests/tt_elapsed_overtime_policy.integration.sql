-- Run only against a disposable database after applying the elapsed migration.
BEGIN;
DO $test$
DECLARE
 start_at timestamptz:='2026-12-01 08:00:00+08';
 base_at timestamptz;
 extended_at timestamptz;
BEGIN
 base_at:=private.tt_auto_clockout_threshold(start_at);
 extended_at:=private.tt_duration_ot_cutoff(start_at,base_at,360);
 IF base_at IS DISTINCT FROM '2026-12-01 17:00:00+08'::timestamptz
  OR extended_at IS DISTINCT FROM '2026-12-01 23:00:00+08'::timestamptz
  OR private.tt_attendance_credited_ms(start_at,base_at)<>32400000
  OR private.tt_attendance_credited_ms(start_at,extended_at)<>54000000
  OR private.tt_duration_ot_cutoff(start_at,base_at,0) IS DISTINCT FROM base_at
 THEN RAISE EXCEPTION 'Elapsed nine-hour and six-hour OT policy mismatch'; END IF;
 start_at:='2026-12-01 18:00:00+08';
 base_at:=private.tt_auto_clockout_threshold(start_at);
 IF base_at IS DISTINCT FROM '2026-12-02 03:00:00+08'::timestamptz
  OR private.tt_duration_ot_cutoff(start_at,base_at,360)
   IS DISTINCT FROM '2026-12-02 09:00:00+08'::timestamptz
 THEN RAISE EXCEPTION 'Overnight elapsed policy mismatch'; END IF;
END;
$test$;
ROLLBACK;
