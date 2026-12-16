-- Run only in disposable PostgreSQL after the qualified cumulative migration and approval candidate.
BEGIN;
DO $test$
DECLARE ws uuid; requester uuid; finance uuid; gm uuid; company record; req uuid; gm_req uuid; d jsonb; b jsonb; stamp text; denied boolean; n integer:=0;
BEGIN
 IF NOT has_function_privilege('authenticated','public.frt_request_action(uuid,uuid,text,jsonb)','EXECUTE')
  OR has_function_privilege('anon','public.frt_request_action(uuid,uuid,text,jsonb)','EXECUTE')
  OR has_function_privilege('service_role','public.frt_request_action(uuid,uuid,text,jsonb)','EXECUTE')
  OR NOT has_function_privilege('authenticated','public.frt_record_bank_execution(uuid,uuid,jsonb)','EXECUTE')
  OR has_function_privilege('anon','public.frt_record_bank_execution(uuid,uuid,jsonb)','EXECUTE')
  OR has_function_privilege('service_role','public.frt_record_bank_execution(uuid,uuid,jsonb)','EXECUTE')
  OR NOT has_function_privilege('authenticated','public.frt_board_list_safe(uuid,text,text)','EXECUTE')
  OR has_function_privilege('anon','public.frt_board_list_safe(uuid,text,text)','EXECUTE')
  OR has_function_privilege('service_role','public.frt_board_list_safe(uuid,text,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Approval workflow changed existing RPC execution grants';
 END IF;
 SELECT id INTO STRICT ws FROM public.workspaces LIMIT 1;
 SELECT id INTO STRICT requester FROM auth.users ORDER BY id LIMIT 1;
 SELECT id INTO STRICT finance FROM auth.users WHERE id<>requester ORDER BY id LIMIT 1;
 SELECT id INTO STRICT gm FROM auth.users WHERE id NOT IN (requester,finance) ORDER BY id LIMIT 1;
 INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status) VALUES
 (ws,requester,'FINANCE_APPROVER',true,'active'),(ws,finance,'FINANCE_APPROVER',true,'active'),(ws,gm,'GENERAL_MANAGER',true,'active')
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role,enabled=true,status='active';
 FOR company IN SELECT id,code FROM public.frt_companies WHERE workspace_id=ws AND code IN ('WAO','WASS','PSTI') LOOP
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company.id,requester,'DV-APPROVAL-'||gen_random_uuid(),'Approval QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00) RETURNING id INTO req;
 PERFORM set_config('request.jwt.claim.sub',requester::text,true);
 d:=public.frt_restricted_request_detail(ws,req);
 IF d->'workflow'->0->>'eligible' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Existing Finance approver self-action preview changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Approval QA')) row WHERE row->>'id'=req::text AND row->>'approval_stage'='pending_finance_approval') THEN RAISE EXCEPTION 'Pending Finance registry stage mismatch'; END IF;
 PERFORM public.frt_request_action(ws,req,'approve','{"remarks":"Finance QA"}');
 d:=public.frt_restricted_request_detail(ws,req);
 IF d->>'status' IS DISTINCT FROM 'IN_PROGRESS' OR d->>'finance_approved_at' IS NULL OR d->>'transfer_confirmed_at' IS NOT NULL THEN RAISE EXCEPTION 'Finance stage mismatch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Approval QA')) row WHERE row->>'id'=req::text AND row->>'approval_stage'='pending_gm_approval') THEN RAISE EXCEPTION 'Pending GM registry stage mismatch'; END IF;
 IF (SELECT count(*) FROM public.frt_audit_logs WHERE workspace_id=ws AND fund_request_id=req AND action='FINANCE_APPROVED' AND details->>'remarks'='Finance QA')<>1 THEN RAISE EXCEPTION 'Finance audit mismatch'; END IF;
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 denied:=false;
 BEGIN PERFORM public.frt_request_action(ws,req,'approve','{}'); EXCEPTION WHEN raise_exception THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Duplicate Finance decision accepted'; END IF;
 PERFORM set_config('request.jwt.claim.sub',gm::text,true);
 d:=public.frt_restricted_request_detail(ws,req);
 IF d->'workflow'->3->>'eligible' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'GM preview mismatch'; END IF;
 PERFORM public.frt_request_action(ws,req,'transfer','{"remarks":"GM QA","reference":"GM-QA"}');
 d:=public.frt_restricted_request_detail(ws,req);
 b:=public.frt_bank_execution_snapshot(ws,req);
 IF d->>'status' IS DISTINCT FROM 'IN_PROGRESS' OR d->>'transfer_confirmed_at' IS NULL OR b->>'recorded' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Premature release'; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Approval QA')) row WHERE row->>'id'=req::text AND row->>'approval_stage'='approved_for_release') THEN RAISE EXCEPTION 'Approved-for-release registry stage mismatch'; END IF;
 IF (SELECT count(*) FROM public.frt_audit_logs WHERE workspace_id=ws AND fund_request_id=req AND action='GM_VERIFIED' AND details->>'remarks'='GM QA' AND details->>'reference'='GM-QA')<>1 THEN RAISE EXCEPTION 'GM audit mismatch'; END IF;
 -- Set distinct historical instants to test the exact approval boundary.
 UPDATE public.frt_requests SET created_at=clock_timestamp()-interval '4 minutes',
  finance_approved_at=clock_timestamp()-interval '3 minutes',
  transfer_confirmed_at=clock_timestamp()-interval '2 minutes'
 WHERE workspace_id=ws AND id=req;
 stamp:=to_char((SELECT finance_approved_at-interval '1 second' FROM public.frt_requests WHERE workspace_id=ws AND id=req) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 denied:=false;
 BEGIN
  PERFORM public.frt_record_bank_execution(ws,req,jsonb_build_object('bankName','QA bank','transactionReference','Before Finance','executedAt',stamp));
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Bank execution before Finance approval accepted'; END IF;
 stamp:=to_char((SELECT finance_approved_at+interval '30 seconds' FROM public.frt_requests WHERE workspace_id=ws AND id=req) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 denied:=false;
 BEGIN
  PERFORM public.frt_record_bank_execution(ws,req,jsonb_build_object('bankName','QA bank','transactionReference','Before GM','executedAt',stamp));
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Bank execution before GM verification accepted'; END IF;
 stamp:=to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 PERFORM public.frt_record_bank_execution(ws,req,jsonb_build_object('bankName','QA bank','transactionReference','QA reference','executedAt',stamp));
 d:=public.frt_restricted_request_detail(ws,req); b:=public.frt_bank_execution_snapshot(ws,req);
 IF d->>'status' IS DISTINCT FROM 'DONE' OR b->>'recorded' IS DISTINCT FROM 'true' OR (b->>'deadlineAt')::timestamptz-(b->>'executedAt')::timestamptz IS DISTINCT FROM interval '72 hours' THEN RAISE EXCEPTION 'Release mismatch'; END IF;
 IF d->'workflow'->1->>'eligible' IS DISTINCT FROM 'false' OR d->'workflow'->4->>'eligible' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'Released reversal preview mismatch'; END IF;
 denied:=false;
 BEGIN PERFORM public.frt_request_action(ws,req,'transfer/revoke','{"reason":"QA reversal"}'); EXCEPTION WHEN check_violation THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Released reversal accepted'; END IF;
 PERFORM public.frt_record_bank_execution(ws,req,jsonb_build_object('bankName','QA bank','transactionReference','QA reference','executedAt',stamp));
 IF (SELECT count(*) FROM public.frt_bank_executions WHERE workspace_id=ws AND fund_request_id=req)<>1 THEN RAISE EXCEPTION 'Duplicate bank evidence'; END IF;
 UPDATE public.frt_bank_executions
 SET executed_at=(SELECT transfer_confirmed_at-interval '1 second' FROM public.frt_requests WHERE workspace_id=ws AND id=req)
 WHERE workspace_id=ws AND fund_request_id=req;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Approval QA')) row WHERE row->>'id'=req::text AND row->>'approval_stage'='released') THEN RAISE EXCEPTION 'Backdated bank evidence projected as released'; END IF;
 UPDATE public.frt_bank_executions SET executed_at=stamp::timestamptz WHERE workspace_id=ws AND fund_request_id=req;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Approval QA')) row WHERE row->>'id'=req::text AND row->>'approval_stage'='released') THEN RAISE EXCEPTION 'Signed registry release stage mismatch'; END IF;
 -- A General Manager who is also the requestor retains the existing verification path.
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company.id,gm,'DV-GM-SELF-'||gen_random_uuid(),'GM self-action QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00)
 RETURNING id INTO gm_req;
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 PERFORM public.frt_request_action(ws,gm_req,'approve','{"remarks":"Finance QA"}');
 PERFORM set_config('request.jwt.claim.sub',gm::text,true);
 d:=public.frt_restricted_request_detail(ws,gm_req);
 IF d->'workflow'->3->>'eligible' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Existing GM requestor verification preview changed'; END IF;
 PERFORM public.frt_request_action(ws,gm_req,'transfer','{"remarks":"GM QA","reference":"GM-SELF-QA"}');
 d:=public.frt_restricted_request_detail(ws,gm_req);
 IF d->>'transfer_confirmed_at' IS NULL THEN RAISE EXCEPTION 'Existing GM requestor verification was blocked'; END IF;
 n:=n+1;
 END LOOP;
 IF n<>3 THEN RAISE EXCEPTION 'Expected three company workflows, got %',n; END IF;
END $test$;
ROLLBACK;
