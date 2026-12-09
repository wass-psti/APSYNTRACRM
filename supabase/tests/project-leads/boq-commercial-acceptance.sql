\set ON_ERROR_STOP on
-- A genuine issued quotation fixture is deliberately independent of current BOQ pricing.
INSERT INTO project_leads.quotes(id,"leadId","quoteNo",status,"currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot",subtotal,"taxTotal","grandTotal","sentAt","updatedAt")
 VALUES('87000000-0000-4000-8000-000000000009','87000000-0000-4000-8000-000000000002','BOQ-COMMERCIAL-ISSUED','SENT','PHP',20,'{"USD/PHP":"54"}','{"label":"Test tax"}',12,240,28.8,268.8,now(),now());
SELECT set_config('fixture.boq.issued_quote',(SELECT to_jsonb(q)::text FROM project_leads.quotes q WHERE id='87000000-0000-4000-8000-000000000009'),true);
-- Open handover evidence must be invalidated only by the lead-specific currency mutation.
INSERT INTO project_leads.handovers(id,"leadId","procurementListGeneratedAt","updatedAt") VALUES('87000000-0000-4000-8000-000000000010','87000000-0000-4000-8000-000000000002',now(),now());
INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","autoCheckRule","updatedAt") VALUES
 ('87000000-0000-4000-8000-000000000011','scope_boq_approved','Scope approved',1,NULL,now()),
 ('87000000-0000-4000-8000-000000000012','fixture_commercial_procurement','Procurement generated',2,'procurement_list_generated',now()),
 ('87000000-0000-4000-8000-000000000013','fixture_commercial_unrelated','Unrelated',3,NULL,now()) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.handover_checklist_items(id,"handoverId","definitionId","isComplete","completedAt","updatedAt")
 SELECT gen_random_uuid(),'87000000-0000-4000-8000-000000000010',id,true,now(),now() FROM project_leads.checklist_item_defs WHERE key IN ('scope_boq_approved','fixture_commercial_procurement','fixture_commercial_unrelated');
