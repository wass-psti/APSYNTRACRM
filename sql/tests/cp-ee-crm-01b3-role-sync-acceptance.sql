-- Synthetic disposable acceptance only. Run after reproduction and reviewed candidate.
DO $$ BEGIN
 IF current_database()<>'employee_evaluation_role_disposable' THEN RAISE EXCEPTION 'Disposable database required'; END IF;
END $$;
BEGIN;
DO $test$
DECLARE
 w constant uuid:='11111111-1111-4111-8111-111111111111';
 other_w constant uuid:='22222222-2222-4222-8222-222222222222';
 actor constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 target constant uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 unmapped constant uuid:='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
 platform_target constant uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 target_employee uuid; reply jsonb; rev timestamptz; previous_rev timestamptz; before_count bigint; before_audit bigint;
BEGIN
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(w,target,'SYN-HOME','Synthetic Home','home@example.invalid','admin'),
 (other_w,target,'SYN-OTHER','Synthetic Other','other@example.invalid','admin');
 SELECT id INTO STRICT target_employee FROM public.employee_evaluation_employees WHERE workspace_id=w AND auth_user_id=target;
 PERFORM set_config('test.workspace',w::text,true);
 PERFORM set_config('test.actor',actor::text,true);
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','admin',true,NULL);
 rev:=(reply->>'updatedAt')::timestamptz;
 IF (SELECT revision FROM public.employee_evaluation_employees WHERE id=target_employee)<>1
 THEN RAISE EXCEPTION 'Unchanged role advanced employee revision'; END IF;
 previous_rev:=rev;
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',true,rev);
 rev:=(reply->>'updatedAt')::timestamptz;
 IF reply->>'enabled'<>'true' OR (SELECT role FROM public.employee_evaluation_employees WHERE id=target_employee)<>'employee'
 THEN RAISE EXCEPTION 'Demotion failed'; END IF;
 PERFORM set_config('test.actor',target::text,true);
 IF public.module_role_for('employee-eval') IS DISTINCT FROM 'employee'
 OR public.employee_evaluation_my_snapshot()#>>'{employee,role}' IS DISTINCT FROM 'employee'
 THEN RAISE EXCEPTION 'Personal role mismatch'; END IF;
 BEGIN
  PERFORM public.employee_evaluation_management_snapshot();
  RAISE EXCEPTION 'Stale management access retained' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: explicit role change updates personal role and removes stale management scope';
 PERFORM set_config('test.actor',actor::text,true);
 BEGIN
  PERFORM public.apsyntra_role_scoped_six_set(w,target,'employee-eval','admin',true,previous_rev);
  RAISE EXCEPTION 'Stale scoped version accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',false,rev);
 rev:=(reply->>'updatedAt')::timestamptz;
 IF (SELECT role FROM public.employee_evaluation_employees WHERE id=target_employee)<>'employee'
 OR (SELECT revision FROM public.employee_evaluation_employees WHERE id=target_employee)<>2
 THEN RAISE EXCEPTION 'Revocation rewrote employee role'; END IF;
 PERFORM set_config('test.actor',target::text,true);
 BEGIN
  PERFORM public.employee_evaluation_my_snapshot();
  RAISE EXCEPTION 'Revoked snapshot accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.actor',actor::text,true);
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',true,rev);
 rev:=(reply->>'updatedAt')::timestamptz;
 IF (SELECT revision FROM public.employee_evaluation_employees WHERE id=target_employee)<>2 THEN RAISE EXCEPTION 'Restore modified unchanged role'; END IF;
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','supervisor',true,rev);
 rev:=(reply->>'updatedAt')::timestamptz;
 PERFORM set_config('test.actor',target::text,true);
 IF public.employee_evaluation_management_snapshot()#>>'{actor,role}' IS DISTINCT FROM 'supervisor'
 THEN RAISE EXCEPTION 'Supervisor role parity missing'; END IF;
 RAISE NOTICE 'PASS: stale CAS, revocation, restore, no-op and explicit supervisor assignment';
 PERFORM set_config('test.actor',actor::text,true);
 INSERT INTO public.employee_evaluation_employees(workspace_id,employee_code,name,email,role,supervisor_id)
 VALUES(w,'SYN-REPORT','Synthetic Report','report@example.invalid','employee',target_employee);
 SELECT count(*) INTO before_count FROM public.apsyntra_role_change_audit;
 SELECT count(*) INTO before_audit FROM public.employee_evaluation_activity;
 BEGIN
  PERFORM public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',true,rev);
  RAISE EXCEPTION 'Direct-report invariant lost' USING ERRCODE='P9999';
 EXCEPTION WHEN invalid_parameter_value THEN
  IF SQLERRM<>'EMPLOYEE_EVAL_DIRECT_REPORTS_PRESENT' THEN RAISE; END IF;
 END;
 IF (SELECT role FROM public.apsyntra_workspace_module_roles WHERE workspace_id=w AND user_id=target AND module_id='employee-eval')<>'supervisor'
 OR (SELECT role FROM public.employee_evaluation_employees WHERE id=target_employee)<>'supervisor'
 OR (SELECT count(*) FROM public.apsyntra_role_change_audit)<>before_count
 OR (SELECT count(*) FROM public.employee_evaluation_activity)<>before_audit
 THEN RAISE EXCEPTION 'Rejected change was not atomic'; END IF;
 RAISE NOTICE 'PASS: existing direct-report invariant preserves both roles and audits on failure';
 INSERT INTO auth.users VALUES(unmapped);
 INSERT INTO public.profiles(id,platform_role,status) VALUES(unmapped,'employee','active');
 INSERT INTO public.workspace_members VALUES(w,unmapped,true);
 PERFORM public.apsyntra_role_scoped_six_set(w,unmapped,'employee-eval','employee',true,NULL);
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees WHERE auth_user_id=unmapped) THEN RAISE EXCEPTION 'Unexpected identity provisioning'; END IF;
 -- A platform-admin override is already independent of the scoped assignment.
 INSERT INTO auth.users VALUES(platform_target);
 INSERT INTO public.profiles(id,platform_role,status) VALUES(platform_target,'admin_general_manager','active');
 INSERT INTO public.workspace_members VALUES(w,platform_target,true);
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(w,platform_target,'SYN-PLATFORM','Synthetic Platform Admin','platform@example.invalid','admin');
 PERFORM public.apsyntra_role_scoped_six_set(w,platform_target,'employee-eval','employee',true,NULL);
 IF (SELECT role FROM public.employee_evaluation_employees WHERE workspace_id=w AND auth_user_id=platform_target)<>'admin'
 OR (SELECT revision FROM public.employee_evaluation_employees WHERE workspace_id=w AND auth_user_id=platform_target)<>1
 THEN RAISE EXCEPTION 'Platform admin override altered'; END IF;
 PERFORM set_config('test.actor',platform_target::text,true);
 IF lower(public.module_role_for('employee-eval')) IS DISTINCT FROM 'admin'
 OR public.employee_evaluation_my_snapshot()#>>'{employee,role}' IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Platform admin effective role parity lost'; END IF;
 RAISE NOTICE 'PASS: independent platform-admin role override preserved';
 PERFORM set_config('test.actor',target::text,true);
 PERFORM set_config('test.workspace',other_w::text,true);
 IF public.employee_evaluation_my_snapshot()#>>'{employee,role}' IS DISTINCT FROM 'admin'
 OR public.module_role_for('employee-eval') IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Foreign role changed'; END IF;
 IF (SELECT count(*) FROM public.employee_evaluation_activity WHERE workspace_id=w AND actor_user_id=actor AND metadata->>'source'='workspace_module_roles')<>2
 THEN RAISE EXCEPTION 'Expected exactly two domain role audits'; END IF;
 RAISE NOTICE 'PASS: foreign workspace preserved, no automatic mapping, exact role audit count';
END $test$;
ROLLBACK;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees) OR EXISTS(SELECT 1 FROM public.apsyntra_workspace_module_roles)
 THEN RAISE EXCEPTION 'Disposable cleanup failed'; END IF;
 RAISE NOTICE 'PASS: corrected role fixture cleanup';
END $$;
