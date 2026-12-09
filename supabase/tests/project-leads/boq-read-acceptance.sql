\set ON_ERROR_STOP on
-- Earlier access acceptance deliberately changes the sales-estimator fixture.
-- Restore its original role only inside this test's enclosing rollback transaction.
UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; e uuid:='87000000-0000-4000-8000-000000000003'; p jsonb; i integer;
BEGIN
 IF public.project_leads_configuration_v1(w)->>'boqWorkspace' IS DISTINCT FROM 'true' OR public.project_leads_configuration_v1(w)->>'engineeringLifecycle' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Capabilities mismatch'; END IF;
 p:=public.project_leads_boq_v1(w,k,2,0);
 IF p->>'lineCount'<>'5' OR jsonb_array_length(p->'lines')<>2 OR p->'totals'->>'sellingTotal'<>'1026.00' OR p->'totals'->>'costTotal'<>'760.00' OR p->'totals'->>'marginTotal'<>'266.00' OR p->'totals'->>'marginPct'<>'25.93' OR p->'totals'->>'ready'<>'false' THEN RAISE EXCEPTION 'Original aggregate mismatch: %',p; END IF;
 p:=public.project_leads_boq_v1(w,k,25,0);
 IF p->'lines'->2->>'sellingTotal'<>'0.00' OR p->'lines'->3->>'pricingState'<>'PENDING_PRICE' OR p->'lines'->4->>'pricingState'<>'MISSING_FX' THEN RAISE EXCEPTION 'Zero/missing distinction failed'; END IF;
 IF p->'lines'->1->>'stalePrice'<>'true' OR p->'lines'->0->>'priceRecordedAt'<>'2026-12-01T00:00:00Z' THEN RAISE EXCEPTION 'Price age history lost'; END IF;
 p:=public.project_leads_boq_v1(w,e);
 IF p->>'lineCount'<>'0' OR p->'totals'->>'ready'<>'false' THEN RAISE EXCEPTION 'Empty lead mismatch'; END IF;
 FOR i IN 2..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_boq_v1(w,k);
  IF (p->'actor'->>'commercial')::boolean IS DISTINCT FROM (i=2) OR (p ? 'markupPct') IS DISTINCT FROM (i=2) OR ((p->'lines'->0) ? 'buyingPrice') IS DISTINCT FROM (i=2) OR ((p->'totals') ? 'costTotal') IS DISTINCT FROM (i=2) THEN RAISE EXCEPTION 'Original role projection mismatch'; END IF;
 END LOOP;
 BEGIN PERFORM public.project_leads_boq_v1(w,k,101,0); RAISE EXCEPTION 'Invalid page accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_v1(w,gen_random_uuid()); RAISE EXCEPTION 'Missing lead accepted'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 PERFORM set_config('fixture.session','revoked',true);
 BEGIN PERFORM public.project_leads_boq_history_v1(w,k); RAISE EXCEPTION 'Revoked session accepted'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $pl$;
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; e uuid:='87000000-0000-4000-8000-000000000003'; r uuid:='87000000-0000-4000-8000-000000000004'; p jsonb;
BEGIN
 p:=public.project_leads_boq_history_v1(w,k);
 IF p->>'count'<>'1' OR p->'items'->0->'snapshot'->'totals'->>'sellingTotal'<>'240.00' OR jsonb_array_length(p->'items'->0->'snapshot'->'lines')<>0 THEN RAISE EXCEPTION 'History list mismatch'; END IF;
 p:=public.project_leads_boq_history_v1(w,k,1,0,r);
 IF p->'selected'->'snapshot'->'lines'->0->>'description'<>'Previous local' OR p->'selected'->'snapshot'->>'markupPct'<>'20' THEN RAISE EXCEPTION 'History snapshot recomputed'; END IF;
 BEGIN PERFORM public.project_leads_boq_history_v1(w,e,1,0,r); RAISE EXCEPTION 'Cross lead revision accepted'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000004',true);
 p:=public.project_leads_boq_history_v1(w,k,1,0,r);
 IF (p->'selected'->'snapshot')?'markupPct' OR (p->'selected'->'snapshot'->'lines'->0)?'buyingPrice' OR (p->'selected'->'snapshot'->'totals')?'costTotal' THEN RAISE EXCEPTION 'History leaked cost'; END IF;
 IF (public.project_leads_boq_history_v1(w,e)->>'count')::int<>0 THEN RAISE EXCEPTION 'Empty history mismatch'; END IF;
END $pl$;
RESET ROLE;
-- Additional original domain parity fixtures; inserted after missing-FX assertions.
INSERT INTO project_leads.fx_rates(id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate","updatedAt")
 VALUES(gen_random_uuid(),'PHP','EUR',0.015,current_date-1,now()),(gen_random_uuid(),'PHP','SGD',0.024,current_date-1,now());
DO $pl$
BEGIN
 IF project_leads.boq_convert(2,'USD','PHP','PHP',current_date)<>112 OR
 round(project_leads.boq_convert(1,'EUR','PHP','PHP',current_date),4)<>66.6667 OR
 project_leads.boq_convert(10,'USD','SGD','PHP',current_date)<>13.44 OR
 project_leads.boq_convert(10,'USD','SAR','PHP',current_date) IS NOT NULL OR
 round(1.005::numeric,2)<>1.01 OR round(1.5::numeric,0)<>2 OR round(1.2345::numeric,3)<>1.235 THEN RAISE EXCEPTION 'Original pricing vector mismatch'; END IF;
 IF has_function_privilege('anon','public.project_leads_boq_v1(uuid,uuid,integer,integer)','EXECUTE') OR has_function_privilege('authenticated','project_leads.boq_convert(numeric,text,text,text,date)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected BOQ helper grant'; END IF;
 IF project_leads.boq_decimal(0.000123456789012345678905)<>0.00012345678901234567891 THEN RAISE EXCEPTION 'Decimal precision mismatch'; END IF;
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='87000000-0000-4000-8000-000000000002')<>1 THEN RAISE EXCEPTION 'Read created revision'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_READ_HISTORY_PASS';
