-- CP-TT-SHIFT-CAP-01
-- A day is never credited past the regular shift (9 paid hours, lunch excluded) plus
-- approved paid OT, whoever closes the log and however late.
--
-- Until now the cap existed only because the scheduler closed each session on time.
-- Three paths credited every minute up to the recorded clock-out:
--   * the employee's own Clock out pressed after the shift end, before the scheduler
--     closed the session (or when it never did);
--   * an HR / System Admin / IT Administrator edit of Clock-In or Clock-Out with
--     automatic duration (the stored credit was cleared, so the paid start was lost too);
--   * an admin clock-out of an active session.
--
-- Rules reused unchanged (one source of truth):
--   shift end      private.tt_auto_clockout_session_threshold (Standard, next-day grace,
--                  Extended, Flexible, Change Shift; stored per session at clock-in)
--   approved OT    private.tt_session_ot_cutoff + paid OT minutes
--   paid start     private.tt_shift_credit_start; lunch 12-1 PM or the changed-shift break
--
-- Employee Clock out after the cutoff: the log closes AT the cutoff, exactly as the
-- scheduler would have closed it, and the press is stored as the actual clock-out with
-- its GPS (CP-TT-CLOCKOUT-CONFIRM-01 evidence; shows as "Actual 08:52 PM").
-- Admin edit / admin clock-out with automatic duration: the stored credit is the paid
-- start to MIN(clock-out, cutoff). A System Admin's explicit manual duration still wins.
-- Days with legacy time-range OT and the shared OJT login are left as before.
-- Existing logs are not rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $gate$
BEGIN
  IF to_regprocedure('private.tt_auto_clockout_session_threshold(uuid,uuid,uuid,uuid,timestamp with time zone)') IS NULL
     OR to_regprocedure('private.tt_session_ot_cutoff(uuid,uuid,timestamp with time zone,timestamp with time zone,integer)') IS NULL
     OR to_regprocedure('private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamp with time zone,timestamp with time zone,jsonb)') IS NULL
     OR to_regprocedure('private.tt_shift_credit_start(uuid,uuid,timestamp with time zone)') IS NULL
     OR to_regprocedure('private.tt_expected_shift(uuid,uuid,timestamp with time zone)') IS NULL
     OR to_regprocedure('private.tt_shift_change_credited_ms(timestamp with time zone,timestamp with time zone)') IS NULL
     OR to_regprocedure('private.tt_attendance_credited_ms(timestamp with time zone,timestamp with time zone)') IS NULL
     OR to_regprocedure('private.tt_apply_shift_credit(uuid,uuid,jsonb)') IS NULL
     OR to_regprocedure('private.tt_ot_auto_record_ledger(jsonb,jsonb,uuid,timestamp with time zone)') IS NULL
     OR to_regprocedure('private.tt_ot_bound_entitlements(uuid,uuid,uuid,timestamp with time zone,uuid)') IS NULL
     OR to_regprocedure('private.tt_ot_paid_minutes(integer)') IS NULL
     OR to_regprocedure('private.tt_attendance_state(uuid)') IS NULL
     OR to_regclass('private.tt_clockout_confirmations') IS NULL
     OR to_regprocedure('public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)') IS NULL
     OR to_regprocedure('public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)') IS NULL
     OR to_regprocedure('public.timetracker_attendance_admin_clock_out(uuid,uuid,timestamp with time zone,text,bigint)') IS NULL THEN
    RAISE EXCEPTION 'Shift cap prerequisites are missing (pay policy, Change Shift and clock-out confirmation must be applied first)';
  END IF;
END;
$gate$;

-- The end of a session's paid day: regular shift end plus approved paid OT.
-- NULL = do not cap (shared OJT login, or a day with approved legacy time-range OT).
-- p_state given: the session is open, so OT is allocated exactly as the scheduler does.
-- p_state NULL: a closed log, so approved duration OT bound to it (or unbound, same day).
CREATE OR REPLACE FUNCTION private.tt_attendance_policy_cutoff(
  p_workspace uuid,p_employee uuid,p_record_id uuid,p_clock_in timestamptz,p_state jsonb)
