-- DISPOSABLE REPLAY ONLY. Not a production migration; no application row writes.
-- Evidence: production catalog 2026-12-05, prior replay artifact 15939325662.
-- Recover observed Employee Evaluation catalog and byte-exact TimeTracker line endings.
BEGIN;
DO $guard$
BEGIN
 IF current_database()<>'postgres' OR to_regclass('public.employee_evaluation_evaluations') IS NULL
 OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.employee_evaluation_evaluations'::regclass
  AND conname='employee_evaluation_evaluatio_workspace_id_employee_id_peri_key'
  AND pg_get_constraintdef(oid)='UNIQUE (workspace_id, employee_id, period)')
 OR to_regprocedure('public.employee_evaluation_catalog_versioned(text,text,text)') IS NOT NULL
 OR to_regprocedure('public.employee_evaluation_score_versioned(jsonb,jsonb,boolean)') IS NOT NULL
 OR to_regclass('private.fueltrans_stations') IS NOT NULL
 THEN RAISE EXCEPTION 'Observed catalog reconciliation baseline drift'; END IF;
END;
$guard$;
ALTER TABLE public.employee_evaluation_evaluations ADD CONSTRAINT employee_evaluation_framework_period_key
 UNIQUE NULLS NOT DISTINCT (workspace_id,employee_id,period,framework_key);
ALTER TABLE public.employee_evaluation_evaluations DROP CONSTRAINT employee_evaluation_evaluatio_workspace_id_employee_id_peri_key;

CREATE OR REPLACE FUNCTION public.employee_evaluation_catalog_versioned(p_version text, p_framework text, p_department text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
 SELECT CASE
  WHEN p_version='v3-source-catalog-2' THEN public.employee_evaluation_catalog_v3(p_framework,p_department)
  WHEN p_version IS DISTINCT FROM 'v3-approved-catalog-3' THEN NULL
  WHEN p_framework='staff-v3' AND p_department='IT' THEN '[{"id":"systems","title":"Systems and Application Competence","scope":"IT","description":"Proficiency in assigned systems, applications and technical responsibilities."},{"id":"troubleshooting","title":"Troubleshooting and Incident Resolution","scope":"IT","description":"Accurate diagnosis, practical resolution and timely follow-through on technical incidents."},{"id":"implementation","title":"Development and Implementation Quality","scope":"IT","description":"Correctness, maintainability and verification of delivered technical changes."},{"id":"maintenance","title":"Technical Documentation and Maintenance","scope":"IT","description":"Clear technical records and dependable maintenance of assigned systems."},{"id":"service","title":"Service Delivery and Operational Reliability","scope":"IT","description":"Timely support and dependable operation of assigned technology services."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
  WHEN p_framework='quick-v3' THEN '[{"id":"technical_competence","title":"Technical Competence","scope":"technical","description":"Proficiency in assigned responsibilities."},{"id":"work_quality","title":"Work Quality","scope":"technical","description":"Accuracy, completeness and consistency."},{"id":"problem_solving","title":"Problem-Solving","scope":"technical","description":"Diagnosis and resolution of work-related issues."},{"id":"productivity","title":"Productivity","scope":"professional","description":"Timely completion of assigned deliverables."},{"id":"reliability","title":"Reliability","scope":"professional","description":"Attendance, punctuality and dependability."},{"id":"communication_teamwork","title":"Communication and Teamwork","scope":"professional","description":"Effective coordination and cooperation."},{"id":"initiative_conduct","title":"Initiative and Conduct","scope":"professional","description":"Ownership, discipline and professional behavior."}]'::jsonb
  WHEN p_framework='leadership-v3' THEN '[{"id":"leadership","title":"Leadership Capability & Influence","scope":"leadership","description":"Ability to guide, motivate and align personnel with organizational objectives."},{"id":"delegation","title":"Task Delegation & Resource Management","scope":"leadership","description":"Effective distribution of assignments and available resources."},{"id":"development","title":"Team Development & Coaching","scope":"leadership","description":"Development of employee competence through guidance and feedback."},{"id":"planning","title":"Planning, Scheduling & Execution","scope":"leadership","description":"Delivery of coordinated work within established schedules."},{"id":"decision_making","title":"Decision-Making & Judgment","scope":"leadership","description":"Timely, practical and evidence-based decisions."},{"id":"problem_solving","title":"Problem-Solving & Crisis Management","scope":"leadership","description":"Effective resolution of operational problems and unexpected disruptions."},{"id":"compliance","title":"Compliance with Company Policies & Safety Standards","scope":"leadership","description":"Consistent adherence to established organizational procedures."},{"id":"documentation","title":"Documentation Quality & Reporting Rigor","scope":"leadership","description":"Accuracy, completeness and timeliness of management reports."},{"id":"team_output","title":"Team Output Quality & Commissioning Efficiency","scope":"leadership","description":"Quality and efficiency of team deliverables, including commissioning where applicable."},{"id":"client_handling","title":"Client/Supplier Handling & Professionalism","scope":"leadership","description":"Effective and professional management of external relationships."},{"id":"collaboration","title":"Cross-Department Collaboration","scope":"leadership","description":"Coordination across departments to accomplish shared objectives."},{"id":"communication","title":"Communication & Direction Clarity","scope":"leadership","description":"Clear instructions, expectations and feedback."},{"id":"integrity","title":"Integrity, Fairness & Ethical Conduct","scope":"leadership","description":"Consistent, impartial and responsible leadership behavior."},{"id":"attitude","title":"Professional Attitude, Discipline & Composure","scope":"leadership","description":"Professional conduct and sound judgment under pressure."},{"id":"initiative","title":"Initiative, Innovation & Continuous Process Improvement","scope":"leadership","description":"Identification and implementation of practical operational improvements."}]'::jsonb
  ELSE public.employee_evaluation_catalog_v3(p_framework,p_department)
 END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_evaluation_score_versioned(p_catalog jsonb, p_ratings jsonb, p_complete boolean)
 RETURNS numeric
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE k text; rating numeric; total numeric:=0; n integer:=0;
BEGIN
 IF p_catalog IS NULL OR jsonb_typeof(p_catalog)<>'array' OR p_complete IS NULL OR p_ratings IS NULL OR jsonb_typeof(p_ratings)<>'object' THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_FRAMEWORK_OR_RATINGS' USING ERRCODE='22023';
 END IF;
 IF jsonb_array_length(p_catalog)=0 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_FRAMEWORK_OR_RATINGS' USING ERRCODE='22023'; END IF;
 FOR k IN SELECT jsonb_object_keys(p_ratings) LOOP
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_catalog) item WHERE item->>'id'=k) OR jsonb_typeof(p_ratings->k)<>'number' THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023';
  END IF;
  rating:=(p_ratings->>k)::numeric;
  IF rating NOT IN (1,2,3,4,5) THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023'; END IF;
  total:=total+rating; n:=n+1;
 END LOOP;
 IF p_complete AND n<>jsonb_array_length(p_catalog) THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_RATINGS_INCOMPLETE' USING ERRCODE='22023'; END IF;
 RETURN CASE WHEN n=0 THEN 0 ELSE round(total/n,2) END;
