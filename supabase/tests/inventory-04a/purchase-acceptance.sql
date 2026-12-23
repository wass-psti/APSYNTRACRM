\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
  item uuid:='20000000-0000-4000-8000-000000000102';
  loc uuid:='20000000-0000-4000-8000-000000000034'; loc2 uuid:='20000000-0000-4000-8000-000000000031';
  supplier uuid:='20000000-0000-4000-8000-000000000024';
  p uuid:=gen_random_uuid(); c uuid; line1 uuid; line2 uuid; r jsonb; retry jsonb; data jsonb; receipt_data jsonb;
BEGIN
  r:=public.inventory_item_labels_v1(w,ARRAY['20000000-0000-4000-8000-000000000101'::uuid,item]);
  ASSERT jsonb_array_length(r->'records')=2;
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->>'id'='20000000-0000-4000-8000-000000000101');
  data:=jsonb_build_object('company_code','WASS','supplier_id',supplier,'order_number','QA-PURCHASE-01',
    'currency','PHP','order_date','2026-12-06','expected_date','2026-12-10',
    'lines',jsonb_build_array(jsonb_build_object('item_id',item,'location_id',loc,'quantity','3.125','unit_price','17.2500'),
      jsonb_build_object('item_id',item,'location_id',loc2,'quantity','2.000','unit_price','17.2500')));
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),gen_random_uuid(),'create',NULL,data||jsonb_build_object('supplier_po_id',gen_random_uuid()));
    RAISE EXCEPTION 'Unverified supplier source accepted';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'create',NULL,data);
  ASSERT r->'record'->>'status'='draft' AND jsonb_array_length(r->'record'->'lines')=2;
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'edit',1,data||'{"expected_date":"2026-12-11"}');
  ASSERT r->'record'->>'expected_date'='2026-12-11';
  line1:=(r->'record'->'lines'->0->>'id')::uuid;line2:=(r->'record'->'lines'->1->>'id')::uuid;
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'submit',2);
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'confirm',3);
  -- The first receipt line succeeds internally; the invalid second line must roll it back.
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'receive',4,jsonb_build_object('delivery_reference','QA-ROLLBACK',
      'lines',jsonb_build_array(jsonb_build_object('line_id',line1,'quantity','1'),jsonb_build_object('line_id',line2,'quantity','99'))));
    RAISE EXCEPTION 'Overreceipt accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_purchases_v1(w,'WASS');
  ASSERT r->'records'->0->'lines'->0->>'received'='0.000';
  ASSERT (public.inventory_purchase_metrics_v1(w,'WASS')->'summary'->>'openOrders')::int=1;
  ASSERT (public.inventory_purchase_metrics_v1(w,'WASS')->>'incomingItems')::int=1;
  c:=gen_random_uuid();
  receipt_data:=jsonb_build_object('delivery_reference','QA-DELIVERY-01','lines',jsonb_build_array(jsonb_build_object('line_id',line1,'quantity','1.125')));
  r:=public.inventory_purchase_command_v1(w,c,p,'receive',4,receipt_data);
  retry:=public.inventory_purchase_command_v1(w,c,p,'receive',4,receipt_data);
  ASSERT r=retry AND r->'record'->>'status'='partially_received';
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'receive',5,receipt_data);
    RAISE EXCEPTION 'Duplicate delivery accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'cancel',5);
    RAISE EXCEPTION 'Received purchase cancelled';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'receive',5,jsonb_build_object('delivery_reference','QA-DELIVERY-02',
    'lines',jsonb_build_array(jsonb_build_object('line_id',line1,'quantity','2'),jsonb_build_object('line_id',line2,'quantity','2'))));
  ASSERT r->'record'->>'status'='received';
  ASSERT r->'record'->'lines'->0->>'received'='3.125' AND r->'record'->'lines'->1->>'received'='2.000';
  ASSERT jsonb_array_length(public.inventory_purchases_v1(w,'PSTI')->'records')=0;
  ASSERT (public.inventory_purchase_metrics_v1(w,'WASS')->'summary'->>'openOrders')::int=0;
  r:=public.inventory_purchase_history_v1(w,p,NULL,1);
  ASSERT jsonb_array_length(r->'records')=1 AND r->>'nextCursor' IS NOT NULL;
  retry:=public.inventory_purchase_history_v1(w,p,(r->>'nextCursor')::uuid,1);
  ASSERT jsonb_array_length(retry->'records')=1 AND retry->>'nextCursor' IS NULL;
  ASSERT r->'records'->0->>'command_id'<>retry->'records'->0->>'command_id';

  -- A second order is partially delivered and then the remaining obligation closes.
  p:=gen_random_uuid();
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'create',NULL,data||'{"order_number":"QA-PURCHASE-CLOSE"}');
  line1:=(r->'record'->'lines'->0->>'id')::uuid;
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'submit',1);
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'confirm',2);
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'receive',3,jsonb_build_object('delivery_reference','QA-CLOSE-DELIVERY',
    'lines',jsonb_build_array(jsonb_build_object('line_id',line1,'quantity','0.125'))));
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'close_remainder',4,'{"reason":""}');
    RAISE EXCEPTION 'Empty closeout reason accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  r:=public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'close_remainder',4,'{"reason":"Supplier cannot deliver remaining quantities"}');
  ASSERT r->'record'->>'status'='closed_partial' AND r->'record'->>'close_reason'='Supplier cannot deliver remaining quantities';
  ASSERT r->'record'->'lines'->0->>'received'='0.125' AND r->'record'->'lines'->0->>'quantity'='3.125';
  ASSERT (public.inventory_purchase_metrics_v1(w,'WASS')->'summary'->>'openOrders')::int=0;
  ASSERT (public.inventory_purchase_metrics_v1(w,'WASS')->>'incomingItems')::int=0;
  BEGIN
    PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),p,'receive',5,jsonb_build_object('delivery_reference','QA-LATE',
      'lines',jsonb_build_array(jsonb_build_object('line_id',line1,'quantity','1'))));
    RAISE EXCEPTION 'Closed purchase allowed receiving';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  ASSERT jsonb_array_length(public.inventory_purchase_history_v1(w,p)->'records')=1;
END $$;
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM inventory.purchase_receipts)=3;
  ASSERT (SELECT count(*) FROM inventory.purchase_receipt_lines)=4;
  ASSERT (SELECT sum(quantity) FROM inventory.purchase_receipt_lines)=5.250;
  ASSERT (SELECT sum(delta) FROM inventory.stock_movements WHERE reason='Purchase receipt')=5.250;
  ASSERT (SELECT count(*) FROM inventory.stock_movements WHERE reason='Purchase receipt')=4;
  ASSERT NOT EXISTS(SELECT 1 FROM inventory.stock_balances b WHERE b.on_hand<>
    coalesce((SELECT sum(m.delta) FROM inventory.stock_movements m WHERE m.workspace_id=b.workspace_id AND m.company_code=b.company_code
      AND m.item_id=b.item_id AND m.location_id=b.location_id),0));
END $$;
ROLLBACK;
SELECT 'CP_INV_04A_PURCHASE_SQL_PASS';
