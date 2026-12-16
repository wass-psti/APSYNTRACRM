BEGIN;

-- Append-only evidence. Only the latest plan for the Philippine workday applies.
CREATE TABLE private.tt_shift_changes (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 work_day date NOT NULL,
 expected_at timestamptz NOT NULL,
 captured_at timestamptz NOT NULL,
 saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 accuracy_m double precision NOT NULL CHECK(accuracy_m BETWEEN 0 AND 20000000),
 CHECK ((expected_at AT TIME ZONE 'Asia/Manila')::date=work_day)
);
CREATE INDEX tt_shift_change_day ON private.tt_shift_changes(workspace_id,employee_id,work_day,id DESC);
ALTER TABLE private.tt_shift_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_shift_changes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.timetracker_change_shift(p_board_id uuid,p_actor_id uuid,p_expected_at timestamptz,
 p_captured_at timestamptz,p_latitude double precision,p_longitude double precision,p_accuracy double precision)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid();
 ws uuid:=public.timetracker_ot_require_scope(p_board_id);
 attendance jsonb;
 ts timestamptz;
 today date;
BEGIN
 IF actor IS NULL OR actor IS DISTINCT FROM p_actor_id OR ws IS NULL
  OR actor='d613280d-907b-418f-b872-c0f6dd53e580'
  OR NOT coalesce(private.tt_role_in_workspace(actor,ws) IN
   ('Employee','Supervisor','Finance','HR','System Admin','IT Administrator'),false)
 THEN RAISE EXCEPTION 'Individual employee access required' USING ERRCODE='42501'; END IF;

 -- Serialize against the same state row used for clock-in, without creating a log.
 SELECT e.value::jsonb INTO attendance FROM public.module_state_entries e
 WHERE e.workspace_id=ws AND e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1'
 AND e.scope='shared' AND e.owner_key='*' FOR UPDATE;
 ts:=clock_timestamp();
 today:=(ts AT TIME ZONE 'Asia/Manila')::date;
 IF p_expected_at IS NULL OR NOT isfinite(p_expected_at) OR p_expected_at<=ts
  OR date_trunc('minute',p_expected_at)<>p_expected_at
  OR (p_expected_at AT TIME ZONE 'Asia/Manila')::date<>today
 THEN RAISE EXCEPTION 'Choose a future minute today in Philippine time'; END IF;
 IF p_captured_at IS NULL OR p_captured_at NOT BETWEEN ts-interval '5 minutes' AND ts+interval '15 seconds'
  OR p_latitude IS NULL OR p_longitude IS NULL OR p_accuracy IS NULL
 THEN RAISE EXCEPTION 'Reopen Change Shift to capture a fresh location'; END IF;
 IF EXISTS (SELECT FROM jsonb_array_elements(attendance->'records') AS r
  WHERE r->>'ownerId'='cloud:'||actor::text AND
  (r->>'clockOut' IS NULL OR ((r#>>'{clockIn,timestamp}')::timestamptz AT TIME ZONE 'Asia/Manila')::date=today))
 THEN RAISE EXCEPTION 'Change Shift is available before the first clock-in only'; END IF;
 INSERT INTO private.tt_shift_changes(workspace_id,employee_id,work_day,expected_at,captured_at,latitude,longitude,accuracy_m)
 VALUES(ws,actor,today,p_expected_at,p_captured_at,p_latitude,p_longitude,p_accuracy);
 RETURN jsonb_build_object('actorId',actor,'workspaceId',ws,'expectedAt',p_expected_at);
END $$;
REVOKE ALL ON FUNCTION public.timetracker_change_shift(uuid,uuid,timestamptz,timestamptz,double precision,double precision,double precision) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_change_shift(uuid,uuid,timestamptz,timestamptz,double precision,double precision,double precision) TO authenticated;

CREATE FUNCTION private.tt_expected_shift(ws uuid,employee uuid,actual timestamptz)
RETURNS timestamptz LANGUAGE sql STABLE STRICT SET search_path='' AS $$
 SELECT expected_at FROM private.tt_shift_changes
 WHERE workspace_id=ws AND employee_id=employee AND work_day=(actual AT TIME ZONE 'Asia/Manila')::date
 ORDER BY id DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.tt_expected_shift(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;

-- Preserve the existing function identities, grants and fallback rules.
DO $migration$
DECLARE d text; anchor text; sig text;
BEGIN
 FOREACH sig IN ARRAY ARRAY['private.tt_shift_credit_start(uuid,uuid,timestamptz)',
  'private.tt_late_aware_threshold(uuid,uuid,timestamptz,timestamptz)'] LOOP
  d:=pg_get_functiondef(sig::regprocedure);
  anchor:=E'BEGIN\n IF p_clock_in IS NULL';
  IF cardinality(string_to_array(d,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected baseline for %',sig; END IF;
  EXECUTE replace(d,anchor,
   ' expected timestamptz:=private.tt_expected_shift(p_workspace,p_user,p_clock_in);
BEGIN
 IF expected IS NOT NULL THEN RETURN '||
   CASE WHEN sig LIKE '%credit_start%' THEN 'greatest(expected,p_clock_in)'
    ELSE 'private.tt_auto_clockout_threshold(greatest(expected,p_clock_in))' END||
   E'; END IF;\n IF p_clock_in IS NULL');
 END LOOP;

 d:=pg_get_functiondef('private.timetracker_clock_snapshot(uuid)'::regprocedure);
 anchor:=$a$'contract','tt-clock-snapshot-1',$a$;
 IF cardinality(string_to_array(d,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected Clock baseline'; END IF;
 EXECUTE replace(d,anchor,anchor||$a$
  'shiftChanges',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',v_actor,'expectedAt',s.expected_at))
   FROM (SELECT DISTINCT ON (work_day) expected_at FROM private.tt_shift_changes
    WHERE workspace_id=v_workspace AND employee_id=v_actor
    ORDER BY work_day,id DESC) s),'[]'::jsonb),$a$);

 d:=pg_get_functiondef('public.timetracker_late_policy_snapshot(uuid)'::regprocedure);
 anchor:=$a$'contract','tt-late-policy-1',$a$;
 IF cardinality(string_to_array(d,anchor))<>2 THEN RAISE EXCEPTION 'Unexpected policy baseline'; END IF;
 EXECUTE replace(d,anchor,anchor||$a$
  'shiftChanges',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',s.employee_id,'expectedAt',s.expected_at))
   FROM (SELECT DISTINCT ON (employee_id,work_day) employee_id,expected_at FROM private.tt_shift_changes
    WHERE workspace_id=v_ws AND (v_all OR employee_id=v_actor OR EXISTS (
      SELECT FROM private.tt_auto_clockout_sessions a WHERE a.workspace_id=v_ws
      AND a.employee_id=tt_shift_changes.employee_id
      AND (a.clock_in_at AT TIME ZONE 'Asia/Manila')::date=tt_shift_changes.work_day))
    ORDER BY employee_id,work_day,id DESC) s),'[]'::jsonb),$a$);
END $migration$;
COMMIT;
