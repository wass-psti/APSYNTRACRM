-- Disposable fixture only. No production data or writes.
BEGIN;
INSERT INTO public.frt_companies(id,workspace_id,code,name,display_order)
VALUES('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001','WASS','Synthetic Company',1);
INSERT INTO public.frt_memberships(workspace_id,user_id,role)
VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','FINANCE_MANAGER'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','REQUESTOR');
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,recipient_name,recipient_bank,recipient_account,request_date,date_needed,description,total_amount)
VALUES('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000003','DV-WASS-209901-001','Office - WASS - 1.00','Engineering','CASH ON HAND','Synthetic payee','Synthetic bank','SYNTHETIC-ACCOUNT-DO-NOT-USE','2099-01-01','2099-01-03','Synthetic original',1.00);
INSERT INTO public.frt_request_items(id,workspace_id,fund_request_id,category,amount,notes)
VALUES('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Office',1.00,'Original line note');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE ws uuid:='00000000-0000-4000-8000-000000000001'; rid uuid:='00000000-0000-4000-8000-000000000020'; old jsonb; saved jsonb; payload jsonb;
BEGIN
 old:=public.frt_edit_request_snapshot(ws,rid,'WASS');
 IF old->>'requestDate'<>'2099-01-01' OR old->>'canEditFinancial'<>'true' OR old::text LIKE '%SYNTHETIC-ACCOUNT-DO-NOT-USE%' THEN
  RAISE EXCEPTION 'Snapshot identity, date, or account privacy failed'; END IF;
 payload:='{"dateNeeded":"2099-01-04","department":"Information Technology","fundSource":"CASH ON HAND","description":"Synthetic changed","recipientName":"Synthetic corrected","recipientBank":"Synthetic bank","recipientAccount":"","checkNo":"QA","orderIntakeNo":"QA-REF","items":[{"id":"00000000-0000-4000-8000-000000000021","category":"Office","amount":"2.50"},{"id":null,"category":"Other","amount":"0.50"}]}'::jsonb;
 saved:=public.frt_edit_request_cas(ws,rid,'WASS',(old->>'revision')::timestamptz,payload);
 IF saved->>'ok'<>'true' OR saved->>'requestId'<>rid::text OR saved->>'voucherNumber'<>old->>'voucherNumber' OR saved->>'title'<>'Office, Other - WASS - 3.00' OR saved->>'totalAmount'<>'3.00' OR saved->>'description'<>'Synthetic changed' OR saved->>'dateNeeded'<>'2099-01-04' OR saved->'items'->0->>'id'<>'00000000-0000-4000-8000-000000000021' OR jsonb_array_length(saved->'items')<>2 THEN
  RAISE EXCEPTION 'Atomic edit, total, line identity, or receipt failed: %',saved; END IF;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(old->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'STALE_EDIT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'PSTI',(saved->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'WRONG_COMPANY_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(saved->>'revision')::timestamptz,jsonb_set(payload,'{items,0,id}','"00000000-0000-4000-8000-000000000099"'));
  RAISE EXCEPTION 'FOREIGN_LINE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(saved->>'revision')::timestamptz,payload||'{"voucherNumber":"OTHER"}');
  RAISE EXCEPTION 'IDENTITY_CHANGE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(saved->>'revision')::timestamptz,jsonb_set(payload,'{dateNeeded}','"2099-02-30"'));
  RAISE EXCEPTION 'INVALID_DATE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '22008' THEN NULL; END;
 IF public.frt_edit_request_snapshot(ws,rid,'WASS') IS DISTINCT FROM (saved-'ok') THEN RAISE EXCEPTION 'Rejected edit changed the persisted snapshot'; END IF;
 RAISE NOTICE 'EDIT_SNAPSHOT_SAVE_STALE_SCOPE_IDENTITY_ROLLBACK PASS';
END $test$;
RESET ROLE;
DO $test$
DECLARE r public.frt_requests%ROWTYPE;
BEGIN
 SELECT * INTO r FROM public.frt_requests WHERE id='00000000-0000-4000-8000-000000000020';
 IF r.recipient_account<>'SYNTHETIC-ACCOUNT-DO-NOT-USE' OR r.request_date<>'2099-01-01' OR r.status<>'PENDING_APPROVAL' OR r.finance_approved_at IS NOT NULL OR r.transfer_confirmed_at IS NOT NULL OR r.archived_at IS NOT NULL OR
 (SELECT count(*) FROM public.frt_requests)<>1 OR (SELECT count(*) FROM public.frt_voucher_counters)<>0 OR
 (SELECT notes FROM public.frt_request_items WHERE id='00000000-0000-4000-8000-000000000021')<>'Original line note' OR
 (SELECT count(*) FROM public.frt_audit_logs WHERE fund_request_id=r.id AND action='REQUEST_CORRECTED')<>1 OR
 EXISTS(SELECT 1 FROM public.frt_audit_logs WHERE details::text LIKE '%SYNTHETIC-ACCOUNT-DO-NOT-USE%') THEN
  RAISE EXCEPTION 'Preservation or redacted audit failed'; END IF;
 RAISE NOTICE 'VOUCHER_COUNTER_ACCOUNT_LINE_NOTE_AUDIT PASS';
END $test$;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $test$
BEGIN
 BEGIN
  PERFORM public.frt_edit_request_snapshot('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','WASS');
  RAISE EXCEPTION 'REQUESTOR_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END $test$;
RESET ROLE;
UPDATE public.frt_requests SET finance_approved_at=clock_timestamp() WHERE id='00000000-0000-4000-8000-000000000020';
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE ws uuid:='00000000-0000-4000-8000-000000000001'; rid uuid:='00000000-0000-4000-8000-000000000020'; s jsonb;
BEGIN
 s:=public.frt_edit_request_snapshot(ws,rid,'WASS');
 IF s->>'canEditFinancial'<>'false' THEN RAISE EXCEPTION 'Approved edit eligibility failed'; END IF;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(s->>'revision')::timestamptz,'{}');
  RAISE EXCEPTION 'APPROVED_EDIT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL; END;
 RAISE NOTICE 'EXISTING_ROLE_AND_FINANCIAL_LIFECYCLE PASS';
END $test$;
RESET ROLE;
ROLLBACK;
