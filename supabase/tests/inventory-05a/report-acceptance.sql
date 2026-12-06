\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE
  w uuid:='00000000-0000-4000-8000-000000000001';
  purchase_id uuid:='53000000-0000-4000-8000-000000000001';
  line_id uuid;
BEGIN
  -- This receipt is intentionally posted after the 05A snapshot trigger exists.
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),purchase_id,'create',NULL,
    jsonb_build_object(
      'company_code','WASS','supplier_id','20000000-0000-4000-8000-000000000024',
      'order_number','QA-PURCHASE-SNAPSHOT','currency','PHP',
      'order_date','2026-12-06','expected_date','2026-12-10',
      'lines',jsonb_build_array(jsonb_build_object(
        'item_id','20000000-0000-4000-8000-000000000102',
        'location_id','20000000-0000-4000-8000-000000000034',
        'quantity','1.000','unit_price','10.0000'
      ))
    ));
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),purchase_id,'submit',1,'{}'::jsonb);
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),purchase_id,'confirm',2,'{}'::jsonb);
  SELECT id INTO line_id FROM inventory.purchase_lines
    WHERE workspace_id=w AND order_id=purchase_id;
  IF line_id IS NULL THEN RAISE EXCEPTION 'Post-migration receipt fixture line was not created'; END IF;
  PERFORM public.inventory_purchase_command_v1(w,gen_random_uuid(),purchase_id,'receive',3,
    jsonb_build_object(
      'delivery_reference','QA-SNAPSHOT-05A',
      'lines',jsonb_build_array(jsonb_build_object('line_id',line_id,'quantity','1.000'))
    ));
END $$;
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; r jsonb; next_page jsonb; k text;
  d date:=(now() AT TIME ZONE 'Asia/Manila')::date; row_count integer;
BEGIN
  FOREACH k IN ARRAY ARRAY['stock','purchases','receipts','transfers','requisitions','categories','replenishment','stocktakes'] LOOP
    r:=public.inventory_report_v1(w,k,NULL,NULL,NULL,NULL,1);
    ASSERT r->>'kind'=k AND jsonb_array_length(r->'records')<=1, 'First report page failed for '||k||': '||coalesce(r::text,'NULL');
    IF r->>'nextCursor' IS NOT NULL THEN
      next_page:=public.inventory_report_v1(w,k,NULL,NULL,NULL,r->>'nextCursor',1);
      ASSERT jsonb_array_length(next_page->'records')=1 AND next_page->'records'->0->>'key'>r->>'nextCursor', 'Next report page failed for '||k||': '||coalesce(next_page::text,'NULL')||' cursor='||coalesce(r->>'nextCursor','NULL');
    END IF;
  END LOOP;
  r:=public.inventory_report_v1(w,'purchases','WASS');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->'cells'->>0='QA-PURCHASE-RACE'
    AND x->'cells'->>11='2.000' AND x->'cells'->>12='0.000'), 'WASS purchase projection omitted received/outstanding quantities';
  ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.inventory_report_v1(w,'purchases','PSTI')->'records') x
    WHERE x->>'company'<>'PSTI'), 'PSTI purchase report leaked another company';
  r:=public.inventory_report_v1(w,'movements','WASS',d,d);
  ASSERT jsonb_array_length(r->'records')>0, 'Movement report had no records for PHT date '||d;
  r:=public.inventory_report_v1(w,'historical','WASS',NULL,d);
  ASSERT jsonb_array_length(r->'records')>0, 'Historical report had no records for PHT date '||d;
  ASSERT jsonb_array_length(public.inventory_report_v1(w,'historical','WASS',NULL,'1900-01-01')->'records')=0, 'Historical report returned rows before any activity';
  r:=public.inventory_operational_summary_v1(w,'WASS');
  ASSERT jsonb_array_length(r->'months')=6, 'Operational summary did not return six month slots';
  ASSERT r->'months'->5->>'month'=to_char(d,'YYYY-MM'), 'Operational summary final month is not current PHT month';
  ASSERT (r->'frequency'->>'none')::int+(r->'frequency'->>'occasional')::int+(r->'frequency'->>'frequent')::int=(r->>'activeCount')::int, 'Item frequency buckets do not reconcile to active count';
  ASSERT (SELECT coalesce(sum((x->>'count')::int),0) FROM jsonb_array_elements(r->'categories') x)=(r->>'activeCount')::int, 'Category counts do not reconcile to active count';
  ASSERT (r->'months'->5->>'received')::int>0, 'Current month receipt event missing from operational summary';
  r:=public.inventory_report_v1(w,'activity','WASS',d,d);
  ASSERT jsonb_array_length(r->'records')=1 AND (r->'records'->0->'cells'->>2)::int>0, 'Monthly activity report did not include the current receipt event';
  BEGIN
    PERFORM public.inventory_report_v1(w,'movements','WASS',d,NULL);
    RAISE EXCEPTION 'Unbounded movement filter accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.inventory_report_v1('00000000-0000-4000-8000-000000000002','stock');
    RAISE EXCEPTION 'Wrong workspace accepted';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END $$;
