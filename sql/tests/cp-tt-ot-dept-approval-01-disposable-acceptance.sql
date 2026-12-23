-- CP-TT-OT-DEPT-APPROVAL-01 acceptance. Requires the disposable setup above,
-- the shipped OT function bodies and migration 20261215120000.
-- Verifies: the department approval matrix, real RPC decisions, snapshot
-- capability and visibility, and that a workspace with no authority roster
-- still behaves exactly as it did before the migration.
\set ON_ERROR_STOP on
BEGIN;

CREATE TEMP TABLE ids(k text PRIMARY KEY, v uuid);
INSERT INTO ids(k,v) VALUES
 ('ws',gen_random_uuid()),('board',gen_random_uuid()),
 ('gm',gen_random_uuid()),('hr',gen_random_uuid()),
 ('eng_head',gen_random_uuid()),('it_head',gen_random_uuid()),
 ('eng_emp',gen_random_uuid()),('it_emp',gen_random_uuid()),
 ('nodept_emp',gen_random_uuid()),('supervisor',gen_random_uuid());

INSERT INTO public.workspaces(id) SELECT v FROM ids WHERE k='ws';

INSERT INTO public.profiles(id,email,display_name,platform_role,status)
SELECT v,k||'@example.test',
 CASE k WHEN 'gm' THEN 'Alex P. Señagan'
        WHEN 'hr' THEN 'Amalia P. Señagan'
        WHEN 'eng_head' THEN 'Melchor R. Vasquez'
        WHEN 'it_head' THEN 'Lex Mariun Señagan'
        WHEN 'eng_emp' THEN 'Engineering Staffer'
        WHEN 'it_emp' THEN 'IT Staffer'
        WHEN 'nodept_emp' THEN 'Unassigned Staffer'
        ELSE 'A Supervisor' END,
 'employee','active'
FROM ids WHERE k NOT IN ('ws','board');

INSERT INTO public.workspace_members(workspace_id,user_id,active)
SELECT (SELECT v FROM ids WHERE k='ws'),v,true
FROM ids WHERE k NOT IN ('ws','board');

INSERT INTO private.harness_roles(user_id,role)
SELECT v,CASE k WHEN 'hr' THEN 'HR' WHEN 'supervisor' THEN 'Supervisor'
                ELSE 'Employee' END
FROM ids WHERE k NOT IN ('ws','board');

INSERT INTO public.work_boards(id,workspace_id,name,description,status)
SELECT (SELECT v FROM ids WHERE k='board'),(SELECT v FROM ids WHERE k='ws'),
 'TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1] board','active';

INSERT INTO private.tt_department_catalog(workspace_id,name)
SELECT (SELECT v FROM ids WHERE k='ws'),n FROM unnest(ARRAY[
 'HR','Materials and Logistics','Engineering','Finance and Accounting',
 'Sales and Marketing','Information Technology','General Administration']) n;

INSERT INTO private.tt_employee_departments(workspace_id,user_id,department) VALUES
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='eng_emp'),'Engineering'),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='eng_head'),'Engineering'),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='it_emp'),'Information Technology'),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='it_head'),'Information Technology'),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='supervisor'),'Engineering');

-- Canonical attendance state, required by the duration decider.
INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value)
SELECT (SELECT v FROM ids WHERE k='ws'),'time-tracker','timetracker.attendance.v1',
 'shared','*','{"records":[]}';

-- Authority roster, exactly as the migration seeds it.
INSERT INTO private.tt_ot_approval_authority
 (workspace_id,user_id,scope,department,may_self_approve) VALUES
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='gm'),'all','',true),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='hr'),'all','',false),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='eng_head'),'department','Engineering',true),
 ((SELECT v FROM ids WHERE k='ws'),(SELECT v FROM ids WHERE k='it_head'),'department','Information Technology',true);

-- ---------------------------------------------------------------------------
DO $t$
DECLARE
 ws uuid; gm uuid; hr uuid; eng_head uuid; it_head uuid;
 eng_emp uuid; it_emp uuid; nodept uuid; sup uuid;
 fails text[]:='{}';
 matrix_case record;
