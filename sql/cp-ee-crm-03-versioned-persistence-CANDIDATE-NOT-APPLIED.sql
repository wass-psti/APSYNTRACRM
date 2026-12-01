-- CP-EE-CRM-03 versioned evaluation persistence CANDIDATE ONLY.
-- Not applied to production. Dependencies: committed scoring helper and original employee-evaluation foundation.
-- Keep original legacy rows NULL-marked: historical scores are never recomputed.
ALTER TABLE public.employee_evaluation_evaluations
 ADD COLUMN IF NOT EXISTS framework_key text,
 ADD COLUMN IF NOT EXISTS criteria_version text,
 ADD COLUMN IF NOT EXISTS scoring_model text,
 ADD COLUMN IF NOT EXISTS criteria_snapshot jsonb,
 ADD COLUMN IF NOT EXISTS employee_snapshot jsonb,
 ADD COLUMN IF NOT EXISTS department_snapshot jsonb,
 ADD COLUMN IF NOT EXISTS evaluator_snapshot jsonb,
 ADD COLUMN IF NOT EXISTS supervisor_snapshot jsonb;
-- Immutable original catalog snapshot, generated from committed V2 source mappings.
CREATE OR REPLACE FUNCTION public.employee_evaluation_catalog_v3(p_framework text,p_department text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $catalog$
  SELECT CASE
    WHEN p_framework = 'staff-v3' AND p_department = 'ENG' THEN '[{"id":"tech_competence","title":"Technical Competence & Engineering Skills","scope":"ENG","description":"Proficiency in PLC/SCADA programming (Siemens TIA Portal, Step 7, WinCC, Danfoss/Vacon VFDs, Modbus, Profinet, HMI design), troubleshooting electrical and automation control systems, wiring diagrams, P&ID, loop diagrams, I/O maps."},{"id":"fieldwork","title":"Fieldwork Execution & Commissioning Skills","scope":"ENG","description":"Site measurements, termination quality, panel wiring, systematic diagnosis of system faults under site conditions, execution of testing & commissioning procedures, strict adherence to PPE/LOTO."},{"id":"documentation","title":"Documentation & Reporting","scope":"ENG","description":"Service reports, FAT/SAT documents, technical assessments submitted within 24 hours. Version control and password-free submission of PLC/HMI/SCADA programs."},{"id":"team_client","title":"Team Coordination & Client Interaction","scope":"ENG","description":"Cross-departmental coordination with logistics/sales/finance. Professional communication when explaining technical issues to clients during site inspections."},{"id":"initiative","title":"Initiative & Professional Attitude","scope":"ENG","description":"Task ownership, proactive fault diagnosis before escalation, willingness to take on out-of-town, weekend, or emergency troubleshooting assignments."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
    WHEN p_framework = 'staff-v3' AND p_department = 'FIN' THEN '[{"id":"accuracy","title":"Financial Accuracy & Compliance","scope":"FIN","description":"Correctness in ledger entries, journal postings, liquidation reviews, tax computations (BIR, SSS, PhilHealth, Pag-IBIG), zero disbursement computation errors."},{"id":"timeliness","title":"Timeliness of Financial Deliverables","scope":"FIN","description":"Punctuality in payroll processing, billing issuance, collection follow-ups, monthly financial statements, and statutory compliance schedules."},{"id":"documentation","title":"Documentation, Filing & Record Integrity","scope":"FIN","description":"Maintenance of vouchers, receipts, invoices, and audit-ready archives following strict naming conventions."},{"id":"coordination","title":"Cross-Department Coordination","scope":"FIN","description":"Collaboration with engineering on project costing and billable hours, logistics on PO payments, and admin on payroll."},{"id":"ethics","title":"Ethical Standards & Confidentiality","scope":"FIN","description":"Protection of confidential payroll data, cash handling integrity, and adherence to internal audit procedures."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
    WHEN p_framework = 'staff-v3' AND p_department = 'HR' THEN '[{"id":"hr_compliance","title":"HR & Administrative Compliance","scope":"HR","description":"Processing employee records, 201 files, contracts, memos, disciplinary actions in accordance with the Philippine Labor Code; HRMIS/timekeeping tracking."},{"id":"support","title":"Employee Support & Responsiveness","scope":"HR","description":"Timely resolution of employee queries, neutral and fair mediation of disputes, smooth onboarding/exit procedures."},{"id":"documentation","title":"Documentation, Memos & Policy Management","scope":"HR","description":"Drafting formal notices, employee handbook policies, memorandum releases, and meeting minutes."},{"id":"organization","title":"Organizational Management","scope":"HR","description":"Office supplies, facilities management, travel arrangements, permits, and cross-departmental site mobilizations."},{"id":"confidentiality","title":"Confidentiality & Ethics","scope":"HR","description":"Zero tolerance for data leaks, personal bias, or favoritism in HR interventions."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
    WHEN p_framework = 'staff-v3' AND p_department = 'ML' THEN '[{"id":"procurement","title":"Procurement Efficiency","scope":"ML","description":"Execution of PR/PO process, enforcement of 3-quotation rule, supplier price negotiation, and material specification verification."},{"id":"inventory","title":"Inventory & Warehouse Management","scope":"ML","description":"Accurate stock logging, issuance control, bin location management, quarterly audit integrity, and clean warehouse maintenance."},{"id":"delivery","title":"Delivery & Logistics Execution","scope":"ML","description":"Preparation of Delivery Receipts (DR), on-time dispatch, safe handling of fragile automation equipment, and mobilization planning."},{"id":"coordination","title":"Coordination with Engineering & Finance","scope":"ML","description":"Validating material specifications with engineers and coordinating payment terms with finance."},{"id":"ethics","title":"Work Ethics & Reliability","scope":"ML","description":"Responsible use of company vehicles and fuel cards, honest scrap/waste handling, and dependability during emergency site mobilizations."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
    WHEN p_framework = 'staff-v3' AND p_department = 'SALES' THEN '[{"id":"performance","title":"Sales Performance & Target Achievement","scope":"SALES","description":"Achievement of monthly/quarterly sales quotas, quotation pipeline management, and lead conversion rates."},{"id":"technical","title":"Technical Understanding of Automation Products","scope":"SALES","description":"Understanding VFDs, PLCs, SCADA, electrical panels, and instrumentation to prepare accurate technical scopes."},{"id":"proposals","title":"Proposal Preparation & Presentation Quality","scope":"SALES","description":"Accurate quotation packages using approved pricing templates, clear scope definitions, and client demonstrations."},{"id":"customer","title":"Customer Service & Client Interaction","scope":"SALES","description":"Prompt response times to client inquiries, objection handling, and relationship management through project completion."},{"id":"market","title":"Market Development & Initiative","scope":"SALES","description":"Identifying new accounts, expanding existing client automation needs, and participating in industrial trade expos."},{"id":"attendance","title":"Attendance & Reliability","scope":"universal","description":"Reporting on time for mobilizations, toolbox meetings, client site visits; minimal unexcused absences."},{"id":"compliance","title":"Compliance with Company Policies","scope":"universal","description":"Adherence to safety protocols (PPE, LOTO), tool checkouts, vehicle usage rules, and HR policies."},{"id":"teamwork","title":"Teamwork & Collaboration","scope":"universal","description":"Interpersonal cooperation, cross-department support, and constructive attitude under pressure."},{"id":"communication","title":"Communication Skills","scope":"universal","description":"Clear, structured email updates, written site service reports, and professional client dialogue."},{"id":"problem_solving","title":"Problem-Solving Ability & Initiative","scope":"universal","description":"Accurate root-cause diagnosis, logical recommendations, and independent problem-solving."}]'::jsonb
    WHEN p_framework = 'leadership-v3' AND true THEN '[{"id":"leadership","title":"Leadership Capability & Influence","scope":"leadership"},{"id":"delegation","title":"Task Delegation & Resource Management","scope":"leadership"},{"id":"development","title":"Team Development & Coaching","scope":"leadership"},{"id":"planning","title":"Planning, Scheduling & Execution","scope":"leadership"},{"id":"decision_making","title":"Decision-Making & Judgment","scope":"leadership"},{"id":"problem_solving","title":"Problem-Solving & Crisis Management","scope":"leadership"},{"id":"compliance","title":"Compliance with Company Policies & Safety Standards","scope":"leadership"},{"id":"documentation","title":"Documentation Quality & Reporting Rigor","scope":"leadership"},{"id":"team_output","title":"Team Output Quality & Commissioning Efficiency","scope":"leadership"},{"id":"client_handling","title":"Client/Supplier Handling & Professionalism","scope":"leadership"},{"id":"collaboration","title":"Cross-Department Collaboration","scope":"leadership"},{"id":"communication","title":"Communication & Direction Clarity","scope":"leadership"},{"id":"integrity","title":"Integrity, Fairness & Ethical Conduct","scope":"leadership"},{"id":"attitude","title":"Professional Attitude, Discipline & Composure","scope":"leadership"},{"id":"initiative","title":"Initiative, Innovation & Continuous Process Improvement","scope":"leadership"}]'::jsonb
    ELSE NULL::jsonb
  END;
$catalog$;
REVOKE ALL ON FUNCTION public.employee_evaluation_catalog_v3(text,text) FROM PUBLIC,anon,authenticated;

-- Same actor/target/period/edit policy as the existing legacy write RPC.
-- A distinct entrypoint prevents silent conversion of weighted historical records.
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
 v_status text; v_period text; v_framework text; v_department text;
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
 v_ratings:=coalesce(p_input->'ratings','{}'::jsonb);
 v_comments:=coalesce(p_input->>'comments','');
 v_strengths:=coalesce(p_input->>'strengths','');
 v_improvements:=coalesce(p_input->>'improvements','');
 v_recommendation:=coalesce(p_input->>'recommendation','');
 IF v_status IS NULL OR v_status NOT IN ('Draft','Submitted')
 OR length(v_period) NOT BETWEEN 1 AND 100
 OR v_framework IS NULL OR v_framework NOT IN ('staff-v3','leadership-v3')
 OR p_input->>'criteriaVersion' IS DISTINCT FROM 'v3-source-catalog-2'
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
  IF v_settings.evaluation_window<>'Open' OR v_revision IS NOT NULL THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_WINDOW_OR_REVISION_DENIED' USING ERRCODE='22023';
  END IF;
  v_department:=v_target.dda_department_id;
  v_catalog:=public.employee_evaluation_catalog_v3(v_framework,v_department);
  IF v_catalog IS NULL THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_UNSUPPORTED_CRITERIA' USING ERRCODE='22023';
  END IF;
  v_score:=public.employee_evaluation_score_v3(v_framework,v_department,v_ratings,v_status='Submitted');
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
   v_framework,'v3-source-catalog-2','unweighted-v3',v_catalog,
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
   OR v_current.criteria_version IS DISTINCT FROM 'v3-source-catalog-2'
   OR v_current.scoring_model IS DISTINCT FROM 'unweighted-v3' THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_VERSIONED_WRITE_REQUIRED' USING ERRCODE='22023';
  END IF;
  -- Use the ORIGINAL departmental snapshot, not the employee's current department.
  v_department:=v_current.department_snapshot->>'id';
  v_catalog:=public.employee_evaluation_catalog_v3(v_framework,v_department);
  IF v_catalog IS NULL OR v_current.criteria_snapshot IS DISTINCT FROM v_catalog THEN
   RAISE EXCEPTION 'EMPLOYEE_EVAL_CRITERIA_SNAPSHOT_MISMATCH' USING ERRCODE='22023';
  END IF;
  v_score:=public.employee_evaluation_score_v3(v_framework,v_department,v_ratings,v_status='Submitted');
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
   'frameworkKey',v_framework,'criteriaVersion','v3-source-catalog-2','scoringModel','unweighted-v3'));
 RETURN to_jsonb(v_saved);
