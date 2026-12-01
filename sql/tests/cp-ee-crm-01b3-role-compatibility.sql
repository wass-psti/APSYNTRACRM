-- Reproduction, not a production migration or an assertion of role parity.
-- Uses the existing scoped-six fixture and original Employee Evaluation contracts.
DO $$ BEGIN
 IF current_database()<>'employee_evaluation_role_disposable' THEN RAISE EXCEPTION 'Disposable database required'; END IF;
END $$;
BEGIN;
DO $reproduce$
DECLARE
 w constant uuid:='11111111-1111-4111-8111-111111111111';
 other_w constant uuid:='22222222-2222-4222-8222-222222222222';
 actor constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 target constant uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 reply jsonb; own jsonb; management jsonb; rev timestamptz;
BEGIN
 INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
 VALUES(w,target,'SYN-HOME','Synthetic Home','home@example.invalid','admin'),
 (other_w,target,'SYN-OTHER','Synthetic Other','other@example.invalid','admin');
 PERFORM set_config('test.workspace',w::text,true);
 PERFORM set_config('test.actor',actor::text,true);
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','admin',true,NULL);
 rev:=(reply->>'updatedAt')::timestamptz;
 PERFORM set_config('test.actor',target::text,true);
 IF public.module_role_for('employee-eval') IS DISTINCT FROM 'admin' OR
    public.employee_evaluation_my_snapshot()#>>'{employee,role}' IS DISTINCT FROM 'admin' OR
    public.employee_evaluation_management_snapshot()#>>'{actor,role}' IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Initial role agreement missing'; END IF;
 PERFORM set_config('test.actor',actor::text,true);
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',true,rev);
 rev:=(reply->>'updatedAt')::timestamptz;
 PERFORM set_config('test.actor',target::text,true);
 own:=public.employee_evaluation_my_snapshot();
 management:=public.employee_evaluation_management_snapshot();
 IF public.module_role_for('employee-eval') IS DISTINCT FROM 'employee' OR
    NOT public.has_module_access('employee-eval') OR
    own#>>'{employee,role}' IS DISTINCT FROM 'admin' OR
    management#>>'{actor,role}' IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Expected role mismatch not reproduced; reassess contract'; END IF;
 RAISE NOTICE 'REPRODUCED: scoped writer changes admin to employee, but both evaluation snapshots retain admin';
 PERFORM set_config('test.actor',actor::text,true);
 reply:=public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',false,rev);
 rev:=(reply->>'updatedAt')::timestamptz;
 PERFORM set_config('test.actor',target::text,true);
 BEGIN
  PERFORM public.employee_evaluation_my_snapshot();
  RAISE EXCEPTION 'Revoked access accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.employee_evaluation_management_snapshot();
  RAISE EXCEPTION 'Revoked management accepted' USING ERRCODE='P9999';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS: existing module revocation denies both snapshot RPCs';
 PERFORM set_config('test.actor',actor::text,true);
 PERFORM public.apsyntra_role_scoped_six_set(w,target,'employee-eval','employee',true,rev);
 PERFORM set_config('test.actor',target::text,true);
 IF public.employee_evaluation_management_snapshot()#>>'{actor,role}' IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Expected stale role after restore not reproduced'; END IF;
 PERFORM set_config('test.workspace',other_w::text,true);
 IF public.employee_evaluation_my_snapshot()#>>'{employee,role}' IS DISTINCT FROM 'admin'
 OR public.module_role_for('employee-eval') IS DISTINCT FROM 'admin'
 THEN RAISE EXCEPTION 'Foreign workspace baseline changed'; END IF;
 RAISE NOTICE 'REPRODUCED: restore retains stale employee-row role; foreign workspace remains unchanged';
END $reproduce$;
ROLLBACK;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees) OR EXISTS(SELECT 1 FROM public.apsyntra_workspace_module_roles)
 THEN RAISE EXCEPTION 'Disposable test cleanup failed'; END IF;
 RAISE NOTICE 'PASS: all synthetic role changes and employee rows rolled back';
END $$;