RETURNS timestamptz
LANGUAGE plpgsql
VOLATILE
SET search_path=''
AS $function$
DECLARE
  v_day date;
  v_board uuid;
  v_threshold timestamptz;
  v_minutes integer:=0;
BEGIN
  IF p_workspace IS NULL OR p_employee IS NULL OR p_clock_in IS NULL
     OR NOT pg_catalog.isfinite(p_clock_in)
     OR p_employee='d613280d-907b-418f-b872-c0f6dd53e580'::uuid THEN
    RETURN NULL;
  END IF;
  v_day:=(p_clock_in AT TIME ZONE 'Asia/Manila')::date;
  IF EXISTS (SELECT 1 FROM public.timetracker_ot_requests r
             WHERE r.workspace_id=p_workspace AND r.owner_id=p_employee
               AND r.ot_policy='legacy-range' AND r.status='Approved'
               AND r.ot_date BETWEEN v_day AND v_day+1) THEN
    RETURN NULL;
  END IF;
  IF p_record_id IS NOT NULL THEN
    SELECT s.board_id INTO v_board FROM private.tt_auto_clockout_sessions s
    WHERE s.record_id=p_record_id AND s.workspace_id=p_workspace LIMIT 1;
  END IF;
  v_threshold:=private.tt_auto_clockout_session_threshold(
    COALESCE(v_board,'46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid),
    p_record_id,p_workspace,p_employee,p_clock_in);
  IF v_threshold IS NULL THEN RETURN NULL; END IF;
  IF p_state IS NOT NULL AND p_record_id IS NOT NULL THEN
    v_minutes:=private.tt_duration_ot_worker_minutes(
      p_workspace,p_employee,p_record_id,p_clock_in,v_threshold,p_state);
  ELSE
    SELECT COALESCE(pg_catalog.sum(private.tt_ot_paid_minutes(r.duration_minutes)),0)::integer
    INTO v_minutes
    FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=p_workspace AND r.owner_id=p_employee
      AND r.status='Approved' AND r.ot_policy IN ('duration-v1','manual-duration-v1')
      AND r.duration_minutes IS NOT NULL
      AND ((p_record_id IS NOT NULL AND r.attendance_record_id=p_record_id)
        OR (r.attendance_record_id IS NULL AND r.ot_date=v_day));
  END IF;
  RETURN private.tt_session_ot_cutoff(p_workspace,p_employee,p_clock_in,v_threshold,
    GREATEST(COALESCE(v_minutes,0),0));
END;
$function$;

-- Paid credit of a closed log under the policy: from the paid start to MIN(out, cutoff).
CREATE OR REPLACE FUNCTION private.tt_attendance_policy_credit_ms(
  p_workspace uuid,p_employee uuid,p_record jsonb)
RETURNS bigint
LANGUAGE plpgsql
VOLATILE
SET search_path=''
AS $function$
DECLARE
  v_in timestamptz; v_out timestamptz; v_start timestamptz; v_end timestamptz;
  v_cutoff timestamptz; v_id uuid; v_changed boolean;
BEGIN
  IF p_record IS NULL OR p_employee IS NULL
     OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockIn,timestamp}','timestamptz'),false)
     OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_record#>>'{clockOut,timestamp}','timestamptz'),false) THEN
    RETURN NULL;
  END IF;
  v_in:=(p_record#>>'{clockIn,timestamp}')::timestamptz;
  v_out:=(p_record#>>'{clockOut,timestamp}')::timestamptz;
  IF v_out<v_in THEN RETURN NULL; END IF;
  IF COALESCE(p_record->>'id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    v_id:=(p_record->>'id')::uuid;
  END IF;
  v_changed:=private.tt_expected_shift(p_workspace,p_employee,v_in) IS NOT NULL;
  v_start:=COALESCE(private.tt_shift_credit_start(p_workspace,p_employee,v_in),v_in);
  v_cutoff:=private.tt_attendance_policy_cutoff(p_workspace,p_employee,v_id,v_in,NULL);
  v_end:=CASE WHEN v_cutoff IS NULL THEN v_out ELSE LEAST(v_out,v_cutoff) END;
  RETURN CASE
    WHEN v_end<=v_start THEN 0
    WHEN v_changed THEN private.tt_shift_change_credited_ms(v_start,v_end)
    ELSE private.tt_attendance_credited_ms(v_start,v_end) END;
END;
$function$;

-- A closed log with its policy credit stored (admin edit / admin clock-out).
CREATE OR REPLACE FUNCTION private.tt_attendance_with_policy_credit(
  p_workspace uuid,p_record jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SET search_path=''
AS $function$
DECLARE v_employee uuid; v_credit bigint;
BEGIN
  IF p_record IS NULL OR p_record->'clockOut' IS NULL OR p_record->'clockOut'='null'::jsonb
     OR COALESCE(p_record->>'ownerId','') !~* '^cloud:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN p_record;
  END IF;
  v_employee:=pg_catalog.substr(p_record->>'ownerId',7)::uuid;
  IF v_employee='d613280d-907b-418f-b872-c0f6dd53e580'::uuid THEN RETURN p_record; END IF;
  v_credit:=private.tt_attendance_policy_credit_ms(p_workspace,v_employee,p_record);
  IF v_credit IS NULL OR v_credit<0 OR v_credit>2678400000 THEN RETURN p_record; END IF;
  RETURN p_record||pg_catalog.jsonb_build_object('creditedMsOverride',v_credit);
END;
$function$;

-- Admin edits: recompute when times, owner, status or the duration mode changed, unless
-- the patch sets an explicit manual duration (System Admin only, checked upstream).
CREATE OR REPLACE FUNCTION private.tt_attendance_edit_policy_credit(
  p_workspace uuid,p_record jsonb,p_patch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SET search_path=''
AS $function$
BEGIN
  IF p_patch IS NULL OR pg_catalog.jsonb_typeof(p_patch)<>'object'
     OR pg_catalog.jsonb_typeof(p_patch->'creditedMsOverride')='number'
     OR NOT (p_patch ?| ARRAY['clockInAt','clockOutAt','creditedMsOverride','status','employeeId','ownerId']) THEN
    RETURN p_record;
  END IF;
  RETURN private.tt_attendance_with_policy_credit(p_workspace,p_record-'creditedMsOverride');
END;
$function$;

-- Employee Clock out pressed after the cutoff of a scheduler-managed session: close at
-- the cutoff like the scheduler, keep the press and its GPS as the actual clock-out.
CREATE OR REPLACE FUNCTION private.tt_clock_out_policy_cap(
  p_workspace uuid,p_employee uuid,p_open jsonb,p_pressed timestamptz,p_geo jsonb,p_closed jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SET search_path=''
AS $function$
DECLARE
  v_fmt constant text:='YYYY-MM-DD"T"HH24:MI:SS.MS"Z"';
  v_id uuid; v_in timestamptz; v_session record; v_cutoff timestamptz; v_threshold timestamptz;
  v_reason text; v_record jsonb; v_clock_out jsonb;
BEGIN
  IF p_closed IS NULL OR p_open IS NULL OR p_pressed IS NULL OR p_employee IS NULL
     OR p_employee='d613280d-907b-418f-b872-c0f6dd53e580'::uuid
     OR COALESCE(p_open->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     OR NOT COALESCE(pg_catalog.pg_input_is_valid(p_open#>>'{clockIn,timestamp}','timestamptz'),false) THEN
    RETURN p_closed;
  END IF;
  v_id:=(p_open->>'id')::uuid;
  v_in:=(p_open#>>'{clockIn,timestamp}')::timestamptz;
  SELECT s.board_id,s.threshold_at INTO v_session
  FROM private.tt_auto_clockout_sessions s
  WHERE s.workspace_id=p_workspace AND s.record_id=v_id AND s.employee_id=p_employee
    AND s.status IN ('MONITORING','GRACE','OVERTIME','PENDING_GPS','ERROR')
  LIMIT 1;
  IF NOT FOUND OR p_pressed<v_session.threshold_at THEN
    RETURN p_closed;  -- not scheduler-managed, or an ordinary clock-out before the shift end
  END IF;
  v_cutoff:=private.tt_attendance_policy_cutoff(p_workspace,p_employee,v_id,v_in,
    private.tt_attendance_state(p_workspace));
  IF v_cutoff IS NULL OR p_pressed<=v_cutoff THEN
    RETURN p_closed;  -- inside approved OT, or a day this cap does not handle
  END IF;
  v_threshold:=private.tt_auto_clockout_session_threshold(v_session.board_id,v_id,p_workspace,p_employee,v_in);
  v_reason:=CASE WHEN v_cutoff>v_threshold THEN 'approved_overtime_ended'
                 ELSE 'nine_hour_threshold_grace_expired' END;
  v_clock_out:=pg_catalog.jsonb_build_object(
    'location',COALESCE(p_closed#>>'{clockOut,location}',p_open#>>'{clockIn,location}',''),
    'department',COALESCE(p_closed#>>'{clockOut,department}',p_open#>>'{clockIn,department}',''),
    'timestamp',pg_catalog.to_char(v_cutoff AT TIME ZONE 'UTC',v_fmt),
    'automatic',true,
    'reason',v_reason,
    'geo',pg_catalog.jsonb_build_object('status','not_captured','source','server-auto-clockout',
      'generatedAt',pg_catalog.to_char(p_pressed AT TIME ZONE 'UTC',v_fmt)))
    ||CASE WHEN p_closed#>'{clockOut,workNote}' IS NOT NULL
      THEN pg_catalog.jsonb_build_object('workNote',p_closed#>'{clockOut,workNote}') ELSE '{}'::jsonb END;
  -- Start again from the open session's OT ledger, then apply what the scheduler applies.
  v_record:=(p_closed-'creditedMsOverride'-'overtimeAdjustments')
    ||CASE WHEN pg_catalog.jsonb_typeof(p_open->'overtimeAdjustments')='object'
      THEN pg_catalog.jsonb_build_object('overtimeAdjustments',p_open->'overtimeAdjustments') ELSE '{}'::jsonb END
    ||pg_catalog.jsonb_build_object('clockOut',v_clock_out);
  v_record:=private.tt_ot_auto_record_ledger(v_record,
    private.tt_ot_bound_entitlements(p_workspace,p_employee,v_id,v_in,NULL),p_employee,p_pressed);
  v_record:=private.tt_apply_shift_credit(p_workspace,p_employee,v_record);

  UPDATE private.tt_auto_clockout_sessions
  SET status='COMPLETED',completed_at=p_pressed,clock_out_reason=v_reason,
      overtime_cutoff_at=CASE WHEN v_cutoff>v_threshold THEN v_cutoff ELSE NULL END,
      pending_at=NULL,scheduled_clock_out_at=NULL,last_evaluated_at=p_pressed,
      last_error=NULL,updated_at=pg_catalog.clock_timestamp()
  WHERE workspace_id=p_workspace AND record_id=v_id AND board_id=v_session.board_id;

  IF p_geo IS NOT NULL AND p_geo->>'status'='captured'
     AND COALESCE(pg_catalog.pg_input_is_valid(p_geo->>'capturedAt','timestamptz'),false)
     AND COALESCE(p_geo->>'latitude','') ~ '^-?[0-9]+(\.[0-9]+)?$'
     AND COALESCE(p_geo->>'longitude','') ~ '^-?[0-9]+(\.[0-9]+)?$'
     AND COALESCE(p_geo->>'accuracy','') ~ '^[0-9]+(\.[0-9]+)?$' THEN
    INSERT INTO private.tt_clockout_confirmations(workspace_id,board_id,record_id,employee_id,
      recorded_clock_out_at,confirmed_at,captured_at,latitude,longitude,accuracy_m)
    VALUES(p_workspace,v_session.board_id,v_id::text,p_employee,v_cutoff,p_pressed,
      (p_geo->>'capturedAt')::timestamptz,(p_geo->>'latitude')::numeric,
      (p_geo->>'longitude')::numeric,(p_geo->>'accuracy')::numeric);
  END IF;
  RETURN v_record;
END;
$function$;

REVOKE ALL ON FUNCTION private.tt_attendance_policy_cutoff(uuid,uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_attendance_policy_credit_ms(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_attendance_with_policy_credit(uuid,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_attendance_edit_policy_credit(uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.tt_clock_out_policy_cap(uuid,uuid,jsonb,timestamptz,jsonb,jsonb) FROM PUBLIC,anon,authenticated;

-- Wire the three write paths. Each patch edits the live definition at a fixed anchor,
-- refuses on drift, and is skipped if this migration already ran.
DO $wire$
DECLARE
  d text;
BEGIN
  -- Employee clock-out (raw engine behind timetracker_attendance_commit_v2).
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
    'public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)'::regprocedure),E'\r\n',E'\n');
  IF pg_catalog.strpos(d,'private.tt_clock_out_policy_cap(')=0 THEN
    IF pg_catalog.cardinality(pg_catalog.string_to_array(d,'        private.tt_apply_shift_credit(ws,caller,('))<>2
       OR pg_catalog.cardinality(pg_catalog.string_to_array(d,E'\n        ))\n      else elem end'))<>2 THEN
      RAISE EXCEPTION 'Employee clock-out baseline differs; inspect before patching';
    END IF;
    d:=pg_catalog.replace(d,'        private.tt_apply_shift_credit(ws,caller,(',
      '        private.tt_clock_out_policy_cap(ws,caller,elem,committed_at,p_geo,private.tt_apply_shift_credit(ws,caller,(');
    d:=pg_catalog.replace(d,E'\n        ))\n      else elem end',E'\n        )))\n      else elem end');
    EXECUTE d;
  END IF;

  -- Admin edit / bulk edit.
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
    'public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'::regprocedure),E'\r\n',E'\n');
  IF pg_catalog.strpos(d,'private.tt_attendance_edit_policy_credit(')=0 THEN
    IF pg_catalog.cardinality(pg_catalog.string_to_array(d,
         'private.tt_attendance_admin_apply_patch(r.value,p_patch,v_actor,v_workspace,p_reason)'))<>2 THEN
      RAISE EXCEPTION 'Admin attendance edit baseline differs; inspect before patching';
    END IF;
    d:=pg_catalog.replace(d,
      'private.tt_attendance_admin_apply_patch(r.value,p_patch,v_actor,v_workspace,p_reason)',
      'private.tt_attendance_edit_policy_credit(v_workspace,private.tt_attendance_admin_apply_patch(r.value,p_patch,v_actor,v_workspace,p_reason),p_patch)');
    EXECUTE d;
  END IF;

  -- Admin clock-out of an active session.
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
    'public.timetracker_attendance_admin_clock_out(uuid,uuid,timestamp with time zone,text,bigint)'::regprocedure),E'\r\n',E'\n');
  IF pg_catalog.strpos(d,'private.tt_attendance_with_policy_credit(')=0 THEN
    IF pg_catalog.cardinality(pg_catalog.string_to_array(d,
         E'\n SELECT pg_catalog.jsonb_agg(CASE WHEN elem->>''id''=p_record_id::text THEN v_after ELSE elem END ORDER BY ord)'))<>2 THEN
      RAISE EXCEPTION 'Admin clock-out baseline differs; inspect before patching';
    END IF;
    d:=pg_catalog.replace(d,
      E'\n SELECT pg_catalog.jsonb_agg(CASE WHEN elem->>''id''=p_record_id::text THEN v_after ELSE elem END ORDER BY ord)',
      E'\n -- CP-TT-SHIFT-CAP-01: paid start to MIN(clock-out, shift end + approved OT).\n v_after:=private.tt_attendance_with_policy_credit(v_workspace,v_after);'
      ||E'\n SELECT pg_catalog.jsonb_agg(CASE WHEN elem->>''id''=p_record_id::text THEN v_after ELSE elem END ORDER BY ord)');
    EXECUTE d;
  END IF;

  IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_commit_attendance_raw_gps03(text,text,text,text,jsonb,text,jsonb)'::regprocedure),'private.tt_clock_out_policy_cap(')=0
     OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'::regprocedure),'private.tt_attendance_edit_policy_credit(')=0
     OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_attendance_admin_clock_out(uuid,uuid,timestamp with time zone,text,bigint)'::regprocedure),'private.tt_attendance_with_policy_credit(')=0 THEN
    RAISE EXCEPTION 'Shift cap wiring incomplete';
  END IF;
END;
$wire$;

NOTIFY pgrst,'reload schema';
COMMIT;