BEGIN
 SELECT v INTO ws FROM ids WHERE k='ws';
 SELECT v INTO gm FROM ids WHERE k='gm';
 SELECT v INTO hr FROM ids WHERE k='hr';
 SELECT v INTO eng_head FROM ids WHERE k='eng_head';
 SELECT v INTO it_head FROM ids WHERE k='it_head';
 SELECT v INTO eng_emp FROM ids WHERE k='eng_emp';
 SELECT v INTO it_emp FROM ids WHERE k='it_emp';
 SELECT v INTO nodept FROM ids WHERE k='nodept_emp';
 SELECT v INTO sup FROM ids WHERE k='supervisor';

 FOR matrix_case IN
  SELECT * FROM (VALUES
   -- actor,     owner,     expected, label
   (1,1,true ,'GM decides own request'),
   (1,5,true ,'GM decides Engineering'),
   (1,6,true ,'GM decides IT'),
   (1,7,true ,'GM decides an employee with no department'),
   (2,5,true ,'HR decides Engineering'),
   (2,6,true ,'HR decides IT'),
   (2,2,false,'HR may NOT decide its own request'),
   (3,5,true ,'Engineering head decides Engineering'),
   (3,3,true ,'Engineering head decides own request'),
   (3,6,false,'Engineering head may NOT decide IT'),
   (3,7,false,'Engineering head may NOT decide an unassigned employee'),
   (4,6,true ,'IT head decides IT'),
   (4,5,false,'IT head may NOT decide Engineering'),
   (8,5,false,'Supervisor may NOT decide Engineering'),
   (8,8,false,'Supervisor may NOT decide own request'),
   (5,5,false,'Engineering employee may NOT decide own request'),
   (5,6,false,'Engineering employee may NOT decide IT')
  ) AS c(actor_ix,owner_ix,expected,label)
 LOOP
  DECLARE
   a uuid:=(ARRAY[gm,hr,eng_head,it_head,eng_emp,it_emp,nodept,sup])[matrix_case.actor_ix];
   o uuid:=(ARRAY[gm,hr,eng_head,it_head,eng_emp,it_emp,nodept,sup])[matrix_case.owner_ix];
   got boolean;
  BEGIN
   got:=private.tt_ot_can_decide(a,ws,o);
   IF got IS DISTINCT FROM matrix_case.expected THEN
    fails:=fails||format('%s (expected %s, got %s)',
     matrix_case.label,matrix_case.expected,got);
   END IF;
  END;
 END LOOP;

 IF cardinality(fails)>0 THEN
  RAISE EXCEPTION E'Authority matrix failures:\n  - %',array_to_string(fails,E'\n  - ');
 END IF;
 RAISE NOTICE 'Authority matrix: 17/17 cases correct';
END;
$t$;

-- ---------------------------------------------------------------------------
-- End-to-end: the real RPCs, called as each actor.
-- ---------------------------------------------------------------------------
DO $e$
DECLARE
 ws uuid; board uuid; eng_head uuid; it_head uuid; hr uuid; sup uuid;
 eng_emp uuid; it_emp uuid;
 req_eng uuid; req_it uuid; req_self uuid; snap jsonb; row_json jsonb; msg text;
