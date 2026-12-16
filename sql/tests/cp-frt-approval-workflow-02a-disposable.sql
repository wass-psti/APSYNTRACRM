-- Disposable fixture only; rollback all synthetic policy cases.
BEGIN;
DO $test$
DECLARE ws uuid:='00000000-0000-4000-8000-000000000001'; finance uuid:='00000000-0000-4000-8000-000000000003'; gm uuid:='00000000-0000-4000-8000-000000000004'; requester uuid:='00000000-0000-4000-8000-000000000002'; amount numeric; req uuid; company record; required boolean; snap jsonb; payload jsonb; stamp text; details text; reply jsonb; denied boolean; n int:=0;
BEGIN
 FOR amount IN SELECT unnest(ARRAY[0.01,1000.00,50000.00,99999.98,99999.99,100000.00,100000.01,1000000.00]::numeric[]) LOOP
 SELECT id,code INTO STRICT company FROM public.frt_companies WHERE workspace_id=ws AND code=(ARRAY['WAO','WASS','PSTI'])[1+n%3];
 required:=amount>=100000;
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company.id,requester,'DV-02A-'||gen_random_uuid(),'Policy QA','IT','OPEX',CURRENT_DATE,'Disposable only',amount) RETURNING id INTO req;
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 PERFORM public.frt_request_action(ws,req,'approve','{}');
 snap:=public.frt_bank_execution_snapshot(ws,req);
 IF (snap->>'gmApprovalRequired')::boolean IS DISTINCT FROM required OR (snap->>'eligible')::boolean IS DISTINCT FROM NOT required THEN RAISE EXCEPTION 'Threshold snapshot mismatch: %',amount; END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Policy QA')) x WHERE x->>'id'=req::text AND x->>'approval_stage'=CASE WHEN required THEN 'pending_gm_approval' ELSE 'approved_for_release' END) THEN RAISE EXCEPTION 'Threshold board mismatch: %',amount; END IF;
 stamp:=to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 details:=stamp||E'\nSynthetic QA transfer\nReference: QA-only';
 payload:=jsonb_build_object('executedAt',stamp,'confirmationDetails',details);
 IF required THEN
 denied:=false;
 BEGIN PERFORM public.frt_record_bank_execution(ws,req,payload); EXCEPTION WHEN check_violation THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Premature transfer accepted: %',amount; END IF;
 END IF;
 PERFORM set_config('request.jwt.claim.sub',gm::text,true);
 IF required THEN PERFORM public.frt_request_action(ws,req,'transfer','{"remarks":"QA"}');
 ELSE
 denied:=false;
 BEGIN PERFORM public.frt_request_action(ws,req,'transfer','{}'); EXCEPTION WHEN raise_exception THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Unnecessary GM approval accepted: %',amount; END IF;
 END IF;
 stamp:=to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
 details:=stamp||E'\nSynthetic QA transfer\nReference: QA-only';
 payload:=jsonb_build_object('executedAt',stamp,'confirmationDetails',details);
 denied:=false;
 BEGIN PERFORM public.frt_record_bank_execution(ws,req,payload); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'GM recorded new-format evidence'; END IF;
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 denied:=false;
 BEGIN PERFORM public.frt_record_bank_execution(ws,req,payload||jsonb_build_object('confirmationDetails','2000-01-01T00:00:00Z'||E'\nContradictory evidence')); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Contradictory timestamp accepted'; END IF;
 denied:=false;
 BEGIN PERFORM public.frt_record_bank_execution(ws,req,payload||jsonb_build_object('confirmationDetails','Invalid timestamp')); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Invalid first-line timestamp accepted'; END IF;
 IF EXISTS(SELECT 1 FROM public.frt_bank_executions WHERE fund_request_id=req) THEN RAISE EXCEPTION 'Invalid evidence persisted'; END IF;
 reply:=public.frt_record_bank_execution(ws,req,payload);
 snap:=public.frt_bank_execution_snapshot(ws,req);
 IF snap->>'confirmationDetails' IS DISTINCT FROM details OR snap->>'recordedBy' IS DISTINCT FROM finance::text OR (snap->>'executedAt')::timestamptz IS DISTINCT FROM stamp::timestamptz OR snap->>'bankName' IS NOT NULL OR snap->>'transactionReference' IS NOT NULL OR (snap->>'deadlineAt')::timestamptz-(snap->>'executedAt')::timestamptz IS DISTINCT FROM interval '72 hours' THEN RAISE EXCEPTION 'Transfer persistence mismatch: %',amount; END IF;
 reply:=public.frt_record_bank_execution(ws,req,payload);
 IF reply->>'replayed' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Replay mismatch'; END IF;
 denied:=false;
 BEGIN PERFORM public.frt_record_bank_execution(ws,req,payload||jsonb_build_object('confirmationDetails',details||' changed')); EXCEPTION WHEN unique_violation THEN denied:=true; END;
 IF NOT denied OR (SELECT count(*) FROM public.frt_bank_executions WHERE fund_request_id=req)<>1 OR (SELECT count(*) FROM public.frt_audit_logs WHERE fund_request_id=req AND action='BANK_EXECUTION_RECORDED')<>1 THEN RAISE EXCEPTION 'Duplicate execution mismatch'; END IF;
 n:=n+1;
 RAISE NOTICE 'PASS threshold and transfer persistence: % %',company.code,amount;
 END LOOP;
 IF n<>8 THEN RAISE EXCEPTION 'Expected eight cases'; END IF;
END $test$;
ROLLBACK;
