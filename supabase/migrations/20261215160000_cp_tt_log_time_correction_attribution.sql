-- CP-TT-LOG-EDIT-01: a corrected clock-in or clock-out says so on the log.
--
-- The problem
--   `private.tt_attendance_admin_audit` already records every administrative
--   edit with its actor, before/after records and the reason typed into the
--   form. None of it reached the log. The Log detail simply showed the new
--   time under "Clocked in by <employee>", so a correction read as though the
--   employee had clocked in at the corrected time themselves. For the record
--   in the report of 2026-12-15, a 5:00 PM clock-in corrected to 7:17 AM was
--   indistinguishable from a genuine 7:17 AM arrival.
--
-- The fix
--   Corrections are kept on the record as `timeHistory`, the same shape and
--   the same 20-entry cap as the existing `noteHistory`: what changed, from
--   when to when, who changed it, their role, and the reason they gave. The
--   workspace-wide shared read exposes it, so every account sees the
--   correction, not only administrators.
--
-- Nothing about who may edit changes here, and no stored timestamp is
-- rewritten: this only records what an edit did.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regprocedure('private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)') IS NULL
  OR pg_catalog.to_regprocedure('public.timetracker_shared_read_snapshot(uuid,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('public.module_role_for(text,uuid)') IS NULL
  OR pg_catalog.to_regprocedure('private.tt_role_in_workspace(uuid,uuid)') IS NULL THEN
  RAISE EXCEPTION 'Attendance correction attribution prerequisites missing' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.to_regprocedure('private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid,text)') IS NOT NULL THEN
  RAISE EXCEPTION 'Correction attribution already installed; review before applying'
   USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- ---------------------------------------------------------------------------
-- 1. Compare two recorded instants without tripping over formatting
--
-- The patch writes `timestamp` through to_jsonb(timestamptz), which renders
-- differently from the ISO text a browser clock-in stored. Comparing the text
-- would report a change where none happened, so compare the instants.
-- ---------------------------------------------------------------------------

CREATE FUNCTION private.tt_instant_or_null(p_value text)
RETURNS timestamptz LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE SET search_path=''
AS $f$
BEGIN
 IF p_value IS NULL OR pg_catalog.btrim(p_value)='' THEN RETURN NULL; END IF;
 RETURN p_value::timestamptz;
EXCEPTION WHEN OTHERS THEN
 RETURN NULL;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_instant_or_null(text)
 FROM PUBLIC,anon,authenticated,service_role;

-- ---------------------------------------------------------------------------
-- 2. Record the correction
--
-- A five-argument overload wrapping the existing patch, so the function that
-- validates corrections is left exactly as it is. The reason is only known to
-- the calling RPC, which is why it has to be passed in.
-- ---------------------------------------------------------------------------

CREATE FUNCTION private.tt_attendance_admin_apply_patch(
 p_record jsonb,p_patch jsonb,p_actor uuid,p_workspace uuid,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SET search_path=''
AS $f$
DECLARE
 v_record jsonb;
 v_history jsonb;
 v_entries jsonb:='[]'::jsonb;
 v_reason text:=NULLIF(pg_catalog.btrim(COALESCE(p_reason,'')),'');
 v_actor_name text;
 v_actor_role text;
 v_changed_at text;
 v_before timestamptz;
 v_after timestamptz;
BEGIN
 v_record:=private.tt_attendance_admin_apply_patch(p_record,p_patch,p_actor,p_workspace);

 IF v_reason IS NOT NULL AND pg_catalog.char_length(v_reason)>500 THEN
  v_reason:=pg_catalog.left(v_reason,500);
 END IF;
 v_actor_name:=COALESCE(
  (SELECT NULLIF(pg_catalog.btrim(p.display_name),'') FROM public.profiles p WHERE p.id=p_actor),
  'TimeTracker administrator');
 v_actor_role:=COALESCE(public.module_role_for('time-tracker',p_actor),
  private.tt_role_in_workspace(p_actor,p_workspace),'Administrator');
 v_changed_at:=pg_catalog.to_char(pg_catalog.clock_timestamp() AT TIME ZONE 'UTC',
  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');

 -- Clock-in.
 v_before:=private.tt_instant_or_null(p_record#>>'{clockIn,timestamp}');
 v_after:=private.tt_instant_or_null(v_record#>>'{clockIn,timestamp}');
 IF v_before IS DISTINCT FROM v_after THEN
  v_entries:=v_entries||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
   'field','clockIn',
   'previous',CASE WHEN v_before IS NULL THEN NULL ELSE pg_catalog.to_char(
     v_before AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
   'next',CASE WHEN v_after IS NULL THEN NULL ELSE pg_catalog.to_char(
     v_after AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
   'reason',v_reason,'changedByName',v_actor_name,'changedByRole',v_actor_role,
   'changedAt',v_changed_at));
 END IF;

 -- Clock-out, including one that was set or cleared by the same edit.
 v_before:=private.tt_instant_or_null(p_record#>>'{clockOut,timestamp}');
 v_after:=private.tt_instant_or_null(v_record#>>'{clockOut,timestamp}');
 IF v_before IS DISTINCT FROM v_after THEN
  v_entries:=v_entries||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
   'field','clockOut',
   'previous',CASE WHEN v_before IS NULL THEN NULL ELSE pg_catalog.to_char(
     v_before AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
   'next',CASE WHEN v_after IS NULL THEN NULL ELSE pg_catalog.to_char(
     v_after AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END,
   'reason',v_reason,'changedByName',v_actor_name,'changedByRole',v_actor_role,
   'changedAt',v_changed_at));
 END IF;

 IF pg_catalog.jsonb_array_length(v_entries)=0 THEN
  RETURN v_record;
 END IF;

 v_history:=CASE WHEN pg_catalog.jsonb_typeof(v_record->'timeHistory')='array'
  THEN v_record->'timeHistory' ELSE '[]'::jsonb END || v_entries;

 -- Same cap as the note history: the newest 20 corrections.
 IF pg_catalog.jsonb_array_length(v_history)>20 THEN
  SELECT pg_catalog.jsonb_agg(h.value ORDER BY h.ord) INTO v_history
  FROM pg_catalog.jsonb_array_elements(v_history) WITH ORDINALITY h(value,ord)
  WHERE h.ord>pg_catalog.jsonb_array_length(v_history)-20;
 END IF;

 RETURN v_record||pg_catalog.jsonb_build_object('timeHistory',v_history);
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;

COMMENT ON FUNCTION private.tt_attendance_admin_apply_patch(jsonb,jsonb,uuid,uuid,text) IS
 'Applies an administrative attendance correction and records any clock-in or clock-out time change on the record as timeHistory: previous, next, actor, role and the reason given. Validation is unchanged: the four-argument overload does that work.';

-- ---------------------------------------------------------------------------
-- 3. Pass the reason through from the editing RPC
-- ---------------------------------------------------------------------------

DO $patch$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'::regprocedure),
  E'\r\n',E'\n');
 old:='private.tt_attendance_admin_apply_patch(r.value,p_patch,v_actor,v_workspace)';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'Attendance correction call-site anchor drift' USING ERRCODE='55000';
 END IF;
 EXECUTE pg_catalog.replace(d,old,
  'private.tt_attendance_admin_apply_patch(r.value,p_patch,v_actor,v_workspace,p_reason)');
END;
$patch$;

-- ---------------------------------------------------------------------------
-- 4. Show it to everyone, not only to administrators
--
-- The privileged Log reads the record itself, so it already carries
-- timeHistory. The workspace-wide read is an allowlist and needs it adding,
-- exactly as noteHistory was added.
-- ---------------------------------------------------------------------------

DO $shared$
DECLARE d text; old text;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(
  'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),E'\r\n',E'\n');

 -- Anchor without a trailing comma: this key is last in some deployments and
 -- followed by others where later migrations have been applied. Appending
 -- after it is correct either way.
 old:='''creditedMsOverride'',r.value->''creditedMsOverride''';
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1<>1 THEN
  RAISE EXCEPTION 'Shared read allowlist anchor drift' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.strpos(d,'''timeHistory''')>0 THEN
  RAISE EXCEPTION 'Shared read already exposes timeHistory' USING ERRCODE='55000';
 END IF;

 EXECUTE pg_catalog.replace(d,old,old
  ||E',\n'
  ||E'  ''timeHistory'',CASE WHEN jsonb_typeof(r.value->''timeHistory'')=''array'' THEN\n'
  ||E'   (SELECT jsonb_agg(jsonb_build_object(''field'',h.value->>''field'',\n'
  ||E'     ''previous'',h.value->>''previous'',''next'',h.value->>''next'',\n'
  ||E'     ''reason'',h.value->>''reason'',\n'
  ||E'     ''changedByName'',h.value->>''changedByName'',''changedByRole'',h.value->>''changedByRole'',\n'
  ||E'     ''changedAt'',h.value->>''changedAt'') ORDER BY h.ord)\n'
  ||E'    FROM jsonb_array_elements(r.value->''timeHistory'') WITH ORDINALITY h(value,ord)) ELSE NULL END');
END;
$shared$;

COMMENT ON FUNCTION public.timetracker_shared_read_snapshot(uuid,uuid) IS
 'Workspace-wide TimeTracker read. Attendance rows carry noteHistory and timeHistory so a corrected clock-in or clock-out is visible to every account, with who corrected it and why.';

-- ---------------------------------------------------------------------------
-- 5. Postflight
-- ---------------------------------------------------------------------------

DO $postflight$
DECLARE
 v_before jsonb; v_after jsonb; v_entry jsonb;
BEGIN
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef(
   'public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'::regprocedure),
   'v_workspace,p_reason')=0 THEN
  RAISE EXCEPTION 'Correction reason is not passed to the patch' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.strpos(pg_catalog.pg_get_functiondef(
   'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure),'timeHistory')=0 THEN
  RAISE EXCEPTION 'Shared read does not expose timeHistory' USING ERRCODE='55000';
 END IF;

 -- Identical instants written in different notations must NOT look like a change.
 IF private.tt_instant_or_null('2026-12-15T07:17:00.000Z')
  IS DISTINCT FROM private.tt_instant_or_null('2026-12-15 15:17:00+08') THEN
  RAISE EXCEPTION 'Instant comparison is notation-sensitive' USING ERRCODE='55000';
 END IF;
 IF private.tt_instant_or_null('not a timestamp') IS NOT NULL
  OR private.tt_instant_or_null(NULL) IS NOT NULL THEN
  RAISE EXCEPTION 'Instant comparison does not tolerate bad input' USING ERRCODE='55000';
 END IF;
END;
$postflight$;

NOTIFY pgrst,'reload schema';
COMMIT;
