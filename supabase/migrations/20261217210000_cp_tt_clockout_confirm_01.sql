-- CP-TT-CLOCKOUT-CONFIRM-01: an automatic clock-out still needs the employee's own clock-out.
--
-- Policy
--   * The shift still closes by itself at the shift end or at the end of
--     approved overtime. Recorded clock-out, credited hours, OT and payroll are
--     NOT changed by anything in this file.
--   * The employee must still press Clock out. That press stores WHEN (server
--     time) and WHERE (a fresh browser GPS fix) as separate evidence.
--   * Until it is done the employee cannot start a new session.
--   * If HR or a System Admin corrects that log's clock-out, the employee is
--     released: the correction already answers the question.
--
-- Scope
--   * Starts when this migration is applied. Older logs are never asked about.
--   * Individual employee accounts only. The shared OJT login is not affected.
--   * The confirmation is never geofenced, like every other clock-out.
--
-- Switch off without removing anything:
--   UPDATE private.tt_clockout_confirm_policy SET enabled=false;
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_ot_require_scope(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.timetracker_clock_snapshot(uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_gps_snapshot(uuid,date,date,uuid)') IS NULL THEN
  RAISE EXCEPTION 'Clock-out confirmation prerequisites missing' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regclass('private.tt_clockout_confirmations') IS NOT NULL THEN
  RAISE EXCEPTION 'Clock-out confirmation already installed; review before applying' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- 1. Switch and evidence
-- ---------------------------------------------------------------------------

CREATE TABLE private.tt_clockout_confirm_policy (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
 enabled boolean NOT NULL DEFAULT true,
 effective_from timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp()
);
INSERT INTO private.tt_clockout_confirm_policy DEFAULT VALUES;
ALTER TABLE private.tt_clockout_confirm_policy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_clockout_confirm_policy FROM PUBLIC,anon,authenticated,service_role;

-- Append-only. The newest row for a record is the one shown.
CREATE TABLE private.tt_clockout_confirmations (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL,
 board_id uuid NOT NULL,
 record_id text NOT NULL CHECK (pg_catalog.length(record_id) BETWEEN 1 AND 150),
 employee_id uuid NOT NULL,
 recorded_clock_out_at timestamptz NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT pg_catalog.clock_timestamp(),
 captured_at timestamptz NOT NULL,
 latitude numeric NOT NULL CHECK (latitude BETWEEN -90 AND 90),
 longitude numeric NOT NULL CHECK (longitude BETWEEN -180 AND 180),
 accuracy_m numeric NOT NULL CHECK (accuracy_m BETWEEN 0 AND 100000)
);
CREATE INDEX tt_clockout_confirmations_record
 ON private.tt_clockout_confirmations (workspace_id,record_id,id DESC);
ALTER TABLE private.tt_clockout_confirmations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_clockout_confirmations FROM PUBLIC,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- 2. One definition of "still needs a clock-out"
--
-- Takes the attendance state the caller has already read, so the Clock poll
-- does not parse the shared state a second time.
--
-- clockOut.geo.generatedAt is when the scheduler closed the session. If later
-- approved OT reopens a session and it closes again, an earlier confirmation
-- no longer covers it and the employee is asked again.
-- ---------------------------------------------------------------------------

CREATE FUNCTION private.tt_clockout_confirm_rows(p_state jsonb,p_workspace uuid,p_employee uuid)
RETURNS TABLE(record_id text,employee_id uuid,clock_in_at timestamptz,clock_out_at timestamptz,
 confirmed_at timestamptz,required boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 WITH closed AS MATERIALIZED (
  SELECT r.value->>'id' AS record_id,
   pg_catalog.substr(r.value->>'ownerId',7)::uuid AS employee_id,
   (r.value#>>'{clockIn,timestamp}')::timestamptz AS clock_in_at,
   (r.value#>>'{clockOut,timestamp}')::timestamptz AS clock_out_at,
   COALESCE(r.value#>>'{clockOut,geo,generatedAt}',r.value#>>'{clockOut,timestamp}')::timestamptz AS closed_at,
   COALESCE(r.value->'timeHistory' @> '[{"field":"clockOut"}]'::jsonb,false) AS corrected
  FROM pg_catalog.jsonb_array_elements(
   CASE WHEN pg_catalog.jsonb_typeof(p_state->'records')='array'
    THEN p_state->'records' ELSE '[]'::jsonb END) r(value)
  WHERE CASE
   WHEN r.value#>'{clockOut,automatic}' IS DISTINCT FROM 'true'::jsonb THEN false
   WHEN p_employee IS NOT NULL AND r.value->>'ownerId'<>'cloud:'||p_employee::text THEN false
   ELSE COALESCE(r.value->>'ownerId','') ~ '^cloud:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND COALESCE(r.value->>'id','')<>''
    AND COALESCE(r.value#>>'{clockIn,timestamp}','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ]'
    AND COALESCE(r.value#>>'{clockOut,timestamp}','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ]' END
 ), latest AS (
  SELECT DISTINCT ON (c.record_id) c.record_id,c.employee_id,c.confirmed_at
  FROM private.tt_clockout_confirmations c
  WHERE c.workspace_id=p_workspace AND (p_employee IS NULL OR c.employee_id=p_employee)
  ORDER BY c.record_id,c.id DESC
 )
 SELECT x.record_id,x.employee_id,x.clock_in_at,x.clock_out_at,l.confirmed_at,
  (l.confirmed_at IS NULL AND NOT x.corrected AND p.enabled)
 FROM closed x
 CROSS JOIN private.tt_clockout_confirm_policy p
 LEFT JOIN latest l ON l.record_id=x.record_id AND l.employee_id=x.employee_id
  AND l.confirmed_at>=x.closed_at
 WHERE x.closed_at>=p.effective_from
  AND x.employee_id<>'d613280d-907b-418f-b872-c0f6dd53e580'::uuid
$f$;
REVOKE ALL ON FUNCTION private.tt_clockout_confirm_rows(jsonb,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- The employee's own outstanding clock-out (oldest first), for the Clock screen.
CREATE FUNCTION private.tt_clockout_confirm_pending(p_state jsonb,p_workspace uuid,p_employee uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 SELECT pg_catalog.jsonb_build_object(
  'enabled',COALESCE((SELECT p.enabled FROM private.tt_clockout_confirm_policy p),false),
  'pending',(SELECT pg_catalog.jsonb_build_object('recordId',r.record_id,
     'clockInAt',r.clock_in_at,'clockOutAt',r.clock_out_at)
   FROM private.tt_clockout_confirm_rows(p_state,p_workspace,p_employee) r
   WHERE r.required ORDER BY r.clock_in_at,r.record_id LIMIT 1))
$f$;
REVOKE ALL ON FUNCTION private.tt_clockout_confirm_pending(jsonb,uuid,uuid)
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.tt_attendance_state(p_workspace uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $f$
 SELECT e.value::jsonb FROM public.module_state_entries e
 WHERE e.workspace_id=p_workspace AND e.module_id='time-tracker'
  AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
$f$;
REVOKE ALL ON FUNCTION private.tt_attendance_state(uuid)
 FROM PUBLIC,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- 3. The employee's clock-out
-- ---------------------------------------------------------------------------

CREATE FUNCTION public.timetracker_clockout_confirm(p_board_id uuid,p_record_id text,p_geo jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 v_actor uuid:=auth.uid();
 v_ws uuid;
 v_row record;
 v_captured timestamptz;
 v_now timestamptz;
 v_mode text:='COMMITTED';
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR v_actor='d613280d-907b-418f-b872-c0f6dd53e580'::uuid
  OR private.tt_role_in_workspace(v_actor,v_ws) IS NULL THEN
  RAISE EXCEPTION 'Individual employee access required' USING ERRCODE='42501';
 END IF;
 IF p_geo IS NULL OR pg_catalog.jsonb_typeof(p_geo)<>'object'
  OR p_geo->>'status' IS DISTINCT FROM 'captured'
  OR p_geo->>'source' IS DISTINCT FROM 'browser-geolocation'
  OR COALESCE(p_geo->>'latitude','') !~ '^-?[0-9]+(\.[0-9]+)?$'
  OR COALESCE(p_geo->>'longitude','') !~ '^-?[0-9]+(\.[0-9]+)?$'
  OR COALESCE(p_geo->>'accuracy','') !~ '^[0-9]+(\.[0-9]+)?$'
  OR COALESCE(p_geo->>'capturedAt','') !~
   '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
  RAISE EXCEPTION 'Fresh browser GPS evidence required' USING ERRCODE='22023';
 END IF;
 IF (p_geo->>'latitude')::numeric NOT BETWEEN -90 AND 90
  OR (p_geo->>'longitude')::numeric NOT BETWEEN -180 AND 180
  OR (p_geo->>'accuracy')::numeric NOT BETWEEN 0 AND 100000 THEN
  RAISE EXCEPTION 'GPS coordinates or accuracy invalid' USING ERRCODE='22023';
 END IF;
 BEGIN
  v_captured:=(p_geo->>'capturedAt')::timestamptz;
 EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
  RAISE EXCEPTION 'GPS capture time invalid' USING ERRCODE='22023';
 END;

 -- One press at a time per employee, so a double press stores one row.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  v_ws::text||':time-tracker:clockout-confirm:'||v_actor::text,0));
 v_now:=pg_catalog.clock_timestamp();
 IF v_captured NOT BETWEEN v_now-interval '10 minutes' AND v_now+interval '2 minutes' THEN
  RAISE EXCEPTION 'GPS fix is expired or in the future' USING ERRCODE='22023';
 END IF;

 SELECT r.* INTO v_row
 FROM private.tt_clockout_confirm_rows(private.tt_attendance_state(v_ws),v_ws,v_actor) r
 WHERE r.record_id=p_record_id;
 IF NOT FOUND OR (v_row.confirmed_at IS NULL AND NOT v_row.required) THEN
  RAISE EXCEPTION 'No clock-out is waiting for this session. Refresh attendance.' USING ERRCODE='22023';
 END IF;
 IF v_row.confirmed_at IS NOT NULL THEN
  v_mode:='ALREADY_CONFIRMED';
  v_now:=v_row.confirmed_at;
 ELSE
  INSERT INTO private.tt_clockout_confirmations(workspace_id,board_id,record_id,employee_id,
   recorded_clock_out_at,confirmed_at,captured_at,latitude,longitude,accuracy_m)
  VALUES(v_ws,p_board_id,v_row.record_id,v_actor,v_row.clock_out_at,v_now,v_captured,
   (p_geo->>'latitude')::numeric,(p_geo->>'longitude')::numeric,(p_geo->>'accuracy')::numeric);
 END IF;
 RETURN pg_catalog.jsonb_build_object('contract','tt-clockout-confirm-1','mode',v_mode,
  'actorId',v_actor::text,'workspaceId',v_ws::text,'boardId',p_board_id::text,
  'recordId',v_row.record_id,'confirmedAt',v_now,'clockOutAt',v_row.clock_out_at);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_clockout_confirm(uuid,text,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_clockout_confirm(uuid,text,jsonb) TO authenticated;

-- Log read: who clocked out, when, and who still has not. Same audience as the
-- workspace-wide Log. No coordinates: those stay behind timetracker_gps_snapshot.
CREATE FUNCTION public.timetracker_clockout_confirm_snapshot(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE v_actor uuid:=auth.uid(); v_ws uuid; v_state jsonb; v_rows jsonb;
BEGIN
 v_ws:=public.timetracker_ot_require_scope(p_board_id);
 IF v_actor IS NULL OR private.tt_role_in_workspace(v_actor,v_ws) IS NULL THEN
  RAISE EXCEPTION 'TimeTracker workspace membership required' USING ERRCODE='42501';
 END IF;
 v_state:=private.tt_attendance_state(v_ws);
 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'recordId',r.record_id,'employeeId',r.employee_id::text,
   'confirmedAt',r.confirmed_at,'required',r.required)),'[]'::jsonb)
 INTO v_rows
 FROM private.tt_clockout_confirm_rows(v_state,v_ws,NULL) r
 WHERE r.required OR r.confirmed_at IS NOT NULL;
 RETURN pg_catalog.jsonb_build_object('contract','tt-clockout-confirm-snapshot-1',
  'actorId',v_actor::text,'workspaceId',v_ws::text,'boardId',p_board_id::text,
  'own',private.tt_clockout_confirm_pending(v_state,v_ws,v_actor),'rows',v_rows);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_clockout_confirm_snapshot(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_clockout_confirm_snapshot(uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Connect it to the existing functions
-- ---------------------------------------------------------------------------

DO $patch$
DECLARE d text; old text;
BEGIN
 -- 4a. A new clock-in waits for the outstanding clock-out.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure),E'\r\n',E'\n');
 old:='  -- Existing raw engine owns serialized, per-actor mutations, state integrity,';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Attendance commit anchor drift' USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,
  E'  -- CP-TT-CLOCKOUT-CONFIRM-01. Clock-in only; a clock-out is never blocked.\n'
  ||E'  IF p_action=''clock-in'' AND private.tt_clockout_confirm_pending(\n'
  ||E'    private.tt_attendance_state(v_ws),v_ws,v_user)->''pending''<>''null''::jsonb THEN\n'
  ||E'    RAISE EXCEPTION ''Clock out of your last session first. It was closed automatically, but your own clock-out is still required.''\n'
  ||E'      USING ERRCODE=''22023'';\n'
  ||E'  END IF;\n\n'
  ||old);

 -- 4b. The Clock screen learns about it in the read it already makes.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'private.timetracker_clock_snapshot(uuid)'::regprocedure),E'\r\n',E'\n');
 old:='''contract'',''tt-clock-snapshot-1'',';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Clock snapshot anchor drift' USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,old
  ||E'\n  ''clockOutConfirm'',private.tt_clockout_confirm_pending(v_state,v_workspace,v_actor),');

 -- 4c. GPS evidence: an automatic clock-out has no fix of its own, so show the
 -- employee's confirmed one, at the time they actually pressed Clock out.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_gps_snapshot(uuid,date,date,uuid)'::regprocedure),E'\r\n',E'\n');
 old:='JOIN active_members am ON r.value->>''ownerId''=''cloud:''||am.user_id::text';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'GPS evidence member anchor drift' USING ERRCODE='55000';
 END IF;
 d:=pg_catalog.replace(d,old,old
  ||E'\n  LEFT JOIN (SELECT DISTINCT ON (c.record_id) c.* FROM private.tt_clockout_confirmations c\n'
  ||E'   WHERE c.workspace_id=v_ws ORDER BY c.record_id,c.id DESC) cc\n'
  ||E'   ON cc.record_id=r.value->>''id'' AND cc.employee_id=am.user_id');
 old:='(''out''::text,r.value->''clockOut'')';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'GPS evidence clock-out anchor drift' USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,
  E'(''out''::text,CASE WHEN cc.id IS NOT NULL\n'
  ||E'            AND r.value#>''{clockOut,automatic}''=''true''::jsonb\n'
  ||E'            AND r.value#>>''{clockOut,geo,status}'' IS DISTINCT FROM ''captured''\n'
  ||E'            AND cc.confirmed_at>=COALESCE((r.value#>>''{clockOut,geo,generatedAt}'')::timestamptz,''-infinity''::timestamptz)\n'
  ||E'           THEN pg_catalog.jsonb_build_object(\n'
  ||E'            ''timestamp'',pg_catalog.to_char(cc.confirmed_at AT TIME ZONE ''UTC'',''YYYY-MM-DD"T"HH24:MI:SS.MS"Z"''),\n'
  ||E'            ''geo'',pg_catalog.jsonb_build_object(''status'',''captured'',''source'',''browser-geolocation'',\n'
  ||E'             ''latitude'',cc.latitude,''longitude'',cc.longitude,''accuracy'',cc.accuracy_m))\n'
  ||E'           ELSE r.value->''clockOut'' END)');
END;
$patch$;

DO $postflight$
BEGIN
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef(
   'public.timetracker_attendance_commit_v2(uuid,text,text,text,text,jsonb,text)'::regprocedure),'tt_clockout_confirm_pending')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef(
   'private.timetracker_clock_snapshot(uuid)'::regprocedure),'clockOutConfirm')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef(
   'public.timetracker_gps_snapshot(uuid,date,date,uuid)'::regprocedure),'tt_clockout_confirmations')=0 THEN
  RAISE EXCEPTION 'Clock-out confirmation is not fully connected' USING ERRCODE='55000';
 END IF;
END;
$postflight$;

NOTIFY pgrst,'reload schema';
COMMIT;
