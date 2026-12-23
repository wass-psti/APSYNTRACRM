-- Run only in the existing CP-FRT-FLOW-03K disposable PostgreSQL fixture,
-- after the original atomic edit tests and candidate replacements are installed.
-- No production invocation. Every fixture row is rolled back.
BEGIN;
DO $guard$
BEGIN
 IF (SELECT count(*) FROM public.workspaces)<>1 OR
 NOT EXISTS(SELECT 1 FROM public.workspaces WHERE id='00000000-0000-4000-8000-000000000001') OR
 EXISTS(SELECT 1 FROM public.frt_requests) OR
 EXISTS(SELECT 1 FROM public.frt_memberships) THEN
  RAISE EXCEPTION 'Disposable fixture required';
 END IF;
END $guard$;
INSERT INTO auth.users(id) VALUES('00000000-0000-4000-8000-000000000004');
INSERT INTO public.workspaces(id) VALUES('00000000-0000-4000-8000-000000000099');
INSERT INTO public.frt_companies(id,workspace_id,code,name,display_order)
VALUES('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001','WASS','Synthetic Company',1),
('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','WAO','Synthetic Alternate Company',2);
INSERT INTO public.frt_memberships(workspace_id,user_id,role)
VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','FINANCE_MANAGER'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','REQUESTOR'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','REQUESTOR');
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,recipient_name,recipient_bank,recipient_account,request_date,date_needed,description,total_amount)
VALUES('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000003','DV-WASS-209901-001','Office - WASS - 1.00','Engineering','CASH ON HAND','Synthetic payee','Synthetic bank','SYNTHETIC-ACCOUNT-DO-NOT-USE','2099-01-01','2099-01-03','Synthetic original',1.00);
INSERT INTO public.frt_request_items(id,workspace_id,fund_request_id,category,amount,notes)
VALUES('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','Office',1.00,'Original line note');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE ws uuid:='00000000-0000-4000-8000-000000000001'; rid uuid:='00000000-0000-4000-8000-000000000020'; old jsonb; saved jsonb; payload jsonb; rows jsonb;
BEGIN
 rows:=public.frt_board_list_safe(ws,'WASS','');
 IF jsonb_array_length(rows)<>1 OR rows->0->'can_edit_own' IS DISTINCT FROM 'true'::jsonb OR rows::text LIKE '%requestor_id%' THEN RAISE EXCEPTION 'Own flag or safe projection failed'; END IF;
 old:=public.frt_edit_request_snapshot(ws,rid,'WASS');
 IF old->'canEditFinancial' IS DISTINCT FROM 'true'::jsonb OR old::text LIKE '%SYNTHETIC-ACCOUNT-DO-NOT-USE%' THEN RAISE EXCEPTION 'Own snapshot failed'; END IF;
 payload:='{"dateNeeded":"2099-01-04","department":"Engineering","fundSource":"CASH ON HAND","description":"Own submitted edit","recipientName":"Synthetic payee","recipientBank":"Synthetic bank","recipientAccount":"","checkNo":"","orderIntakeNo":"","items":[{"id":"00000000-0000-4000-8000-000000000021","category":"Office","amount":"2.50"},{"id":null,"category":"Other","amount":"0.50"}]}'::jsonb;
 saved:=public.frt_edit_request_cas(ws,rid,'WASS',(old->>'revision')::timestamptz,payload);
 IF saved->'ok' IS DISTINCT FROM 'true'::jsonb OR saved->>'requestId'<>rid::text OR saved->>'voucherNumber'<>old->>'voucherNumber' OR saved->>'totalAmount'<>'3.00' OR saved->'items'->0->>'id'<>'00000000-0000-4000-8000-000000000021' OR jsonb_array_length(saved->'items')<>2 THEN RAISE EXCEPTION 'Owner save failed'; END IF;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(old->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'STALE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 rows:=public.frt_board_list_safe(ws,'WASS','');
 IF jsonb_array_length(rows)<>1 OR rows->0 ? 'can_edit_own' THEN RAISE EXCEPTION 'Other requester flag leaked'; END IF;
 BEGIN
  PERFORM public.frt_edit_request_snapshot(ws,rid,'WASS');
  RAISE EXCEPTION 'OTHER_SNAPSHOT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(saved->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'OTHER_SAVE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 -- Recheck authenticated owner in real but out-of-scope company/workspace contexts.
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 BEGIN
  PERFORM public.frt_edit_request_snapshot(ws,rid,'WAO');
  RAISE EXCEPTION 'WRONG_COMPANY_SNAPSHOT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WAO',(saved->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'WRONG_COMPANY_SAVE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_snapshot('00000000-0000-4000-8000-000000000099',rid,'WASS');
  RAISE EXCEPTION 'OTHER_WORKSPACE_SNAPSHOT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas('00000000-0000-4000-8000-000000000099',rid,'WASS',(saved->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'OTHER_WORKSPACE_SAVE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','',true);
 BEGIN
  PERFORM public.frt_edit_request_snapshot(ws,rid,'WASS');
  RAISE EXCEPTION 'UNSIGNED_SNAPSHOT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',(saved->>'revision')::timestamptz,payload);
  RAISE EXCEPTION 'UNSIGNED_SAVE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_board_list_safe(ws,'WASS','');
  RAISE EXCEPTION 'UNSIGNED_LIST_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 IF public.frt_edit_request_snapshot(ws,rid,'WASS') IS DISTINCT FROM (saved-'ok') THEN RAISE EXCEPTION 'Denied write changed record'; END IF;
 IF (public.frt_board_list_safe(ws,'WASS','')->0) ? 'can_edit_own' THEN RAISE EXCEPTION 'Finance projection changed'; END IF;
 RAISE NOTICE 'OWNER_EDIT_OTHER_REQUEST_DENIAL_STALE_REVISION_PASS';
END $test$;
RESET ROLE;
UPDATE public.frt_requests SET finance_approved_at=clock_timestamp() WHERE id='00000000-0000-4000-8000-000000000020';
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE ws uuid:='00000000-0000-4000-8000-000000000001'; rid uuid:='00000000-0000-4000-8000-000000000020';
BEGIN
 IF (public.frt_board_list_safe(ws,'WASS','')->0) ? 'can_edit_own' THEN RAISE EXCEPTION 'Approved owner edit flag'; END IF;
 BEGIN
  PERFORM public.frt_edit_request_snapshot(ws,rid,'WASS');
  RAISE EXCEPTION 'APPROVED_SNAPSHOT_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas(ws,rid,'WASS',clock_timestamp(),'{}');
  RAISE EXCEPTION 'APPROVED_SAVE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
 IF public.frt_edit_request_snapshot(ws,rid,'WASS')->'canEditFinancial' IS DISTINCT FROM 'false'::jsonb THEN RAISE EXCEPTION 'Manager date-only regression'; END IF;
END $test$;
RESET ROLE;
UPDATE public.frt_requests SET finance_approved_at=NULL,archived_at=clock_timestamp() WHERE id='00000000-0000-4000-8000-000000000020';
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $test$
BEGIN
 BEGIN
  PERFORM public.frt_edit_request_snapshot('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','WASS');
  RAISE EXCEPTION 'ARCHIVED_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.frt_edit_request_cas('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020','WASS',clock_timestamp(),'{}');
  RAISE EXCEPTION 'ARCHIVED_SAVE_NOT_DENIED';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 IF jsonb_array_length(public.frt_board_list_safe('00000000-0000-4000-8000-000000000001','WASS',''))<>0 THEN
  RAISE EXCEPTION 'Archived row remains visible'; END IF;
END $test$;
RESET ROLE;
DO $test$
BEGIN
 IF (SELECT count(*) FROM public.frt_requests)<>1 OR (SELECT count(*) FROM public.frt_voucher_counters)<>0 OR
 (SELECT count(*) FROM public.frt_audit_logs WHERE action='REQUEST_CORRECTED' AND user_id='00000000-0000-4000-8000-000000000003')<>1 OR
 (SELECT recipient_account FROM public.frt_requests WHERE id='00000000-0000-4000-8000-000000000020') IS DISTINCT FROM 'SYNTHETIC-ACCOUNT-DO-NOT-USE' OR
 (SELECT requestor_id FROM public.frt_requests WHERE id='00000000-0000-4000-8000-000000000020') IS DISTINCT FROM '00000000-0000-4000-8000-000000000003'::uuid OR
 (SELECT notes FROM public.frt_request_items WHERE id='00000000-0000-4000-8000-000000000021') IS DISTINCT FROM 'Original line note' OR
 (SELECT sum(amount) FROM public.frt_request_items WHERE fund_request_id='00000000-0000-4000-8000-000000000020') IS DISTINCT FROM 3.00::numeric THEN RAISE EXCEPTION 'Identity, voucher counter, audit or account changed'; END IF;
 RAISE NOTICE 'OWNER_EDIT_LIFECYCLE_AND_PRESERVATION_PASS';
END $test$;
ROLLBACK;