BEGIN
 SELECT v INTO ws FROM ids WHERE k='ws';
 SELECT v INTO board FROM ids WHERE k='board';
 SELECT v INTO eng_head FROM ids WHERE k='eng_head';
 SELECT v INTO it_head FROM ids WHERE k='it_head';
 SELECT v INTO hr FROM ids WHERE k='hr';
 SELECT v INTO sup FROM ids WHERE k='supervisor';
 SELECT v INTO eng_emp FROM ids WHERE k='eng_emp';
 SELECT v INTO it_emp FROM ids WHERE k='it_emp';

 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by)
 VALUES(ws,eng_emp,current_date,120,'Engineering overtime',eng_emp)
 RETURNING id INTO req_eng;
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by)
 VALUES(ws,it_emp,current_date,120,'IT overtime',it_emp)
 RETURNING id INTO req_it;
 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by)
 VALUES(ws,eng_head,current_date,120,'Head own overtime',eng_head)
 RETURNING id INTO req_self;

 PERFORM set_config('harness.ws',ws::text,true);

 -- The Engineering head may not touch the IT request.
 PERFORM set_config('harness.uid',eng_head::text,true);
 BEGIN
  PERFORM public.timetracker_ot_decide_duration(board,req_it,'Approved');
  RAISE EXCEPTION 'FAIL: Engineering head approved an IT request';
 EXCEPTION WHEN insufficient_privilege THEN
  GET STACKED DIAGNOSTICS msg=MESSAGE_TEXT;
  IF msg NOT LIKE '%limited to the departments you head%' THEN
   RAISE EXCEPTION 'FAIL: wrong rejection for cross-department approval: %',msg; END IF;
 END;

 -- A plain Supervisor may not approve at all.
 PERFORM set_config('harness.uid',sup::text,true);
 BEGIN
  PERFORM public.timetracker_ot_decide_duration(board,req_eng,'Approved');
  RAISE EXCEPTION 'FAIL: Supervisor approved overtime';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;

 -- The Engineering head approves their own department.
 PERFORM set_config('harness.uid',eng_head::text,true);
 PERFORM public.timetracker_ot_decide_duration(board,req_eng,'Approved');
 IF (SELECT status FROM public.timetracker_ot_requests WHERE id=req_eng)<>'Approved' THEN
  RAISE EXCEPTION 'FAIL: Engineering head could not approve Engineering overtime'; END IF;

 -- ... and their own request, because self-approval was granted.
 PERFORM public.timetracker_ot_decide_duration(board,req_self,'Approved');
 IF (SELECT status FROM public.timetracker_ot_requests WHERE id=req_self)<>'Approved' THEN
  RAISE EXCEPTION 'FAIL: granted self-approval was refused'; END IF;

 -- HR approves any department.
 PERFORM set_config('harness.uid',hr::text,true);
 PERFORM public.timetracker_ot_decide_duration(board,req_it,'Approved');
 IF (SELECT status FROM public.timetracker_ot_requests WHERE id=req_it)<>'Approved' THEN
  RAISE EXCEPTION 'FAIL: HR could not approve IT overtime'; END IF;

 -- Snapshot: the Engineering head sees Engineering only.
 PERFORM set_config('harness.uid',eng_head::text,true);
 snap:=public.timetracker_ot_snapshot(board);
 IF snap->>'departmentOtApprover'<>'true' OR snap->>'otSelfApprover'<>'true'
  OR snap->'otApprovalDepartments'<>'["Engineering"]'::jsonb THEN
  RAISE EXCEPTION 'FAIL: head snapshot capability payload wrong: %',
   jsonb_build_object('d',snap->'departmentOtApprover','s',snap->'otSelfApprover',
    'depts',snap->'otApprovalDepartments'); END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'rows') r
  WHERE r.value->>'id'=req_it::text) THEN
  RAISE EXCEPTION 'FAIL: Engineering head can see an IT request'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'rows') r
  WHERE r.value->>'id'=req_eng::text) THEN
  RAISE EXCEPTION 'FAIL: Engineering head cannot see an Engineering request'; END IF;

 -- Snapshot: a plain Supervisor is not an approver and sees no one else.
 PERFORM set_config('harness.uid',sup::text,true);
 snap:=public.timetracker_ot_snapshot(board);
 IF snap->>'durationOtApprover'<>'false' OR snap->>'scope'<>'OWN_OT_ONLY' THEN
  RAISE EXCEPTION 'FAIL: Supervisor is still reported as an OT approver: %',snap; END IF;
 IF jsonb_array_length(snap->'rows')<>0 THEN
  RAISE EXCEPTION 'FAIL: Supervisor sees other employees'' overtime'; END IF;

 -- Snapshot: HR keeps full reach but no self-approval.
 PERFORM set_config('harness.uid',hr::text,true);
 snap:=public.timetracker_ot_snapshot(board);
 IF snap->>'otSelfApprover'<>'false' THEN
  RAISE EXCEPTION 'FAIL: HR was granted self-approval'; END IF;
 IF jsonb_array_length(snap->'rows')<3 THEN
  RAISE EXCEPTION 'FAIL: HR cannot see every department: %',snap->'rows'; END IF;

 RAISE NOTICE 'End-to-end decisions and snapshots: all assertions passed';
END;
$e$;

ROLLBACK;

