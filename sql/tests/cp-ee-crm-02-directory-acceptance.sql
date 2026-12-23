-- Synthetic directory acceptance, never execute against production.
DO $$ BEGIN
 IF current_database()<>'employee_evaluation_directory_disposable' THEN RAISE EXCEPTION 'Disposable database required'; END IF;
END $$;
BEGIN;
-- Existing production execute grants, mirrored only in this disposable fixture.
GRANT EXECUTE ON FUNCTION public.employee_evaluation_create_employee(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.employee_evaluation_update_employee(uuid,jsonb) TO authenticated;
DO $test$
DECLARE
 w constant uuid:='11111111-1111-4111-8111-111111111111';
 foreign_w constant uuid:='22222222-2222-4222-8222-222222222222';
 actor constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 target constant uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 actor_id uuid; target_id uuid; created_id uuid; foreign_id uuid; row jsonb; payload jsonb;
BEGIN
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(w,actor,'SYN-ADMIN','Synthetic Admin','admin@example.invalid','admin') RETURNING id INTO actor_id;
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(w,target,'SYN-LINKED','Synthetic Linked','linked@example.invalid','employee') RETURNING id INTO target_id;
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(foreign_w,target,'SYN-FOREIGN','Synthetic Foreign','foreign@example.invalid','admin') RETURNING id INTO foreign_id;
 PERFORM set_config('test.workspace',w::text,true);
 PERFORM set_config('test.actor',actor::text,true);
 payload:=jsonb_build_object('employeeCode','SYN-NEW','name','Synthetic New','email','new@example.invalid',
 'role','employee','active',true,'jobTitle','Technician','department','Engineering','supervisorId',actor_id);
 row:=public.employee_evaluation_create_employee(payload);
 created_id:=(row->>'id')::uuid;
 IF row->>'revision'<>'1' OR row ? 'auth_user_id' OR (row->>'supervisor_id')::uuid<>actor_id
 OR (SELECT auth_user_id FROM public.employee_evaluation_employees WHERE id=created_id) IS NOT NULL
 THEN RAISE EXCEPTION 'Create did not preserve unlinked identity or supervisor'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_create_employee(payload);
  RAISE EXCEPTION 'Duplicate accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 row:=public.employee_evaluation_update_employee(created_id,'{"revision":1,"name":"Synthetic Edited","department":"Operations","active":false}'::jsonb);
 IF row->>'revision'<>'2' OR row->>'name'<>'Synthetic Edited' OR row->>'department'<>'Operations' OR row->>'active'<>'false'
 THEN RAISE EXCEPTION 'Update/deactivation failed'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_update_employee(created_id,'{"revision":1,"active":true}'::jsonb);
  RAISE EXCEPTION 'Stale revision accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 row:=public.employee_evaluation_update_employee(created_id,'{"revision":2,"active":true}'::jsonb);
 IF row->>'revision'<>'3' OR row->>'active'<>'true' THEN RAISE EXCEPTION 'Reactivation failed'; END IF;
 row:=public.employee_evaluation_update_employee(target_id,jsonb_build_object('revision',1,'name','Linked Edited','department','Operations','supervisorId',actor_id));
 IF row->>'revision'<>'2' OR row->>'name'<>'Linked Edited' THEN RAISE EXCEPTION 'Linked profile update failed'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_update_employee(target_id,'{"revision":2,"active":false}'::jsonb);
  RAISE EXCEPTION 'Linked lifecycle changed' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN
  IF SQLERRM<>'EMPLOYEE_EVAL_LINKED_IDENTITY_PROTECTED' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.employee_evaluation_update_employee(created_id,jsonb_build_object('revision',3,'supervisorId',foreign_id));
  RAISE EXCEPTION 'Foreign supervisor accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_update_employee(foreign_id,'{"revision":1,"name":"Illegal"}'::jsonb);
  RAISE EXCEPTION 'Foreign edit accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 PERFORM set_config('test.actor',target::text,true);
 BEGIN
  PERFORM public.employee_evaluation_create_employee(payload||'{"employeeCode":"DENIED","email":"denied@example.invalid"}');
  RAISE EXCEPTION 'Employee create accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM public.employee_evaluation_activity)<>4
 OR (SELECT count(*) FROM public.employee_evaluation_employees)<>4
 OR (SELECT auth_user_id FROM public.employee_evaluation_employees WHERE id=target_id)<>target
 OR (SELECT role FROM public.employee_evaluation_employees WHERE id=target_id)<>'employee'
 OR (SELECT name FROM public.employee_evaluation_employees WHERE id=foreign_id)<>'Synthetic Foreign'
 THEN RAISE EXCEPTION 'Record preservation or audit failure'; END IF;
 RAISE NOTICE 'PASS: create, duplicate rejection, edit, inactive/active, CAS, linked protection, supervisor and workspace isolation, employee denial, audit';
END $test$;
ROLLBACK;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees) OR EXISTS(SELECT 1 FROM public.employee_evaluation_activity)
 THEN RAISE EXCEPTION 'Fixture cleanup failed'; END IF;
 RAISE NOTICE 'PASS: synthetic directory fixture cleanup';
END $$;
