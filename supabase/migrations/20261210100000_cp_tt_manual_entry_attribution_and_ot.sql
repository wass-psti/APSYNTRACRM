-- CP-TT-MANUAL-ENTRY-01: manual attendance attribution and automatic approved OT.
--
-- 1. Every manual attendance log (today's active clock-in and past-date logs)
--    records who added it and why: record.manualEntry =
--    {addedBy, addedByName, addedByRole, reason, addedAt}.
-- 2. Existing manual logs are backfilled from private.tt_attendance_admin_audit
--    (the immutable 'create' row written when the log was added).
-- 3. A past-date (completed) manual log automatically receives the employee's
--    APPROVED duration OT for that Philippine date, through the same
--    private.tt_ot_attendance_adjust 'grant' path used when OT is approved.
--    An OT request that cannot be applied is skipped and reported; it never
--    prevents the attendance log from being saved.
-- 4. The workspace-wide shared read exposes manualEntry (name, role, reason,
--    time; no user ids) and an OT summary (minutes only) to every account.
-- Existing attendance times and OT requests are not changed by this migration.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('public.timetracker_attendance_admin_create(uuid,uuid,timestamp with time zone,text,text,text,bigint)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_attendance_admin_create_historical(uuid,uuid,date,timestamp with time zone,timestamp with time zone,text,text,text,text,bigint,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_shared_read_snapshot(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_ot_attendance_adjust(uuid,uuid,uuid,uuid,uuid,date,integer,uuid,text,boolean)') IS NULL
  OR pg_catalog.to_regclass('private.tt_attendance_admin_audit') IS NULL
 THEN RAISE EXCEPTION 'TimeTracker manual attendance / OT baseline required' USING ERRCODE='55000'; END IF;
 IF NOT pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('tt-auto-clockout-control',0)) THEN
  RAISE EXCEPTION 'Regular scheduler is busy' USING ERRCODE='55P03'; END IF;
END;
$preflight$;

-- Attribution object stored on the attendance record.
CREATE FUNCTION private.tt_manual_entry_meta(p_ws uuid,p_actor uuid,p_reason text,p_at timestamptz)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT pg_catalog.jsonb_build_object(
  'addedBy',p_actor::text,
  'addedByName',COALESCE((SELECT NULLIF(pg_catalog.btrim(p.display_name),'') FROM public.profiles p WHERE p.id=p_actor),
   'TimeTracker administrator'),
  'addedByRole',COALESCE(private.tt_role_in_workspace(p_actor,p_ws),'Administrator'),
  'reason',NULLIF(pg_catalog.left(pg_catalog.btrim(COALESCE(p_reason,'')),500),''),
  'addedAt',pg_catalog.to_char(p_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
$f$;
REVOKE ALL ON FUNCTION private.tt_manual_entry_meta(uuid,uuid,text,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;

-- Apply every approved, not-yet-associated duration OT for one employee/date to
-- one completed record. Each request runs in its own subtransaction.
CREATE FUNCTION private.tt_manual_attendance_apply_approved_ot(
 p_ws uuid,p_board uuid,p_actor uuid,p_owner uuid,p_record_id uuid,p_day date)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $f$
DECLARE
 r record; v_result jsonb; v_applied jsonb:='[]'::jsonb; v_skipped jsonb:='[]'::jsonb;
 v_revision bigint;
BEGIN
 FOR r IN
  SELECT q.id,q.ot_date,q.duration_minutes
  FROM public.timetracker_ot_requests q
  WHERE q.workspace_id=p_ws AND q.owner_id=p_owner AND q.ot_date=p_day
   AND q.status='Approved' AND q.ot_policy IN ('duration-v1','manual-duration-v1')
   AND (q.attendance_record_id IS NULL OR q.attendance_record_id=p_record_id)
  ORDER BY q.decided_at NULLS LAST,q.submitted_at,q.id
 LOOP
  BEGIN
   v_result:=private.tt_ot_attendance_adjust(p_ws,p_board,p_actor,p_owner,r.id,r.ot_date,
    r.duration_minutes,p_record_id,'grant',false);
   IF v_result->>'action' IN ('extended','reopened')
    OR (v_result->>'action'='none' AND v_result->>'reason' IN ('already_applied','already_covered')) THEN
    v_applied:=v_applied||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
     'requestId',r.id::text,'minutes',r.duration_minutes,'action',
     COALESCE(NULLIF(v_result->>'reason',''),v_result->>'action')));
    IF v_result ? 'revision' THEN v_revision:=(v_result->>'revision')::bigint; END IF;
   ELSE
    v_skipped:=v_skipped||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
     'requestId',r.id::text,'minutes',r.duration_minutes,
     'reason',COALESCE(v_result->>'reason',v_result->>'action','not_applied')));
   END IF;
  EXCEPTION WHEN OTHERS THEN
   v_skipped:=v_skipped||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'requestId',r.id::text,'minutes',r.duration_minutes,'reason',SQLERRM));
  END;
 END LOOP;
 RETURN pg_catalog.jsonb_build_object('applied',v_applied,'skipped',v_skipped,'revision',v_revision);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_manual_attendance_apply_approved_ot(uuid,uuid,uuid,uuid,uuid,date)
 FROM PUBLIC,anon,authenticated,service_role;

