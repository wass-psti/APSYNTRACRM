DO $old$
DECLARE original jsonb; saved jsonb;
BEGIN
 SELECT row INTO original FROM pg_temp.ee04b2_old_draft;
 saved:=pg_temp.employee_evaluation_save_v3(jsonb_build_object('employeeId',original->>'employee_id','evaluatorId',original->>'evaluator_id','period','VERSION-TEST','frameworkKey','staff-v3','criteriaVersion','v3-source-catalog-2','status','Draft','id',original->>'id','revision',1,'ratings','{"attendance":4}'::jsonb));
 IF saved->>'criteria_version'<>'v3-source-catalog-2' OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot' OR (saved->>'revision')::integer<>2 THEN RAISE EXCEPTION 'Old draft upgrade compatibility failed'; END IF;
 UPDATE pg_temp.employee_evaluation_settings SET active_period='FY2026-Q4';
END;
$old$;
-- Run inside the existing disposable transaction after the old rollback rehearsal.
DO $accept$
DECLARE
 a uuid:='22222222-2222-4222-8222-222222222222';
 e uuid:='33333333-3333-4333-8333-333333333333';
 e2 uuid:='44444444-4444-4444-8444-444444444444';
 old_id uuid; old_snapshot jsonb; saved jsonb; base jsonb; ratings jsonb; item text; new_id uuid;
BEGIN
 -- Existing synthetic finalized Staff record is not modified. Create a historical draft
 -- under the old helper in the next period before upgrading the save contract (see workflow).
 SELECT id,criteria_snapshot INTO old_id,old_snapshot FROM pg_temp.employee_evaluation_evaluations WHERE employee_id=e AND period='FY2026-Q4' AND framework_key='staff-v3';
 IF old_id IS NULL THEN RAISE EXCEPTION 'Original record missing'; END IF;
 IF pg_temp.employee_evaluation_catalog_versioned('v3-source-catalog-2','quick-v3',NULL) IS NOT NULL THEN RAISE EXCEPTION 'Historical Quick invented'; END IF;
 IF pg_temp.employee_evaluation_catalog_versioned('v3-approved-catalog-3','staff-v3','OJT') IS NOT NULL THEN RAISE EXCEPTION 'OJT unexpectedly supported'; END IF;
 IF pg_temp.employee_evaluation_catalog_versioned('v3-source-catalog-2','staff-v3','ENG') IS DISTINCT FROM old_snapshot THEN RAISE EXCEPTION 'Historical catalog changed'; END IF;
 UPDATE pg_temp.employee_evaluation_employees SET dda_department_id='IT' WHERE id=e2;
 base:=jsonb_build_object('employeeId',e2,'evaluatorId',a,'period','FY2026-Q4','criteriaVersion','v3-approved-catalog-3','status','Draft','ratings','{}'::jsonb);
 FOREACH item IN ARRAY ARRAY['staff-v3','quick-v3','leadership-v3'] LOOP
  saved:=pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('frameworkKey',item));
  new_id:=(saved->>'id')::uuid;
  IF saved->>'criteria_version'<>'v3-approved-catalog-3' OR saved->>'framework_key'<>item OR jsonb_array_length(saved->'criteria_snapshot')<>(CASE item WHEN 'staff-v3' THEN 10 WHEN 'quick-v3' THEN 7 ELSE 15 END) THEN RAISE EXCEPTION 'New catalog invalid'; END IF;
  BEGIN
   PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('frameworkKey',item));
   RAISE EXCEPTION 'Duplicate accepted'; EXCEPTION WHEN unique_violation THEN NULL;
  END;
  SELECT jsonb_object_agg(c->>'id',4) INTO ratings FROM jsonb_array_elements(saved->'criteria_snapshot') c;
  saved:=pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('frameworkKey',item,'id',new_id,'revision',1,'status','Submitted','ratings',ratings,'comments',repeat('C',20),'strengths',repeat('S',10),'improvements',repeat('I',10),'recommendation','Retain'));
  saved:=pg_temp.employee_evaluation_review_transition(new_id,'Returned','Revise',2);
  saved:=pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('frameworkKey',item,'id',new_id,'revision',3,'status','Submitted','ratings',ratings,'comments',repeat('C',20),'strengths',repeat('S',10),'improvements',repeat('I',10),'recommendation','Retain'));
  saved:=pg_temp.employee_evaluation_review_transition(new_id,'Reviewed','Reviewed',4);
  saved:=pg_temp.employee_evaluation_review_transition(new_id,'Finalized','Finalized',5);
  IF saved->>'status'<>'Finalized' OR (saved->>'overall_score')::numeric<>4 THEN RAISE EXCEPTION 'Lifecycle failed'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_temp.employee_evaluation_evaluations WHERE employee_id=e2 AND period='FY2026-Q4')<>4 THEN RAISE EXCEPTION 'Framework coexistence failed'; END IF;
 IF EXISTS(SELECT * FROM pg_temp.ee04b_original EXCEPT SELECT * FROM pg_temp.employee_evaluation_evaluations) THEN RAISE EXCEPTION 'Original history changed'; END IF;
 -- General Administration has no Staff catalog; Quick and Leadership remain global.
 UPDATE pg_temp.employee_evaluation_employees
  SET department='General Administration',dda_department_id='General Administration' WHERE id=e2;
 UPDATE pg_temp.employee_evaluation_settings SET active_period='FY2026-GA';
 base:=jsonb_build_object('employeeId',e2,'evaluatorId',a,'period','FY2026-GA',
  'criteriaVersion','v3-approved-catalog-3','status','Draft','ratings','{}'::jsonb);
 IF pg_temp.employee_evaluation_catalog_versioned('v3-approved-catalog-3','staff-v3','General Administration') IS NOT NULL
 THEN RAISE EXCEPTION 'General Administration Staff catalog unexpectedly available'; END IF;
 IF jsonb_array_length(pg_temp.employee_evaluation_catalog_versioned('v3-approved-catalog-3','quick-v3',NULL)) IS DISTINCT FROM 7
 OR jsonb_array_length(pg_temp.employee_evaluation_catalog_versioned('v3-approved-catalog-3','leadership-v3',NULL)) IS DISTINCT FROM 15
 THEN RAISE EXCEPTION 'Quick or Leadership catalog changed for General Administration'; END IF;
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('frameworkKey','staff-v3'));
  RAISE EXCEPTION 'General Administration Staff evaluation unexpectedly accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 FOREACH item IN ARRAY ARRAY['quick-v3','leadership-v3'] LOOP
  saved:=pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('frameworkKey',item));
  IF jsonb_array_length(saved->'criteria_snapshot')<>(CASE item WHEN 'quick-v3' THEN 7 ELSE 15 END)
  THEN RAISE EXCEPTION 'General Administration Quick/Leadership criteria mismatch'; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM pg_temp.employee_evaluation_evaluations
  WHERE employee_id=e2 AND period='FY2026-GA' AND framework_key='staff-v3')
 OR (SELECT count(*) FROM pg_temp.employee_evaluation_evaluations
  WHERE employee_id=e2 AND period='FY2026-GA' AND framework_key IN ('quick-v3','leadership-v3'))<>2
 THEN RAISE EXCEPTION 'General Administration assessment policy not enforced'; END IF;
 RAISE NOTICE 'CP_EE_CRM_05A1_GA_STAFF_EXCLUSION_PASS';
 RAISE NOTICE 'CP_EE_CRM_04B2_CATALOG_LIFECYCLE_PASS';
END;
$accept$;
