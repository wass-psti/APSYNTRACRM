-- CP-TT-LOG-03: offsite note corrections and their history.
--
-- 1. HR and System Admin can change a log's offsite note (clockIn.workNote)
--    through the existing signed attendance correction RPC
--    (public.timetracker_attendance_admin_mutate, patch key "workNote").
--    IT Administrator stays limited to Clock-In / Clock-Out times. Employees
--    still write the note only when they clock in.
-- 2. Every change is kept on the log as record.noteHistory (newest last, at
--    most 20 entries): previous note, new note, who (name and role) and when.
--    The private before/after audit row is still written as for any correction.
-- 3. The workspace-wide shared read exposes noteHistory to every account
--    (names and roles only, never user ids).
-- Existing attendance records are not changed by this migration.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_shared_read_snapshot(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.module_role_for(text,uuid)') IS NULL
 THEN RAISE EXCEPTION 'TimeTracker attendance correction baseline required' USING ERRCODE='55000'; END IF;
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),'manualEntry')=0 THEN
  RAISE EXCEPTION 'Apply 20261210100000_cp_tt_manual_entry_attribution_and_ot first' USING ERRCODE='55000'; END IF;
END;
$preflight$;

DO $patch$
DECLARE d text; old text;
BEGIN
 -- 1. Correction payload: accept and apply "workNote".
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid)'::regprocedure),E'\r\n',E'\n');
 old:=E'  v_time_changed boolean := false;\nBEGIN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Correction declaration anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E'  v_time_changed boolean := false;\n  v_note text;\n  v_previous_note text;\n  v_history jsonb;\nBEGIN');

 old:=E'      ''clockOutAt'',''clockOutGeo'',''status'',''creditedMsOverride''\n    ) THEN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Correction field list anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E'      ''clockOutAt'',''clockOutGeo'',''status'',''creditedMsOverride'',''workNote''\n    ) THEN');

 old:=E'  IF p_patch ? ''location'' THEN\n    v_location := p_patch->>''location'';';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Correction location anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,
  E'  -- CP-TT-LOG-03: offsite note correction, kept in the log''s note history.\n'
  ||E'  IF p_patch ? ''workNote'' THEN\n'
  ||E'    IF pg_catalog.jsonb_typeof(p_patch->''workNote'') NOT IN (''string'',''null'') THEN\n'
  ||E'      RAISE EXCEPTION ''Offsite note must be text'' USING ERRCODE=''22023'';\n'
  ||E'    END IF;\n'
  ||E'    v_note := NULLIF(pg_catalog.btrim(COALESCE(p_patch->>''workNote'','''')),'''');\n'
  ||E'    IF v_note IS NOT NULL AND pg_catalog.char_length(v_note)>500 THEN\n'
  ||E'      RAISE EXCEPTION ''Offsite note exceeds 500 characters'' USING ERRCODE=''22023'';\n'
  ||E'    END IF;\n'
  ||E'    v_previous_note := NULLIF(pg_catalog.btrim(COALESCE(v_clock_in->>''workNote'','''')),'''');\n'
  ||E'    IF v_note IS DISTINCT FROM v_previous_note THEN\n'
  ||E'      v_history := CASE WHEN pg_catalog.jsonb_typeof(v_record->''noteHistory'')=''array''\n'
  ||E'        THEN v_record->''noteHistory'' ELSE ''[]''::jsonb END\n'
  ||E'        || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(\n'
  ||E'          ''previous'',v_previous_note,''note'',v_note,\n'
  ||E'          ''changedByName'',COALESCE((SELECT NULLIF(pg_catalog.btrim(p.display_name),'''') FROM public.profiles p WHERE p.id=p_actor),''TimeTracker administrator''),\n'
  ||E'          ''changedByRole'',COALESCE(public.module_role_for(''time-tracker'',p_actor),private.tt_role_in_workspace(p_actor,p_workspace),''Administrator''),\n'
  ||E'          ''changedAt'',pg_catalog.to_char(pg_catalog.clock_timestamp() AT TIME ZONE ''UTC'',''YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'')));\n'
  ||E'      IF pg_catalog.jsonb_array_length(v_history)>20 THEN\n'
  ||E'        SELECT pg_catalog.jsonb_agg(h.value ORDER BY h.ord) INTO v_history\n'
  ||E'        FROM pg_catalog.jsonb_array_elements(v_history) WITH ORDINALITY h(value,ord)\n'
  ||E'        WHERE h.ord>pg_catalog.jsonb_array_length(v_history)-20;\n'
  ||E'      END IF;\n'
  ||E'      v_record := v_record || pg_catalog.jsonb_build_object(''noteHistory'',v_history);\n'
  ||E'      v_clock_in := CASE WHEN v_note IS NULL THEN v_clock_in - ''workNote''\n'
  ||E'        ELSE pg_catalog.jsonb_set(v_clock_in,ARRAY[''workNote''],pg_catalog.to_jsonb(v_note),true) END;\n'
  ||E'    END IF;\n'
  ||E'  END IF;\n\n'
  ||old);
 EXECUTE d;

 -- 2. HR may correct the offsite note as well as location and times.
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'::regprocedure),E'\r\n',E'\n');
 old:=E'WHERE k NOT IN (''location'',''clockInAt'',''clockOutAt'')) THEN';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'HR correction allowlist anchor drift' USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,old,E'WHERE k NOT IN (''location'',''clockInAt'',''clockOutAt'',''workNote'')) THEN');
 old:='HR may only correct the location, Clock-In and Clock-Out';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'HR correction message anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,'HR may only correct the location, offsite note, Clock-In and Clock-Out');

 -- 3. Shared read: note history (display fields only).
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef('public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),E'\r\n',E'\n');
 old:=E'  ''creditedMsOverride'',r.value->''creditedMsOverride'',\n';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))<>2 THEN
  RAISE EXCEPTION 'Shared read allowlist anchor drift' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(d,old,old
  ||E'  ''noteHistory'',CASE WHEN jsonb_typeof(r.value->''noteHistory'')=''array'' THEN\n'
  ||E'   (SELECT jsonb_agg(jsonb_build_object(''previous'',h.value->>''previous'',''note'',h.value->>''note'',\n'
  ||E'     ''changedByName'',h.value->>''changedByName'',''changedByRole'',h.value->>''changedByRole'',\n'
  ||E'     ''changedAt'',h.value->>''changedAt'') ORDER BY h.ord)\n'
  ||E'    FROM jsonb_array_elements(r.value->''noteHistory'') WITH ORDINALITY h(value,ord)) ELSE NULL END,\n');
END;
$patch$;

DO $postflight$
BEGIN
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef('private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid)'::regprocedure),'noteHistory')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'::regprocedure),'''clockOutAt'',''workNote''')=0
  OR pg_catalog.strpos(pg_catalog.pg_get_functiondef('public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),'noteHistory')=0
 THEN RAISE EXCEPTION 'CP-TT-LOG-03 offsite note patch incomplete' USING ERRCODE='55000'; END IF;
END;
$postflight$;

COMMIT;
