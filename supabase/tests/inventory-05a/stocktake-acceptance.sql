\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; i uuid:='20000000-0000-4000-8000-000000000102';
  loc uuid:='20000000-0000-4000-8000-000000000034'; u uuid; d jsonb; b jsonb; r jsonb; retry jsonb;
  c uuid:=gen_random_uuid(); req uuid:=gen_random_uuid(); observed numeric; v bigint; count_after numeric; q jsonb;
BEGIN
  q:=public.inventory_snapshot_v1(w,'WASS',NULL,50,true);
  SELECT (x->>'unit_id')::uuid INTO u FROM jsonb_array_elements(q->'items') x WHERE x->>'id'=i::text;
  ASSERT u IS NOT NULL;
  d:=public.inventory_stock_detail_v1(w,'WASS',i);
  SELECT x INTO b FROM jsonb_array_elements(d->'balances') x WHERE x->>'location_id'=loc::text;
  observed:=coalesce((b->>'on_hand')::numeric,0);v:=coalesce((b->>'version')::bigint,0);
  count_after:=observed+1.125;
  r:=public.inventory_stocktake_command_v1(w,c,'WASS',i,loc,u,v,count_after,'QA count adjustment');
  ASSERT r->>'adjustment'='1.125' AND (r->>'version')::bigint=v+1 AND r->>'movementId' IS NOT NULL;
  retry:=public.inventory_stocktake_command_v1(w,c,'WASS',i,loc,u,v,count_after,'QA count adjustment');
  ASSERT r=retry;
  BEGIN
    PERFORM public.inventory_stocktake_command_v1(w,gen_random_uuid(),'WASS',i,loc,u,v,count_after,'QA stale count');
    RAISE EXCEPTION 'Stale physical count accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_stocktake_command_v1(w,gen_random_uuid(),'WASS',i,loc,u,v+1,count_after,'QA no variance');
  ASSERT r->>'adjustment'='0.000' AND r->>'movementId' IS NULL AND (r->>'version')::bigint=v+1;
  PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),req,'create',NULL,
    jsonb_build_object('company_code','WASS','item_id',i,'location_id',loc,'department','Fixture IT','purpose','Stocktake reserve test','quantity','1.000'));
  PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),req,'approve',1);
  d:=public.inventory_stock_detail_v1(w,'WASS',i);
  SELECT x INTO b FROM jsonb_array_elements(d->'balances') x WHERE x->>'location_id'=loc::text;
  ASSERT (b->>'reserved')::numeric>=1;
  BEGIN
    PERFORM public.inventory_stocktake_command_v1(w,gen_random_uuid(),'WASS',i,loc,u,(b->>'version')::bigint,0,'QA below reservation');
    RAISE EXCEPTION 'Physical count consumed reserved stock';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  PERFORM public.inventory_requisition_command_v1(w,gen_random_uuid(),req,'cancel',2);
  r:=public.inventory_report_v1(w,'stocktakes','WASS');
  ASSERT jsonb_array_length(r->'records')=2;
END $$;
RESET ROLE;
DO $$ BEGIN
  ASSERT (SELECT count(*) FROM inventory.stocktakes)=2;
  ASSERT (SELECT count(*) FROM inventory.stocktakes WHERE movement_id IS NOT NULL)=1;
  ASSERT (SELECT count(*) FROM inventory.stock_movements WHERE reason='Physical count: QA count adjustment' AND kind='adjust')=1;
  ASSERT NOT EXISTS(SELECT 1 FROM inventory.stocktakes t JOIN inventory.stock_movements m ON m.id=t.movement_id
    WHERE t.adjustment<>m.delta OR t.counted_quantity<>m.after_quantity OR t.observed_quantity<>m.before_quantity);
END $$;
ROLLBACK;
SELECT 'CP_INV_05A_STOCKTAKE_SQL_PASS';