END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_evaluation_save_v3(p_input jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
 v_user uuid:=auth.uid(); v_workspace uuid;
 v_actor public.employee_evaluation_employees%ROWTYPE;
 v_target public.employee_evaluation_employees%ROWTYPE;
 v_supervisor public.employee_evaluation_employees%ROWTYPE;
 v_settings public.employee_evaluation_settings%ROWTYPE;
 v_current public.employee_evaluation_evaluations%ROWTYPE;
 v_saved public.employee_evaluation_evaluations%ROWTYPE;
 v_evaluation_id uuid; v_target_id uuid; v_evaluator_id uuid; v_revision bigint;
 v_status text; v_period text; v_framework text; v_department text; v_version text;
 v_ratings jsonb; v_catalog jsonb; v_score numeric;
 v_comments text; v_strengths text; v_improvements text; v_recommendation text;
BEGIN
 IF v_user IS NULL THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_AUTH_REQUIRED' USING ERRCODE='42501';
 END IF;
 v_workspace:=public.current_workspace_id(v_user);
 IF v_workspace IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.workspace_members wm
  WHERE wm.workspace_id=v_workspace AND wm.user_id=v_user AND wm.active
 ) OR NOT public.has_module_access('employee-eval',v_user) THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_actor FROM public.employee_evaluation_employees e
 WHERE e.workspace_id=v_workspace AND e.auth_user_id=v_user AND e.active;
 IF NOT FOUND OR v_actor.role NOT IN ('admin','supervisor') THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_EVALUATOR_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_input IS NULL OR jsonb_typeof(p_input)<>'object' THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023';
 END IF;
 BEGIN
  v_target_id:=(p_input->>'employeeId')::uuid;
  v_evaluator_id:=(p_input->>'evaluatorId')::uuid;
  v_evaluation_id:=nullif(p_input->>'id','')::uuid;
  v_revision:=nullif(p_input->>'revision','')::bigint;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_IDENTIFIER' USING ERRCODE='22023';
 END;
 IF v_target_id IS NULL OR v_evaluator_id IS DISTINCT FROM v_actor.id
    OR v_target_id=v_actor.id THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_TARGET' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_target FROM public.employee_evaluation_employees e
 WHERE e.id=v_target_id AND e.workspace_id=v_workspace AND e.active;
 IF NOT FOUND OR (v_actor.role='supervisor' AND v_target.supervisor_id IS DISTINCT FROM v_actor.id) THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_TARGET_DENIED' USING ERRCODE='42501';
 END IF;
 v_status:=p_input->>'status';
 v_period:=btrim(coalesce(p_input->>'period',''));
 v_framework:=p_input->>'frameworkKey';
 v_version:=p_input->>'criteriaVersion';
 v_ratings:=coalesce(p_input->'ratings','{}'::jsonb);
 v_comments:=coalesce(p_input->>'comments','');
 v_strengths:=coalesce(p_input->>'strengths','');
 v_improvements:=coalesce(p_input->>'improvements','');
 v_recommendation:=coalesce(p_input->>'recommendation','');
 IF v_status IS NULL OR v_status NOT IN ('Draft','Submitted')
 OR length(v_period) NOT BETWEEN 1 AND 100
 OR v_framework IS NULL OR v_framework NOT IN ('staff-v3','leadership-v3','quick-v3')
 OR v_version IS NULL OR v_version NOT IN ('v3-source-catalog-2','v3-approved-catalog-3')
 OR jsonb_typeof(v_ratings)<>'object'
 OR length(v_comments)>10000 OR length(v_strengths)>10000
 OR length(v_improvements)>10000 OR length(v_recommendation)>100 THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023';
 END IF;
 IF v_status='Submitted' AND (
  length(btrim(v_comments))<20 OR length(btrim(v_strengths))<10
  OR length(btrim(v_improvements))<10
  OR v_recommendation NOT IN ('Promote','Retain','Develop','Monitor','Action Required')
 ) THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_SUBMISSION_INCOMPLETE' USING ERRCODE='22023';
 END IF;
 SELECT * INTO v_settings FROM public.employee_evaluation_settings s
 WHERE s.workspace_id=v_workspace FOR SHARE;
 IF NOT FOUND OR v_settings.active_period<>v_period THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_PERIOD_DENIED' USING ERRCODE='22023';
 END IF;
 IF v_evaluation_id IS NULL THEN
  IF v_version IS DISTINCT FROM 'v3-approved-catalog-3' THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023';
  END IF;
  IF v_settings.evaluation_window<>'Open' OR v_revision IS NOT NULL THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_WINDOW_OR_REVISION_DENIED' USING ERRCODE='22023';
  END IF;
  v_department:=v_target.dda_department_id;
  v_catalog:=public.employee_evaluation_catalog_versioned(v_version,v_framework,v_department);
  IF v_catalog IS NULL THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_UNSUPPORTED_CRITERIA' USING ERRCODE='22023';
  END IF;
  v_score:=public.employee_evaluation_score_versioned(v_catalog,v_ratings,v_status='Submitted');
  IF v_target.supervisor_id IS NOT NULL THEN
   SELECT * INTO v_supervisor FROM public.employee_evaluation_employees e
   WHERE e.id=v_target.supervisor_id AND e.workspace_id=v_workspace;
  END IF;
  INSERT INTO public.employee_evaluation_evaluations (
   workspace_id,employee_id,evaluator_id,period,ratings,comments,strengths,
   improvements,recommendation,overall_score,status,submitted_at,
   framework_key,criteria_version,scoring_model,criteria_snapshot,
   employee_snapshot,department_snapshot,evaluator_snapshot,supervisor_snapshot
  ) VALUES (
   v_workspace,v_target.id,v_actor.id,v_period,v_ratings,v_comments,v_strengths,
   v_improvements,v_recommendation,v_score,v_status,
   CASE WHEN v_status='Submitted' THEN transaction_timestamp() END,
   v_framework,v_version,'unweighted-v3',v_catalog,
   jsonb_build_object('id',v_target.id,'name',v_target.name,'employeeCode',v_target.employee_code,'jobTitle',v_target.job_title),
   jsonb_build_object('id',v_target.dda_department_id,'name',v_target.department),
   jsonb_build_object('id',v_actor.id,'name',v_actor.name,'role',v_actor.role),
   CASE WHEN v_supervisor.id IS NULL THEN NULL ELSE jsonb_build_object('id',v_supervisor.id,'name',v_supervisor.name) END
  ) RETURNING * INTO v_saved;
 ELSE
  IF v_settings.evaluation_window NOT IN ('Open','Grace Period') THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_WINDOW_CLOSED' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_current FROM public.employee_evaluation_evaluations ev
  WHERE ev.id=v_evaluation_id AND ev.workspace_id=v_workspace FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  IF v_revision IS NULL OR v_revision<>v_current.revision THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_REVISION_CONFLICT' USING ERRCODE='40001';
  END IF;
  IF v_current.evaluator_id<>v_actor.id OR v_current.employee_id<>v_target.id
   OR v_current.period<>v_period OR v_current.status NOT IN ('Draft','Returned') THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_EDIT_DENIED' USING ERRCODE='42501';
  END IF;
  IF v_current.framework_key IS DISTINCT FROM v_framework
   OR v_current.criteria_version IS DISTINCT FROM v_version
   OR v_current.scoring_model IS DISTINCT FROM 'unweighted-v3' THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_VERSIONED_WRITE_REQUIRED' USING ERRCODE='22023';
  END IF;
  -- Use the ORIGINAL departmental snapshot, not the employee's current department.
  v_department:=v_current.department_snapshot->>'id';
  v_catalog:=public.employee_evaluation_catalog_versioned(v_version,v_framework,v_department);
  IF v_catalog IS NULL OR v_current.criteria_snapshot IS DISTINCT FROM v_catalog THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_CRITERIA_SNAPSHOT_MISMATCH' USING ERRCODE='22023';
  END IF;
  v_score:=public.employee_evaluation_score_versioned(v_catalog,v_ratings,v_status='Submitted');
  UPDATE public.employee_evaluation_evaluations ev SET
   ratings=v_ratings,comments=v_comments,strengths=v_strengths,
   improvements=v_improvements,recommendation=v_recommendation,
   overall_score=v_score,status=v_status,revision=ev.revision+1,
   updated_at=transaction_timestamp(),
   submitted_at=CASE WHEN v_status='Submitted' THEN transaction_timestamp() ELSE ev.submitted_at END
  WHERE ev.id=v_current.id AND ev.workspace_id=v_workspace AND ev.revision=v_revision
  RETURNING * INTO v_saved;
  IF NOT FOUND THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_REVISION_CONFLICT' USING ERRCODE='40001';
  END IF;
 END IF;
 INSERT INTO public.employee_evaluation_activity
  (workspace_id,action,entity_type,entity_id,summary,actor_user_id,metadata)
 VALUES (v_workspace,CASE WHEN v_status='Submitted' THEN 'SUBMIT' WHEN v_evaluation_id IS NULL THEN 'CREATE' ELSE 'UPDATE' END,
  'evaluation',v_saved.id::text,'Evaluation saved ('||v_status||')',v_user,
  jsonb_build_object('period',v_period,'revision',v_saved.revision,'status',v_status,
   'frameworkKey',v_framework,'criteriaVersion',v_version,'scoringModel','unweighted-v3'));
 RETURN to_jsonb(v_saved);
