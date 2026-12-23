-- Exact disposable replay, after single-document and metrics tests.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
  src uuid:='20000000-0000-4000-8000-000000000102'; dst uuid:='20000000-0000-4000-8000-000000000103';
  sl uuid:='20000000-0000-4000-8000-000000000034'; dl uuid:='20000000-0000-4000-8000-000000000035';
  src2 uuid:=gen_random_uuid(); dst2 uuid:=gen_random_uuid();
  batch uuid:=gen_random_uuid(); bad uuid:=gen_random_uuid(); req uuid:=gen_random_uuid();
  p jsonb; p2 jsonb; r jsonb; l1 uuid; l2 uuid; c uuid; receipt jsonb; master jsonb;
BEGIN
  master:=jsonb_build_object('company_code','WASS','sku','QA-BATCH-2','name','Batch line 2',
    'category_id','20000000-0000-4000-8000-000000000022','unit_id','20000000-0000-4000-8000-000000000023',
    'default_location_id',sl,'minimum_quantity',0);
  PERFORM public.inventory_save_item_v1(w,src2,NULL,master);
  PERFORM public.inventory_save_item_v1(w,dst2,NULL,master||jsonb_build_object('company_code','PSTI','default_location_id',dl));
  PERFORM public.inventory_post_movement_v1(w,gen_random_uuid(),'WASS',src2,sl,'receive',5,'Batch fixture');
  p:=jsonb_build_object('source_company','WASS','source_item',src,'source_location',sl,
    'destination_company','PSTI','destination_item',dst,'destination_location',dl,'quantity','1.000');
  p2:=p||jsonb_build_object('source_item',src2,'destination_item',dst2,'quantity','2.000');
  -- Failure on line 2 must roll back reservation for line 1.
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),bad,'transfer','create',NULL,
    jsonb_build_object('lines',jsonb_build_array(p,p2||'{"quantity":"99.000"}')));
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),bad,'transfer','submit',1);
  BEGIN
    PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),bad,'transfer','approve',2);
    RAISE EXCEPTION 'Insufficient line accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  ASSERT public.inventory_stock_detail_v1(w,'WASS',src)->'balances'->0->>'reserved'='0.000';
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),bad,'transfer','cancel',2);
  c:=gen_random_uuid();
  r:=public.inventory_batch_command_v1(w,c,batch,'transfer','create',NULL,jsonb_build_object('lines',jsonb_build_array(p,p2)));
  receipt:=public.inventory_batch_command_v1(w,c,batch,'transfer','create',NULL,jsonb_build_object('lines',jsonb_build_array(p,p2)));
  ASSERT r=receipt AND jsonb_array_length(r->'record'->'lines')=2;
  l1:=(r->'record'->'lines'->0->>'id')::uuid; l2:=(r->'record'->'lines'->1->>'id')::uuid;
  BEGIN
    PERFORM public.inventory_transfer_command_v1(w,gen_random_uuid(),l1,'submit',1);
    RAISE EXCEPTION 'Direct batch child mutation accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  ASSERT (public.inventory_metrics_v1(w,'WASS')->>'openTransfers')::int=1;
  ASSERT jsonb_array_length(public.inventory_documents_v1(w,'transfer','WASS')->'records')=2;
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),batch,'transfer','submit',1);
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),batch,'transfer','approve',2);
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),batch,'transfer','dispatch',3);
  r:=public.inventory_batch_command_v1(w,gen_random_uuid(),batch,'transfer','receive',4,jsonb_build_object('line_id',l1,'quantity','1'));
  ASSERT r->'record'->>'status'='partially_received';
  r:=public.inventory_batch_command_v1(w,gen_random_uuid(),batch,'transfer','receive',5,jsonb_build_object('line_id',l2,'quantity','2'));
  ASSERT r->'record'->>'status'='received';
  ASSERT public.inventory_stock_detail_v1(w,'PSTI',dst2)->'balances'->0->>'on_hand'='2.000';
  p:=jsonb_build_object('company_code','WASS','item_id',src,'location_id',sl,'department','IT','purpose','Batch acceptance','quantity','1');
  p2:=p||jsonb_build_object('item_id',src2,'quantity','2');
  r:=public.inventory_batch_command_v1(w,gen_random_uuid(),req,'requisition','create',NULL,jsonb_build_object('lines',jsonb_build_array(p,p2)));
  l1:=(r->'record'->'lines'->0->>'id')::uuid;l2:=(r->'record'->'lines'->1->>'id')::uuid;
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),req,'requisition','approve',1);
  r:=public.inventory_batch_command_v1(w,gen_random_uuid(),req,'requisition','issue',2,jsonb_build_object('line_id',l1,'quantity','1'));
  ASSERT r->'record'->>'status'='partially_issued';
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),req,'requisition','issue',3,jsonb_build_object('line_id',l2,'quantity','2'));
  PERFORM public.inventory_batch_command_v1(w,gen_random_uuid(),req,'requisition','return',4,jsonb_build_object('line_id',l1,'quantity','1'));
  r:=public.inventory_batch_command_v1(w,gen_random_uuid(),req,'requisition','return',5,jsonb_build_object('line_id',l2,'quantity','2'));
  ASSERT r->'record'->>'status'='returned';
  ASSERT jsonb_array_length(public.inventory_batches_v1(w,'transfer','PSTI')->'records')=2;
  ASSERT jsonb_array_length(public.inventory_batches_v1(w,'requisition','PSTI')->'records')=0;
END $$;
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT sum(reserved) FROM inventory.stock_balances)=0;
  ASSERT NOT EXISTS(SELECT 1 FROM inventory.stock_balances b WHERE b.on_hand <>
    coalesce((SELECT sum(m.delta) FROM inventory.stock_movements m WHERE m.workspace_id=b.workspace_id
      AND m.company_code=b.company_code AND m.item_id=b.item_id AND m.location_id=b.location_id),0));
END $$;
ROLLBACK;
SELECT 'CP_INV_03A_BATCH_SQL_PASS';
