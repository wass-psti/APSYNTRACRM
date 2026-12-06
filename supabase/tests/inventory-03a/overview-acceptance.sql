-- Exact disposable replay only, after document lifecycle tests.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 src uuid:='20000000-0000-4000-8000-000000000102';dst uuid:='20000000-0000-4000-8000-000000000103';
 sl uuid:='20000000-0000-4000-8000-000000000034';dl uuid:='20000000-0000-4000-8000-000000000035';
 t uuid:=gen_random_uuid(); r jsonb;
BEGIN
  r:=public.inventory_stock_overview_v1(w,ARRAY[src,dst],'WASS');
  ASSERT jsonb_array_length(r->'records')=1 AND r->'records'->0->>'item_id'=src::text;
  ASSERT r->'records'->0->>'on_hand'='8.875';
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'create',NULL,
    jsonb_build_object('source_company','WASS','source_item',src,'source_location',sl,'destination_company','PSTI',
    'destination_item',dst,'destination_location',dl,'quantity','2'));
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'submit',1);
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'approve',2);
  r:=public.inventory_stock_overview_v1(w,ARRAY[src],'WASS');
  ASSERT r->'records'->0->>'reserved'='2.000' AND r->'records'->0->>'available'='6.875';
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'dispatch',3);
  r:=public.inventory_stock_overview_v1(w,ARRAY[src,dst],NULL);
  ASSERT r->'records'->0->>'outbound_in_transit'='2.000' AND r->'records'->1->>'inbound_in_transit'='2.000';
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'receive',4,'{"quantity":"1"}');
  r:=public.inventory_stock_overview_v1(w,ARRAY[src,dst],NULL);
  ASSERT r->'records'->0->>'outbound_in_transit'='1.000' AND r->'records'->1->>'inbound_in_transit'='1.000';
  ASSERT r->'records'->1->>'on_hand'='5.125';
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'receive',5,'{"quantity":"1"}');
  r:=public.inventory_stock_overview_v1(w,ARRAY[src,dst],NULL);
  ASSERT r->'records'->0->>'outbound_in_transit'='0.000' AND r->'records'->1->>'inbound_in_transit'='0.000';
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'CP_INV_03A_OVERVIEW_SQL_PASS';
