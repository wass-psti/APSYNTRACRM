\set ON_ERROR_STOP on
BEGIN;
SET LOCAL plpgsql.check_asserts=on;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"20000000-0000-4000-8000-000000000001","role":"authenticated","session_id":"20000000-0000-4000-8000-000000000011"}',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; r jsonb; next_page jsonb; k text;
  d date:=(now() AT TIME ZONE 'Asia/Manila')::date; row_count integer;
BEGIN
  FOREACH k IN ARRAY ARRAY['stock','purchases','receipts','transfers','requisitions','categories','replenishment'] LOOP
    r:=public.inventory_report_v1(w,k,NULL,NULL,NULL,NULL,1);
    ASSERT r->>'kind'=k AND jsonb_array_length(r->'records')<=1;
    IF r->>'nextCursor' IS NOT NULL THEN
      next_page:=public.inventory_report_v1(w,k,NULL,NULL,NULL,r->>'nextCursor',1);
      ASSERT jsonb_array_length(next_page->'records')=1 AND next_page->'records'->0->>'key'>r->>'nextCursor';
    END IF;
  END LOOP;
  r:=public.inventory_report_v1(w,'purchases','WASS');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->'cells'->>0='QA-PURCHASE-RACE'
    AND x->'cells'->>11='2.000' AND x->'cells'->>12='0.000');
  ASSERT NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.inventory_report_v1(w,'purchases','PSTI')->'records') x
    WHERE x->>'company'<>'PSTI');
  r:=public.inventory_report_v1(w,'receipts','WASS');
  ASSERT EXISTS(SELECT 1 FROM jsonb_array_elements(r->'records') x WHERE x->'cells'->>0='QA-PURCHASE-RACE'
    AND x->'cells'->>9='2.000' AND x->'cells'->>10='10.0000' AND x->'cells'->>11='PHP');
  r:=public.inventory_report_v1(w,'movements','WASS',d,d);
  ASSERT jsonb_array_length(r->'records')>0;
  r:=public.inventory_report_v1(w,'historical','WASS',NULL,d);
  ASSERT jsonb_array_length(r->'records')>0;
  ASSERT jsonb_array_length(public.inventory_report_v1(w,'historical','WASS',NULL,'1900-01-01')->'records')=0;
  r:=public.inventory_operational_summary_v1(w,'WASS');
  ASSERT jsonb_array_length(r->'months')=6;
  ASSERT r->'months'->5->>'month'=to_char(d,'YYYY-MM');
  ASSERT (r->'frequency'->>'none')::int+(r->'frequency'->>'occasional')::int+(r->'frequency'->>'frequent')::int=(r->>'activeCount')::int;
  ASSERT (SELECT coalesce(sum((x->>'count')::int),0) FROM jsonb_array_elements(r->'categories') x)=(r->>'activeCount')::int;
  ASSERT (r->'months'->5->>'received')::int>0;
  r:=public.inventory_report_v1(w,'activity','WASS',d,d);
  ASSERT jsonb_array_length(r->'records')=1 AND (r->'records'->0->'cells'->>2)::int>0;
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
DO $$
BEGIN
  ASSERT NOT has_function_privilege('anon','public.inventory_report_v1(uuid,text,text,date,date,text,integer)','EXECUTE');
  ASSERT NOT EXISTS(SELECT 1 FROM inventory.stock_balances b WHERE b.on_hand<>coalesce((SELECT sum(m.delta)
    FROM inventory.stock_movements m WHERE m.workspace_id=b.workspace_id AND m.company_code=b.company_code AND m.item_id=b.item_id AND m.location_id=b.location_id),0));
END $$;
ROLLBACK;
SELECT 'CP_INV_05A_REPORT_SQL_PASS';
