-- A committed test-only activation now supports all three independent frameworks.
UPDATE public.employee_evaluation_settings SET evaluation_window='Open';
SET ROLE authenticated;
DO $life$
DECLARE framework text; base jsonb; saved jsonb; original jsonb; ratings jsonb; row_id uuid; ctx jsonb;
BEGIN
 FOREACH framework IN ARRAY ARRAY['staff-v3','quick-v3','leadership-v3'] LOOP
  base:=jsonb_build_object('employeeId','33333333-3333-4333-8333-333333333333','evaluatorId','22222222-2222-4222-8222-222222222222','period','FIXTURE-2026','frameworkKey',framework,'criteriaVersion','v3-approved-catalog-3','status','Draft','ratings','{}'::jsonb);
  original:=public.employee_evaluation_save_v3(base);
  row_id:=(original->>'id')::uuid;
  IF jsonb_array_length(original->'criteria_snapshot')<>(CASE framework WHEN 'staff-v3' THEN 10 WHEN 'quick-v3' THEN 7 ELSE 15 END) THEN RAISE EXCEPTION 'Wrong catalog'; END IF;
  BEGIN PERFORM public.employee_evaluation_save_v3(base); RAISE EXCEPTION 'Duplicate accepted'; EXCEPTION WHEN unique_violation THEN NULL; END;
  SELECT jsonb_object_agg(item->>'id',4) INTO ratings FROM jsonb_array_elements(original->'criteria_snapshot') item;
  base:=base||jsonb_build_object('id',row_id,'status','Submitted','ratings',ratings,'comments',repeat('C',20),'strengths',repeat('S',10),'improvements',repeat('I',10),'recommendation','Retain');
  saved:=public.employee_evaluation_save_v3(base||jsonb_build_object('revision',1));
  saved:=public.employee_evaluation_review_transition(row_id,'Returned','Fixture return',2);
  saved:=public.employee_evaluation_save_v3(base||jsonb_build_object('revision',3));
  saved:=public.employee_evaluation_review_transition(row_id,'Reviewed','Fixture review',4);
  saved:=public.employee_evaluation_review_transition(row_id,'Finalized','Fixture finalize',5);
  IF saved->>'status' IS DISTINCT FROM 'Finalized' OR (saved->>'overall_score')::numeric<>4 OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot' OR saved->'employee_snapshot' IS DISTINCT FROM original->'employee_snapshot' THEN RAISE EXCEPTION 'Finalized snapshot changed'; END IF;
 END LOOP;
 ctx:=public.employee_evaluation_management_snapshot();
 IF jsonb_array_length(ctx->'evaluations')<>3 OR ctx#>>'{settings,assessment_catalog_version}' IS DISTINCT FROM 'v3-approved-catalog-3' THEN RAISE EXCEPTION 'Management readback failed'; END IF;
END;
$life$;
SET test.actor='11111111-1111-4111-8111-111111111112';
DO $personal$
BEGIN
 IF jsonb_array_length(public.employee_evaluation_my_snapshot()->'evaluations')<>3 THEN RAISE EXCEPTION 'Personal readback failed'; END IF;
END;
$personal$;
RESET ROLE;
SELECT 'CP_EE_CRM_04B3_INTEGRATED_LIFECYCLE_PASS';
