\set ON_ERROR_STOP on
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';source uuid:='87000000-0000-4000-8000-000000000002';target uuid:='87000000-0000-4000-8000-000000000003';p jsonb;old jsonb;source_snapshot jsonb;
 mapping jsonb:='{"description":0,"quantity":1,"unit":2,"section":3,"buyingPrice":4,"buyingCurrencyCode":5}';
 txt text:=E'Description\tQuantity\tUnit\tSection\tCost\tCurrency\r\n"Panel\tA"\t2\tboq-fixture\tControl\t100\tPHP\r\n"Free\n""B"""\t1\tboq-fixture\tControl\t0\tPHP'; first_revision uuid;
BEGIN
 source_snapshot:=public.project_leads_boq_v1(w,source);
 old:=public.project_leads_boq_history_v1(w,source,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot';
 p:=public.project_leads_boq_import_preview_v1(w,target,txt,mapping,true);
 IF p->>'count'<>'2' OR p->'rows'->0->>'description'<>E'Panel\tA' OR p->'rows'->1->>'description'<>E'Free\n"B"' OR p->'rows'->1->>'buyingPrice'<>'0' THEN RAISE EXCEPTION 'Preview mismatch: %',p; END IF;
 IF public.project_leads_boq_v1(w,target)->>'lineCount'<>'0' OR public.project_leads_boq_history_v1(w,target)->>'count'<>'0' THEN RAISE EXCEPTION 'Preview wrote records'; END IF;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,txt,mapping||'{"note":0}',true); RAISE EXCEPTION 'Duplicate mapping accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,txt,mapping-'unit',true); RAISE EXCEPTION 'Missing mapping accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,target,1,'import',txt||E'\nBad\t0\tboq-fixture\tControl\t1\tPHP',mapping,true); RAISE EXCEPTION 'Invalid row accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.project_leads_boq_v1(w,target)->>'version'<>'1' OR public.project_leads_boq_v1(w,target)->>'lineCount'<>'0' THEN RAISE EXCEPTION 'Invalid import partial write'; END IF;
 p:=public.project_leads_write_boq_bulk_v1(w,target,1,'import',txt,mapping,true);
 IF p->>'version'<>'2' OR p->>'lineCount'<>'2' OR p->'totals'->>'sellingTotal'<>'270.00' OR p->'bulkMutation'->>'added'<>'2' OR p->'lines'->0->>'stalePrice'<>'false' THEN RAISE EXCEPTION 'Import mismatch: %',p; END IF;
 first_revision:=(p->'bulkMutation'->>'revisionId')::uuid;
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,target,1,'import',txt,mapping,true); RAISE EXCEPTION 'Stale import accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,target,2,'clone',p_source_lead_id=>target,p_include_prices=>true); RAISE EXCEPTION 'Self clone accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_write_boq_bulk_v1(w,target,2,'clone',p_source_lead_id=>source,p_include_prices=>false);
 IF p->>'version'<>'3' OR p->>'lineCount'<>'7' OR p->'totals'->>'pending'<>'5' OR p->'lines'->2->>'buyingPrice' IS NOT NULL OR p->'lines'->2->>'priceRecordedAt' IS NOT NULL THEN RAISE EXCEPTION 'Unpriced clone mismatch: %',p; END IF;
 p:=public.project_leads_write_boq_bulk_v1(w,target,3,'clone',p_source_lead_id=>source,p_include_prices=>true);
 IF p->>'version'<>'4' OR p->>'lineCount'<>'12' OR p->'lines'->7->>'priceRecordedAt' IS DISTINCT FROM source_snapshot->'lines'->0->>'priceRecordedAt' OR p->'lines'->7->>'id'=source_snapshot->'lines'->0->>'id' OR p->'lines'->7->>'position'<>'8' THEN RAISE EXCEPTION 'Priced clone mismatch: %',p; END IF;
 IF public.project_leads_boq_history_v1(w,target)->>'count'<>'3' OR public.project_leads_boq_history_v1(w,target,25,0,first_revision)->'selected'->'snapshot'->'totals'->>'sellingTotal'<>'270.00' OR public.project_leads_boq_history_v1(w,source,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot' IS DISTINCT FROM old THEN RAISE EXCEPTION 'Immutable revision mismatch'; END IF;
 p:=public.project_leads_boq_import_preview_v1(w,target,repeat(E'Item\t1\tboq-fixture\n',200),'{"description":0,"quantity":1,"unit":2}',false);
 IF p->>'count'<>'200' THEN RAISE EXCEPTION '200-row boundary failed'; END IF;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,repeat(E'Item\t1\tboq-fixture\n',201),'{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION '201 rows accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Item\t1\tboq-fixture'||repeat(E'\tx',78),'{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION '81 columns accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF has_function_privilege('authenticated','project_leads.boq_import_rows(text,jsonb,boolean)','execute') OR has_function_privilege('anon','public.project_leads_write_boq_bulk_v1(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean)','execute') THEN RAISE EXCEPTION 'Unexpected helper/API grant'; END IF;
 IF (SELECT count(*) FROM project_leads.boq_lines WHERE "leadId"='87000000-0000-4000-8000-000000000002')<>6 THEN RAISE EXCEPTION 'Source changed'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_BULK_PASS';
