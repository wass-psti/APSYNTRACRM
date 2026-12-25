-- CP-TT-OT-SNAPSHOT-PERF-01: the TimeTracker OT read timed out ("canceling statement
-- due to statement timeout") and took the Log, Reports and Calendar down with it.
--
-- Cause (measured on production, 2026-12-25, 160 OT requests, 546 attendance logs):
-- timetracker_ot_snapshot evaluated, for every request row,
--   * private.tt_ot_can_decide(...) up to 7 times (5 in the row, 2 in the filter),
--   * private.tt_ot_can_file_on_behalf(...) and tt_ot_authority_may_self_decide(...)
--     up to 5 times each, though they depend only on the signed actor, and
--   * a full parse of the shared attendance JSON to answer "attendanceFound".
-- HR took 13.2 s and System Admin 10.7 s against the 8 s limit of `authenticated`.
--
-- Fix: same output, computed once.
--   * actor-only checks are read once into variables;
--   * tt_ot_can_decide runs once per distinct request owner;
--   * the attendance JSON is read once into (owner, Philippine day) pairs.
-- The function's result, grants and security are unchanged. The live definition is
-- edited at its anchors; any drift stops the migration and changes nothing.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $patch$
DECLARE
 d text;
 before_len int;
 n int;
 PROCEDURE_SIG constant regprocedure:='public.timetracker_ot_snapshot(uuid)'::regprocedure;
BEGIN
 d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(PROCEDURE_SIG),E'\r\n',E'\n');
 IF pg_catalog.strpos(d,'CP-TT-OT-SNAPSHOT-PERF-01')>0 THEN
  RAISE NOTICE 'timetracker_ot_snapshot already optimized; left as is';
  RETURN;
 END IF;
 before_len:=pg_catalog.length(d);

 -- 1. Actor-only checks, read once.
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,' v_rows jsonb;'))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,' v_ot_approver:=private.tt_ot_can_decide(v_user,v_ws,NULL);'))<>2 THEN
  RAISE EXCEPTION 'OT snapshot declaration anchor drift' USING ERRCODE='55000';
 END IF;
 d:=pg_catalog.replace(d,' v_rows jsonb;',
  E' v_rows jsonb;\n -- CP-TT-OT-SNAPSHOT-PERF-01: actor-only checks, read once.\n v_can_file boolean; v_self boolean;');
 d:=pg_catalog.replace(d,' v_ot_approver:=private.tt_ot_can_decide(v_user,v_ws,NULL);',
  E' v_ot_approver:=private.tt_ot_can_decide(v_user,v_ws,NULL);\n'
  ||E' v_can_file:=private.tt_ot_can_file_on_behalf(v_user,v_ws);\n'
  ||E' v_self:=private.tt_ot_authority_may_self_decide(v_user,v_ws);');
 n:=pg_catalog.cardinality(pg_catalog.string_to_array(d,'private.tt_ot_can_file_on_behalf(v_user,v_ws)'))-1;
 IF n<3 THEN RAISE EXCEPTION 'OT snapshot file-on-behalf anchor drift (%)',n USING ERRCODE='55000'; END IF;
 -- Keep the one assignment above; every other use reads the variable.
 d:=pg_catalog.replace(d,'private.tt_ot_can_file_on_behalf(v_user,v_ws)','v_can_file');
 d:=pg_catalog.replace(d,' v_can_file:=v_can_file;',' v_can_file:=private.tt_ot_can_file_on_behalf(v_user,v_ws);');
 d:=pg_catalog.replace(d,'private.tt_ot_authority_may_self_decide(v_user,v_ws)','v_self');
 d:=pg_catalog.replace(d,' v_self:=v_self;',' v_self:=private.tt_ot_authority_may_self_decide(v_user,v_ws);');

 -- 2. Approval right per request owner, once per owner.
 n:=pg_catalog.cardinality(pg_catalog.string_to_array(d,'private.tt_ot_can_decide(v_user,v_ws,r.owner_id)'))-1;
 IF n<5 THEN RAISE EXCEPTION 'OT snapshot per-owner decision anchor drift (%)',n USING ERRCODE='55000'; END IF;
 d:=pg_catalog.replace(d,'private.tt_ot_can_decide(v_user,v_ws,r.owner_id)','od.can_decide');

 -- 3. Attendance presence from one pass over the shared attendance state.
 IF pg_catalog.cardinality(pg_catalog.string_to_array(d,
   '''attendanceFound'',EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(v_attendance_state,r.owner_id,r.ot_date))'))<>2
  OR pg_catalog.cardinality(pg_catalog.string_to_array(d,E' FROM public.timetracker_ot_requests r\n LEFT JOIN public.profiles p ON p.id=r.owner_id'))<>2 THEN
  RAISE EXCEPTION 'OT snapshot attendance/from anchor drift' USING ERRCODE='55000';
 END IF;
 d:=pg_catalog.replace(d,
  '''attendanceFound'',EXISTS(SELECT 1 FROM private.tt_duration_ot_matching_records(v_attendance_state,r.owner_id,r.ot_date))',
  '''attendanceFound'',(att.owner_key IS NOT NULL)');
 d:=pg_catalog.replace(d,E' FROM public.timetracker_ot_requests r\n LEFT JOIN public.profiles p ON p.id=r.owner_id',
  E' FROM public.timetracker_ot_requests r\n'
  ||E' -- CP-TT-OT-SNAPSHOT-PERF-01: one approval check per owner (OFFSET 0 keeps it a separate step).\n'
  ||E' JOIN (SELECT q.owner_id,private.tt_ot_can_decide(v_user,v_ws,q.owner_id) AS can_decide\n'
  ||E'  FROM (SELECT DISTINCT x.owner_id FROM public.timetracker_ot_requests x WHERE x.workspace_id=v_ws) q OFFSET 0) od\n'
  ||E'  ON od.owner_id=r.owner_id\n'
  ||E' -- Same owner and Philippine-day match as the duration OT record matcher, one parse.\n'
  ||E' LEFT JOIN (SELECT DISTINCT a.elem->>''ownerId'' AS owner_key,\n'
  ||E'   ((a.elem#>>''{clockIn,timestamp}'')::timestamptz AT TIME ZONE ''Asia/Manila'')::date AS day\n'
  ||E'  FROM pg_catalog.jsonb_array_elements(CASE WHEN pg_catalog.jsonb_typeof(v_attendance_state->''records'')=''array''\n'
  ||E'   THEN v_attendance_state->''records'' ELSE ''[]''::jsonb END) a(elem)\n'
  ||E'  WHERE pg_catalog.pg_input_is_valid(a.elem#>>''{clockIn,timestamp}'',''timestamp with time zone'') OFFSET 0) att\n'
  ||E'  ON att.owner_key=''cloud:''||r.owner_id::text AND att.day=r.ot_date\n'
  ||E' LEFT JOIN public.profiles p ON p.id=r.owner_id');

 IF pg_catalog.strpos(d,'private.tt_ot_can_decide(v_user,v_ws,r.owner_id)')>0
  OR pg_catalog.strpos(d,'tt_duration_ot_matching_records')>0
  OR pg_catalog.length(d)<=before_len THEN
  RAISE EXCEPTION 'OT snapshot rewrite incomplete' USING ERRCODE='55000';
 END IF;
 EXECUTE d;
END;
$patch$;

NOTIFY pgrst,'reload schema';
COMMIT;
