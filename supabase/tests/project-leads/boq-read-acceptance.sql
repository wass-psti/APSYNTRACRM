\set ON_ERROR_STOP on
BEGIN;
INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'EUR','Euro',now()) ON CONFLICT(code) DO NOTHING;
INSERT INTO project_leads.units(id,code,label,"updatedAt") VALUES('87000000-0000-4000-8000-000000000001','boq-fixture','BOQ fixture unit',now());
INSERT INTO project_leads.fx_rates(id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate","updatedAt")
 VALUES(gen_random_uuid(),'USD','PHP',56,current_date-1,now()),(gen_random_uuid(),'USD','PHP',99,current_date+1,now());
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","quoteCurrencyCode","updatedAt") VALUES
('87000000-0000-4000-8000-000000000002','BOQ-READ-1','BOQ populated','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now()),
('87000000-0000-4000-8000-000000000003','BOQ-READ-2','BOQ empty','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now());
INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","buyingPrice","buyingCurrencyCode","updatedAt","archivedAt")
SELECT ('87100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'87000000-0000-4000-8000-000000000002',i,descr,qty,'87000000-0000-4000-8000-000000000001',price,currency,now(),CASE WHEN i=6 THEN now() END
FROM (VALUES(1,'Local',2,100::numeric,'PHP'),(2,'Imported',1,10,'USD'),(3,'Free',1,0,'PHP'),(4,'Pending',1,NULL,'PHP'),(5,'Missing FX',1,1,'EUR'),(6,'Archived',1,500,'PHP')) x(i,descr,qty,price,currency);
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
 IF p->'lines'->0->>'stalePrice'<>'true' THEN RAISE EXCEPTION 'Unknown price age lost'; END IF;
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
-- Immutable stored snapshot: differs from present-day calculation intentionally.
INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"updatedAt") VALUES
('87000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','boq.revision','boq_revision','87000000-0000-4000-8000-000000000002',
'{"version":1,"currencyCode":"PHP","markupPct":"20","calculatedAt":"2026-12-01T00:00:00Z","staleDays":90,"operation":"create","lines":[{"id":"87100000-0000-4000-8000-000000000001","version":1,"position":1,"description":"Previous local","quantity":"2","unit":{"id":"87000000-0000-4000-8000-000000000001","code":"boq-fixture","label":"BOQ fixture unit"},"buyingPrice":"100","buyingCurrencyCode":"PHP","priceRecordedAt":"2026-12-01T00:00:00Z","stalePrice":false,"pricingState":"PRICED","sellingUnitPrice":"120","sellingTotal":"240.00","costTotal":"200","marginTotal":"40","marginPct":"16.666666666666666667"}],"totals":{"sellingTotal":"240.00","costTotal":"200.00","marginTotal":"40.00","marginPct":"16.67","pending":0,"missingFx":0,"priced":1,"ready":true}}',now());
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
DO $pl$
BEGIN
 IF has_function_privilege('anon','public.project_leads_boq_v1(uuid,uuid,integer,integer)','EXECUTE') OR has_function_privilege('authenticated','project_leads.boq_convert(numeric,text,text,text,date)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected BOQ helper grant'; END IF;
 IF project_leads.boq_decimal(0.000123456789012345678905)<>0.00012345678901234567891 THEN RAISE EXCEPTION 'Decimal precision mismatch'; END IF;
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='87000000-0000-4000-8000-000000000002')<>1 THEN RAISE EXCEPTION 'Read created revision'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_READ_HISTORY_PASS';
