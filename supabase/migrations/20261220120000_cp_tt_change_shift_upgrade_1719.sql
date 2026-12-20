-- TimeTracker Change Shift upgrade, production ledger version 20261220120000.
-- The ledger records the version and name but has no stored statement text.
-- Replay source reconciled from the deployed schema and pg_get_functiondef:
-- equivalent setup for disposable/preview; do not reapply this version to production.
-- The earlier 20261216180000 migration remains a separate, unchanged baseline.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

LOCK TABLE private.tt_shift_changes IN ACCESS EXCLUSIVE MODE;
DO $baseline$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_change_shift(uuid,uuid,timestamptz,timestamptz,double precision,double precision,double precision)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_expected_shift(uuid,uuid,timestamptz)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_use_regular_shift(uuid,uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'Unexpected Change Shift upgrade baseline' USING ERRCODE='55000'; END IF;
 IF EXISTS (SELECT FROM private.tt_shift_changes) THEN
  RAISE EXCEPTION 'Legacy Change Shift rows require payroll reconciliation before upgrade' USING ERRCODE='55000';
 END IF;
END $baseline$;

ALTER TABLE private.tt_shift_changes
 ADD COLUMN kind text NOT NULL,
 ALTER COLUMN expected_at DROP NOT NULL,
 ALTER COLUMN captured_at DROP NOT NULL,
 ALTER COLUMN latitude DROP NOT NULL,
 ALTER COLUMN longitude DROP NOT NULL,
 ALTER COLUMN accuracy_m DROP NOT NULL,
 ADD CONSTRAINT tt_shift_changes_kind_check CHECK (kind IN ('change','regular')),
 ADD CONSTRAINT tt_shift_changes_check1 CHECK (
  (kind='change' AND expected_at IS NOT NULL AND captured_at IS NOT NULL AND latitude IS NOT NULL
   AND longitude IS NOT NULL AND accuracy_m IS NOT NULL
   AND (expected_at AT TIME ZONE 'Asia/Manila')::date=work_day)
  OR (kind='regular' AND expected_at IS NULL)
 );

CREATE OR REPLACE FUNCTION private.tt_expected_shift(ws uuid, employee uuid, actual timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE STRICT
 SET search_path TO ''
AS $function$

 SELECT
  CASE
   WHEN s.kind='change'
   THEN s.expected_at
  END

 FROM private.tt_shift_changes s

 WHERE s.workspace_id=ws
 AND s.employee_id=employee
 AND s.work_day=(
   actual AT TIME ZONE 'Asia/Manila'
 )::date

 ORDER BY s.id DESC
 LIMIT 1

$function$;

REVOKE ALL ON FUNCTION private.tt_expected_shift(uuid,uuid,timestamp with time zone) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.tt_shift_change_credited_ms(p_start timestamp with time zone, p_out timestamp with time zone)
 RETURNS bigint
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$

 SELECT CASE

  WHEN p_start IS NULL
    OR p_out IS NULL
    OR p_out<=p_start

  THEN 0::bigint

  ELSE

   pg_catalog.floor(
    1000*(
     EXTRACT(epoch FROM p_out-p_start)

     -GREATEST(
       0,
       EXTRACT(
        epoch FROM
        LEAST(
         p_out,
         p_start+INTERVAL '5 hours'
        )
        -(p_start+INTERVAL '4 hours')
       )
     )
    )
   )::bigint

 END

$function$;

REVOKE ALL ON FUNCTION private.tt_shift_change_credited_ms(timestamp with time zone,timestamp with time zone) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.tt_shift_change_guard(p_board_id uuid, p_actor_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$

DECLARE

 actor uuid:=auth.uid();

 ws uuid:=
  public.timetracker_ot_require_scope(p_board_id);

 attendance jsonb;

 today date:=(
  pg_catalog.clock_timestamp()
  AT TIME ZONE 'Asia/Manila'
 )::date;

BEGIN

 IF actor IS NULL

  OR actor IS DISTINCT FROM p_actor_id

  OR ws IS NULL

  OR actor='d613280d-907b-418f-b872-c0f6dd53e580'

  OR NOT coalesce(
   private.tt_role_in_workspace(actor,ws) IN
   (
    'Employee',
    'Supervisor',
    'Finance',
    'HR',
    'System Admin',
    'IT Administrator'
   ),
   false
  )

 THEN

  RAISE EXCEPTION
   'Individual employee access required'
   USING ERRCODE='42501';

 END IF;

 SELECT e.value::jsonb
 INTO attendance

 FROM public.module_state_entries e

 WHERE e.workspace_id=ws

 AND e.module_id='time-tracker'

 AND e.state_key='timetracker.attendance.v1'

 AND e.scope='shared'

 AND e.owner_key='*'

 FOR UPDATE;

 IF EXISTS (

  SELECT
  FROM jsonb_array_elements(
   coalesce(
    attendance->'records',
    '[]'::jsonb
   )
  ) AS r

  WHERE r->>'ownerId'='cloud:'||actor::text

  AND (

   r->>'clockOut' IS NULL

   OR r->'clockOut'='null'::jsonb

   OR (
    (r#>>'{clockIn,timestamp}')::timestamptz
    AT TIME ZONE 'Asia/Manila'
   )::date=today

  )

 )

 THEN

  RAISE EXCEPTION
   'Change Shift is only available before your first clock-in today'
   USING ERRCODE='55000';

 END IF;

 RETURN ws;

END
$function$;

REVOKE ALL ON FUNCTION private.tt_shift_change_guard(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.timetracker_change_shift(p_board_id uuid, p_actor_id uuid, p_expected_at timestamp with time zone, p_captured_at timestamp with time zone, p_latitude double precision, p_longitude double precision, p_accuracy double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$

DECLARE

 ws uuid;
 ts timestamptz;
 today date;
 v_saved timestamptz;

BEGIN

 ws:=private.tt_shift_change_guard(
  p_board_id,
  p_actor_id
 );

 ts:=pg_catalog.clock_timestamp();

 today:=(
  ts AT TIME ZONE 'Asia/Manila'
 )::date;

 IF p_expected_at IS NULL

  OR NOT isfinite(p_expected_at)

  OR p_expected_at<=ts

  OR date_trunc('minute',p_expected_at)
     <>p_expected_at

  OR (
   p_expected_at AT TIME ZONE 'Asia/Manila'
  )::date<>today

 THEN

  RAISE EXCEPTION
   'Choose a later time today (Philippine time)'
   USING ERRCODE='22023';

 END IF;

 IF p_captured_at IS NULL

  OR p_captured_at NOT BETWEEN
   ts-interval '5 minutes'
   AND ts+interval '15 seconds'

  OR p_latitude IS NULL

  OR p_longitude IS NULL

  OR p_accuracy IS NULL

 THEN

  RAISE EXCEPTION
   'Reopen Change Shift to capture a fresh location'
   USING ERRCODE='22023';

 END IF;

 INSERT INTO private.tt_shift_changes(
  workspace_id,
  employee_id,
  work_day,
  kind,
  expected_at,
  captured_at,
  latitude,
  longitude,
  accuracy_m
 )

 VALUES(
  ws,
  p_actor_id,
  today,
  'change',
  p_expected_at,
  p_captured_at,
  p_latitude,
  p_longitude,
  p_accuracy
 )

 RETURNING saved_at INTO v_saved;

 RETURN jsonb_build_object(
  'actorId',p_actor_id,
  'workspaceId',ws,
  'expectedAt',p_expected_at,
  'setAt',v_saved
 );

END
$function$;

REVOKE ALL ON FUNCTION public.timetracker_change_shift(uuid,uuid,timestamp with time zone,timestamp with time zone,double precision,double precision,double precision) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_change_shift(uuid,uuid,timestamp with time zone,timestamp with time zone,double precision,double precision,double precision) TO authenticated;

CREATE OR REPLACE FUNCTION public.timetracker_use_regular_shift(p_board_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$

DECLARE

 ws uuid;
 today date;

BEGIN

 ws:=private.tt_shift_change_guard(
  p_board_id,
  p_actor_id
 );

 today:=(
  pg_catalog.clock_timestamp()
  AT TIME ZONE 'Asia/Manila'
 )::date;

 IF private.tt_expected_shift(
  ws,
  p_actor_id,
  pg_catalog.clock_timestamp()
 ) IS NOT NULL

 THEN

  INSERT INTO private.tt_shift_changes(
   workspace_id,
   employee_id,
   work_day,
   kind
  )

  VALUES(
   ws,
   p_actor_id,
   today,
   'regular'
  );

 END IF;

 RETURN jsonb_build_object(
  'actorId',p_actor_id,
  'workspaceId',ws,
  'shift','regular'
 );

END
$function$;

REVOKE ALL ON FUNCTION public.timetracker_use_regular_shift(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_use_regular_shift(uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.tt_shift_credit_start(p_workspace uuid, p_user uuid, p_clock_in timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$

DECLARE

 v_local timestamp;
 v_minute integer;
 v_start integer;
 v_expected timestamptz;

BEGIN

 IF p_clock_in IS NULL
 OR NOT pg_catalog.isfinite(p_clock_in)

 THEN
  RETURN p_clock_in;
 END IF;

 v_expected:=private.tt_expected_shift(
  p_workspace,
  p_user,
  p_clock_in
 );

 IF v_expected IS NOT NULL

 THEN
  RETURN GREATEST(
   v_expected,
   p_clock_in
  );
 END IF;

 IF private.tt_late_rule(
  p_workspace,
  p_user
 ) IS DISTINCT FROM 'standard'

 THEN
  RETURN p_clock_in;
 END IF;

 v_local:=p_clock_in
  AT TIME ZONE 'Asia/Manila';

 v_minute:=
  EXTRACT(hour FROM v_local)::integer*60
  +EXTRACT(minute FROM v_local)::integer;

 IF v_minute>480 THEN
  RETURN p_clock_in;
 END IF;

 v_start:=CASE
  WHEN v_minute<=360 THEN 360
  WHEN v_minute<=420 THEN 420
  ELSE 480
 END;

 RETURN (
  v_local::date
  +pg_catalog.make_interval(mins=>v_start)
 ) AT TIME ZONE 'Asia/Manila';

END;
$function$;

REVOKE ALL ON FUNCTION private.tt_shift_credit_start(uuid,uuid,timestamp with time zone) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.tt_late_aware_threshold(p_workspace uuid, p_user uuid, p_clock_in timestamp with time zone, p_nine_hour timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$

DECLARE

 v_rule text;
 v_cut integer;
 v_local timestamp;
 v_minute integer;
 v_start timestamptz;

BEGIN

 IF p_clock_in IS NULL
 OR p_nine_hour IS NULL

 THEN
  RETURN p_nine_hour;
 END IF;

 IF private.tt_expected_shift(
  p_workspace,
  p_user,
  p_clock_in
 ) IS NOT NULL

 THEN

  RETURN private.tt_shift_credit_start(
   p_workspace,
   p_user,
   p_clock_in
  )+INTERVAL '10 hours';

 END IF;

 v_rule:=private.tt_late_rule(
  p_workspace,
  p_user
 );

 IF v_rule IS DISTINCT FROM 'standard'

 THEN
  RETURN p_nine_hour;
 END IF;

 v_cut:=private.tt_late_cutoff_minutes(
  p_workspace,
  p_user,
  p_clock_in
 );

 v_local:=p_clock_in
  AT TIME ZONE 'Asia/Manila';

 v_minute:=
  EXTRACT(hour FROM v_local)::integer*60
  +EXTRACT(minute FROM v_local)::integer;

 IF v_minute<=480 THEN

  v_start:=private.tt_shift_credit_start(
   p_workspace,
   p_user,
   p_clock_in
  );

  RETURN v_start+INTERVAL '10 hours';

 END IF;

 IF v_minute<=v_cut
 OR v_minute>=v_cut+600

 THEN
  RETURN p_nine_hour;
 END IF;

 RETURN LEAST(
  p_nine_hour,
  (
   v_local::date
   +pg_catalog.make_interval(mins=>v_cut+600)
  ) AT TIME ZONE 'Asia/Manila'
 );

END;
$function$;

REVOKE ALL ON FUNCTION private.tt_late_aware_threshold(uuid,uuid,timestamp with time zone,timestamp with time zone) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.tt_apply_shift_credit(p_workspace uuid, p_user uuid, p_record jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$

DECLARE

 v_in timestamptz;
 v_out timestamptz;
 v_start timestamptz;
 v_override bigint;
 v_ledger jsonb;
 v_entry record;
 v_new_ledger jsonb:='{}'::jsonb;
 v_changed boolean;
 v_prev timestamptz;

BEGIN

 IF p_record IS NULL

  OR p_workspace IS NULL

  OR p_user IS NULL

  OR p_record->'clockOut' IS NULL

  OR p_record->'clockOut'='null'::jsonb

  OR pg_catalog.jsonb_typeof(
   p_record->'creditedMsOverride'
  )='number'

  OR NOT COALESCE(
   pg_catalog.pg_input_is_valid(
    p_record#>>'{clockIn,timestamp}',
    'timestamptz'
   ),
   false
  )

  OR NOT COALESCE(
   pg_catalog.pg_input_is_valid(
    p_record#>>'{clockOut,timestamp}',
    'timestamptz'
   ),
   false
  )

 THEN
  RETURN p_record;
 END IF;

 v_in:=(
  p_record#>>'{clockIn,timestamp}'
 )::timestamptz;

 v_out:=(
  p_record#>>'{clockOut,timestamp}'
 )::timestamptz;

 v_changed:=private.tt_expected_shift(
  p_workspace,
  p_user,
  v_in
 ) IS NOT NULL;

 v_start:=private.tt_shift_credit_start(
  p_workspace,
  p_user,
  v_in
 );

 IF v_start IS NULL

  OR v_out<v_in

  OR (
   v_start=v_in
   AND NOT v_changed
  )

 THEN
  RETURN p_record;
 END IF;

 v_override:=CASE

  WHEN v_out<=v_start THEN 0

  WHEN v_changed THEN
   private.tt_shift_change_credited_ms(
    v_start,
    v_out
   )

  ELSE
   private.tt_attendance_credited_ms(
    v_start,
    v_out
   )

 END;

 v_ledger:=CASE

  WHEN pg_catalog.jsonb_typeof(
   p_record->'overtimeAdjustments'
  )='object'

  THEN p_record->'overtimeAdjustments'

  ELSE '{}'::jsonb

 END;

 FOR v_entry IN

  SELECT key,value
  FROM pg_catalog.jsonb_each(v_ledger)

 LOOP

  IF NOT COALESCE(
   pg_catalog.pg_input_is_valid(
    v_entry.value->>'previousClockOutAt',
    'timestamptz'
   ),
   false
  )

  THEN
   RETURN p_record;
  END IF;

  v_prev:=(
   v_entry.value->>'previousClockOutAt'
  )::timestamptz;

  v_new_ledger:=v_new_ledger
   ||pg_catalog.jsonb_build_object(

    v_entry.key,

    v_entry.value
    ||pg_catalog.jsonb_build_object(

     'previousCreditedMsOverride',

     CASE

      WHEN v_prev<=v_start THEN 0

      WHEN v_changed THEN
       private.tt_shift_change_credited_ms(
        v_start,
        v_prev
       )

      ELSE
       private.tt_attendance_credited_ms(
        v_start,
        v_prev
       )

     END,

     'expectedCreditedMsOverride',
     v_override

    )
   );

 END LOOP;

 RETURN p_record

  ||pg_catalog.jsonb_build_object(
   'creditedMsOverride',
   v_override
  )

  ||CASE

   WHEN v_new_ledger='{}'::jsonb

   THEN '{}'::jsonb

   ELSE pg_catalog.jsonb_build_object(
    'overtimeAdjustments',
    v_new_ledger
   )

  END;

END;
$function$;

REVOKE ALL ON FUNCTION private.tt_apply_shift_credit(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION private.timetracker_clock_snapshot(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_workspace uuid;
 v_visible_value text;
 v_state jsonb;
 v_records jsonb;
 v_clock_state jsonb;
 v_revision bigint:=0;
 v_updated_at timestamptz;
 v_row_found boolean:=false;
BEGIN
 -- Reuse the exact existing signed-session, module-role, active-workspace and
 -- canonical-board scope contract used by the other TimeTracker read RPCs.
 v_workspace:=public.timetracker_ot_require_scope(p_board_id);

 SELECT public.module_state_visible_value(
    'time-tracker',e.state_key,e.value,v_actor),
   e.revision,e.updated_at
 INTO v_visible_value,v_revision,v_updated_at
 FROM public.module_state_entries e
 WHERE e.workspace_id=v_workspace
  AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1'
  AND e.scope='shared'
  AND e.owner_key='*'
 LIMIT 1;

 v_row_found:=FOUND AND v_visible_value IS NOT NULL;
 IF v_row_found THEN
  v_state:=v_visible_value::jsonb;
  IF pg_catalog.jsonb_typeof(v_state) IS DISTINCT FROM 'object'
   OR v_state->>'version' IS DISTINCT FROM '1'
   OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN
   RAISE EXCEPTION 'TimeTracker attendance state contract invalid'
    USING ERRCODE='22023';
  END IF;

  -- Clock uses only the signed actor's own attendance. GPS is not consumed by
  -- this screen; the write path still captures fresh GPS independently.
  SELECT coalesce(pg_catalog.jsonb_agg(
    item.value #- '{clockIn,geo}' #- '{clockOut,geo}'
  ),'[]'::jsonb)
  INTO v_records
  FROM pg_catalog.jsonb_array_elements(v_state->'records') AS item(value)
  WHERE item.value->>'ownerId'='cloud:'||v_actor::text;

  v_clock_state:=pg_catalog.jsonb_build_object(
   'version',v_state->'version','records',coalesce(v_records,'[]'::jsonb));
 ELSE
  v_revision:=0;
  v_updated_at:=NULL;
  v_clock_state:=pg_catalog.jsonb_build_object(
   'version',1,'records','[]'::jsonb);
 END IF;

 RETURN pg_catalog.jsonb_build_object(
  'contract','tt-clock-snapshot-1',
  

  'shiftChanges',coalesce((

   SELECT jsonb_agg(
    jsonb_build_object(
     'userId',v_actor,
     'expectedAt',s.expected_at,
     'setAt',s.saved_at
    )
   )

   FROM (

    SELECT DISTINCT ON (work_day)

     kind,
     expected_at,
     saved_at

    FROM private.tt_shift_changes

    WHERE workspace_id=v_workspace

    AND employee_id=v_actor

    ORDER BY work_day,id DESC

   ) s

   WHERE s.kind='change'

  ),'[]'::jsonb),

  'actorId',v_actor::text,
  'workspaceId',v_workspace::text,
  'boardId',p_board_id::text,
  'stateKey','timetracker.attendance.v1',
  'scope','shared',
  'rowFound',v_row_found,
  'revision',v_revision,
  'updatedAt',v_updated_at,
  'value',v_clock_state::text
 );
END;
$function$;

CREATE OR REPLACE FUNCTION public.timetracker_late_policy_snapshot(p_board_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_role text; v_all boolean;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 v_role:=private.tt_role_in_workspace(v_actor,v_ws);
 IF v_actor IS NULL OR v_role IS NULL THEN
  RAISE EXCEPTION 'TimeTracker access required' USING ERRCODE='42501';
 END IF;
 v_all:=v_role IN ('System Admin','IT Administrator','HR','Supervisor','Finance');
 RETURN jsonb_build_object(
  'contract','tt-late-policy-1',
  

  'shiftChanges',coalesce((

   SELECT jsonb_agg(

    jsonb_build_object(
     'userId',s.employee_id,
     'expectedAt',s.expected_at,
     'setAt',s.saved_at
    )

   )

   FROM (

    SELECT DISTINCT ON (
     c.employee_id,
     c.work_day
    )

     c.employee_id,
     c.work_day,
     c.kind,
     c.expected_at,
     c.saved_at

    FROM private.tt_shift_changes c

    WHERE c.workspace_id=v_ws

    AND (

     v_all

     OR c.employee_id=v_actor

     OR EXISTS (

      SELECT
      FROM private.tt_auto_clockout_sessions a

      WHERE a.workspace_id=v_ws

      AND a.employee_id=c.employee_id

      AND (
       a.clock_in_at AT TIME ZONE 'Asia/Manila'
      )::date=c.work_day

     )

    )

    ORDER BY
     c.employee_id,
     c.work_day,
     c.id DESC

   ) s

   WHERE s.kind='change'

  ),'[]'::jsonb),

  'workspaceId',v_ws,'boardId',p_board_id,'actorId',v_actor,
  'canManage',v_role IN ('System Admin','IT Administrator','HR'),
  'standardMinutes',480,'extendedMinutes',600,'shiftEndMinutes',1080,
  'employees',coalesce((SELECT jsonb_agg(jsonb_build_object(
     'userId',m.user_id,
     'rule',private.tt_late_rule(v_ws,m.user_id),
     'override',(SELECT p.rule FROM private.tt_late_policies p WHERE p.workspace_id=v_ws AND p.user_id=m.user_id),
     'department',(SELECT d.department FROM private.tt_employee_departments d WHERE d.workspace_id=v_ws AND d.user_id=m.user_id))
    ORDER BY m.user_id)
   FROM public.workspace_members m JOIN public.profiles pr ON pr.id=m.user_id
   WHERE m.workspace_id=v_ws AND m.active AND pr.status='active' AND (v_all OR m.user_id=v_actor)),'[]'::jsonb),
  'otDays',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',g.owner_id,'date',g.ot_date))
   FROM (SELECT r.owner_id,r.ot_date FROM public.timetracker_ot_requests r
    WHERE r.workspace_id=v_ws AND r.status='Approved' AND r.duration_minutes IS NOT NULL
     AND r.ot_date>=(now() AT TIME ZONE 'Asia/Manila')::date-400 AND (v_all OR r.owner_id=v_actor)
    GROUP BY r.owner_id,r.ot_date HAVING sum(private.tt_ot_paid_minutes(r.duration_minutes))>=540) g),'[]'::jsonb));
END;
$function$;

REVOKE ALL ON FUNCTION public.timetracker_late_policy_snapshot(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_late_policy_snapshot(uuid) TO authenticated;

COMMIT;
