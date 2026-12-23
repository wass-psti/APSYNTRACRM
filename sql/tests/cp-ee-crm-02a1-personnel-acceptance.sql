-- Run only in the dedicated disposable PostgreSQL database, never production.
DO $$ BEGIN
 IF current_database()<>'employee_evaluation_personnel_disposable' THEN
  RAISE EXCEPTION 'Disposable database required';
 END IF;
END $$;
BEGIN;
-- Test-only profile data and canonical DDA records.
UPDATE public.profiles SET email=CASE id
 WHEN 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' THEN 'admin@example.invalid'
 WHEN 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' THEN 'linked@example.invalid'
 ELSE 'new@example.invalid' END;
INSERT INTO dda.department(workspace_id,id,name) VALUES
 ('11111111-1111-4111-8111-111111111111','ENG','Engineering'),
 ('11111111-1111-4111-8111-111111111111','OPS','Operations'),
 ('22222222-2222-4222-8222-222222222222','ENG','Foreign Engineering'),
 ('22222222-2222-4222-8222-222222222222','FOREIGN','Foreign only department');
INSERT INTO dda.person(workspace_id,id,name,department_id,position) VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Existing administrator','ENG','Administrator'),
 ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Existing personnel','ENG','Technician'),
 ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-cccccccccccc','New personnel','OPS','Engineer'),
 ('11111111-1111-4111-8111-111111111111','dddddddd-dddd-4ddd-8ddd-dddddddddddd','No matching account','ENG',''),
 ('22222222-2222-4222-8222-222222222222','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Foreign personnel','ENG','');
-- Existing authoritative assignment, deliberately not changed by the candidate.
INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled)
 VALUES('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','employee-eval','supervisor',true);
DO $test$
DECLARE
 w constant uuid:='11111111-1111-4111-8111-111111111111';
 other_w constant uuid:='22222222-2222-4222-8222-222222222222';
 actor constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 target constant uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 newcomer constant uuid:='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 missing constant uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 foreign_person constant uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 admin_id uuid; existing_id uuid; foreign_id uuid; saved_id uuid;
 result jsonb; snapshot jsonb; admin_before jsonb; role_before jsonb; legacy_before jsonb; dda_before jsonb;
