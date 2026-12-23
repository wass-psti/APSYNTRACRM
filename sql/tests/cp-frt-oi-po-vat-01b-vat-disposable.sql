-- Existing isolated FRT/OI fixture only. No production execution.
BEGIN;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.workspaces)<>1 OR EXISTS(SELECT 1 FROM public.order_intake_orders)
 THEN RAISE EXCEPTION 'Disposable fixture required'; END IF;
END $$;
INSERT INTO public.workspace_members(workspace_id,user_id,active)
 VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002',true);
INSERT INTO public.order_intake_legacy_orders(id,workspace_id,source_key,payload) VALUES
 ('10000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001','synthetic-vat-legacy','{"identity":{"key":"synthetic-vat-legacy"},"provenance":{"boardId":"3670228015"},"values":{"poNumber":"PO-VAT-LEGACY","clientName":"Synthetic legacy","currency":"PHP","poAmount":"112.123","vatAmount":"0.00","procurementExpenses":"40.00"},"sourceArchiveState":false}');
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
SET LOCAL ROLE authenticated;
DO $test$
DECLARE
 p jsonb:='{"poNumber":"PO-VAT-NATIVE","clientName":"Synthetic","company":"WASS","industry":"Water","currency":"PHP","poDate":"2099-01-01","dateReceived":"2099-01-01","deliveryDate":"2099-01-02","poAmount":"112.00","procurementExpenses":"5.00","status":"Working on it","vatRate":"0","vatClassification":"Zero-rated","accountManager":"Synthetic Manager","buyerInCharge":"Synthetic Buyer","endUserInCharge":"Synthetic End User","notes":"Round-trip fixture"}';
 k uuid:='10000000-0000-4000-8000-000000000010';
 expense numeric; r public.order_intake_orders; updated public.order_intake_orders; h public.order_intake_operational_registry;