-- ---------------------------------------------------------------------------
BEGIN;
CREATE TEMP TABLE c(k text PRIMARY KEY, v uuid);
INSERT INTO c(k,v) VALUES
 ('ws',gen_random_uuid()),('board',gen_random_uuid()),
 ('hr',gen_random_uuid()),('sysadmin',gen_random_uuid()),
 ('sup',gen_random_uuid()),('emp',gen_random_uuid());

INSERT INTO public.workspaces(id) SELECT v FROM c WHERE k='ws';
INSERT INTO public.profiles(id,email,display_name,platform_role,status)
SELECT v,k||'@compat.test',initcap(k),'employee','active' FROM c WHERE k NOT IN ('ws','board');
INSERT INTO public.workspace_members(workspace_id,user_id,active)
SELECT (SELECT v FROM c WHERE k='ws'),v,true FROM c WHERE k NOT IN ('ws','board');
INSERT INTO private.harness_roles(user_id,role)
SELECT v,CASE k WHEN 'hr' THEN 'HR' WHEN 'sysadmin' THEN 'System Admin'
                WHEN 'sup' THEN 'Supervisor' ELSE 'Employee' END
FROM c WHERE k NOT IN ('ws','board');
INSERT INTO public.work_boards(id,workspace_id,name,description,status)
SELECT (SELECT v FROM c WHERE k='board'),(SELECT v FROM c WHERE k='ws'),
 'TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1] b','active';
INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value)
SELECT (SELECT v FROM c WHERE k='ws'),'time-tracker','timetracker.attendance.v1','shared','*','{"records":[]}';

DO $t$
DECLARE ws uuid; hr uuid; sa uuid; sup uuid; emp uuid; board uuid; req uuid; snap jsonb;
BEGIN
 SELECT v INTO ws FROM c WHERE k='ws';
 SELECT v INTO board FROM c WHERE k='board';
 SELECT v INTO hr FROM c WHERE k='hr';
 SELECT v INTO sa FROM c WHERE k='sysadmin';
 SELECT v INTO sup FROM c WHERE k='sup';
 SELECT v INTO emp FROM c WHERE k='emp';

 IF private.tt_ot_authority_configured(ws) THEN
  RAISE EXCEPTION 'FAIL: fixture workspace unexpectedly has a roster'; END IF;

 -- Previous role-based behaviour, including for employees with no department.
 IF NOT private.tt_ot_can_decide(hr,ws,emp) THEN
  RAISE EXCEPTION 'FAIL: HR lost approval in an unconfigured workspace'; END IF;
 IF NOT private.tt_ot_can_decide(sa,ws,emp) THEN
  RAISE EXCEPTION 'FAIL: System Admin lost approval in an unconfigured workspace'; END IF;
 IF private.tt_ot_can_decide(sup,ws,emp) THEN
  RAISE EXCEPTION 'FAIL: Supervisor gained approval in an unconfigured workspace'; END IF;

 INSERT INTO public.timetracker_ot_requests
  (workspace_id,owner_id,ot_date,duration_minutes,reason,submitted_by)
 VALUES(ws,emp,current_date,120,'Compat overtime',emp) RETURNING id INTO req;

 PERFORM set_config('harness.ws',ws::text,true);
 PERFORM set_config('harness.uid',hr::text,true);

 snap:=public.timetracker_ot_snapshot(board);
 IF snap->>'durationOtApprover'<>'true' OR snap->>'scope'<>'AUTHORIZED_WORKSPACE_TEAM' THEN
  RAISE EXCEPTION 'FAIL: HR snapshot regressed: %',snap; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'rows') r
  WHERE r.value->>'id'=req::text AND r.value->>'canReviewOt'='true'
   AND r.value->>'canReviewDuration'='true') THEN
  RAISE EXCEPTION 'FAIL: HR lost row-level review capability: %',snap->'rows'; END IF;

 PERFORM public.timetracker_ot_decide_duration(board,req,'Approved');
 IF (SELECT status FROM public.timetracker_ot_requests WHERE id=req)<>'Approved' THEN
  RAISE EXCEPTION 'FAIL: HR approval regressed in an unconfigured workspace'; END IF;

 RAISE NOTICE 'Unconfigured-workspace compatibility: all assertions passed';
END;
$t$;
ROLLBACK;
