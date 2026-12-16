-- Run after exact legacy resolver + pilot have been installed in the fixture.
DO $test$
DECLARE
 actor text:='11111111-1111-4111-8111-111111111111';
 main text:='00000000-0000-4000-8000-000000000001';
 other text:='99999999-9999-4999-8999-999999999999';
 native_role text;
 prior jsonb;
 next jsonb;
 scenario text;
 old_allowed boolean;
 new_allowed boolean;
BEGIN
 PERFORM set_config('test.actor',actor,true);
 PERFORM set_config('test.workspace',main,true);
 PERFORM set_config('test.module_access','true',true);
 FOREACH native_role IN ARRAY ARRAY['REQUESTOR','FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER'] LOOP
  PERFORM set_config('test.module_role',native_role,true);
  prior:=public.native_application_board_context('fund-released-tracker');
  next:=public.native_fund_tracker_context();
  IF (prior-'board'-'groups'-'columns'-'contract') IS DISTINCT FROM (next-'contract')
   THEN RAISE EXCEPTION 'Identity or role mismatch for %',native_role; END IF;
 END LOOP;

 FOREACH scenario IN ARRAY ARRAY['wrong workspace','missing actor','inactive profile','inactive member','module denied','missing role'] LOOP
  PERFORM set_config('test.actor',CASE WHEN scenario='missing actor' THEN '' ELSE actor END,true);
  PERFORM set_config('test.workspace',CASE WHEN scenario='wrong workspace' THEN other ELSE main END,true);
  PERFORM set_config('test.module_access',CASE WHEN scenario='module denied' THEN 'false' ELSE 'true' END,true);
  PERFORM set_config('test.module_role',CASE WHEN scenario='missing role' THEN '' ELSE 'REQUESTOR' END,true);
  UPDATE public.profiles SET status=CASE WHEN scenario='inactive profile' THEN 'inactive' ELSE 'active' END;
  UPDATE public.workspace_members SET active=scenario<>'inactive member';
  old_allowed:=true;new_allowed:=true;
  BEGIN PERFORM public.native_application_board_context('fund-released-tracker');
  EXCEPTION WHEN insufficient_privilege OR no_data_found THEN old_allowed:=false; END;
  BEGIN PERFORM public.native_fund_tracker_context();
  EXCEPTION WHEN insufficient_privilege THEN new_allowed:=false; END;
  IF old_allowed OR new_allowed THEN RAISE EXCEPTION 'Unexpected access for %: legacy=% native=%',scenario,old_allowed,new_allowed; END IF;
 END LOOP;

 PERFORM set_config('test.actor',actor,true);
 PERFORM set_config('test.workspace',main,true);
 PERFORM set_config('test.module_access','true',true);
 PERFORM set_config('test.module_role','REQUESTOR',true);
 UPDATE public.profiles SET status='active';
 UPDATE public.workspace_members SET active=true;
 DELETE FROM public.work_boards;
 BEGIN
  PERFORM public.native_application_board_context('fund-released-tracker');
  RAISE EXCEPTION 'Legacy lookup must still require its board';
 EXCEPTION WHEN no_data_found THEN NULL; END;
 IF public.native_fund_tracker_context()->>'role' IS DISTINCT FROM 'REQUESTOR'
  THEN RAISE EXCEPTION 'Native result changed when the fixture board was removed'; END IF;
END
$test$;
