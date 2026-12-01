-- Synthetic transaction failure acceptance only; never execute against production.
DO $$ BEGIN
 IF current_database() <> 'employee_evaluation_disposable' THEN RAISE EXCEPTION 'Disposable database required'; END IF;
END $$;
BEGIN;
INSERT INTO public.workspaces VALUES ('00000000-0000-4000-8000-000000000001');
INSERT INTO auth.users SELECT ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid FROM generate_series(10,13) i;
INSERT INTO public.workspace_members SELECT '00000000-0000-4000-8000-000000000001',id,true FROM auth.users WHERE id <> '00000000-0000-4000-8000-000000000013';
INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role,department)
VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','QA-FIXTURE','QA fixture','qa@example.invalid','admin','QA ONLY');
DO $test$
DECLARE w constant uuid := '00000000-0000-4000-8000-000000000001'; uid uuid; eid uuid; i int; failure_seen boolean; baseline jsonb;
BEGIN
 SELECT to_jsonb(e) INTO baseline FROM public.employee_evaluation_employees e;
 -- Equivalent insert/audit sequence from the authorized one-time operation.
 -- Third insert fails the actual membership trigger, after two successful inserts.
 failure_seen:=false;
 BEGIN
  FOR i IN 11..13 LOOP
   uid:=('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid;
   INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
   VALUES(w,uid,uid::text,'Fixture '||i,i||'@example.invalid','employee') RETURNING id INTO eid;
   INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary,metadata)
   VALUES(w,'CREATE','employee',eid::text,'Synthetic provisioning',jsonb_build_object('identifierKind','crm_personnel_uuid'));
  END LOOP;
 EXCEPTION WHEN insufficient_privilege THEN failure_seen:=true;
 END;
 IF NOT failure_seen OR (SELECT count(*) FROM public.employee_evaluation_employees)<>1 OR
 (SELECT count(*) FROM public.employee_evaluation_activity)<>0 OR
 (SELECT to_jsonb(e) FROM public.employee_evaluation_employees e) IS DISTINCT FROM baseline
 THEN RAISE EXCEPTION 'Membership failure did not roll back entire provisioning sequence'; END IF;
 RAISE NOTICE 'PASS: third-row membership rejection rolled back two employee rows and two audit rows; QA unchanged';
 -- Enable the synthetic third membership, then force a duplicate code on third row.
 INSERT INTO public.workspace_members VALUES(w,'00000000-0000-4000-8000-000000000013',true);
 failure_seen:=false;
 BEGIN
  FOR i IN 11..13 LOOP
   uid:=('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid;
   INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
   VALUES(w,uid,CASE WHEN i=13 THEN 'QA-FIXTURE' ELSE uid::text END,'Fixture '||i,i||'@example.invalid','employee') RETURNING id INTO eid;
   INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary)
   VALUES(w,'CREATE','employee',eid::text,'Synthetic provisioning');
  END LOOP;
 EXCEPTION WHEN unique_violation THEN failure_seen:=true;
 END;
 IF NOT failure_seen OR (SELECT count(*) FROM public.employee_evaluation_employees)<>1 OR
 (SELECT count(*) FROM public.employee_evaluation_activity)<>0 OR
 (SELECT to_jsonb(e) FROM public.employee_evaluation_employees e) IS DISTINCT FROM baseline
 THEN RAISE EXCEPTION 'Duplicate failure did not roll back entire provisioning sequence'; END IF;
 RAISE NOTICE 'PASS: third-row uniqueness rejection rolled back entire batch and audit; QA unchanged';
 FOR i IN 11..13 LOOP
  uid:=('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid;
  INSERT INTO public.employee_evaluation_employees(workspace_id,auth_user_id,employee_code,name,email,role)
  VALUES(w,uid,uid::text,'Fixture '||i,i||'@example.invalid',CASE WHEN i=12 THEN 'employee' ELSE 'admin' END) RETURNING id INTO eid;
  INSERT INTO public.employee_evaluation_activity(workspace_id,action,entity_type,entity_id,summary)
  VALUES(w,'CREATE','employee',eid::text,'Synthetic provisioning');
 END LOOP;
 IF (SELECT count(*) FROM public.employee_evaluation_employees)<>4 OR (SELECT count(*) FROM public.employee_evaluation_activity)<>3
 OR (SELECT count(*) FROM public.employee_evaluation_employees WHERE employee_code=auth_user_id::text)<>3
 OR (SELECT to_jsonb(e) FROM public.employee_evaluation_employees e WHERE employee_code='QA-FIXTURE') IS DISTINCT FROM baseline
 THEN RAISE EXCEPTION 'Success control failed'; END IF;
 RAISE NOTICE 'PASS: valid batch creates exactly three linked employees and audit records; QA unchanged';
END $test$;
ROLLBACK;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.employee_evaluation_employees) OR EXISTS(SELECT 1 FROM public.employee_evaluation_activity) THEN RAISE EXCEPTION 'Fixture cleanup failed'; END IF;
 RAISE NOTICE 'PASS: disposable acceptance transaction cleanup';
END $$;
