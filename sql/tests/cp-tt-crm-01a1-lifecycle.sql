\set ON_ERROR_STOP on
SELECT set_config('test.lifecycle_revised', :'revised', false);

-- Only synthetic equipment and principals in an isolated database.
DO $test$
DECLARE
 w uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 a uuid:='11111111-1111-4111-8111-111111111111';
 b uuid:='22222222-2222-4222-8222-222222222222';
 mgr uuid:='33333333-3333-4333-8333-333333333333';
 revised boolean:=current_setting('test.lifecycle_revised')::boolean;
 old_id text; next_id text; other_id text; tool1 text; tool2 text; version bigint;
 toolrow public.tool_traceability_tools%rowtype; receipt jsonb; blocked boolean;
BEGIN
 FOR mode IN 1..2 LOOP
   tool1:=(9000+mode*2)::text; tool2:=(9001+mode*2)::text;
   INSERT INTO public.tool_traceability_tools(id,workspace_id,name,creator_user_id)
    VALUES(tool1,w,'Fixture first asset',a),(tool2,w,'Fixture remaining asset',a);
   PERFORM set_config('test.actor',a::text,true);
   receipt:=public.tool_traceability_create_request_with_team_v2(w,jsonb_build_object(
    'reference','LIFECYCLE-OLD-'||mode,'name','Old request','borrowWindow',jsonb_build_object('from',current_date,'to',current_date+1),
    'tools',jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',tool1),jsonb_build_object('id',tool2))),
    'teamLeader',jsonb_build_array(jsonb_build_object('id','eng-1'))));
   old_id:=receipt->>'id';
   IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_delivery_ledger16 WHERE workspace_id=w AND event_key='request:'||old_id||':v1:submitted' AND recipient_user_id=mgr AND notification_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Actual submission notification was not delivered';
   END IF;
   PERFORM set_config('test.actor',mgr::text,true);
   receipt:=public.tool_traceability_update_request(w,old_id,jsonb_build_object('requestStatus','Borrowed'),1);
   version:=(receipt->>'version')::bigint;
   receipt:=public.tool_traceability_partial_return_v1(w,old_id,jsonb_build_array(tool1),version,current_date);
   IF receipt->>'completed'<>'false' THEN RAISE EXCEPTION 'Partial return unexpectedly completed'; END IF;
   SELECT t.version INTO version FROM public.tool_traceability_tools t WHERE t.id=tool1;
   PERFORM public.tool_traceability_release_inspected_v1(w,tool1,version);
   PERFORM set_config('test.actor',b::text,true);
   receipt:=public.tool_traceability_create_request_with_team_v2(w,jsonb_build_object(
    'reference','LIFECYCLE-NEW-'||mode,'name','New request','borrowWindow',jsonb_build_object('from',current_date,'to',current_date+1),
    'tools',jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',tool1)))));
   next_id:=receipt->>'id';
   PERFORM set_config('test.actor',mgr::text,true);
   SELECT r.version INTO version FROM public.tool_traceability_requests r WHERE r.id=old_id;
   IF mode=1 THEN
    PERFORM public.tool_traceability_return_request(w,old_id,NULL,true,current_date,version);
   ELSE
    PERFORM public.tool_traceability_return_request(w,old_id,jsonb_build_array(tool2),false,current_date,NULL);
   END IF;
   SELECT * INTO toolrow FROM public.tool_traceability_tools WHERE id=tool1;
   IF revised THEN
    IF toolrow.current_request_id IS DISTINCT FROM next_id OR toolrow.availability<>'Pending Approval' OR toolrow.borrowed_quantity<>1 THEN
     RAISE EXCEPTION 'Revised candidate lost the later request custody, mode %',mode;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_tools WHERE id=tool2 AND availability='Returned' AND borrowed_quantity=0 AND current_request_id IS NULL) THEN
     RAISE EXCEPTION 'Remaining asset not released correctly, mode %',mode;
    END IF;
    IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_requests WHERE id=old_id AND request_status='Returned') THEN
     RAISE EXCEPTION 'Old request did not complete, mode %',mode;
    END IF;
    RAISE NOTICE 'PASS: later custody survives old request return, mode %',mode;
   ELSE
    IF toolrow.current_request_id IS NOT NULL OR toolrow.availability<>'Returned' OR toolrow.borrowed_quantity<>1 THEN
     RAISE EXCEPTION 'Expected original candidate defect not reproduced, mode %',mode;
    END IF;
    RAISE NOTICE 'REPRODUCED: original approved candidate clears later custody, mode %; active borrowed quantity remains 1',mode;
   END IF;
   IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_request_tools WHERE request_id=next_id AND tool_id=tool1 AND returned_at IS NULL) THEN
    RAISE EXCEPTION 'Later request history disappeared';
   END IF;
 END LOOP;

 tool1:='9020';
 INSERT INTO public.tool_traceability_tools(id,workspace_id,name,creator_user_id) VALUES(tool1,w,'Fixture inspection asset',a);
 PERFORM set_config('test.actor',a::text,true);
 receipt:=public.tool_traceability_create_request_with_team_v2(w,jsonb_build_object('reference','INSPECTION-OLD','name','Rejected request','tools',jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',tool1)))));
 old_id:=receipt->>'id';
 PERFORM public.tool_traceability_update_request(w,old_id,jsonb_build_object('requestStatus','Rejected'),1);
 PERFORM set_config('test.actor',b::text,true);
 receipt:=public.tool_traceability_create_request_with_team_v2(w,jsonb_build_object('reference','INSPECTION-NEW','name','Another request','tools',jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',tool1)))));
 other_id:=receipt->>'id';
 PERFORM set_config('test.actor',mgr::text,true);
 receipt:=public.tool_traceability_update_request(w,other_id,jsonb_build_object('requestStatus','Borrowed'),1);
 PERFORM public.tool_traceability_return_request(w,other_id,NULL,true,current_date,(receipt->>'version')::bigint);
 PERFORM set_config('test.actor',a::text,true);
 blocked:=false;
 BEGIN
  PERFORM public.tool_traceability_update_request(w,old_id,jsonb_build_object('requestStatus','Pending Approval'),2);
 EXCEPTION WHEN SQLSTATE '40001' THEN blocked:=true;
 END;
 IF blocked IS DISTINCT FROM revised THEN RAISE EXCEPTION 'Unexpected resubmission result'; END IF;
 IF revised THEN
  IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_tools WHERE id=tool1 AND availability='Returned' AND borrowed_quantity=0 AND current_request_id IS NULL) THEN RAISE EXCEPTION 'Inspection state changed';END IF;
  RAISE NOTICE 'PASS: rejected request cannot reclaim an uninspected Returned tool';
 ELSE
  IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_tools WHERE id=tool1 AND availability='Pending Approval' AND current_request_id=old_id AND borrowed_quantity=1) THEN RAISE EXCEPTION 'Original inspection bypass not reproduced';END IF;
  RAISE NOTICE 'REPRODUCED: original candidate resubmits against Returned equipment before inspection';
 END IF;
 -- Positive resubmission: an available asset can still be reserved by its original request.
 tool1:='9040';
 INSERT INTO public.tool_traceability_tools(id,workspace_id,name,creator_user_id) VALUES(tool1,w,'Fixture resubmit asset',a);
 PERFORM set_config('test.actor',a::text,true);
 receipt:=public.tool_traceability_create_request_with_team_v2(w,jsonb_build_object('reference','FREE-RESUBMIT','name','Available asset','tools',jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',tool1)))));
 old_id:=receipt->>'id';
 PERFORM public.tool_traceability_update_request(w,old_id,jsonb_build_object('requestStatus','Rejected'),1);
 PERFORM public.tool_traceability_update_request(w,old_id,jsonb_build_object('requestStatus','Pending Approval'),2);
 IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_tools WHERE id=tool1 AND current_request_id=old_id AND availability='Pending Approval' AND borrowed_quantity=1) THEN RAISE EXCEPTION 'Positive resubmission failed';END IF;
 RAISE NOTICE 'PASS: rejected request can still reclaim an available asset';

 -- Existing quarantine trigger and normal repair/release behavior stay operational.
 tool1:='9050';
 INSERT INTO public.tool_traceability_tools(id,workspace_id,name,creator_user_id) VALUES(tool1,w,'Fixture defect asset',a);
 PERFORM set_config('test.actor',mgr::text,true);
 receipt:=public.tool_traceability_report_defect_v1(w,tool1,'Fixture inspection defect',1);
 blocked:=false;
 BEGIN
   PERFORM public.tool_traceability_update_tool(w,tool1,jsonb_build_object('availability','Available'));
 EXCEPTION WHEN check_violation THEN blocked:=true;
 END;
 IF NOT blocked THEN RAISE EXCEPTION 'Existing defect quarantine trigger bypassed'; END IF;
 PERFORM public.tool_traceability_resolve_defect_v1(w,(receipt->>'id')::uuid,'Fixture repair completed',1);
 SELECT t.version INTO version FROM public.tool_traceability_tools t WHERE t.id=tool1;
 PERFORM public.tool_traceability_release_inspected_v1(w,tool1,version);
 PERFORM set_config('test.actor',a::text,true);
 receipt:=public.tool_traceability_create_request_with_team_v2(w,jsonb_build_object('reference','REPAIRED-TOOL','name','Repaired asset','tools',jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',tool1)))));
 IF NOT EXISTS(SELECT 1 FROM public.tool_traceability_tools WHERE id=tool1 AND current_request_id=receipt->>'id' AND borrowed_quantity=1) THEN RAISE EXCEPTION 'Repaired asset cannot be reserved'; END IF;
 RAISE NOTICE 'PASS: existing defect quarantine, repair and inspection release remain functional';
END;
$test$;
