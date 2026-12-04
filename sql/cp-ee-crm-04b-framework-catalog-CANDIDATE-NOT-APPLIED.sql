-- CP-EE-CRM-04B.2 reviewed catalog/RPC candidate; NOT APPLIED.
-- Requires the deployed original V3 helpers and separately reviewed framework uniqueness candidate.
-- Preserve the original catalog helper and exact historical version. Apply in one transaction.
CREATE OR REPLACE FUNCTION public.employee_evaluation_catalog_versioned(p_version text,p_framework text,p_department text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $versioned$
 SELECT CASE
  WHEN p_version='v3-source-catalog-2' THEN public.employee_evaluation_catalog_v3(p_framework,p_department)
  WHEN p_version IS DISTINCT FROM 'v3-approved-catalog-3' THEN NULL
  WHEN p_framework='staff-v3' AND p_department='IT' THEN '[{"id":"systems","title":"Systems and Application Competence","scope":"IT","description":"Proficiency in assigned systems, applications and technical responsibilities."},{"id":"troubleshooting","title":"Troubleshooting and Incident Resolution","scope":"IT","description":"Accurate diagnosis, practical resolution and timely follow-through on technical incidents."},{"id":"implementation","title":"Development and Implementation Quality","scope":"IT","description":"Correctness, maintainability and verification of delivered technical changes."},{"id":"maintenance","title":"Technical Documentation and Maintenance","scope":"IT","description":"Clear technical records and dependable maintenance of assigned systems."},{"id":"service","title":"Service Delivery and Operational Reliability","scope":"IT","description":"Timely support and dependable operation of assigned technology services."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
  WHEN p_framework='quick-v3' THEN '[{"id":"technical_competence","title":"Technical Competence","scope":"technical","description":"Proficiency in assigned responsibilities."},{"id":"work_quality","title":"Work Quality","scope":"technical","description":"Accuracy, completeness and consistency."},{"id":"problem_solving","title":"Problem-Solving","scope":"technical","description":"Diagnosis and resolution of work-related issues."},{"id":"productivity","title":"Productivity","scope":"professional","description":"Timely completion of assigned deliverables."},{"id":"reliability","title":"Reliability","scope":"professional","description":"Attendance, punctuality and dependability."},{"id":"communication_teamwork","title":"Communication and Teamwork","scope":"professional","description":"Effective coordination and cooperation."},{"id":"initiative_conduct","title":"Initiative and Conduct","scope":"professional","description":"Ownership, discipline and professional behavior."}]'::jsonb
  WHEN p_framework='leadership-v3' THEN '[{"id":"leadership","title":"Leadership Capability & Influence","scope":"leadership","description":"Ability to guide, motivate and align personnel with organizational objectives."},{"id":"delegation","title":"Task Delegation & Resource Management","scope":"leadership","description":"Effective distribution of assignments and available resources."},{"id":"development","title":"Team Development & Coaching","scope":"leadership","description":"Development of employee competence through guidance and feedback."},{"id":"planning","title":"Planning, Scheduling & Execution","scope":"leadership","description":"Delivery of coordinated work within established schedules."},{"id":"decision_making","title":"Decision-Making & Judgment","scope":"leadership","description":"Timely, practical and evidence-based decisions."},{"id":"problem_solving","title":"Problem-Solving & Crisis Management","scope":"leadership","description":"Effective resolution of operational problems and unexpected disruptions."},{"id":"compliance","title":"Compliance with Company Policies & Safety Standards","scope":"leadership","description":"Consistent adherence to established organizational procedures."},{"id":"documentation","title":"Documentation Quality & Reporting Rigor","scope":"leadership","description":"Accuracy, completeness and timeliness of management reports."},{"id":"team_output","title":"Team Output Quality & Commissioning Efficiency","scope":"leadership","description":"Quality and efficiency of team deliverables, including commissioning where applicable."},{"id":"client_handling","title":"Client/Supplier Handling & Professionalism","scope":"leadership","description":"Effective and professional management of external relationships."},{"id":"collaboration","title":"Cross-Department Collaboration","scope":"leadership","description":"Coordination across departments to accomplish shared objectives."},{"id":"communication","title":"Communication & Direction Clarity","scope":"leadership","description":"Clear instructions, expectations and feedback."},{"id":"integrity","title":"Integrity, Fairness & Ethical Conduct","scope":"leadership","description":"Consistent, impartial and responsible leadership behavior."},{"id":"attitude","title":"Professional Attitude, Discipline & Composure","scope":"leadership","description":"Professional conduct and sound judgment under pressure."},{"id":"initiative","title":"Initiative, Innovation & Continuous Process Improvement","scope":"leadership","description":"Identification and implementation of practical operational improvements."}]'::jsonb
  ELSE public.employee_evaluation_catalog_v3(p_framework,p_department)
 END;
$versioned$;
REVOKE ALL ON FUNCTION public.employee_evaluation_catalog_versioned(text,text,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.employee_evaluation_score_versioned(p_catalog jsonb,p_ratings jsonb,p_complete boolean)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $score$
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
$score$;
REVOKE ALL ON FUNCTION public.employee_evaluation_score_versioned(jsonb,jsonb,boolean) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.employee_evaluation_save_v3(p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $save$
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
$save$;
REVOKE ALL ON FUNCTION public.employee_evaluation_save_v3(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_save_v3(jsonb) TO authenticated;