BEGIN
 r:=public.order_intake_create_idempotent(p,k);
 IF r.vat_classification IS DISTINCT FROM 'Zero-rated' OR r.vat_amount<>0 OR r.vat_exclusive_amount<>112 OR r.gross_profit<>107 THEN RAISE EXCEPTION 'Zero-rated create failed'; END IF;
 -- Compare all 17 fields using typed numeric comparisons for registry text.
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry x WHERE x.id=r.id
 AND x.po_number=p->>'poNumber' AND x.client_name=p->>'clientName'
 AND x.po_date::text=p->>'poDate' AND x.date_received::text=p->>'dateReceived'
 AND x.delivery_date::text=p->>'deliveryDate' AND x.company=p->>'company'
 AND x.industry=p->>'industry' AND x.account_manager=p->>'accountManager'
 AND x.buyer_in_charge=p->>'buyerInCharge' AND x.end_user_in_charge=p->>'endUserInCharge'
 AND x.currency=p->>'currency' AND x.po_amount::numeric=(p->>'poAmount')::numeric
 AND x.vat_rate::numeric=(p->>'vatRate')::numeric AND x.vat_classification=p->>'vatClassification'
 AND x.procurement_expenses::numeric=(p->>'procurementExpenses')::numeric
 AND x.status=p->>'status' AND x.notes=p->>'notes') THEN
 RAISE EXCEPTION '17-field operational registry round-trip failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_orders x WHERE x.id=r.id
 AND x.po_number=p->>'poNumber' AND x.client_name=p->>'clientName'
 AND x.po_date::text=p->>'poDate' AND x.date_received::text=p->>'dateReceived'
 AND x.delivery_date::text=p->>'deliveryDate' AND x.company=p->>'company'
 AND x.industry=p->>'industry' AND x.account_manager=p->>'accountManager'
 AND x.buyer_in_charge=p->>'buyerInCharge' AND x.end_user_in_charge=p->>'endUserInCharge'
 AND x.currency=p->>'currency' AND x.po_amount::numeric=(p->>'poAmount')::numeric
 AND x.vat_rate::numeric=(p->>'vatRate')::numeric AND x.vat_classification=p->>'vatClassification'
 AND x.procurement_expenses::numeric=(p->>'procurementExpenses')::numeric
 AND x.status=p->>'status' AND x.notes=p->>'notes') THEN
 RAISE EXCEPTION '17-field native table round-trip failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_registry x WHERE x.id=r.id
 AND x.po_number=p->>'poNumber' AND x.client_name=p->>'clientName'
 AND x.po_date::text=p->>'poDate' AND x.date_received::text=p->>'dateReceived'
 AND x.delivery_date::text=p->>'deliveryDate' AND x.company=p->>'company'
 AND x.industry=p->>'industry' AND x.account_manager=p->>'accountManager'
 AND x.buyer_in_charge=p->>'buyerInCharge' AND x.end_user_in_charge=p->>'endUserInCharge'
 AND x.currency=p->>'currency' AND x.po_amount::numeric=(p->>'poAmount')::numeric
 AND x.vat_rate::numeric=(p->>'vatRate')::numeric AND x.vat_classification=p->>'vatClassification'
 AND x.procurement_expenses::numeric=(p->>'procurementExpenses')::numeric
 AND x.status=p->>'status' AND x.notes=p->>'notes') THEN
 RAISE EXCEPTION '17-field standard registry round-trip failed'; END IF;
 IF (public.order_intake_create_idempotent(p,k)).id<>r.id THEN RAISE EXCEPTION 'Idempotency failed'; END IF;
 updated:=public.order_intake_update_details(r.id,'{"vatClassification":"VAT-exempt","vatRate":"0"}',r.revision);
 IF updated.vat_classification IS DISTINCT FROM 'VAT-exempt' OR updated.vat_amount<>0 OR updated.revision<>r.revision+1 THEN RAISE EXCEPTION 'Exempt update failed'; END IF;
 updated:=public.order_intake_update_details(r.id,'{"vatClassification":"VATable","vatRate":"12"}',updated.revision);
 IF updated.vat_classification IS DISTINCT FROM 'VATable' OR updated.vat_amount<>12 OR updated.gross_profit<>95 THEN RAISE EXCEPTION 'VATable update failed'; END IF;
 BEGIN
  PERFORM public.order_intake_update_details(r.id,'{"vatClassification":"VAT-exempt","vatRate":"12"}',updated.revision);
  RAISE EXCEPTION 'Inconsistent classification accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry WHERE id=r.id AND vat_classification='VATable') THEN RAISE EXCEPTION 'Native classification readback failed'; END IF;
 updated:=public.order_intake_update_details(r.id,'{"poAmount":"105.50","vatRate":"5.5","vatClassification":"VATable","notes":"Updated fixture"}',updated.revision);
 IF updated.vat_classification IS DISTINCT FROM 'VATable' OR updated.vat_amount<>5.50 OR updated.vat_exclusive_amount<>100 OR updated.gross_profit<>95 OR updated.notes<>'Updated fixture' THEN RAISE EXCEPTION 'Custom VAT update failed'; END IF;
 BEGIN
  PERFORM public.order_intake_update_details(r.id,'{"notes":"stale"}',r.revision);
  RAISE EXCEPTION 'Stale update accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry WHERE id=r.id AND vat_classification='VATable' AND vat_rate::numeric=5.5 AND notes='Updated fixture') THEN RAISE EXCEPTION 'Custom VAT authoritative readback failed'; END IF;
 p:=p||'{"poAmount":"105.50","vatRate":"5.5","vatClassification":"VATable","notes":"Updated fixture"}'::jsonb;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry x WHERE x.id=r.id
 AND x.po_number=p->>'poNumber' AND x.client_name=p->>'clientName'
 AND x.po_date::text=p->>'poDate' AND x.date_received::text=p->>'dateReceived'
 AND x.delivery_date::text=p->>'deliveryDate' AND x.company=p->>'company'
 AND x.industry=p->>'industry' AND x.account_manager=p->>'accountManager'
 AND x.buyer_in_charge=p->>'buyerInCharge' AND x.end_user_in_charge=p->>'endUserInCharge'
 AND x.currency=p->>'currency' AND x.po_amount::numeric=(p->>'poAmount')::numeric
 AND x.vat_rate::numeric=(p->>'vatRate')::numeric AND x.vat_classification=p->>'vatClassification'
 AND x.procurement_expenses::numeric=(p->>'procurementExpenses')::numeric
 AND x.status=p->>'status' AND x.notes=p->>'notes') THEN
 RAISE EXCEPTION '17-field operational registry update round-trip failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_orders x WHERE x.id=r.id
 AND x.po_number=p->>'poNumber' AND x.client_name=p->>'clientName'
 AND x.po_date::text=p->>'poDate' AND x.date_received::text=p->>'dateReceived'
 AND x.delivery_date::text=p->>'deliveryDate' AND x.company=p->>'company'
 AND x.industry=p->>'industry' AND x.account_manager=p->>'accountManager'
 AND x.buyer_in_charge=p->>'buyerInCharge' AND x.end_user_in_charge=p->>'endUserInCharge'
 AND x.currency=p->>'currency' AND x.po_amount::numeric=(p->>'poAmount')::numeric
 AND x.vat_rate::numeric=(p->>'vatRate')::numeric AND x.vat_classification=p->>'vatClassification'
 AND x.procurement_expenses::numeric=(p->>'procurementExpenses')::numeric
 AND x.status=p->>'status' AND x.notes=p->>'notes') THEN
 RAISE EXCEPTION '17-field native table update round-trip failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_registry x WHERE x.id=r.id
 AND x.po_number=p->>'poNumber' AND x.client_name=p->>'clientName'
 AND x.po_date::text=p->>'poDate' AND x.date_received::text=p->>'dateReceived'
 AND x.delivery_date::text=p->>'deliveryDate' AND x.company=p->>'company'
 AND x.industry=p->>'industry' AND x.account_manager=p->>'accountManager'
 AND x.buyer_in_charge=p->>'buyerInCharge' AND x.end_user_in_charge=p->>'endUserInCharge'
 AND x.currency=p->>'currency' AND x.po_amount::numeric=(p->>'poAmount')::numeric
 AND x.vat_rate::numeric=(p->>'vatRate')::numeric AND x.vat_classification=p->>'vatClassification'
 AND x.procurement_expenses::numeric=(p->>'procurementExpenses')::numeric
 AND x.status=p->>'status' AND x.notes=p->>'notes') THEN
 RAISE EXCEPTION '17-field standard registry update round-trip failed'; END IF;
 -- Characterize direct RPC precision without changing the financial policy.
 BEGIN
  updated:=public.order_intake_update_details(r.id,'{"poAmount":"100.005","vatRate":"12","vatClassification":"VATable"}',updated.revision);
  RAISE NOTICE 'Native precision boundary: amount=%, exclusive=%, VAT=%, profit=%',updated.po_amount,updated.vat_exclusive_amount,updated.vat_amount,updated.gross_profit;
  IF updated.po_amount IS DISTINCT FROM updated.vat_exclusive_amount+updated.vat_amount OR updated.gross_profit IS DISTINCT FROM updated.vat_exclusive_amount-updated.procurement_expenses THEN RAISE EXCEPTION 'Native amount precision reconciliation failed'; END IF;
 EXCEPTION WHEN invalid_parameter_value OR check_violation OR numeric_value_out_of_range THEN
  RAISE NOTICE 'Native precision boundary rejected: %',SQLSTATE;
 END;
 FOREACH expense IN ARRAY ARRAY[5.004,5.005,5.006,5.014,5.015,5.016] LOOP
  updated:=public.order_intake_update_details(r.id,jsonb_build_object('poAmount','112.00','procurementExpenses',expense,'vatRate','12','vatClassification','VATable'),updated.revision);
  IF updated.procurement_expenses IS DISTINCT FROM round(expense,2) OR updated.vat_exclusive_amount IS DISTINCT FROM 100.00 OR updated.vat_amount IS DISTINCT FROM 12.00 OR updated.gross_profit IS DISTINCT FROM 100.00-round(expense,2) THEN
   RAISE EXCEPTION 'Expense precision regression: %',expense;
  END IF;
 END LOOP;
 RAISE NOTICE 'Six expense precision cases PASS';
 h:=public.order_intake_legacy_update_details('10000000-0000-4000-8000-000000000004',1,'{"vat_rate":"0","vat_classification":"Zero-rated"}'::jsonb);
 IF h.vat_classification IS DISTINCT FROM 'Zero-rated' OR h.po_amount IS DISTINCT FROM '112.123' OR h.procurement_expenses IS DISTINCT FROM '40.00' THEN RAISE EXCEPTION 'Historical classification or reported value preservation failed'; END IF;
 h:=public.order_intake_legacy_update_details(h.id,h.revision,'{"vat_classification":"VAT-exempt"}'::jsonb);
 IF h.vat_classification IS DISTINCT FROM 'VAT-exempt' OR h.vat_rate IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Historical exempt readback failed'; END IF;
 h:=public.order_intake_legacy_update_details(h.id,h.revision,'{"po_amount":"112.12345"}'::jsonb);
 IF h.po_amount IS DISTINCT FROM '112.12345' THEN RAISE EXCEPTION 'Fractional historical correction failed'; END IF;
END $test$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT payload #>> '{values,poAmount}' FROM public.order_intake_legacy_orders WHERE source_key='synthetic-vat-legacy') IS DISTINCT FROM '112.123' THEN RAISE EXCEPTION 'Original historical source changed'; END IF;
END $$;
ROLLBACK;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.order_intake_orders WHERE po_number='PO-VAT-NATIVE') OR EXISTS(SELECT 1 FROM public.order_intake_legacy_orders WHERE source_key='synthetic-vat-legacy') THEN RAISE EXCEPTION 'Fixture rollback failed'; END IF;
END $$;
