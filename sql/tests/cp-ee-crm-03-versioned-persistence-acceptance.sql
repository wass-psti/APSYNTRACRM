-- CP-EE-CRM-03 nonproduction acceptance. Requires the SQL test's
-- transactional pg_temp fixture and pg_temp rewriting of staged candidates.
-- No production identities or data. Entire harness runs inside BEGIN/ROLLBACK.
DO $accept$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 u uuid:='11111111-1111-4111-8111-111111111111';
 a uuid:='22222222-2222-4222-8222-222222222222';
 e uuid:='33333333-3333-4333-8333-333333333333';
 e2 uuid:='44444444-4444-4444-8444-444444444444';
 base jsonb; saved jsonb; original jsonb; full_ratings jsonb;
 v_id uuid; v_revision bigint; v_count bigint;
BEGIN
 PERFORM set_config('ee.test_user',u::text,true);
 PERFORM set_config('ee.workspace',w::text,true);
 INSERT INTO pg_temp.workspace_members VALUES(w,u,true);
 INSERT INTO pg_temp.employee_evaluation_employees
 (id,workspace_id,auth_user_id,employee_code,name,department,dda_department_id,role,active)
 VALUES(a,w,u,'ADMIN-1','Supervisor','Engineering','ENG','supervisor',true);
 INSERT INTO pg_temp.employee_evaluation_employees
 (id,workspace_id,employee_code,name,department,dda_department_id,supervisor_id,role,active)
 VALUES (e,w,'EMP-1','Original employee','Engineering','ENG',a,'employee',true),
        (e2,w,'EMP-2','Other employee','Engineering','ENG',a,'employee',true);
 INSERT INTO pg_temp.employee_evaluation_settings VALUES(w,'FY2026-Q4','Open',1);
 base:=jsonb_build_object('employeeId',e,'evaluatorId',a,'period','FY2026-Q4',
  'frameworkKey','staff-v3','criteriaVersion','v3-source-catalog-2',
  'status','Draft','ratings','{}'::jsonb);
 -- 1: first V3 draft is versioned and scored by the server.
 saved:=pg_temp.employee_evaluation_save_v3(base);
 v_id:=(saved->>'id')::uuid;
 IF saved->>'framework_key'<>'staff-v3' OR saved->>'criteria_version'<>'v3-source-catalog-2'
 OR saved->>'scoring_model'<>'unweighted-v3' OR (saved->>'overall_score')::numeric<>0
 OR (saved->>'revision')::bigint<>1 THEN
  RAISE EXCEPTION 'draft versioned save invalid';
 END IF;
 original:=saved;
 -- 2: original criterion descriptions and actor/department identity are snapshotted.
 IF jsonb_array_length(saved->'criteria_snapshot')<>10
 OR saved->'department_snapshot'->>'id'<>'ENG'
 OR saved->'employee_snapshot'->>'name'<>'Original employee'
 OR saved->'evaluator_snapshot'->>'name'<>'Supervisor'
 OR saved->'supervisor_snapshot'->>'id'<>a::text THEN
  RAISE EXCEPTION 'original snapshots missing';
 END IF;
 -- 3: source department changes must not rewrite already captured context.
 UPDATE pg_temp.employee_evaluation_employees SET name='Changed employee',
 department='Finance',dda_department_id='FIN' WHERE id=e;
 SELECT jsonb_object_agg(item->>'id',4) INTO full_ratings
 FROM jsonb_array_elements(pg_temp.employee_evaluation_catalog_v3('staff-v3','ENG')) item;
 full_ratings:=full_ratings||'{"attendance":5}'::jsonb;
 saved:=pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
 'id',v_id,'revision',1,'status','Submitted','ratings',full_ratings,
 'comments',repeat('C',20),'strengths',repeat('S',10),
 'improvements',repeat('I',10),'recommendation','Retain'));
 IF (saved->>'overall_score')::numeric<>4.10 OR (saved->>'revision')::bigint<>2
 OR saved->>'status'<>'Submitted' OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot'
 OR saved->'employee_snapshot' IS DISTINCT FROM original->'employee_snapshot'
 OR saved->'department_snapshot' IS DISTINCT FROM original->'department_snapshot'
 OR saved->'supervisor_snapshot' IS DISTINCT FROM original->'supervisor_snapshot'
 THEN RAISE EXCEPTION 'submit or snapshot preservation failed'; END IF;
 -- 4: stale revision must fail, leaving score unchanged.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('id',v_id,'revision',1));
  RAISE EXCEPTION 'expected stale revision failure';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL;
 END;
 -- 5: duplicate employee-period record fails by existing unique constraint.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base);
  RAISE EXCEPTION 'expected duplicate failure';
 EXCEPTION WHEN unique_violation THEN NULL;
 END;
 -- 6: V3 RPC cannot reclassify an existing record as leadership.
 UPDATE pg_temp.employee_evaluation_evaluations SET status='Returned',revision=3 WHERE id=v_id;
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
   'id',v_id,'revision',3,'frameworkKey','leadership-v3'));
  RAISE EXCEPTION 'expected cross-framework rejection';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 -- 7: the legacy write path cannot rewrite an expressly V3 record.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save(jsonb_build_object(
   'employeeId',e,'evaluatorId',a,'period','FY2026-Q4','id',v_id,
   'revision',3,'status','Draft','ratings',jsonb_build_object('c1',3)));
  RAISE EXCEPTION 'expected legacy to V3 rejection';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 -- 8: invalid new rating must fail atomically.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
   'id',v_id,'revision',3,'ratings',jsonb_build_object('attendance',6)));
  RAISE EXCEPTION 'expected invalid rating rejection';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 -- 9: a bad incoming criteria version cannot silently convert the record.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
   'id',v_id,'revision',3,'criteriaVersion','unknown-v3'));
  RAISE EXCEPTION 'expected unknown version rejection';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 -- 10: a closed period rejects new evaluations.
 UPDATE pg_temp.employee_evaluation_settings SET evaluation_window='Closed' WHERE workspace_id=w;
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object('employeeId',e2));
  RAISE EXCEPTION 'expected closed window rejection';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 -- 11: invalid requests made no extra evaluation or audit rows.
 SELECT count(*) INTO v_count FROM pg_temp.employee_evaluation_evaluations;
 IF v_count<>1 THEN RAISE EXCEPTION 'failed attempts changed evaluation count'; END IF;
 SELECT count(*) INTO v_count FROM pg_temp.employee_evaluation_activity;
 IF v_count<>2 THEN RAISE EXCEPTION 'failed attempts changed activity count'; END IF;
 -- 12: post-submission score and context are stable.
 SELECT to_jsonb(ev) INTO saved FROM pg_temp.employee_evaluation_evaluations ev WHERE ev.id=v_id;
 IF (saved->>'overall_score')::numeric<>4.10
 OR (saved->>'revision')::bigint<>3
 OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot'
 THEN RAISE EXCEPTION 'write integrity failed'; END IF;
 -- 13: an existing untagged weighted record must remain editable through the legacy RPC.
 UPDATE pg_temp.employee_evaluation_settings SET evaluation_window='Open' WHERE workspace_id=w;
 INSERT INTO pg_temp.employee_evaluation_evaluations
 (workspace_id,employee_id,evaluator_id,period,status,ratings,revision,overall_score)
 VALUES (w,e2,a,'FY2026-Q4','Draft','{}'::jsonb,1,0);
 saved:=pg_temp.employee_evaluation_save(jsonb_build_object(
  'employeeId',e2,'evaluatorId',a,'period','FY2026-Q4','id',
  (SELECT ev.id FROM pg_temp.employee_evaluation_evaluations ev WHERE ev.employee_id=e2),
  'revision',1,'status','Draft','ratings','{"c1":4,"c2":5}'::jsonb));
 IF saved->>'framework_key' IS NOT NULL OR (saved->>'overall_score')::numeric<>4.50
 OR (saved->>'revision')::bigint<>2 THEN
  RAISE EXCEPTION 'legacy weighted save regression';
 END IF;
 -- 14: the V3 RPC must not overwrite a legacy record.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
   'employeeId',e2,'id',(saved->>'id')::uuid,'revision',2));
  RAISE EXCEPTION 'expected V3 to legacy rejection';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
 END;
 -- 15: re-submitting a returned V3 evaluation preserves all initial snapshots.
 saved:=pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
  'id',v_id,'revision',3,'status','Submitted','ratings',full_ratings,
  'comments',repeat('C',20),'strengths',repeat('S',10),
  'improvements',repeat('I',10),'recommendation','Retain'));
 IF saved->>'status'<>'Submitted' OR (saved->>'revision')::bigint<>4
 OR saved->'employee_snapshot' IS DISTINCT FROM original->'employee_snapshot'
 OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot'
 THEN RAISE EXCEPTION 'returned resubmission changed historical context'; END IF;
 -- 16: existing reviewer contract can review a V3 result without recalculating it.
 UPDATE pg_temp.employee_evaluation_employees SET role='admin' WHERE id=a;
 saved:=pg_temp.employee_evaluation_review_transition(v_id,'Reviewed','Reviewed as submitted',4);
 IF saved->>'status'<>'Reviewed' OR (saved->>'revision')::bigint<>5
 OR (saved->>'overall_score')::numeric<>4.10
 OR saved->>'framework_key'<>'staff-v3'
 OR saved->'department_snapshot' IS DISTINCT FROM original->'department_snapshot'
 THEN RAISE EXCEPTION 'V3 review transition failed'; END IF;
 -- 17: finalization preserves the score and original criteria generation.
 saved:=pg_temp.employee_evaluation_review_transition(v_id,'Finalized','Final review complete',5);
 IF saved->>'status'<>'Finalized' OR (saved->>'revision')::bigint<>6
 OR saved->'criteria_snapshot' IS DISTINCT FROM original->'criteria_snapshot'
 OR saved->>'criteria_version'<>'v3-source-catalog-2'
 THEN RAISE EXCEPTION 'V3 finalization changed historical context'; END IF;
 -- 18: finalized scores cannot be edited via V3 write contract.
 BEGIN
  PERFORM pg_temp.employee_evaluation_save_v3(base||jsonb_build_object(
   'id',v_id,'revision',6,'status','Draft'));
  RAISE EXCEPTION 'expected finalized edit rejection';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
 END;
 RAISE NOTICE '18 V3/legacy persistence and review acceptance checks passed';
END;
$accept$;