BEGIN
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(w,actor,'EXISTING-ADMIN','Existing administrator','admin@example.invalid','admin') RETURNING id INTO admin_id;
 INSERT INTO public.employee_evaluation_employees(workspace_id,employee_code,name,email,role,department,supervisor_id)
 VALUES(w,'KEEP-CODE','Keep this name','linked@example.invalid','supervisor','Legacy department',admin_id) RETURNING id INTO existing_id;
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(other_w,target,'FOREIGN','Foreign employee','foreign@example.invalid','employee') RETURNING id INTO foreign_id;
 SELECT to_jsonb(e) INTO admin_before FROM public.employee_evaluation_employees e WHERE e.id=admin_id;
 SELECT jsonb_agg(to_jsonb(r) ORDER BY workspace_id,user_id,module_id) INTO role_before FROM public.apsyntra_workspace_module_roles r;
 SELECT jsonb_agg(to_jsonb(r) ORDER BY user_id,module_id) INTO legacy_before FROM public.module_role_assignments r;
 SELECT jsonb_agg(to_jsonb(d) ORDER BY workspace_id,id) INTO dda_before FROM dda.department d;
 PERFORM set_config('test.workspace',w::text,true);
 PERFORM set_config('test.actor',actor::text,true);
 BEGIN
  PERFORM public.employee_evaluation_personnel_snapshot_v1(other_w);
  RAISE EXCEPTION 'Wrong workspace snapshot accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(other_w,target,existing_id,1);
  RAISE EXCEPTION 'Wrong workspace link accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 snapshot:=public.employee_evaluation_personnel_snapshot_v1(w);
 IF snapshot->>'workspaceId'<>w::text OR jsonb_array_length(snapshot->'personnel')<>3
 OR jsonb_array_length(snapshot->'departments')<>2 OR jsonb_array_length(snapshot->'employees')<>2
 THEN RAISE EXCEPTION 'Snapshot scope or identity filtering failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'personnel') p
 WHERE p->>'personId'=target::text AND p->>'matchingUnlinkedEmployeeId'=existing_id::text
 AND p->>'departmentId'='ENG') THEN RAISE EXCEPTION 'Existing employee match not returned'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(w,target,existing_id,2);
  RAISE EXCEPTION 'Stale revision accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(w,target,foreign_id,1);
  RAISE EXCEPTION 'Foreign employee accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(w,missing);
  RAISE EXCEPTION 'Non-account identity accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(w,foreign_person);
  RAISE EXCEPTION 'Foreign DDA identity accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 result:=public.employee_evaluation_link_personnel_v1(w,target,existing_id,1);
 IF result->>'id'<>existing_id::text OR result->>'revision'<>'2' OR result->>'linked'<>'true'
 OR result->>'employee_code'<>'KEEP-CODE' OR result->>'name'<>'Keep this name'
 OR result->>'department'<>'Legacy department' OR result->>'supervisor_id'<>admin_id::text
 OR result->>'dda_department_id' IS NOT NULL OR result ? 'auth_user_id' THEN RAISE EXCEPTION 'Existing link did not preserve employee history'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(w,target);
  RAISE EXCEPTION 'Duplicate link accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 result:=public.employee_evaluation_link_personnel_v1(w,newcomer);
 saved_id:=(result->>'id')::uuid;
 IF result->>'linked'<>'true' OR result->>'revision'<>'2' OR result->>'role'<>'employee'
 OR result->>'employee_code'<>newcomer::text OR result->>'department'<>'Operations' OR result->>'dda_department_id'<>'OPS'
 OR (SELECT auth_user_id FROM public.employee_evaluation_employees WHERE id=saved_id)<>newcomer
 THEN RAISE EXCEPTION 'New linked employee invalid'; END IF;
 IF public.has_module_access('employee-eval',newcomer) THEN RAISE EXCEPTION 'Enrollment granted access'; END IF;
 snapshot:=public.employee_evaluation_personnel_snapshot_v1(w);
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'personnel') p
 WHERE p->>'personId'=newcomer::text AND p->>'linkedEmployeeId'=saved_id::text)
 THEN RAISE EXCEPTION 'Fresh snapshot missing linked employee'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_assign_department_v1(w,existing_id,1,'ENG');
  RAISE EXCEPTION 'Stale department assignment accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_assign_department_v1(w,existing_id,2,'FOREIGN');
  RAISE EXCEPTION 'Foreign department accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 result:=public.employee_evaluation_assign_department_v1(w,existing_id,2,'ENG');
 IF result->>'dda_department_id'<>'ENG' OR result->>'department'<>'Engineering'
 OR result->>'revision'<>'3' OR result->>'supervisor_id'<>admin_id::text THEN RAISE EXCEPTION 'Canonical assignment failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.employee_evaluation_activity a WHERE a.entity_id=existing_id::text
 AND a.metadata->>'previousDepartment'='Legacy department' AND a.metadata->>'departmentId'='ENG')
 THEN RAISE EXCEPTION 'Historical department audit missing'; END IF;
 result:=public.employee_evaluation_assign_department_v1(w,existing_id,3,'ENG');
 IF result->>'revision'<>'3' THEN RAISE EXCEPTION 'No-op assignment changed revision'; END IF;
 -- A shared registry rename preserves the point-in-time label and stable ID.
 UPDATE dda.department SET name='Engineering renamed' WHERE workspace_id=w AND id='ENG';
 IF (SELECT department FROM public.employee_evaluation_employees WHERE id=existing_id)<>'Engineering'
 OR (SELECT dda_department_id FROM public.employee_evaluation_employees WHERE id=existing_id)<>'ENG'
 THEN RAISE EXCEPTION 'DDA rename rewrote historical assignment'; END IF;
 UPDATE dda.department SET name='Engineering' WHERE workspace_id=w AND id='ENG';
 -- Existing free-text profile edit must clear a stale canonical reference.
 result:=public.employee_evaluation_update_employee(existing_id,jsonb_build_object('revision',3,'department','Manual department'));
 IF result->>'dda_department_id' IS NOT NULL OR result->>'department'<>'Manual department'
 OR result->>'supervisor_id'<>admin_id::text OR result->>'revision'<>'4'
 THEN RAISE EXCEPTION 'Legacy department compatibility failed'; END IF;
 -- Linked participation preserves account identity and existing grants.
 BEGIN
  PERFORM public.employee_evaluation_linked_lifecycle_v1(w,admin_id,1,false);
  RAISE EXCEPTION 'Self deactivation accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_linked_lifecycle_v1(w,existing_id,3,false);
  RAISE EXCEPTION 'Stale lifecycle accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 result:=public.employee_evaluation_linked_lifecycle_v1(w,existing_id,4,false);
 IF result->>'active'<>'false' OR result->>'revision'<>'5' OR result->>'role'<>'supervisor'
 OR result->>'supervisor_id'<>admin_id::text THEN RAISE EXCEPTION 'Linked deactivation failed'; END IF;
 result:=public.employee_evaluation_linked_lifecycle_v1(w,existing_id,5,true);
 IF result->>'active'<>'true' OR result->>'revision'<>'6' OR result->>'role'<>'supervisor'
 OR (SELECT auth_user_id FROM public.employee_evaluation_employees WHERE id=existing_id)<>target
 THEN RAISE EXCEPTION 'Linked reactivation failed'; END IF;
 result:=public.employee_evaluation_linked_lifecycle_v1(w,existing_id,6,true);
 IF result->>'revision'<>'6' THEN RAISE EXCEPTION 'No-op lifecycle changed revision'; END IF;
 PERFORM set_config('test.actor',target::text,true);
 BEGIN
  PERFORM public.employee_evaluation_personnel_snapshot_v1(w);
  RAISE EXCEPTION 'Supervisor personnel snapshot accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_link_personnel_v1(w,missing);
  RAISE EXCEPTION 'Supervisor link accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT to_jsonb(e) FROM public.employee_evaluation_employees e WHERE id=admin_id) IS DISTINCT FROM admin_before
 OR (SELECT jsonb_agg(to_jsonb(r) ORDER BY workspace_id,user_id,module_id) FROM public.apsyntra_workspace_module_roles r) IS DISTINCT FROM role_before
 OR (SELECT jsonb_agg(to_jsonb(r) ORDER BY user_id,module_id) FROM public.module_role_assignments r) IS DISTINCT FROM legacy_before
 OR (SELECT jsonb_agg(to_jsonb(d) ORDER BY workspace_id,id) FROM dda.department d) IS DISTINCT FROM dda_before
 OR (SELECT count(*) FROM public.employee_evaluation_employees)<>4
 OR (SELECT count(*) FROM public.employee_evaluation_activity)<>7
 THEN RAISE EXCEPTION 'Existing identities, grants, catalog or audit changed unexpectedly'; END IF;
 IF has_function_privilege('anon','public.employee_evaluation_personnel_snapshot_v1(uuid)','EXECUTE')
 OR has_function_privilege('anon','public.employee_evaluation_link_personnel_v1(uuid,uuid,uuid,bigint)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.employee_evaluation_personnel_snapshot_v1(uuid)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.employee_evaluation_link_personnel_v1(uuid,uuid,uuid,bigint)','EXECUTE')
 THEN RAISE EXCEPTION 'Candidate RPC grants invalid'; END IF;
 RAISE NOTICE 'PASS: UUID selection, explicit workspace binding, DDA canonical assignment, historical label, legacy edits, linked lifecycle, explicit existing/new links, CAS, duplicate, denial, unchanged grants and audit';
END $test$;
ROLLBACK;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees)
 OR EXISTS(SELECT 1 FROM public.employee_evaluation_activity)
 OR EXISTS(SELECT 1 FROM dda.person)
 THEN RAISE EXCEPTION 'Fixture cleanup failed'; END IF;
 RAISE NOTICE 'PASS: disposable fixture cleanup';
END $$;