-- Make the price-age boundary independent of the runner's calendar date.
UPDATE project_leads.audit_logs SET diff=jsonb_set(diff,'{lines,0,priceRecordedAt}',to_jsonb(now()-interval '2 days')) WHERE id='87000000-0000-4000-8000-000000000004';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';k uuid:='87000000-0000-4000-8000-000000000002';p jsonb;old jsonb;currency_revision uuid;rate_fields jsonb;day text:=current_date::text;recorded text;
BEGIN
 old:=public.project_leads_boq_history_v1(w,k,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot';
 recorded:=public.project_leads_boq_v1(w,k)->'lines'->0->>'priceRecordedAt';
 IF (public.project_leads_boq_v1(w,k)->'lines'->0->>'stalePrice')::boolean THEN RAISE EXCEPTION 'Fresh before threshold change'; END IF;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'currency','{"currencyCode":"USD"}',1);
 IF p->>'version'<>'2' OR p->>'currencyCode'<>'USD' OR p->'totals'->>'sellingTotal'<>'18.32' OR p->'totals'->>'missingFx'<>'1' THEN RAISE EXCEPTION 'Currency mismatch: %',p; END IF;
 currency_revision:=(p->'commercialMutation'->>'id')::uuid;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'currency','{"currencyCode":"PHP"}',1); RAISE EXCEPTION 'Stale currency accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 rate_fields:=jsonb_build_object('fromCurrencyCode','EUR','toCurrencyCode','PHP','rate','112','source','Fixture','effectiveDate',day);
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields||jsonb_build_object('effectiveDate',day||'T99:00:00Z')); RAISE EXCEPTION 'Invalid FX timestamp accepted'; EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow OR invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields||'{"source":""}'); RAISE EXCEPTION 'Blank FX source accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields||'{"toCurrencyCode":"EUR"}'); RAISE EXCEPTION 'Same-currency pair accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields);
 IF p->'totals'->>'sellingTotal'<>'21.02' OR p->>'version'<>'2' THEN RAISE EXCEPTION 'Triangulation mismatch: %',p; END IF;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields); RAISE EXCEPTION 'Duplicate FX accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields||'{"rate":"0"}'); RAISE EXCEPTION 'Zero FX accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields||'{"toCurrencyCode":"USD","rate":"3"}');
 IF p->'totals'->>'sellingTotal'<>'22.37' THEN RAISE EXCEPTION 'Direct FX mismatch: %',p; END IF;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'fx',rate_fields||jsonb_build_object('toCurrencyCode','USD','rate','9','effectiveDate',(current_date+1)::text));
 IF p->'totals'->>'sellingTotal'<>'22.37' THEN RAISE EXCEPTION 'Future FX applied early'; END IF;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'configuration',jsonb_build_object('key','markup_pct','value','50','effectiveDate',day));
 IF p->'totals'->>'sellingTotal'<>'24.86' OR p->>'markupPct'<>'50' THEN RAISE EXCEPTION 'Markup mismatch: %',p; END IF;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'configuration',jsonb_build_object('key','boq_stale_price_days','value','1','effectiveDate',day));
 IF p->>'staleDays'<>'1' OR p->'lines'->0->>'stalePrice'<>'true' OR p->'lines'->0->>'priceRecordedAt' IS DISTINCT FROM recorded OR p->'lines'->3->>'pricingState'<>'PENDING_PRICE' OR p->'lines'->2->>'pricingState'<>'PRICED' THEN RAISE EXCEPTION 'Price state mismatch: %',p; END IF;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'configuration',jsonb_build_object('key','boq_stale_price_days','value','3651','effectiveDate',day)); RAISE EXCEPTION 'Invalid price age accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'configuration',jsonb_build_object('key','markup_pct','value','51','effectiveDate',day)); RAISE EXCEPTION 'Duplicate setting accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_write_boq_commercial_v1(w,k,'configuration',jsonb_build_object('key','markup_pct','value','100','effectiveDate',(current_date+1)::text||'T12:34:56Z'));
 IF p->>'markupPct'<>'50' OR p->'totals'->>'sellingTotal'<>'24.86' THEN RAISE EXCEPTION 'Future setting applied early'; END IF;
 p:=public.project_leads_write_boq_v1(w,'87000000-0000-4000-8000-000000000003',1,'create',NULL,NULL,'{"description":"Fresh price","quantity":"1","unit":"boq-fixture","buyingPrice":"100","buyingCurrencyCode":"PHP"}');
 IF p->'lines'->0->>'stalePrice'<>'false' OR p->'totals'->>'sellingTotal'<>'150.00' THEN RAISE EXCEPTION 'Fresh price or shared markup mismatch'; END IF;
 IF public.project_leads_boq_history_v1(w,k,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot' IS DISTINCT FROM old OR public.project_leads_boq_history_v1(w,k,25,0,currency_revision)->'selected'->'snapshot'->'totals'->>'sellingTotal'<>'18.32' OR public.project_leads_boq_history_v1(w,k)->>'count'<>'2' THEN RAISE EXCEPTION 'Immutable history mismatch'; END IF;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE action='boq.fx.created')<>3 OR (SELECT count(*) FROM project_leads.audit_logs WHERE action='boq.configuration.created')<>3 THEN RAISE EXCEPTION 'Rejected write left audit'; END IF;
 IF (SELECT to_jsonb(q)::text FROM project_leads.quotes q WHERE id='87000000-0000-4000-8000-000000000009') IS DISTINCT FROM current_setting('fixture.boq.issued_quote',true) THEN RAISE EXCEPTION 'Issued quote changed'; END IF;
 IF (SELECT "procurementListGeneratedAt" IS NOT NULL FROM project_leads.handovers WHERE id='87000000-0000-4000-8000-000000000010')
 OR (SELECT count(*) FROM project_leads.handover_checklist_items WHERE "handoverId"='87000000-0000-4000-8000-000000000010' AND "isComplete")<>1
 OR (SELECT count(*) FROM project_leads.handover_checklist_items i JOIN project_leads.checklist_item_defs d ON d.id=i."definitionId" WHERE i."handoverId"='87000000-0000-4000-8000-000000000010' AND i."isComplete" AND d.key='fixture_commercial_unrelated')<>1
 OR (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='87000000-0000-4000-8000-000000000010' AND action='handover.procurement.invalidated')<>1 THEN RAISE EXCEPTION 'Currency-specific procurement invalidation mismatch'; END IF;
 IF has_function_privilege('authenticated','project_leads.boq_commercial_registry()','execute') THEN RAISE EXCEPTION 'Private registry exposed'; END IF;
END $pl$;
UPDATE project_leads.handovers SET "completedAt"=now() WHERE id='87000000-0000-4000-8000-000000000010';
SET LOCAL ROLE authenticated;
DO $pl$
BEGIN
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1('00000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000002','currency','{"currencyCode":"PHP"}',2); RAISE EXCEPTION 'Completed handover currency mutation accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $pl$;
RESET ROLE;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_COMMERCIAL_PASS';
