-- Disposable exact replay only, after document acceptance.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000012"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; r jsonb;
BEGIN
  r:=public.inventory_metrics_v1(w,'WASS');
  ASSERT r->>'contract'='inventory-metrics-v1';
  ASSERT r->>'companyCode'='WASS';
  ASSERT (r->'summary'->>'activeItems')::int=1;
  ASSERT (r->'summary'->>'inStock')::int=1;
  ASSERT (r->'summary'->>'reservedItems')::int=0;
  ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'recent') m WHERE m->>'company_code'<>'WASS');
  r:=public.inventory_metrics_v1(w,'PSTI');
  ASSERT (r->'summary'->>'activeItems')::int=1;
  ASSERT (r->'summary'->>'inStock')::int=1;
  ASSERT (r->>'openTransfers')::int=0 AND (r->>'openRequisitions')::int=0;
  ASSERT jsonb_array_length(r->'recent')=2;
  r:=public.inventory_metrics_v1(w);
  ASSERT (r->'summary'->>'activeItems')::int=2 AND (r->'summary'->>'inStock')::int=2;
  ASSERT jsonb_array_length(r->'recent')<=10;
END $$;
RESET ROLE;
ROLLBACK;
SELECT 'CP_INV_03A_METRICS_SQL_PASS';