END;
$function$;

CREATE OR REPLACE FUNCTION public.employee_evaluation_management_snapshot()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_actor public.employee_evaluation_employees%ROWTYPE;
  v_employees jsonb;
  v_evaluations jsonb;
  v_activity jsonb;
  v_settings jsonb;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;
  v_workspace := public.current_workspace_id(v_user);
  IF v_workspace IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = v_workspace AND wm.user_id = v_user AND wm.active = true
  ) OR NOT public.has_module_access('employee-eval', v_user) THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_ACCESS_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_actor FROM public.employee_evaluation_employees e
    WHERE e.workspace_id = v_workspace AND e.auth_user_id = v_user AND e.active = true;
  IF NOT FOUND OR v_actor.role NOT IN ('admin','supervisor') THEN
    RAISE EXCEPTION 'EMPLOYEE_EVAL_MANAGEMENT_DENIED' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(jsonb_agg(to_jsonb(e) - 'auth_user_id' ORDER BY e.name, e.id), '[]'::jsonb)
    INTO v_employees FROM public.employee_evaluation_employees e
    WHERE e.workspace_id = v_workspace
      AND (v_actor.role = 'admin' OR e.id = v_actor.id
           OR (e.supervisor_id = v_actor.id AND e.active = true));
  SELECT COALESCE(jsonb_agg(to_jsonb(ev) ORDER BY ev.created_at DESC, ev.id), '[]'::jsonb)
    INTO v_evaluations FROM public.employee_evaluation_evaluations ev
    WHERE ev.workspace_id = v_workspace
      AND (v_actor.role = 'admin' OR EXISTS (
        SELECT 1 FROM public.employee_evaluation_employees report
        WHERE report.id = ev.employee_id AND report.workspace_id = v_workspace
          AND report.supervisor_id = v_actor.id AND report.active = true
      ));
  SELECT COALESCE(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC, a.id), '[]'::jsonb)
    INTO v_activity FROM public.employee_evaluation_activity a
    WHERE a.workspace_id = v_workspace AND v_actor.role = 'admin';
  SELECT to_jsonb(s) INTO v_settings FROM public.employee_evaluation_settings s WHERE s.workspace_id = v_workspace;
  RETURN jsonb_build_object('schemaVersion', 2,
    'organization', jsonb_build_object(
      'contract','cp-ee-organization-v1','actorId',v_user,'workspaceId',v_workspace,
      'rows',COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'employeeId',e.id,'departmentName',d.department,
          'teams',COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) ORDER BY t.name,t.id)
            FROM private.apsyntra_org_team_members m
            JOIN private.apsyntra_org_teams t ON t.workspace_id=m.workspace_id AND t.id=m.team_id
            WHERE m.workspace_id=e.workspace_id AND m.user_id=e.auth_user_id
          ),'[]'::jsonb)
        ) ORDER BY e.id)
        FROM public.employee_evaluation_employees e
        JOIN public.workspace_members wm ON wm.workspace_id=e.workspace_id AND wm.user_id=e.auth_user_id AND wm.active
        JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
        LEFT JOIN private.tt_employee_departments d ON d.workspace_id=e.workspace_id AND d.user_id=e.auth_user_id
        WHERE e.workspace_id=v_workspace AND (EXISTS (SELECT 1 FROM jsonb_array_elements(v_employees) AS authorized(row) WHERE authorized.row->>'id'=e.id::text))
      ),'[]'::jsonb)
    ),
    'actor', to_jsonb(v_actor) - 'auth_user_id',
    'employees', v_employees,
    'evaluations', v_evaluations,
    'activity', v_activity,
    'settings', CASE WHEN v_settings IS NULL THEN '{}'::jsonb ELSE v_settings || jsonb_build_object('assessment_catalog_version','v3-approved-catalog-3') END);
