-- Disposable exact replay only; follows the movement and concurrency acceptance.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
  src uuid:='20000000-0000-4000-8000-000000000102'; dst uuid:='20000000-0000-4000-8000-000000000103';
  sl uuid:='20000000-0000-4000-8000-000000000034'; dl uuid:='20000000-0000-4000-8000-000000000035';
  t uuid:='40000000-0000-4000-8000-000000000001'; q uuid:='40000000-0000-4000-8000-000000000002';
  c uuid; r jsonb; retry jsonb; p jsonb;
BEGIN
  PERFORM public.inventory_post_movement_v1(w,gen_random_uuid(),'WASS',src,sl,'receive',10,'Transfer/requisition fixture');
  p:=jsonb_build_object('source_company','WASS','source_item',src,'source_location',sl,
    'destination_company','PSTI','destination_item',dst,'destination_location',dl,'quantity','4.125');
  r:=public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'create',NULL,p);
  ASSERT r->'record'->>'status'='draft';
  r:=public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'submit',1);
  ASSERT r->'record'->>'status'='requested';
  r:=public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'approve',2);
  ASSERT r->'record'->>'status'='approved';
  ASSERT public.inventory_stock_detail_v1(w,'WASS',src)->'balances'->0->>'reserved'='4.125';
  BEGIN
    PERFORM public.inventory_post_movement_v1(w,gen_random_uuid(),'WASS',src,sl,'issue',-9,'Over reserved');
    RAISE EXCEPTION 'Reserved stock consumed';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  c:=gen_random_uuid();
  r:=public.inventory_transfer_command_v1(w,c,t,'dispatch',3);
  retry:=public.inventory_transfer_command_v1(w,c,t,'dispatch',3);
  ASSERT r=retry AND r->'record'->>'status'='in_transit';
  BEGIN
    PERFORM public.inventory_archive_item_v1(w,dst,1);
    RAISE EXCEPTION 'In-transit destination archived';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'receive',4,'{"quantity":"2.125"}');
  ASSERT r->'record'->>'status'='partially_received';
  BEGIN
    PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'receive',5,'{"quantity":"3"}');
    RAISE EXCEPTION 'Excess receipt accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'receive',5,'{"quantity":"2"}');
  ASSERT r->'record'->>'status'='received';
  ASSERT public.inventory_stock_detail_v1(w,'PSTI',dst)->'balances'->0->>'on_hand'='4.125';
  ASSERT jsonb_array_length(public.inventory_documents_v1(w,'transfer','PSTI')->'records')=1;
  -- Reverse-direction transfer: reserve, cancel, release.
  r:=public.inventory_transfer_command_v1(w,gen_random_uuid(),gen_random_uuid(),'create',NULL,
    jsonb_build_object('source_company','PSTI','source_item',dst,'source_location',dl,
    'destination_company','WASS','destination_item',src,'destination_location',sl,'quantity',1));
  t:=(r->'record'->>'id')::uuid;
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'submit',1);
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'approve',2);
  PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),t,'cancel',3);
  ASSERT public.inventory_stock_detail_v1(w,'PSTI',dst)->'balances'->0->>'reserved'='0.000';
  -- Requisition: approved reserve, partial issue, return, full issue and full return.
  r:=public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'create',NULL,
    jsonb_build_object('company_code','WASS','item_id',src,'location_id',sl,'department','Fixture IT','purpose','Acceptance','quantity','3.500'));
  ASSERT r->'record'->>'status'='requested';
  PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'approve',1);
  r:=public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'issue',2,'{"quantity":"1.500"}');
  ASSERT r->'record'->>'status'='partially_issued';
  PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'return',3,'{"quantity":"0.500"}');
  PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'issue',4,'{"quantity":"2.000"}');
  BEGIN
    PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'return',5,'{"quantity":"3.001"}');
    RAISE EXCEPTION 'Excess return accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_requisition_command_v1(w,gen_random_uuid(),q,'return',5,'{"quantity":"3.000"}');
  ASSERT r->'record'->>'status'='returned';
  ASSERT jsonb_array_length(public.inventory_documents_v1(w,'requisition','PSTI')->'records')=0;
  ASSERT jsonb_array_length(public.inventory_documents_v1(w,'requisition','WASS')->'records')=1;
END $$;
RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT sum(on_hand) FROM inventory.stock_balances)=13;
  ASSERT (SELECT sum(reserved) FROM inventory.stock_balances)=0;
  ASSERT NOT EXISTS(SELECT 1 FROM inventory.stock_balances b WHERE b.on_hand <>
    coalesce((SELECT sum(m.delta) FROM inventory.stock_movements m WHERE m.workspace_id=b.workspace_id
      AND m.company_code=b.company_code AND m.item_id=b.item_id AND m.location_id=b.location_id),0));
END $$;
COMMIT;
SELECT 'CP_INV_03A_DOCUMENT_SQL_PASS';
