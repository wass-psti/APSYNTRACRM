\set ON_ERROR_STOP on
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';k uuid:='87000000-0000-4000-8000-000000000002';p jsonb;old jsonb;currency_revision uuid;rate_fields jsonb;day text:=current_date::text;recorded text;
BEGIN
 old:=public.project_leads_boq_history_v1(w,k,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot';
 recorded:=public.project_leads_boq_v1(w,k)->'lines'->0->>'priceRecordedAt';
 p:=public.project_leads_write_boq_commercial_v1(w,k,'currency','{"currencyCode":"USD"}',1);
 IF p->>'version'<>'2' OR p->>'currencyCode'<>'USD' OR p->'totals'->>'sellingTotal'<>'18.32' OR p->'totals'->>'missingFx'<>'1' THEN RAISE EXCEPTION 'Currency mismatch: %',p; END IF;
 currency_revision:=(p->'commercialMutation'->>'id')::uuid;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'currency','{"currencyCode":"PHP"}',1); RAISE EXCEPTION 'Stale currency accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 rate_fields:=jsonb_build_object('fromCurrencyCode','EUR','toCurrencyCode','PHP','rate','112','source','Fixture','effectiveDate',day);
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
 IF p->>'staleDays'<>'1' OR p->'lines'->0->>'priceRecordedAt' IS DISTINCT FROM recorded OR p->'lines'->3->>'pricingState'<>'PENDING_PRICE' OR p->'lines'->2->>'pricingState'<>'PRICED' THEN RAISE EXCEPTION 'Price state mismatch: %',p; END IF;
 BEGIN PERFORM public.project_leads_write_boq_commercial_v1(w,k,'configuration',jsonb_build_object('key','boq_stale_price_days','value','3651','effectiveDate',day)); RAISE EXCEPTION 'Invalid price age accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.project_leads_boq_history_v1(w,k,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot' IS DISTINCT FROM old OR public.project_leads_boq_history_v1(w,k,25,0,currency_revision)->'selected'->'snapshot'->'totals'->>'sellingTotal'<>'18.32' OR public.project_leads_boq_history_v1(w,k)->>'count'<>'2' THEN RAISE EXCEPTION 'Immutable history mismatch'; END IF;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE action='boq.fx.created')<>3 OR (SELECT count(*) FROM project_leads.audit_logs WHERE action='boq.configuration.created')<>2 THEN RAISE EXCEPTION 'Rejected write left audit'; END IF;
 IF has_function_privilege('authenticated','project_leads.boq_commercial_registry()','execute') THEN RAISE EXCEPTION 'Private registry exposed'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_COMMERCIAL_PASS';