RESET ROLE;
UPDATE inventory.purchase_lines SET unit_price=99.0000 WHERE order_id IN (
  '52000000-0000-4000-8000-000000000001',
  '53000000-0000-4000-8000-000000000001'
);
INSERT INTO inventory.item_identifiers(workspace_id,company_code,item_id,kind,value) VALUES
 ('00000000-0000-4000-8000-000000000001','WASS','20000000-0000-4000-8000-000000000102','barcode','QA-BARCODE-05A'),
 ('00000000-0000-4000-8000-000000000001','WASS','20000000-0000-4000-8000-000000000102','qr','APSYNTRA-INV:WASS:QA-NATIVE-001')
ON CONFLICT (item_id,kind) DO UPDATE SET company_code=excluded.company_code,value=excluded.value;
SET LOCAL ROLE authenticated;
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; r jsonb;
BEGIN
  r:=public.inventory_report_v1(w,'purchases','WASS');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->'cells'->>0='QA-PURCHASE-RACE' AND x->'cells'->>14='99.0000'), 'Purchase report did not reflect the updated current order price';
  r:=public.inventory_report_v1(w,'receipts','WASS');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->'cells'->>0='QA-PURCHASE-SNAPSHOT'
    AND x->'cells'->>9='1.000' AND x->'cells'->>10='10.0000' AND x->'cells'->>11='PHP'), 'Post-migration receipt report failed to retain original receipt-time price/currency';
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->'cells'->>0='QA-PURCHASE-RACE'
    AND x->'cells'->>10='Not captured' AND x->'cells'->>11='Not captured'), 'Legacy receipt without a snapshot was incorrectly assigned a historical cost';
  r:=public.inventory_identifier_lookup_v1(w,'WASS','QA-BARCODE-05A');
  ASSERT jsonb_array_length(r->'records')=1 AND r->'records'->0->>'sku'='QA-NATIVE-001' AND NOT (r->>'truncated')::boolean, 'Barcode lookup did not find the exact WASS item';
  r:=public.inventory_identifier_lookup_v1(w,'PSTI','QA-BARCODE-05A');
  ASSERT jsonb_array_length(r->'records')=0, 'Identifier lookup crossed the WASS/PSTI company filter';
  r:=public.inventory_identifier_lookup_v1(w,NULL,'APSYNTRA-INV:WASS:QA-NATIVE-001');
  ASSERT jsonb_array_length(r->'records')=1 AND r->'records'->0->>'company_code'='WASS', 'QR payload did not resolve to its WASS item';
  BEGIN
    PERFORM public.inventory_identifier_lookup_v1(w,'WASS','   ');
    RAISE EXCEPTION 'Blank identifier accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
END $$;
RESET ROLE;
DO $$
BEGIN
  ASSERT NOT has_function_privilege('anon','public.inventory_report_v1(uuid,text,text,date,date,text,integer)','EXECUTE'), 'Anonymous report execution unexpectedly available';
  ASSERT NOT has_function_privilege('anon','public.inventory_identifier_lookup_v1(uuid,text,text)','EXECUTE'), 'Anonymous identifier execution unexpectedly available';
  ASSERT (SELECT count(*) FROM inventory.purchase_receipt_cost_snapshots WHERE order_id='53000000-0000-4000-8000-000000000001')=1, 'Post-migration receipt cost snapshot missing or duplicated';
  ASSERT (SELECT count(*) FROM inventory.purchase_receipt_cost_snapshots WHERE order_id='52000000-0000-4000-8000-000000000001')=0, 'Legacy receipt was retroactively assigned a cost snapshot';
  ASSERT NOT has_table_privilege('authenticated','inventory.purchase_receipt_cost_snapshots','SELECT'), 'Receipt cost snapshot table unexpectedly exposed';
  ASSERT NOT EXISTS(SELECT 1 FROM inventory.stock_balances b WHERE b.on_hand<>coalesce((SELECT sum(m.delta)
    FROM inventory.stock_movements m WHERE m.workspace_id=b.workspace_id AND m.company_code=b.company_code AND m.item_id=b.item_id AND m.location_id=b.location_id),0)), 'Stock balance differs from movement ledger';
END $$;
ROLLBACK;
SELECT 'CP_INV_05A_REPORT_SQL_PASS';
SELECT 'CP_INV_05A_IDENTIFIER_SQL_PASS';
SELECT 'CP_INV_05A_RECEIPT_COST_SNAPSHOT_SQL_PASS';
