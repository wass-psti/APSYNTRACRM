-- Load the pilot candidate before running these assertions. No board table exists.
DO $test$
DECLARE
 v_actor uuid := '11111111-1111-4111-8111-111111111111';
 v_workspace uuid := '00000000-0000-4000-8000-000000000001';
 v_payload jsonb;
BEGIN
 IF to_regclass('public.work_boards') IS NOT NULL THEN
  RAISE EXCEPTION 'Expected an isolated fixture without boards';
 END IF;
 IF has_function_privilege('anon','public.native_fund_tracker_context()','EXECUTE')
 OR has_function_privilege('anon','private.native_fund_tracker_context()','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.native_fund_tracker_context()','EXECUTE') THEN
  RAISE EXCEPTION 'Application context grants differ from signed-only contract';
 END IF;
 PERFORM set_config('test.actor',v_actor::text,true);
 PERFORM set_config('test.workspace',v_workspace::text,true);
 PERFORM set_config('test.module_access','true',true);
 PERFORM set_config('test.module_role','FINANCE_APPROVER',true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 v_payload := public.native_fund_tracker_context();
 EXECUTE 'RESET ROLE';
 IF v_payload IS DISTINCT FROM jsonb_build_object(
  'contract','native-app-context-v1','moduleId','fund-released-tracker',
  'userId',v_actor,'workspaceId',v_workspace,'role','FINANCE_APPROVER'
 ) THEN RAISE EXCEPTION 'Native context mismatch: %',v_payload; END IF;

 PERFORM set_config('test.module_role','REQUESTOR',true);
 IF public.native_fund_tracker_context()->>'role' IS DISTINCT FROM 'REQUESTOR'
 THEN RAISE EXCEPTION 'Native context must preserve the existing module role'; END IF;
 PERFORM set_config('test.workspace','99999999-9999-4999-8999-999999999999',true);
 BEGIN PERFORM public.native_fund_tracker_context(); RAISE EXCEPTION 'Wrong workspace was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.workspace',v_workspace::text,true);
 UPDATE public.workspace_members SET active=false WHERE workspace_id=v_workspace;
 BEGIN PERFORM public.native_fund_tracker_context(); RAISE EXCEPTION 'Inactive membership was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.workspace_members SET active=true WHERE workspace_id=v_workspace;
 PERFORM set_config('test.module_access','false',true);
 BEGIN PERFORM public.native_fund_tracker_context(); RAISE EXCEPTION 'Denied module was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.module_access','true',true);
 PERFORM set_config('test.module_role','',true);
 BEGIN PERFORM public.native_fund_tracker_context(); RAISE EXCEPTION 'Missing role was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('test.module_role','REQUESTOR',true);
 UPDATE public.profiles SET status='inactive' WHERE id=v_actor;
 BEGIN PERFORM public.native_fund_tracker_context(); RAISE EXCEPTION 'Inactive profile was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 UPDATE public.profiles SET status='active' WHERE id=v_actor;
 PERFORM set_config('test.actor','',true);
 BEGIN PERFORM public.native_fund_tracker_context(); RAISE EXCEPTION 'Missing actor was allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END
$test$;
