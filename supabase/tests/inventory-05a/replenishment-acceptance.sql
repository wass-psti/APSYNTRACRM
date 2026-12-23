\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; i uuid:='20000000-0000-4000-8000-000000000102';
  r jsonb; retry jsonb; row jsonb; v bigint; min_qty numeric; projected numeric; reorder numeric; maximum numeric; cmd uuid:=gen_random_uuid();
BEGIN
  r:=public.inventory_replenishment_policy_v1(w,'WASS',i);
  ASSERT r->>'version'='0' AND r->>'reorder' IS NULL;
  v:=(r->>'itemVersion')::bigint; min_qty:=(r->>'minimum')::numeric;
  SELECT x INTO row FROM jsonb_array_elements(public.inventory_report_v1(w,'replenishment','WASS')->'records') x WHERE x->>'key'=i::text;
  projected:=(row->'cells'->>8)::numeric;reorder:=greatest(min_qty,projected)+1;maximum:=reorder+5;
  r:=public.inventory_set_replenishment_policy_v1(w,cmd,'WASS',i,v,0,reorder,maximum);
  ASSERT r->>'version'='1' AND (r->>'valid')::boolean;
  retry:=public.inventory_set_replenishment_policy_v1(w,cmd,'WASS',i,v,0,reorder,maximum);ASSERT r=retry;
  SELECT x INTO row FROM jsonb_array_elements(public.inventory_report_v1(w,'replenishment','WASS')->'records') x WHERE x->>'key'=i::text;
  ASSERT (row->'cells'->>11)::numeric=maximum-projected AND row->'cells'->>13='Reorder point reached';
  BEGIN
    PERFORM public.inventory_set_replenishment_policy_v1(w,gen_random_uuid(),'WASS',i,v,0,reorder,maximum);
    RAISE EXCEPTION 'Stale policy overwrite accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    PERFORM public.inventory_set_replenishment_policy_v1(w,gen_random_uuid(),'WASS',i,v,1,reorder,0);
    RAISE EXCEPTION 'Invalid threshold sequence accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  r:=public.inventory_set_replenishment_policy_v1(w,gen_random_uuid(),'WASS',i,v,1,NULL,NULL);
  ASSERT r->>'version'='2' AND r->>'maximum' IS NULL AND NOT (r->>'valid')::boolean;
  SELECT x INTO row FROM jsonb_array_elements(public.inventory_report_v1(w,'replenishment','WASS')->'records') x WHERE x->>'key'=i::text;
  ASSERT row->'cells'->>11='Not calculated';
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'CP_INV_05A_REPLENISHMENT_SQL_PASS';
