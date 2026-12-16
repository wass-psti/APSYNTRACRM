-- Disposable PostgreSQL acceptance for cumulative partial liquidation.
-- Every financial write in this script is rolled back.
BEGIN;
DO $test$
DECLARE
 ws uuid; company uuid; actor uuid; req uuid; over_req uuid; legacy_req uuid; closed_partial_req uuid; company_code text;
 key1 uuid:=gen_random_uuid(); key2 uuid:=gen_random_uuid(); key3 uuid:=gen_random_uuid();
 over_key uuid:=gen_random_uuid(); legacy_key1 uuid:=gen_random_uuid(); legacy_key2 uuid:=gen_random_uuid();
 items1 jsonb; items2 jsonb; items3 jsonb; payload1 jsonb; payload2 jsonb; payload3 jsonb;
 snap jsonb; stale_snap jsonb; reply1 jsonb; reply2 jsonb; reply3 jsonb; replay jsonb;
 file_path text; caught boolean; detail jsonb; balance jsonb; old_reply jsonb; aging_before jsonb; aging_after jsonb; board_before jsonb; board_after jsonb;
BEGIN
 IF NOT has_function_privilege('authenticated','public.frt_submit_liquidation_v2(uuid,uuid,jsonb)','EXECUTE')
  OR NOT has_function_privilege('service_role','public.frt_submit_liquidation_v2(uuid,uuid,jsonb)','EXECUTE')
  OR has_function_privilege('anon','public.frt_submit_liquidation_v2(uuid,uuid,jsonb)','EXECUTE') THEN
  RAISE EXCEPTION 'Liquidation RPC execution grants differ from the existing authenticated/service_role contract';
 END IF;
 SELECT c.workspace_id,c.id,c.code INTO STRICT ws,company,company_code FROM public.frt_companies c ORDER BY c.workspace_id,c.id LIMIT 1;
 SELECT id INTO STRICT actor FROM auth.users ORDER BY id LIMIT 1;
 INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status)
 VALUES(ws,actor,'FINANCE_APPROVER',true,'active')
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET role='FINANCE_APPROVER',enabled=true,status='active';
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);

 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company,actor,'DV-LIQ-01C-'||gen_random_uuid(),'Partial liquidation QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00)
 RETURNING id INTO req;
 PERFORM public.frt_request_action(ws,req,'approve','{}'::jsonb);

 items1:=jsonb_build_array(jsonb_build_object('description','First receipt','receiptDate',CURRENT_DATE::text,'amount','30.10','requestedAmount','30.10','vendor','Vendor A'));
 items2:=jsonb_build_array(jsonb_build_object('description','Second receipt','receiptDate',CURRENT_DATE::text,'amount','20.20','requestedAmount','20.20','vendor','Vendor B'));
 items3:=jsonb_build_array(jsonb_build_object('description','Final receipt','receiptDate',CURRENT_DATE::text,'amount','49.70','requestedAmount','49.70','vendor','Vendor C'));
 file_path:=ws::text||'/'||req::text||'/'||gen_random_uuid()::text||'.pdf';
 INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
 VALUES('frt-attachments',file_path,actor::text,jsonb_build_object('size',128,'mimetype','application/pdf'));

 snap:=public.frt_liquidation_snapshot(ws,req);
 IF snap->>'eligible'<>'true' OR snap->>'remainingAmount'<>'100.00' OR snap->>'submissionCount'<>'0'
 THEN RAISE EXCEPTION 'Initial partial balance snapshot is incorrect: %',snap; END IF;

 payload1:=jsonb_build_object('detailVersion',1,'items',items1,'attachments',jsonb_build_array(
  jsonb_build_object('path',file_path,'name','First receipt.pdf','type','application/pdf','size',128)),
  'notes','First partial','submissionKey',key1,'submissionMode','PARTIAL','expectedRevision',snap->>'revision');
 reply1:=public.frt_submit_liquidation_v2(ws,req,payload1);
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF reply1->>'submissionTotal'<>'30.10' OR reply1->>'spentAmount'<>'30.10' OR reply1->>'remainingAmount'<>'69.90'
  OR snap->>'spentAmount'<>'30.10' OR snap->>'remainingAmount'<>'69.90' OR snap->>'reconciliationState'<>'UNLIQUIDATED'
  OR snap->>'submissionCount'<>'1' OR jsonb_array_length(snap->'submissions')<>1
  OR jsonb_array_length(snap->'submissions'->0->'items')<>1
  OR jsonb_array_length(snap->'submissions'->0->'attachments')<>1
  OR jsonb_array_length(snap->'attachments')<>1
 THEN RAISE EXCEPTION 'First partial submission was not retained: %',snap; END IF;
 stale_snap:=snap;

 PERFORM public.frt_request_action(ws,req,'liquidation/approve','{}'::jsonb);
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF snap->>'liquidationStatus'<>'APPROVED' OR snap->'submissions'->0->>'reviewedAt' IS NULL
  OR snap->>'revision'=stale_snap->>'revision'
  OR (snap->'submissions'->0->>'reviewedAt')::timestamptz < (snap->'submissions'->0->>'submittedAt')::timestamptz
 THEN RAISE EXCEPTION 'First partial approval did not advance the revision and review timestamp'; END IF;

 payload2:=jsonb_build_object('detailVersion',1,'items',items2,'attachments','[]'::jsonb,
  'notes','Second partial','submissionKey',key2,'submissionMode','PARTIAL','expectedRevision',snap->>'revision');
 reply2:=public.frt_submit_liquidation_v2(ws,req,payload2);
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF reply2->>'submissionTotal'<>'20.20' OR reply2->>'spentAmount'<>'50.30' OR reply2->>'remainingAmount'<>'49.70'
  OR snap->>'spentAmount'<>'50.30' OR snap->>'remainingAmount'<>'49.70' OR snap->>'submissionCount'<>'2'
  OR jsonb_array_length(snap->'submissions')<>2
  OR snap->>'requestedAmount'<>'100.00'
  OR snap->'submissions'->0->>'totalSpent'<>'30.10'
  OR snap->'submissions'->1->>'totalSpent'<>'20.20'
  OR snap->'submissions'->0->'items'->0->>'description'<>'First receipt'
  OR jsonb_array_length(snap->'submissions'->0->'attachments')<>1
  OR jsonb_array_length(snap->'attachments')<>1
  OR snap->'submissions'->0->>'reviewedAt' IS NULL
  OR snap->'submissions'->1->>'reviewedAt' IS NOT NULL
  OR (snap->'submissions'->1->>'submittedAt')::timestamptz-(snap->'submissions'->0->>'submittedAt')::timestamptz < interval '1 millisecond'
 THEN RAISE EXCEPTION 'Cumulative second partial submission failed: %',snap; END IF;

 PERFORM public.frt_request_action(ws,req,'liquidation/approve','{}'::jsonb);
 caught:=false;
 BEGIN
  PERFORM public.frt_request_action(ws,req,'close','{}'::jsonb);
 EXCEPTION WHEN raise_exception THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Request closed with an outstanding liquidation balance'; END IF;

 -- A stale signed revision cannot append a new tranche.
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_build_object('detailVersion',1,'items',items3,'attachments','[]'::jsonb,
   'notes','Stale attempt','submissionKey',gen_random_uuid(),'submissionMode','PARTIAL','expectedRevision',stale_snap->>'revision'));
 EXCEPTION WHEN serialization_failure THEN caught:=true; END;
 IF NOT caught OR (SELECT total_spent FROM public.frt_liquidations WHERE workspace_id=ws AND fund_request_id=req)<>50.30
 THEN RAISE EXCEPTION 'Stale partial submission changed the cumulative balance'; END IF;

 snap:=public.frt_liquidation_snapshot(ws,req);
 payload3:=jsonb_build_object('detailVersion',1,'items',items3,'attachments','[]'::jsonb,
  'notes','Final partial','submissionKey',key3,'submissionMode','PARTIAL','expectedRevision',snap->>'revision');
 reply3:=public.frt_submit_liquidation_v2(ws,req,payload3);
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF reply3->>'submissionTotal'<>'49.70' OR reply3->>'spentAmount'<>'100.00' OR reply3->>'remainingAmount'<>'0.00'
  OR snap->>'spentAmount'<>'100.00' OR snap->>'remainingAmount'<>'0.00' OR snap->>'settled'<>'true'
  OR snap->>'eligible'<>'false' OR snap->>'reconciliationState'<>'BALANCED' OR snap->>'submissionCount'<>'3'
  OR snap->>'requestedAmount'<>'100.00'
  OR (SELECT total_amount FROM public.frt_requests WHERE workspace_id=ws AND id=req)<>100.00
  OR jsonb_array_length(snap->'submissions')<>3
  OR jsonb_array_length(snap->'submissions'->0->'attachments')<>1
  OR jsonb_array_length(snap->'attachments')<>1
  OR (snap->'submissions'->1->>'submittedAt')::timestamptz >= (snap->'submissions'->2->>'submittedAt')::timestamptz
 THEN RAISE EXCEPTION 'Final partial balance did not reconcile: %',snap; END IF;

 replay:=public.frt_submit_liquidation_v2(ws,req,payload1);
 IF replay->>'replayed'<>'true' OR replay->>'submissionId'<>reply1->>'submissionId'
  OR replay->>'spentAmount'<>'30.10'
  OR (SELECT count(*) FROM public.frt_liquidation_submissions WHERE workspace_id=ws AND fund_request_id=req)<>3
 THEN RAISE EXCEPTION 'Idempotent replay created another financial submission'; END IF;
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_set(payload1,'{items,0,amount}','"30.11"'::jsonb));
 EXCEPTION WHEN unique_violation THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Submission key accepted changed receipt content'; END IF;

 PERFORM public.frt_request_action(ws,req,'liquidation/approve','{}'::jsonb);
 PERFORM public.frt_request_action(ws,req,'close','{}'::jsonb);
 detail:=public.frt_restricted_request_detail(ws,req);
 balance:=detail->'liquidation_balance';
 IF detail->>'liquidation_settled'<>'true' OR balance->>'cumulative_spent_amount'<>'100.00'
  OR balance->>'remaining_amount'<>'0.00' OR balance->>'submission_count'<>'3'
 THEN RAISE EXCEPTION 'Finance request detail did not expose the reconciled balance'; END IF;

 -- Overage is represented exactly and does not produce a negative outstanding amount label.
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company,actor,'DV-LIQ-OVER-'||gen_random_uuid(),'Overage QA','IT','OPEX',CURRENT_DATE,'Disposable only',25.00)
 RETURNING id INTO over_req;
 PERFORM public.frt_request_action(ws,over_req,'approve','{}'::jsonb);
 snap:=public.frt_liquidation_snapshot(ws,over_req);
 PERFORM public.frt_submit_liquidation_v2(ws,over_req,jsonb_build_object('detailVersion',1,
  'items',jsonb_build_array(jsonb_build_object('description','Overage receipt','receiptDate',CURRENT_DATE::text,'amount','30.00')),
  'attachments','[]'::jsonb,'submissionKey',over_key,'submissionMode','PARTIAL','expectedRevision',snap->>'revision'));
 snap:=public.frt_liquidation_snapshot(ws,over_req);
 IF snap->>'remainingAmount'<>'-5.00' OR snap->>'settled'<>'true' OR snap->>'eligible'<>'false'
  OR snap->>'reconciliationState'<>'OVERAGE_RECORDED'
 THEN RAISE EXCEPTION 'Overage balance was not represented exactly: %',snap; END IF;

 -- Existing callers without submissionMode retain the legacy single-submission replacement contract.
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company,actor,'DV-LIQ-LEGACY-'||gen_random_uuid(),'Legacy compatibility QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00)
 RETURNING id INTO legacy_req;
 PERFORM public.frt_request_action(ws,legacy_req,'approve','{}'::jsonb);
 snap:=public.frt_liquidation_snapshot(ws,legacy_req);
 old_reply:=public.frt_submit_liquidation_v2(ws,legacy_req,jsonb_build_object('detailVersion',1,
  'items',jsonb_build_array(jsonb_build_object('description','Legacy first','receiptDate',CURRENT_DATE::text,'amount','25.00')),
  'attachments','[]'::jsonb,'submissionKey',legacy_key1,'expectedRevision',snap->>'revision'));
 snap:=public.frt_liquidation_snapshot(ws,legacy_req);
 old_reply:=public.frt_submit_liquidation_v2(ws,legacy_req,jsonb_build_object('detailVersion',1,
  'items',jsonb_build_array(jsonb_build_object('description','Legacy corrected','receiptDate',CURRENT_DATE::text,'amount','30.00')),
  'attachments','[]'::jsonb,'submissionKey',legacy_key2,'expectedRevision',snap->>'revision'));
 snap:=public.frt_liquidation_snapshot(ws,legacy_req);
 IF old_reply->>'spentAmount'<>'30.00' OR snap->>'spentAmount'<>'30.00' OR snap->>'submissionCount'<>'1'
  OR snap->'submissions'->0->>'totalSpent'<>'30.00'
 THEN RAISE EXCEPTION 'Legacy single-submission replacement compatibility changed'; END IF;
 replay:=public.frt_submit_liquidation_v2(ws,legacy_req,jsonb_build_object('detailVersion',1,
  'items',jsonb_build_array(jsonb_build_object('description','Legacy corrected','receiptDate',CURRENT_DATE::text,'amount','30.00')),
  'attachments','[]'::jsonb,'submissionKey',legacy_key2,'expectedRevision',snap->>'revision','submissionMode','PARTIAL'));
 IF replay->>'replayed'<>'true' OR replay->>'submissionId'<>snap->'submissions'->0->>'id'
  OR replay->>'submissionTotal'<>'30.00'
  OR (SELECT count(*) FROM public.frt_liquidation_submissions WHERE workspace_id=ws AND fund_request_id=legacy_req)<>1
 THEN RAISE EXCEPTION 'Pre-migration idempotent replay was not preserved when new client enables partial mode'; END IF;

 -- Existing closed records with an outstanding balance remain visible as reconciliation exceptions.
 UPDATE public.frt_memberships SET role='FINANCE_APPROVER' WHERE workspace_id=ws AND user_id=actor;
 aging_before:=public.frt_liquidation_aging_company(ws,company_code);
 board_before:=public.frt_board_dashboard_safe(ws,company_code);
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 VALUES(ws,company,actor,'DV-LIQ-CLOSED-PARTIAL-'||gen_random_uuid(),'Closed partial legacy QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00)
 RETURNING id INTO closed_partial_req;
 PERFORM public.frt_request_action(ws,closed_partial_req,'approve','{}'::jsonb);
 snap:=public.frt_liquidation_snapshot(ws,closed_partial_req);
 PERFORM public.frt_submit_liquidation_v2(ws,closed_partial_req,jsonb_build_object('detailVersion',1,
  'items',jsonb_build_array(jsonb_build_object('description','Legacy closed partial','receiptDate',CURRENT_DATE::text,'amount','25.00')),
  'attachments','[]'::jsonb,'submissionKey',gen_random_uuid(),'submissionMode','PARTIAL','expectedRevision',snap->>'revision'));
 UPDATE public.frt_requests SET status='CLOSED',closed_at=now() WHERE workspace_id=ws AND id=closed_partial_req;
 aging_after:=public.frt_liquidation_aging_company(ws,company_code);
 board_after:=public.frt_board_dashboard_safe(ws,company_code);
 IF (aging_after->>'pending_total')::integer<>(aging_before->>'pending_total')::integer+1
  OR (board_after->>'pending_liquidation_count')::integer<>(board_before->>'pending_liquidation_count')::integer+1
 THEN RAISE EXCEPTION 'Legacy closed partial request disappeared from cumulative balance monitoring'; END IF;

 -- Requestors retain the existing restricted detail projection (no individual financial balance).
 UPDATE public.frt_memberships SET role='REQUESTOR' WHERE workspace_id=ws AND user_id=actor;
 detail:=public.frt_restricted_request_detail(ws,req);
 IF COALESCE(detail->'liquidation_balance','null'::jsonb)<>'null'::jsonb OR detail->>'liquidation_settled'<>'true'
 THEN RAISE EXCEPTION 'Request detail balance visibility changed for requestor'; END IF;

 RAISE NOTICE 'CP-FRT-LIQUIDATION-01C SQL PASS: cumulative cents, partial after approval, receipt history, attachments, idempotency, stale revision, overage, close guard, legacy compatibility, closed-partial visibility';
END $test$;
ROLLBACK;
