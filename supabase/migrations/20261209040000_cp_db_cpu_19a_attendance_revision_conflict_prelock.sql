-- CP-DB-CPU-19A: avoid row locks and transaction-abort overhead for known-stale
-- TimeTracker attendance revisions. The locked compare-and-swap remains authoritative.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';

DO $migration$
DECLARE
  v_function oid := pg_catalog.to_regprocedure(
    'public.timetracker_attendance_admin_mutate(uuid,text,text[],jsonb,text,bigint)'
  )::oid;
  v_proc pg_catalog.pg_proc%ROWTYPE;
  v_definition text;
  v_old text := $old$
  SELECT e.value,e.revision INTO v_current_value,v_current_revision
  FROM public.module_state_entries e
  WHERE e.workspace_id=v_workspace AND e.module_id='time-tracker'
    AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
  FOR UPDATE;
  IF v_current_value IS NULL THEN RAISE EXCEPTION 'Attendance state is unavailable' USING ERRCODE='P0002'; END IF;
  IF v_current_revision<>p_expected_revision THEN
    RAISE EXCEPTION 'TT_ATTENDANCE_REVISION_CONFLICT expected %, current %',p_expected_revision,v_current_revision
      USING ERRCODE='40001';
  END IF;
$old$;
  v_new text := $new$
  -- Fast MVCC preflight: a revision already known to be stale does not wait
  -- for or acquire the shared attendance row lock.
  SELECT e.revision INTO v_current_revision
  FROM public.module_state_entries e
  WHERE e.workspace_id=v_workspace AND e.module_id='time-tracker'
    AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*';
  IF NOT FOUND THEN RAISE EXCEPTION 'Attendance state is unavailable' USING ERRCODE='P0002'; END IF;
  IF v_current_revision<>p_expected_revision THEN
    PERFORM pg_catalog.set_config('response.status','409',true);
    RETURN pg_catalog.jsonb_build_object(
      'mode','CONFLICT',
      'code','TT_ATTENDANCE_REVISION_CONFLICT',
      'message','Attendance records changed. Refresh the Log before retrying.',
      'boardId',p_board_id::text,
      'expectedRevision',p_expected_revision,
      'currentRevision',v_current_revision
    );
  END IF;

  -- Retain the original row lock and recheck to close the race between
  -- the non-locking preflight and the authoritative mutation.
  SELECT e.value,e.revision INTO v_current_value,v_current_revision
  FROM public.module_state_entries e
  WHERE e.workspace_id=v_workspace AND e.module_id='time-tracker'
    AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*'
  FOR UPDATE;
  IF v_current_value IS NULL THEN RAISE EXCEPTION 'Attendance state is unavailable' USING ERRCODE='P0002'; END IF;
  IF v_current_revision<>p_expected_revision THEN
    PERFORM pg_catalog.set_config('response.status','409',true);
    RETURN pg_catalog.jsonb_build_object(
      'mode','CONFLICT',
      'code','TT_ATTENDANCE_REVISION_CONFLICT',
      'message','Attendance records changed. Refresh the Log before retrying.',
      'boardId',p_board_id::text,
      'expectedRevision',p_expected_revision,
      'currentRevision',v_current_revision
    );
  END IF;
$new$;
  v_matches integer;
BEGIN
  IF v_function IS NULL THEN RAISE EXCEPTION 'CP-DB-CPU-19A: attendance mutation RPC is missing'; END IF;
  SELECT * INTO v_proc FROM pg_catalog.pg_proc WHERE oid=v_function;
  IF pg_catalog.pg_get_userbyid(v_proc.proowner)<>'postgres'
     OR NOT v_proc.prosecdef
     OR v_proc.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
     OR COALESCE(v_proc.proacl::text,'')<>'{postgres=X/postgres,authenticated=X/postgres}'
     OR NOT pg_catalog.has_function_privilege('authenticated',v_function,'EXECUTE')
     OR pg_catalog.has_function_privilege('anon',v_function,'EXECUTE')
     OR pg_catalog.md5(pg_catalog.pg_get_functiondef(v_function))<>'507193100b6f26db42b5dcc966df5b3a' THEN
    RAISE EXCEPTION 'CP-DB-CPU-19A: attendance mutation definition or existing grants drifted (owner=%, security_definer=%, config=%, acl=%, authenticated_execute=%, anon_execute=%, definition_md5=%)',
      pg_catalog.pg_get_userbyid(v_proc.proowner),v_proc.prosecdef,v_proc.proconfig,v_proc.proacl,
      pg_catalog.has_function_privilege('authenticated',v_function,'EXECUTE'),
      pg_catalog.has_function_privilege('anon',v_function,'EXECUTE'),
      pg_catalog.md5(pg_catalog.pg_get_functiondef(v_function));
  END IF;
  v_definition:=pg_catalog.pg_get_functiondef(v_function);
  v_matches:=(pg_catalog.length(v_definition)-pg_catalog.length(pg_catalog.replace(v_definition,v_old,''))) /
    pg_catalog.length(v_old);
  IF v_matches<>1 THEN RAISE EXCEPTION 'CP-DB-CPU-19A: expected one exact stale-revision branch, found %',v_matches; END IF;
  EXECUTE pg_catalog.replace(v_definition,v_old,v_new);
  SELECT * INTO v_proc FROM pg_catalog.pg_proc WHERE oid=v_function;
  v_definition:=pg_catalog.pg_get_functiondef(v_function);
  IF NOT v_proc.prosecdef
     OR v_proc.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[]
     OR COALESCE(v_proc.proacl::text,'')<>'{postgres=X/postgres,authenticated=X/postgres}'
     OR NOT pg_catalog.has_function_privilege('authenticated',v_function,'EXECUTE')
     OR pg_catalog.has_function_privilege('anon',v_function,'EXECUTE')
     OR pg_catalog.strpos(v_definition,'TT_ATTENDANCE_REVISION_CONFLICT expected')>0
     OR pg_catalog.strpos(v_definition,'response.status')=0 THEN
    RAISE EXCEPTION 'CP-DB-CPU-19A: post-migration function or grants failed verification';
  END IF;
END;
$migration$;
COMMIT;