END;
$function$;

REVOKE ALL ON FUNCTION public.employee_evaluation_catalog_versioned(text,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.employee_evaluation_score_versioned(jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role;
-- Existing replacement functions retain their original ACLs.
DO $restore$
DECLARE x record; v_oid oid; v_ddl text; v_restored text;
BEGIN
 FOR x IN SELECT * FROM (VALUES
('private','tt_attendance_admin_apply_patch','e8c525050a9e1573ebcaa7ad206a9a6c','22e552b1b38b5b19e7c47f1754c2b9b0',ARRAY[5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242]::int[]),
('private','tt_attendance_instant_for_credit','8e1f8fc146434a5cb21a149851bf7119','d87df56dbd73434f68e9a94b55c01f8a',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22]::int[]),
('private','tt_duration_ot_completed_credit','b1c6e9a4c89c2ee405f6a813674138f6','b028fdd87132757ab4b5827624eedc33',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25]::int[]),
('private','tt_duration_ot_cutoff','b24f92788f5b872c6142c7cf9b1c0c41','f2b6df93bb46d8425132fa4c602e53c6',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22]::int[]),
('private','tt_duration_ot_worker_minutes','6cd8fd931b722f95bdfd153541e105a1','2c51e52bfa59164470e993f1eb9055ec',ARRAY[5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48]::int[]),
('private','tt_ot_attendance_adjust','f52f1103909df6a80f8ca41066210c7c','cb1746caa0d9733da701ea4786ad6bf6',ARRAY[5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213]::int[]),
('private','tt_ot_select_attendance_record','804ede4a572ac559d1ae174cead33a0b','ce207ea6762965fbceacd290ae4f38d4',ARRAY[6,7,8,9,10,11]::int[]),
('public','timetracker_attendance_admin_mutate','89f02b1bfe1eabdce7048c854f399755','507193100b6f26db42b5dcc966df5b3a',ARRAY[66,67,68,69,70,71,72,73,74,75,76,77,78]::int[]),
('public','timetracker_attendance_commit_v2','a709bb707869cab46bcd94ee86f25894','74e86747237fee164b10e4f5518f2f7a',ARRAY[92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115]::int[]),
('public','timetracker_ot_decide_duration','35b285aabb4d31fdd9a063aec9a4c996','b3ff388a44c7e99122ced91e0cb9ba68',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74]::int[]),
('public','timetracker_ot_decide_manual_duration','57d0db54b9de37a275ff84be657c38f4','d67d733657cc62dcbbf7e3e36ac3c0c7',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50]::int[]),
('public','timetracker_ot_delete_request','79762bf79e660cf6a2236b2aec1be290','e78d65b209dba14c3b7d9e563d8604b9',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53]::int[]),
('public','timetracker_ot_edit_decision','2baebebe1f3a8e1344af9a0fe2837524','7b2267ad2e12295d5e1c83448b4b7624',ARRAY[99,100,101,102,103,104,105,106,107,108,109,110,111,112,113]::int[]),
('public','timetracker_ot_edit_request','b1cdc7d07a10e28a39a092d66839aa00','a1a189248742c1fece81f198655e5bc2',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83]::int[]),
('public','timetracker_ot_submit_duration','5d9a418801bac165bc3949aed852b045','8574c441305ebbb66102a22f91a3f1b8',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36]::int[]),
('public','timetracker_ot_submit_interval','1d0debc5fc764dbd7112c9f21879b997','67dfa1196a8bd715301b5bdf3f784f29',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32]::int[]),
('public','timetracker_ot_submit_manual_duration','d0a9cb8f508a12f7f432fdb7dc474cae','32bc22b004f2d4cea13f535790945280',ARRAY[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45]::int[])
 ) AS t(schema_name,routine_name,lf_hash,raw_hash,cr_lines) LOOP
  SELECT p.oid INTO STRICT v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname=x.schema_name AND p.proname=x.routine_name;
  v_ddl:=pg_get_functiondef(v_oid);
  IF md5(v_ddl) IS DISTINCT FROM x.lf_hash THEN RAISE EXCEPTION 'Unexpected normalized definition for %.%',x.schema_name,x.routine_name; END IF;
  SELECT string_agg(line||CASE WHEN ord::int=ANY(x.cr_lines) THEN chr(13) ELSE '' END,E'\n' ORDER BY ord)
   INTO v_restored FROM unnest(string_to_array(v_ddl,E'\n')) WITH ORDINALITY t(line,ord);
  IF md5(v_restored) IS DISTINCT FROM x.raw_hash THEN RAISE EXCEPTION 'CRLF restoration mismatch for %.%',x.schema_name,x.routine_name; END IF;
  EXECUTE v_restored;
  IF md5(pg_get_functiondef(v_oid)) IS DISTINCT FROM x.raw_hash THEN RAISE EXCEPTION 'Stored definition mismatch for %.%',x.schema_name,x.routine_name; END IF;
 END LOOP;
END;
$restore$;
DO $ee_verify$
DECLARE x record; v_oid oid;
BEGIN
 FOR x IN SELECT * FROM (VALUES
('employee_evaluation_catalog_versioned','68c1b11d9eb99599450c9daab0dda2d1'),
('employee_evaluation_score_versioned','92b5dc8217127b31185daaea8f4ce65e'),
('employee_evaluation_save_v3','318186c91d5dd359023829d281a6948b'),
('employee_evaluation_management_snapshot','7041061690c68d1d448d6057fbb55017')
 ) AS t(name,digest) LOOP
  SELECT p.oid INTO STRICT v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname=x.name;
  IF md5(pg_get_functiondef(v_oid)) IS DISTINCT FROM x.digest THEN RAISE EXCEPTION 'Recovered EE catalog definition mismatch: %',x.name; END IF;
 END LOOP;
END;
$ee_verify$;
COMMIT;
