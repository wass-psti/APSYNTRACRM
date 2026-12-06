-- Disposable exact Inventory replay, after master-data acceptance.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
DO $$
BEGIN
  ASSERT NOT has_table_privilege('authenticated','inventory.stock_balances','UPDATE');
  ASSERT NOT has_table_privilege('authenticated','inventory.stock_movements','INSERT');
  ASSERT NOT has_function_privilege('anon','public.inventory_post_movement_v1(uuid,uuid,text,uuid,uuid,text,numeric,text,text)','EXECUTE');
END $$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
  i uuid:='20000000-0000-4000-8000-000000000102';
  l uuid:='20000000-0000-4000-8000-000000000034';
  c uuid:='30000000-0000-4000-8000-000000000001';
  r jsonb; retry jsonb; rejected uuid:='30000000-0000-4000-8000-000000000099';
BEGIN
  r:=public.inventory_post_movement_v1(w,c,'WASS',i,l,'receive',10.125,'Opening count');
  ASSERT r->>'after'='10.125' AND r->>'before'='0.000';
  retry:=public.inventory_post_movement_v1(w,c,'WASS',i,l,'receive',10.125,'Opening count');
  ASSERT retry=r;
  BEGIN
    PERFORM public.inventory_post_movement_v1(w,c,'WASS',i,l,'receive',11,'Opening count');
    RAISE EXCEPTION 'Conflicting command accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    PERFORM public.inventory_post_movement_v1(w,rejected,'WASS',i,l,'issue',-11,'Excess issue');
    RAISE EXCEPTION 'Negative stock accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    PERFORM public.inventory_post_movement_v1(w,rejected,'WASS',i,l,'receive',0.0001,'Bad precision');
    RAISE EXCEPTION 'Precision silently rounded';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.inventory_post_movement_v1(w,rejected,'WASS',i,'20000000-0000-4000-8000-000000000035','receive',1,'Wrong company location');
    RAISE EXCEPTION 'Wrong location accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.inventory_archive_item_v1(w,i,2);
    RAISE EXCEPTION 'Stocked item archived';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  r:=public.inventory_post_movement_v1(w,'30000000-0000-4000-8000-000000000002','WASS',i,l,'issue',-2.125,'Issue');
  ASSERT r->>'after'='8.000';
  r:=public.inventory_post_movement_v1(w,'30000000-0000-4000-8000-000000000003','WASS',i,l,'adjust',2,'Count correction');
  ASSERT r->>'after'='10.000';
  r:=public.inventory_stock_detail_v1(w,'WASS',i,NULL,2);
  ASSERT jsonb_array_length(r->'movements')=2 AND r->>'nextCursor' IS NOT NULL;
  ASSERT r->'balances'->0->>'on_hand'='10.000';
  r:=public.inventory_stock_detail_v1(w,'WASS',i,(r->>'nextCursor')::bigint,2);
  ASSERT jsonb_array_length(r->'movements')=1 AND r->>'nextCursor' IS NULL;
  ASSERT NOT (public.inventory_snapshot_v1(w)->>'transactionMetricsAvailable')::boolean;
END $$;
RESET ROLE;
DO $$
BEGIN
  ASSERT (SELECT count(*) FROM inventory.stock_movements)=3;
  ASSERT (SELECT count(*) FROM inventory.transaction_commands)=3;
  ASSERT (SELECT sum(delta) FROM inventory.stock_movements)=(SELECT sum(on_hand) FROM inventory.stock_balances);
END $$;
COMMIT;
SELECT 'CP_INV_03A_MOVEMENT_SQL_PASS';