END;
$save$;
REVOKE ALL ON FUNCTION public.employee_evaluation_save_v3(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_save_v3(jsonb) TO authenticated;
-- Retain the existing weighted write implementation and its established grants.
-- Prevent the legacy RPC from editing an expressly V3-tagged Returned/Draft row.
CREATE OR REPLACE FUNCTION public.employee_evaluation_save(p_input jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE u uuid:=auth.uid(); w uuid; actor public.employee_evaluation_employees%ROWTYPE; target public.employee_evaluation_employees%ROWTYPE;
 cur public.employee_evaluation_evaluations%ROWTYPE; saved public.employee_evaluation_evaluations%ROWTYPE;
 s public.employee_evaluation_settings%ROWTYPE; eid uuid; tid uuid; evaluator uuid; rev bigint;
 st text; period_name text; ratings jsonb; k text; x numeric; score numeric:=0; total numeric:=0;
 weights integer[]:=ARRAY[10,10,10,10,5,5,5,5,5,5,5,5,5,8,7]; i integer;
 comments_text text; strengths_text text; improvements_text text; recommendation_text text;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_AUTH_REQUIRED' USING ERRCODE='42501'; END IF;
 w:=public.current_workspace_id(u);
 IF w IS NULL OR NOT EXISTS(SELECT 1 FROM public.workspace_members WHERE workspace_id=w AND user_id=u AND active)
 OR NOT public.has_module_access('employee-eval',u) THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_ACCESS_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO actor FROM public.employee_evaluation_employees WHERE workspace_id=w AND auth_user_id=u AND active;
 IF NOT FOUND OR actor.role NOT IN ('admin','supervisor') THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_EVALUATOR_DENIED' USING ERRCODE='42501'; END IF;
 IF p_input IS NULL OR jsonb_typeof(p_input)<>'object' THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 BEGIN
 tid:=(p_input->>'employeeId')::uuid; evaluator:=(p_input->>'evaluatorId')::uuid;
 eid:=nullif(p_input->>'id','')::uuid; rev:=nullif(p_input->>'revision','')::bigint;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
 RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_IDENTIFIER' USING ERRCODE='22023'; END;
 IF tid IS NULL OR evaluator IS DISTINCT FROM actor.id OR tid=actor.id THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_TARGET' USING ERRCODE='42501'; END IF;
 SELECT * INTO target FROM public.employee_evaluation_employees WHERE id=tid AND workspace_id=w AND active;
 IF NOT FOUND OR (actor.role='supervisor' AND target.supervisor_id IS DISTINCT FROM actor.id) THEN
 RAISE EXCEPTION 'EMPLOYEE_EVAL_TARGET_DENIED' USING ERRCODE='42501'; END IF;
 st:=p_input->>'status'; period_name:=btrim(coalesce(p_input->>'period',''));ratings:=coalesce(p_input->'ratings','{}'::jsonb);
 comments_text:=coalesce(p_input->>'comments','');strengths_text:=coalesce(p_input->>'strengths','');
 improvements_text:=coalesce(p_input->>'improvements','');recommendation_text:=coalesce(p_input->>'recommendation','');
 IF st IS NULL OR st NOT IN ('Draft','Submitted') OR length(period_name) NOT BETWEEN 1 AND 100 OR jsonb_typeof(ratings)<>'object'
 OR length(comments_text)>10000 OR length(strengths_text)>10000 OR length(improvements_text)>10000
 OR length(recommendation_text)>100 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 FOR k IN SELECT jsonb_object_keys(ratings) LOOP
 IF k !~ '^c(1[0-5]|[1-9])$' THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023'; END IF; END LOOP;
 FOR i IN 1..15 LOOP
 k:='c'||i::text;
 IF ratings ? k THEN
 IF jsonb_typeof(ratings->k)<>'number' THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023'; END IF;
 x:=(ratings->>k)::numeric;
 IF x NOT IN (1,2,3,4,5) THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_INVALID_RATING' USING ERRCODE='22023'; END IF;
 score:=score+x*weights[i];total:=total+weights[i];
 ELSIF st='Submitted' THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_RATINGS_INCOMPLETE' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF st='Submitted' AND (length(btrim(comments_text))<20 OR length(btrim(strengths_text))<10 OR length(btrim(improvements_text))<10
 OR recommendation_text NOT IN ('Promote','Retain','Develop','Monitor','Action Required')) THEN
 RAISE EXCEPTION 'EMPLOYEE_EVAL_SUBMISSION_INCOMPLETE' USING ERRCODE='22023'; END IF;
 SELECT * INTO s FROM public.employee_evaluation_settings WHERE workspace_id=w FOR SHARE;
 IF NOT FOUND OR s.active_period<>period_name THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_PERIOD_DENIED' USING ERRCODE='22023'; END IF;
 IF eid IS NULL THEN
 IF s.evaluation_window<>'Open' OR rev IS NOT NULL THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_WINDOW_OR_REVISION_DENIED' USING ERRCODE='22023'; END IF;
 INSERT INTO public.employee_evaluation_evaluations(workspace_id,employee_id,evaluator_id,period,ratings,comments,strengths,improvements,recommendation,overall_score,status,submitted_at)
 VALUES(w,target.id,actor.id,period_name,ratings,comments_text,strengths_text,improvements_text,recommendation_text,
 CASE WHEN total>0 THEN round(score/total,2) ELSE 0 END,st,CASE WHEN st='Submitted' THEN transaction_timestamp() END)
 RETURNING * INTO saved;
 ELSE
 IF s.evaluation_window NOT IN ('Open','Grace Period') THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_WINDOW_CLOSED' USING ERRCODE='22023'; END IF;
 SELECT * INTO cur FROM public.employee_evaluation_evaluations WHERE id=eid AND workspace_id=w FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF rev IS NULL OR rev<>cur.revision THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 IF cur.framework_key IS NOT NULL THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_VERSIONED_WRITE_REQUIRED' USING ERRCODE='22023'; END IF;
 IF cur.evaluator_id<>actor.id OR cur.employee_id<>target.id OR cur.period<>period_name OR cur.status NOT IN ('Draft','Returned')
 THEN RAISE EXCEPTION 'EMPLOYEE_EVAL_EDIT_DENIED' USING ERRCODE='42501'; END IF;
 UPDATE public.employee_evaluation_evaluations SET ratings=coalesce(p_input->'ratings','{}'::jsonb),comments=comments_text,strengths=strengths_text,
 improvements=improvements_text,recommendation=recommendation_text,
 overall_score=CASE WHEN total>0 THEN round(score/total,2) ELSE 0 END,status=st,revision=revision+1,
 updated_at=transaction_timestamp(),submitted_at=CASE WHEN st='Submitted' THEN transaction_timestamp() END
 WHERE id=eid AND workspace_id=w AND revision=rev RETURNING * INTO saved;
 END IF;
 INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary,actor_user_id,metadata)
 VALUES(w,CASE WHEN st='Submitted' THEN 'SUBMIT' WHEN eid IS NULL THEN 'CREATE' ELSE 'UPDATE' END,'evaluation',
 saved.id::text,'Evaluation saved ('||st||')',u,jsonb_build_object('period',period_name,'revision',saved.revision,'status',st));
 RETURN to_jsonb(saved);
END; $$;
