-- Disposable only. Run after the existing 02A approval/lifecycle fixture setup.
BEGIN;
DO $matrix$
DECLARE
 ws constant uuid := '00000000-0000-4000-8000-000000000001';
 requester constant uuid := '00000000-0000-4000-8000-000000000002';
 finance constant uuid := '00000000-0000-4000-8000-000000000003';
 gm constant uuid := '00000000-0000-4000-8000-000000000004';
 company record;
 request_id uuid;
 stamp text;
 upload_path text;
 detail jsonb;
 accounting jsonb;
 liquidation jsonb;
 result jsonb;
 qualified integer := 0;
BEGIN
 INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status)
 VALUES(ws,finance,'FINANCE_MANAGER',true,'active'),(ws,gm,'GENERAL_MANAGER',true,'active')
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role,enabled=true,status='active';
 FOR company IN SELECT id, code FROM public.frt_companies
  WHERE workspace_id=ws AND code IN ('WAO','WASS','PSTI') ORDER BY code
 LOOP
  INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,
   department,fund_source,date_needed,description,total_amount)
  VALUES(ws,company.id,requester,'DV-NATIVE-'||gen_random_uuid(),'Native route QA',
   'IT','OPEX',current_date,'Disposable matrix',100000.00) RETURNING id INTO request_id;

  PERFORM set_config('request.jwt.claim.sub',finance::text,true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_board_list_safe(ws,company.code,'Native route QA')) row
   WHERE row->>'id'=request_id::text AND row->>'company_code'=company.code)
  THEN RAISE EXCEPTION 'Request list mismatch: %',company.code; END IF;
  detail:=public.frt_restricted_request_detail(ws,request_id);
  IF detail->>'id' IS DISTINCT FROM request_id::text OR detail->>'company_code' IS DISTINCT FROM company.code
  THEN RAISE EXCEPTION 'Request detail mismatch: %',company.code; END IF;

  accounting:=public.frt_save_request_accounting_lines(ws,request_id,0,jsonb_build_array(
   jsonb_build_object('accountCode','1010','accountName','Bank','debitCents',10000000,'creditCents',0),
   jsonb_build_object('accountCode','2010','accountName','Payables','debitCents',0,'creditCents',10000000)
  ));
  IF accounting->>'balanced' IS DISTINCT FROM 'true' OR accounting->>'revision' IS DISTINCT FROM '1'
  THEN RAISE EXCEPTION 'Accounting did not persist: %',company.code; END IF;
  IF public.frt_request_accounting_snapshot(ws,request_id)->>'debitTotal' IS DISTINCT FROM '100000.00'
  THEN RAISE EXCEPTION 'Accounting readback mismatch: %',company.code; END IF;

  PERFORM public.frt_request_action(ws,request_id,'approve','{}');
  IF public.frt_bank_execution_snapshot(ws,request_id)->>'eligible' IS DISTINCT FROM 'false'
  THEN RAISE EXCEPTION 'Release eligible before GM approval: %',company.code; END IF;
  PERFORM set_config('request.jwt.claim.sub',gm::text,true);
  PERFORM public.frt_request_action(ws,request_id,'transfer','{"remarks":"Disposable GM approval"}');
  PERFORM set_config('request.jwt.claim.sub',finance::text,true);
  stamp:=to_char(clock_timestamp() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
  PERFORM public.frt_record_bank_execution(ws,request_id,jsonb_build_object(
   'executedAt',stamp,'confirmationDetails',stamp||E'\nDisposable transfer evidence'));
  IF public.frt_restricted_request_detail(ws,request_id)->>'status' IS DISTINCT FROM 'DONE'
  THEN RAISE EXCEPTION 'Release did not persist: %',company.code; END IF;
  EXECUTE 'RESET ROLE';

  upload_path:=ws::text||'/'||request_id::text||'/'||gen_random_uuid()::text||'.pdf';
  INSERT INTO storage.objects(bucket_id,name,owner_id,metadata)
  VALUES('frt-attachments',upload_path,finance::text,jsonb_build_object('size',128,'mimetype','application/pdf'));
  EXECUTE 'SET LOCAL ROLE authenticated';
  liquidation:=public.frt_liquidation_snapshot(ws,request_id);
  result:=public.frt_submit_liquidation_v2(ws,request_id,jsonb_build_object(
   'detailVersion',1,'items',jsonb_build_array(jsonb_build_object(
    'description','Disposable receipt','receiptDate',current_date::text,'amount','100000.00','requestedAmount','100000.00')),
   'attachments',jsonb_build_array(jsonb_build_object(
    'path',upload_path,'name','receipt.pdf','type','application/pdf','size',128)),
   'submissionKey',gen_random_uuid(),'submissionMode','PARTIAL','expectedRevision',liquidation->>'revision'));
  IF result->>'remainingAmount' IS DISTINCT FROM '0.00'
  THEN RAISE EXCEPTION 'Liquidation balance mismatch: %',company.code; END IF;
  liquidation:=public.frt_liquidation_snapshot(ws,request_id);
  IF liquidation->>'submissionCount' IS DISTINCT FROM '1'
    OR liquidation->'attachments'->0->>'path' IS DISTINCT FROM upload_path
  THEN RAISE EXCEPTION 'Liquidation attachment readback mismatch: %',company.code; END IF;
  PERFORM public.frt_request_action(ws,request_id,'liquidation/approve','{}');
  PERFORM public.frt_request_action(ws,request_id,'close','{}');
  IF public.frt_restricted_request_detail(ws,request_id)->>'status' IS DISTINCT FROM 'CLOSED'
  THEN RAISE EXCEPTION 'Close did not persist: %',company.code; END IF;
  EXECUTE 'RESET ROLE';
  qualified:=qualified+1;
  RAISE NOTICE 'PASS %: list/detail, Finance and GM approval, release, balanced accounting, liquidation attachment, close',company.code;
 END LOOP;
 IF qualified<>3 THEN RAISE EXCEPTION 'Expected all three companies; got %',qualified; END IF;
END
$matrix$;
ROLLBACK;
