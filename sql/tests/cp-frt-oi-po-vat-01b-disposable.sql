-- Disposable fixture only: all inserted records roll back.
BEGIN;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.workspaces)<>1 OR EXISTS(SELECT 1 FROM public.frt_requests)
 THEN RAISE EXCEPTION 'Disposable fixture required'; END IF;
END $$;
INSERT INTO public.frt_companies(id,workspace_id,code,name,display_order)
 VALUES('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001','WASS','Synthetic company',1);
INSERT INTO public.frt_memberships(workspace_id,user_id,role)
 VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','REQUESTOR');
INSERT INTO public.order_intake_orders(id,workspace_id,po_number,client_name,po_date,date_received,delivery_date,currency,po_amount,vat_rate,vat_exclusive_amount,vat_amount,procurement_expenses,gross_profit,status,company,industry,fiscal_year)
 VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','PO-DUP','Synthetic native','2099-01-01','2099-01-01','2099-01-02','PHP',112,12,100,12,5,95,'Working on it','WASS','Water',2099),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000001','PO-UNIQUE','Synthetic foreign','2099-01-01','2099-01-01','2099-01-02','USD',100,0,100,0,7,93,'Working on it','WASS','Water',2099);
INSERT INTO public.order_intake_legacy_orders(id,workspace_id,source_key,payload) VALUES
 ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','synthetic-legacy','{"identity":{"key":"synthetic-legacy"},"provenance":{"boardId":"3670228015"},"values":{"poNumber":"PO-DUP","clientName":"Synthetic legacy","currency":"PHP","procurementExpenses":"40.00"},"sourceArchiveState":false}');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 a uuid:='10000000-0000-4000-8000-000000000001';
 b uuid:='10000000-0000-4000-8000-000000000002';
 h uuid:='10000000-0000-4000-8000-000000000003';
 p jsonb:='{"company":"WASS","department":"Engineering","fundSource":"CASH ON HAND","description":"Synthetic expense","requestDate":"2099-01-01","dateNeeded":"2099-01-02","recipientAccount":"SYNTHETIC-DO-NOT-USE","orderIntakeNo":"PROJECT-KEEP","items":[{"category":"Office","amount":"0.10"},{"category":"Other","amount":"0.20"}]}';
 created jsonb; second jsonb; snap jsonb; updated jsonb; total jsonb; opts jsonb;
BEGIN
 opts:=public.frt_po_expense_options(w,'PO-DUP',30);
 IF jsonb_array_length(opts->'items')<>2 THEN RAISE EXCEPTION 'Duplicate options missing'; END IF;
 created:=public.frt_create_request(w,p||jsonb_build_object('poExpenseNumber','PO-DUP','poExpenseOrderId',a,'poExpenseRecordKind','native'));
 IF created->>'po_expense_order_id'<>a::text OR created->>'order_intake_no'<>'PROJECT-KEEP' THEN RAISE EXCEPTION 'Selected link not persisted'; END IF;
 second:=public.frt_create_request(w,p||jsonb_build_object('poExpenseNumber','PO-DUP','poExpenseOrderId',a,'poExpenseRecordKind','native'));
 total:=public.order_intake_linked_expenses(w,a,'native');
 IF total->>'total'<>'0.60' OR total->>'requestCount'<>'2' THEN RAISE EXCEPTION 'Exact sum failed: %',total; END IF;
 IF public.order_intake_linked_expenses(w,h,'legacy')->>'total'<>'0.00' THEN RAISE EXCEPTION 'Duplicate text joined incorrectly'; END IF;
 IF public.frt_create_request(w,p||'{"poExpenseNumber":"PO-DUP"}')->>'po_expense_order_id' IS NOT NULL THEN RAISE EXCEPTION 'Ambiguous manual reference guessed'; END IF;
 IF public.frt_create_request(w,p||'{"poExpenseNumber":"PO-MISSING"}')->>'po_expense_number'<>'PO-MISSING' THEN RAISE EXCEPTION 'Manual reference lost'; END IF;
 IF public.frt_create_request(w,p||'{"poExpenseNumber":"po-unique"}')->>'po_expense_order_id'<>b::text THEN RAISE EXCEPTION 'Unique manual match failed'; END IF;
 IF public.frt_create_request(w,p)->>'po_expense_number' IS NOT NULL THEN RAISE EXCEPTION 'Blank reference failed'; END IF;
 snap:=public.frt_edit_request_snapshot(w,(created->>'id')::uuid,'WASS');
 updated:=public.frt_edit_request_cas(w,(created->>'id')::uuid,'WASS',(snap->>'revision')::timestamptz,
  (p-'company'-'requestDate')||jsonb_build_object('recipientName','','recipientBank','','checkNo','','poExpenseNumber','PO-UNIQUE','poExpenseOrderId',b,'poExpenseRecordKind','native','items',jsonb_build_array(jsonb_build_object('id',snap->'items'->0->>'id','category','Office','amount','1.25'))));
 IF updated->>'poExpenseOrderId'<>b::text OR updated->>'totalAmount'<>'1.25' THEN RAISE EXCEPTION 'Edit/reassignment failed'; END IF;
 IF public.order_intake_linked_expenses(w,a,'native')->>'total'<>'0.30' OR public.order_intake_linked_expenses(w,b,'native')->>'total'<>'1.55' THEN RAISE EXCEPTION 'Reassignment total failed'; END IF;
 IF public.order_intake_linked_expenses(w,b,'native')->>'currency'<>'PHP' THEN RAISE EXCEPTION 'Currency separation failed'; END IF;
 BEGIN
  PERFORM public.frt_create_request(w,p||jsonb_build_object('poExpenseNumber','PO-UNIQUE','poExpenseOrderId',a,'poExpenseRecordKind','native'));
  RAISE EXCEPTION 'Mismatch accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
  PERFORM public.order_intake_linked_expenses('00000000-0000-4000-8000-000000000099',a,'native');
  RAISE EXCEPTION 'Foreign workspace accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END $test$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT procurement_expenses FROM public.order_intake_orders WHERE po_number='PO-DUP')<>5 THEN RAISE EXCEPTION 'Stored source amount changed'; END IF;
END $$;
UPDATE public.frt_requests SET archived_at=clock_timestamp() WHERE po_expense_order_id='10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF public.order_intake_linked_expenses('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','native')->>'total'<>'0.00' THEN RAISE EXCEPTION 'Archive total failed'; END IF;
END $$;
RESET ROLE;
UPDATE public.frt_requests SET archived_at=NULL WHERE po_expense_order_id='10000000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF public.order_intake_linked_expenses('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','native')->>'total'<>'0.30' THEN RAISE EXCEPTION 'Restore total failed'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