DO $patch$
DECLARE d text; old text; replacement text;
 anchor constant text:=$a$'source','admin-manual-clockin','recordedBy',v_actor::text,'recordedAt',v_now)),$a$;
BEGIN
 -- 1a. Today's active manual clock-in: attribution only (approved OT for an
 -- active session is already applied by the automatic clock-out scheduler).
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_attendance_admin_create(uuid,uuid,timestamp with time zone,text,text,text,bigint)'::regprocedure),E'\r\n',E'\n');
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,anchor))<>2 THEN
  RAISE EXCEPTION 'Manual clock-in record anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,anchor,anchor||E'\n  ''manualEntry'',private.tt_manual_entry_meta(v_ws,v_actor,v_reason,v_now),');

 -- 1b. Past-date manual log: attribution + approved OT.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_attendance_admin_create_historical(uuid,uuid,date,timestamp with time zone,timestamp with time zone,text,text,text,text,bigint,uuid)'::regprocedure),E'\r\n',E'\n');
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,anchor))<>2 THEN
  RAISE EXCEPTION 'Historical attendance record anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,anchor,anchor||E'\n  ''manualEntry'',private.tt_manual_entry_meta(v_ws,v_actor,v_reason,v_now),');

 old:=E' v_existing_record jsonb;\nBEGIN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Historical attendance declaration anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E' v_existing_record jsonb;\n v_ot jsonb;\n v_final bigint;\nBEGIN');

 old:=E' NOTIFY pgrst,''reload schema'';\n RETURN pg_catalog.jsonb_build_object(\n  ''mode'',''COMMITTED'',''contract'',''tt-admin-historical-attendance-1'',\n  ''replayed'',false,';
 replacement:=E' -- Approved OT already filed for this employee and Philippine date is added\n'
  ||E' -- to the new log through the standard OT attendance grant path.\n'
  ||E' v_ot:=private.tt_manual_attendance_apply_approved_ot(v_ws,p_board_id,v_actor,p_employee_id,v_id,p_attendance_day);\n'
  ||E' v_final:=GREATEST(v_next,COALESCE((v_ot->>''revision'')::bigint,v_next));\n'
  ||E' IF EXISTS (\n  SELECT 1 FROM private.tt_auto_clockout_sessions\n  WHERE workspace_id=v_ws AND board_id=p_board_id AND record_id=v_id\n ) THEN\n'
  ||E'  RAISE EXCEPTION ''Historical completed attendance must never enter automatic clock-out enrollment''\n   USING ERRCODE=''55000'';\n END IF;\n\n'
  ||old;
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Historical attendance return anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,replacement);

 old:=E'  ''recordId'',v_id::text,''revision'',v_next,\n  ''clockOutAt'',pg_catalog.to_char(v_clock_out_at AT TIME ZONE ''UTC'',''YYYY-MM-DD"T"HH24:MI:SS.MS"Z"''),\n  ''clockOutMethod'',v_method,''committedAt'',v_now);';
 replacement:=E'  ''recordId'',v_id::text,''revision'',v_final,\n  ''clockOutAt'',pg_catalog.to_char(v_clock_out_at AT TIME ZONE ''UTC'',''YYYY-MM-DD"T"HH24:MI:SS.MS"Z"''),\n  ''clockOutMethod'',v_method,''committedAt'',v_now,\n  ''overtimeApplied'',v_ot->''applied'',''overtimeSkipped'',v_ot->''skipped'');';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Historical attendance receipt anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);

 -- 2. Shared read: expose attribution and an OT summary, never ids/GPS/audit.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),E'\r\n',E'\n');
 old:=E'  ''creditedMsOverride'',r.value->''creditedMsOverride''\n ) ORDER BY';
 replacement:=E'  ''creditedMsOverride'',r.value->''creditedMsOverride'',\n'
  ||E'  ''manualEntry'',CASE WHEN jsonb_typeof(r.value->''manualEntry'')=''object'' THEN\n'
  ||E'   jsonb_build_object(''addedByName'',r.value#>>''{manualEntry,addedByName}'',\n'
  ||E'    ''addedByRole'',r.value#>>''{manualEntry,addedByRole}'',\n'
  ||E'    ''reason'',r.value#>>''{manualEntry,reason}'',''addedAt'',r.value#>>''{manualEntry,addedAt}'')\n'
  ||E'   ELSE NULL END,\n'
  ||E'  ''overtimeAdjustments'',CASE WHEN jsonb_typeof(r.value->''overtimeAdjustments'')=''object'' THEN\n'
  ||E'   (SELECT jsonb_object_agg(k.key,jsonb_build_object(''minutes'',k.value->''minutes''))\n'
  ||E'    FROM jsonb_each(r.value->''overtimeAdjustments'') k) ELSE NULL END\n ) ORDER BY';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Shared read allowlist anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,replacement);
