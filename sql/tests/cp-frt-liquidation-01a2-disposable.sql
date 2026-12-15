-- Disposable PostgreSQL qualification only; all test writes roll back.
BEGIN;
DO $test$
DECLARE
 ws uuid; company uuid; actor uuid; outsider uuid; req uuid; legacy_req uuid;
 key uuid:=gen_random_uuid(); next_key uuid:=gen_random_uuid();
 items jsonb; files jsonb:='[]'::jsonb; payload jsonb; snap jsonb; response jsonb; replay jsonb;
 path text; i integer; caught boolean; old_result jsonb; old_items jsonb;
BEGIN
 SELECT c.workspace_id,c.id INTO STRICT ws,company FROM public.frt_companies c ORDER BY c.workspace_id,c.id LIMIT 1;
 SELECT id INTO STRICT actor FROM auth.users ORDER BY id LIMIT 1;
 SELECT id INTO STRICT outsider FROM auth.users WHERE id<>actor ORDER BY id LIMIT 1;
 INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status)
 VALUES(ws,actor,'REQUESTOR',true,'active')
 ON CONFLICT (workspace_id,user_id) DO UPDATE SET role='REQUESTOR',enabled=true,status='active';
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount,finance_approved_at)
 VALUES(ws,company,actor,'DV-LIQ-01A2-'||gen_random_uuid(),'Liquidation QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00,now()) RETURNING id INTO req;
 items:=jsonb_build_array(
  jsonb_build_object('description','Travel','receiptDate',CURRENT_DATE::text,'amount','18.25','requestedAmount','20.00','vendor','Vendor A','orInvoiceNo','OR-1','vendorAddress','Cebu City','vendorTin','001-002-003'),
  jsonb_build_object('description','Materials','receiptDate',CURRENT_DATE::text,'amount','31.75','requestedAmount','30.10','vendor','Vendor B','orInvoiceNo','INV-2','vendorAddress','Manila','vendorTin','000-000-007'));
 FOR i IN 1..20 LOOP
  path:=ws::text||'/'||req::text||'/'||gen_random_uuid()::text||'.pdf';
  files:=files||jsonb_build_array(jsonb_build_object('path',path,'name','Receipt '||i||'.pdf','type','application/pdf','size',100+i));
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('frt-attachments',path,actor::text,jsonb_build_object('size',100+i,'mimetype','application/pdf'));
 END LOOP;
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF snap->>'detailVersion'<>'1' OR jsonb_array_length(snap->'attachments')<>0 THEN RAISE EXCEPTION 'Extended contract not exposed'; END IF;
 payload:=jsonb_build_object('detailVersion',1,'items',items,'attachments',files,'notes','QA only','submissionKey',key);
 -- Missing binary and invalid metadata must not create a financial record.
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_set(payload,'{attachments,0,size}','999'::jsonb));
 EXCEPTION WHEN invalid_parameter_value THEN caught:=true; END;
 IF NOT caught OR EXISTS(SELECT 1 FROM public.frt_liquidations WHERE fund_request_id=req) THEN RAISE EXCEPTION 'Invalid binary did not roll back'; END IF;
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_set(payload,'{items,0,requestedAmount}','"20.001"'::jsonb));
 EXCEPTION WHEN invalid_parameter_value THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Fractional cent allocation accepted'; END IF;
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_set(payload,'{attachments}',files||jsonb_build_array(files->0)));
 EXCEPTION WHEN invalid_parameter_value THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION '21 supporting documents accepted'; END IF;
 response:=public.frt_submit_liquidation_v2(ws,req,payload);
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF response->>'spentAmount'<>'50.00' OR response->>'remainingAmount'<>'50.00'
 OR snap->>'requestedAmount'<>'100.00' OR snap->>'liquidationStatus'<>'SUBMITTED'
 OR jsonb_array_length(snap->'items')<>2 OR jsonb_array_length(snap->'attachments')<>20
 OR NOT (snap->'items' @> jsonb_build_array(jsonb_build_object('requestedAmount','20.00','vendorAddress','Cebu City','vendorTin','001-002-003','vendor','Vendor A','orInvoiceNo','OR-1')))
 OR NOT (snap->'items' @> jsonb_build_array(jsonb_build_object('requestedAmount','30.10','vendorAddress','Manila','vendorTin','000-000-007')))
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(snap->'attachments') f WHERE f->>'available'<>'true')
 THEN RAISE EXCEPTION 'Extended persistence mismatch: %',snap; END IF;
 replay:=public.frt_submit_liquidation_v2(ws,req,payload);
 IF replay->>'replayed'<>'true' OR replay->>'revision'<>response->>'revision'
 OR (SELECT count(*) FROM public.frt_liquidations WHERE fund_request_id=req)<>1
 OR (SELECT count(*) FROM public.frt_liquidation_items WHERE liquidation_id=(SELECT id FROM public.frt_liquidations WHERE fund_request_id=req))<>2
 OR (SELECT count(*) FROM public.frt_attachments WHERE fund_request_id=req AND liquidation_id IS NOT NULL)<>20
 OR (SELECT count(*) FROM public.frt_audit_logs WHERE fund_request_id=req AND action='LIQUIDATION_SUBMITTED')<>1
 THEN RAISE EXCEPTION 'Duplicate financial or attachment writes'; END IF;
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_set(payload,'{items,0,vendorTin}','"changed"'::jsonb));
 EXCEPTION WHEN unique_violation THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Changed retry accepted'; END IF;
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_build_object('items',items,'submissionKey',next_key,'expectedRevision',snap->>'revision'));
 EXCEPTION WHEN serialization_failure THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Legacy overwrite stripped extended fields'; END IF;
 caught:=false;
 BEGIN
  PERFORM public.frt_submit_liquidation_v2(ws,req,jsonb_build_object('detailVersion',1,'items',items,'submissionKey',next_key,'attachments',jsonb_build_array(files->0),'expectedRevision',snap->>'revision'));
 EXCEPTION WHEN invalid_parameter_value THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Saved document limit was not enforced'; END IF;
 -- A valid revision without additional files retains the saved receipts.
 response:=public.frt_submit_liquidation_v2(ws,req,jsonb_build_object('detailVersion',1,'items',items,'submissionKey',next_key,'attachments','[]'::jsonb,'expectedRevision',snap->>'revision'));
 snap:=public.frt_liquidation_snapshot(ws,req);
 IF jsonb_array_length(snap->'attachments')<>20 OR response->>'spentAmount'<>'50.00' THEN RAISE EXCEPTION 'Existing attachments lost on revision'; END IF;
 -- Legacy callers still work for unextended reports.
 INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount,finance_approved_at)
 VALUES(ws,company,actor,'DV-LIQ-OLD-'||gen_random_uuid(),'Legacy QA','IT','OPEX',CURRENT_DATE,'Disposable only',100.00,now()) RETURNING id INTO legacy_req;
 old_items:=jsonb_build_array(jsonb_build_object('description','Legacy','receiptDate',CURRENT_DATE::text,'amount','25.00'));
 old_result:=public.frt_submit_liquidation_v2(ws,legacy_req,jsonb_build_object('items',old_items,'submissionKey',key));
 IF old_result->>'spentAmount'<>'25.00' THEN RAISE EXCEPTION 'Legacy submission changed'; END IF;
 INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status)
 VALUES(ws,outsider,'REQUESTOR',true,'active')
 ON CONFLICT (workspace_id,user_id) DO UPDATE SET role='REQUESTOR',enabled=true,status='active';
 PERFORM set_config('request.jwt.claim.sub',outsider::text,true);
 caught:=false;
 BEGIN
  PERFORM public.frt_liquidation_snapshot(ws,req);
 EXCEPTION WHEN insufficient_privilege THEN caught:=true; END;
 IF NOT caught THEN RAISE EXCEPTION 'Foreign request was readable'; END IF;
 RAISE NOTICE 'CP-FRT-LIQUIDATION-01A2 SQL PASS: exact amounts, field persistence, 20 links, refresh, retry, rollback, legacy compatibility and scope';
END $test$;
ROLLBACK;
