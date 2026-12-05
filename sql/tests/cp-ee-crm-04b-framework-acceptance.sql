DO $accept$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 a uuid:='22222222-2222-4222-8222-222222222222';
 e uuid:='33333333-3333-4333-8333-333333333333';
 e2 uuid:='44444444-4444-4444-8444-444444444444';
 input jsonb; saved jsonb; original jsonb; full_ratings jsonb;
 leadership_id uuid; legacy_id uuid; staff_id uuid;
BEGIN
 IF (SELECT count(*) FROM pg_temp.ee04b_original)<>2 THEN RAISE EXCEPTION 'Original fixture incomplete'; END IF;
 IF EXISTS(SELECT * FROM pg_temp.ee04b_original EXCEPT SELECT * FROM pg_temp.employee_evaluation_evaluations)
 THEN RAISE EXCEPTION 'Migration rewrote original records'; END IF;
 input:=jsonb_build_object('employeeId',e,'evaluatorId',a,'period','FY2026-Q4',
  'frameworkKey','leadership-v3','criteriaVersion','v3-source-catalog-2','status','Draft','ratings','{}'::jsonb);
 saved:=pg_temp.employee_evaluation_save_v3(input); leadership_id:=(saved->>'id')::uuid; original:=saved;
 IF saved->>'framework_key'<>'leadership-v3' OR jsonb_array_length(saved->'criteria_snapshot')<>15
 THEN RAISE EXCEPTION 'Separate leadership draft failed'; END IF;
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(input);RAISE EXCEPTION 'duplicate leadership accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(input||jsonb_build_object('frameworkKey','staff-v3'));
  RAISE EXCEPTION 'duplicate staff accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 -- No invented Quick catalog or widened RPC write contract.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(input||jsonb_build_object('frameworkKey','quick-v3'));
  RAISE EXCEPTION 'unsupported Quick accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 SELECT jsonb_object_agg(item->>'id',4) INTO full_ratings FROM jsonb_array_elements(pg_temp.employee_evaluation_catalog_v3('leadership-v3',NULL)) item;
 saved:=pg_temp.employee_evaluation_save_v3(input||jsonb_build_object('id',leadership_id,'revision',1,'status','Submitted','ratings',full_ratings,'comments',repeat('C',20),'strengths',repeat('S',10),'improvements',repeat('I',10),'recommendation','Retain'));
 IF saved->>'status'<>'Submitted' OR (saved->>'overall_score')::numeric<>4 OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot' THEN RAISE EXCEPTION 'Separate submission failed'; END IF;
 saved:=pg_temp.employee_evaluation_review_transition(leadership_id,'Returned','Correct the response',2);
 IF saved->>'status'<>'Returned' THEN RAISE EXCEPTION 'Separate return failed'; END IF;
 saved:=pg_temp.employee_evaluation_save_v3(input||jsonb_build_object('id',leadership_id,'revision',3,'status','Submitted','ratings',full_ratings,'comments',repeat('C',20),'strengths',repeat('S',10),'improvements',repeat('I',10),'recommendation','Retain'));
 saved:=pg_temp.employee_evaluation_review_transition(leadership_id,'Reviewed','Reviewed',4);
 saved:=pg_temp.employee_evaluation_review_transition(leadership_id,'Finalized','Finalized',5);
 IF saved->>'status'<>'Finalized' OR (saved->>'overall_score')::numeric<>4 OR saved->'department_snapshot' IS DISTINCT FROM original->'department_snapshot' THEN RAISE EXCEPTION 'Separate finalization failed'; END IF;
 -- One legacy NULL row remains allowed per key, not unlimited NULL rows.
 SELECT id INTO legacy_id FROM pg_temp.ee04b_original WHERE employee_id=e2;
 BEGIN
  PERFORM pg_temp.employee_evaluation_save(jsonb_build_object('employeeId',e2,'evaluatorId',a,'period','FY2026-Q4','status','Draft','ratings','{}'::jsonb));
  RAISE EXCEPTION 'duplicate legacy accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 saved:=pg_temp.employee_evaluation_save_v3(input||jsonb_build_object('employeeId',e2,'frameworkKey','staff-v3'));
 staff_id:=(saved->>'id')::uuid;
 IF saved->>'framework_key'<>'staff-v3' OR staff_id=legacy_id THEN RAISE EXCEPTION 'Legacy coexistence failed'; END IF;
 IF EXISTS(SELECT * FROM pg_temp.ee04b_original EXCEPT SELECT * FROM pg_temp.employee_evaluation_evaluations)
 THEN RAISE EXCEPTION 'Lifecycle changed original history'; END IF;
 -- Attempting to restore old key while records coexist must fail atomically.
 BEGIN
  ALTER TABLE pg_temp.employee_evaluation_evaluations ADD CONSTRAINT ee04b_unsafe_rollback UNIQUE(workspace_id,employee_id,period);
  RAISE EXCEPTION 'Unsafe rollback accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 IF (SELECT count(*) FROM pg_temp.employee_evaluation_evaluations)<>4 THEN RAISE EXCEPTION 'Unexpected count'; END IF;
 -- Only the two synthetic rows added by this test are removed for the successful rollback rehearsal.
 DELETE FROM pg_temp.employee_evaluation_evaluations WHERE id IN (leadership_id,staff_id);
 DELETE FROM pg_temp.employee_evaluation_activity WHERE entity_id IN (leadership_id::text,staff_id::text);
 IF EXISTS(SELECT * FROM pg_temp.ee04b_original_activity EXCEPT SELECT * FROM pg_temp.employee_evaluation_activity)
 THEN RAISE EXCEPTION 'Original audit history changed'; END IF;
 RAISE NOTICE 'CP_EE_CRM_04B_FRAMEWORK_LIFECYCLE_PASS';
END;
$accept$;