END;
$patch$;

-- 3. Backfill attribution on existing manual logs from their audit 'create' row.
DO $backfill$
DECLARE
 s record; v_state jsonb; v_records jsonb; v_next bigint; v_now timestamptz:=pg_catalog.clock_timestamp();
 v_changed integer;
BEGIN
 FOR s IN
  SELECT e.workspace_id,e.value,e.revision FROM public.module_state_entries e
  WHERE e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1'
   AND e.scope='shared' AND e.owner_key='*'
  FOR UPDATE
 LOOP
  v_state:=s.value::jsonb;
  IF v_state->>'version' IS DISTINCT FROM '1' OR pg_catalog.jsonb_typeof(v_state->'records') IS DISTINCT FROM 'array' THEN
   CONTINUE; END IF;
  SELECT pg_catalog.jsonb_agg(CASE WHEN a.actor_id IS NOT NULL
    THEN r.value||pg_catalog.jsonb_build_object('manualEntry',
     private.tt_manual_entry_meta(s.workspace_id,a.actor_id,a.reason,a.committed_at))
    ELSE r.value END ORDER BY r.ord),
   pg_catalog.count(a.actor_id)
  INTO v_records,v_changed
  FROM pg_catalog.jsonb_array_elements(v_state->'records') WITH ORDINALITY r(value,ord)
  LEFT JOIN LATERAL (
   SELECT au.actor_id,au.reason,au.committed_at FROM private.tt_attendance_admin_audit au
   WHERE au.workspace_id=s.workspace_id AND au.action='create'
    AND (r.value->>'id')=ANY(au.record_ids)
    AND r.value#>>'{clockIn,geo,source}'='admin-manual-clockin'
    AND pg_catalog.jsonb_typeof(r.value->'manualEntry') IS DISTINCT FROM 'object'
   ORDER BY au.committed_at LIMIT 1) a ON true;
  IF COALESCE(v_changed,0)=0 THEN CONTINUE; END IF;
  v_state:=pg_catalog.jsonb_set(v_state,'{records}',v_records,true);
  IF NOT COALESCE(public.module_state_invariants_valid('time-tracker','timetracker.attendance.v1',v_state::text),false) THEN
   RAISE EXCEPTION 'Manual entry backfill violates attendance invariants' USING ERRCODE='23514'; END IF;
  INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value,revision,updated_by,updated_at)
  VALUES(s.workspace_id,'time-tracker','timetracker.attendance.v1.backup','shared','*',s.value,1,NULL,v_now)
  ON CONFLICT ON CONSTRAINT module_state_entries_pkey DO UPDATE
  SET value=EXCLUDED.value,revision=public.module_state_entries.revision+1,updated_at=v_now;
  UPDATE public.module_state_entries SET value=v_state::text,revision=revision+1,updated_at=v_now
  WHERE workspace_id=s.workspace_id AND module_id='time-tracker' AND state_key='timetracker.attendance.v1'
   AND scope='shared' AND owner_key='*'
  RETURNING revision INTO v_next;
  IF v_next IS NULL OR v_next<=s.revision THEN
   RAISE EXCEPTION 'Attendance revision did not advance during backfill' USING ERRCODE='55000'; END IF;
  RAISE NOTICE 'Manual entry attribution backfilled: workspace %, % log(s)',s.workspace_id,v_changed;
 END LOOP;
END;
$backfill$;

-- 4. Postflight.
DO $postflight$
BEGIN
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_attendance_admin_create(uuid,uuid,timestamp with time zone,text,text,text,bigint)'::regprocedure),'tt_manual_entry_meta')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_attendance_admin_create_historical(uuid,uuid,date,timestamp with time zone,timestamp with time zone,text,text,text,text,bigint,uuid)'::regprocedure),'tt_manual_attendance_apply_approved_ot')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),'manualEntry')=0
 THEN RAISE EXCEPTION 'Manual entry attribution / OT patch incomplete' USING ERRCODE='55000'; END IF;
END;
$postflight$;

COMMIT;
