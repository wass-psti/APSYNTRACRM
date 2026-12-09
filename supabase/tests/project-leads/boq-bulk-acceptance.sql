\set ON_ERROR_STOP on
-- Preserve full source records and an issued destination quote while mutating only the target.
INSERT INTO project_leads.quotes(id,"leadId","quoteNo",status,"currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot",subtotal,"taxTotal","grandTotal","sentAt","updatedAt")
 VALUES('87000000-0000-4000-8000-000000000009','87000000-0000-4000-8000-000000000003','BOQ-BULK-ISSUED','SENT','PHP',20,'{"USD/PHP":"54"}','{"label":"Test tax"}',12,240,28.8,268.8,now(),now());
SELECT set_config('fixture.boq.issued_quote',(SELECT to_jsonb(q)::text FROM project_leads.quotes q WHERE id='87000000-0000-4000-8000-000000000009'),true);
SELECT set_config('fixture.boq.source_rows',(SELECT md5(string_agg(to_jsonb(b)::text,'|' ORDER BY id)) FROM project_leads.boq_lines b WHERE "leadId"='87000000-0000-4000-8000-000000000002'),true);
INSERT INTO project_leads.handovers(id,"leadId","procurementListGeneratedAt","updatedAt") VALUES('87000000-0000-4000-8000-000000000010','87000000-0000-4000-8000-000000000003',now(),now());
INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","autoCheckRule","updatedAt") VALUES
 ('87000000-0000-4000-8000-000000000011','scope_boq_approved','Scope approved',1,NULL,now()),
 ('87000000-0000-4000-8000-000000000012','fixture_bulk_procurement','Procurement generated',2,'procurement_list_generated',now()),
 ('87000000-0000-4000-8000-000000000013','fixture_bulk_unrelated','Unrelated',3,NULL,now()) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.handover_checklist_items(id,"handoverId","definitionId","isComplete","completedAt","updatedAt")
 SELECT gen_random_uuid(),'87000000-0000-4000-8000-000000000010',id,true,now(),now() FROM project_leads.checklist_item_defs WHERE key IN ('scope_boq_approved','fixture_bulk_procurement','fixture_bulk_unrelated');
SELECT set_config('fixture.boq.pre_handover',(SELECT to_jsonb(h)::text FROM project_leads.handovers h WHERE id='87000000-0000-4000-8000-000000000010'),true);
-- Preserve clone grouping and historical age, including unknown dates for other source lines.
UPDATE project_leads.boq_lines SET section=CASE WHEN position<=2 THEN 'Source control' ELSE 'Source installation' END WHERE "leadId"='87000000-0000-4000-8000-000000000002';
SELECT set_config('fixture.boq.source_rows',(SELECT md5(string_agg(to_jsonb(b)::text,'|' ORDER BY id)) FROM project_leads.boq_lines b WHERE "leadId"='87000000-0000-4000-8000-000000000002'),true);
UPDATE project_leads.audit_logs SET diff=jsonb_set(diff,'{lines,0,priceRecordedAt}',to_jsonb(now()-interval '100 days')) WHERE id='87000000-0000-4000-8000-000000000004';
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
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Bad\t1\tunknown-unit','{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION 'Unknown unit accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Bad\t1\tboq-fixture\t-1\tPHP','{"description":0,"quantity":1,"unit":2,"buyingPrice":3,"buyingCurrencyCode":4}',false); RAISE EXCEPTION 'Negative price accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Bad\t1\tboq-fixture\t1\tXXX','{"description":0,"quantity":1,"unit":2,"buyingPrice":3,"buyingCurrencyCode":4}',false); RAISE EXCEPTION 'Unknown currency accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Bad\t1\tboq-fixture\t1','{"description":0,"quantity":1,"unit":2,"buyingPrice":3}',false); RAISE EXCEPTION 'Price without currency accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'"unclosed\t1\tboq-fixture','{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION 'Malformed quotation accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Bad\t1','{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION 'Ragged mapping accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF public.project_leads_boq_v1(w,target)->>'version'<>'1' OR public.project_leads_boq_v1(w,target)->>'lineCount'<>'0' THEN RAISE EXCEPTION 'Invalid import partial write'; END IF;
 p:=public.project_leads_write_boq_bulk_v1(w,target,1,'import',txt,mapping,true);
 IF p->>'version'<>'2' OR p->>'lineCount'<>'2' OR p->'totals'->>'sellingTotal'<>'270.00' OR p->'bulkMutation'->>'added'<>'2' OR p->'lines'->0->>'stalePrice'<>'false' THEN RAISE EXCEPTION 'Import mismatch: %',p; END IF;
 first_revision:=(p->'bulkMutation'->>'revisionId')::uuid;
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,target,1,'import',txt,mapping,true); RAISE EXCEPTION 'Stale import accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,target,2,'clone',p_source_lead_id=>target,p_include_prices=>true); RAISE EXCEPTION 'Self clone accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_write_boq_bulk_v1(w,target,2,'clone',p_source_lead_id=>source,p_include_prices=>false);
 IF p->>'version'<>'3' OR p->>'lineCount'<>'7' OR p->'totals'->>'pending'<>'5' OR p->'lines'->2->>'buyingPrice' IS NOT NULL OR p->'lines'->2->>'priceRecordedAt' IS NOT NULL THEN RAISE EXCEPTION 'Unpriced clone mismatch: %',p; END IF;
 p:=public.project_leads_write_boq_bulk_v1(w,target,3,'clone',p_source_lead_id=>source,p_include_prices=>true);
 IF p->>'version'<>'4' OR p->>'lineCount'<>'12' OR p->'lines'->7->>'priceRecordedAt' IS DISTINCT FROM source_snapshot->'lines'->0->>'priceRecordedAt' OR p->'lines'->7->>'id'=source_snapshot->'lines'->0->>'id' OR p->'lines'->7->>'position'<>'8' OR p->'lines'->7->>'section'<>'Source control' OR p->'lines'->9->>'section'<>'Source installation' OR p->'lines'->7->>'stalePrice'<>'true' THEN RAISE EXCEPTION 'Priced clone mismatch: %',p; END IF;
 IF public.project_leads_boq_history_v1(w,target)->>'count'<>'3' OR public.project_leads_boq_history_v1(w,target,25,0,first_revision)->'selected'->'snapshot'->'totals'->>'sellingTotal'<>'270.00' OR public.project_leads_boq_history_v1(w,source,25,0,'87000000-0000-4000-8000-000000000004')->'selected'->'snapshot' IS DISTINCT FROM old THEN RAISE EXCEPTION 'Immutable revision mismatch'; END IF;
 p:=public.project_leads_boq_import_preview_v1(w,target,repeat(E'Item\t1\tboq-fixture\n',200),'{"description":0,"quantity":1,"unit":2}',false);
 IF p->>'count'<>'200' THEN RAISE EXCEPTION '200-row boundary failed'; END IF;
 p:=public.project_leads_write_boq_bulk_v1(w,target,4,'import',repeat(E'Item\t1\tboq-fixture\n',200),'{"description":0,"quantity":1,"unit":2}',false);
 IF p->>'version'<>'5' OR p->>'lineCount'<>'212' OR p->'bulkMutation'->>'added'<>'200' OR public.project_leads_boq_history_v1(w,target)->>'count'<>'4' THEN RAISE EXCEPTION '200-row atomic commit failed'; END IF;
 p:=public.project_leads_boq_import_preview_v1(w,target,E'Item\t1\tboq-fixture'||repeat(E'\tx',77),'{"description":0,"quantity":1,"unit":2}',false);
 IF p->>'count'<>'1' THEN RAISE EXCEPTION '80-column boundary failed'; END IF;
 p:=public.project_leads_boq_import_preview_v1(w,target,'"'||repeat('測',2000)||'""quote"'||E'\t1\tboq-fixture','{"description":0,"quantity":1,"unit":2}',false);
 IF p->'rows'->0->>'description'<>repeat('測',2000)||'"quote' THEN RAISE EXCEPTION 'Chunked Unicode TSV mismatch'; END IF;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,repeat(E'Item\t1\tboq-fixture\n',201),'{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION '201 rows accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_boq_import_preview_v1(w,target,E'Item\t1\tboq-fixture'||repeat(E'\tx',78),'{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION '81 columns accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF has_function_privilege('authenticated','project_leads.boq_import_rows(text,jsonb,boolean)','execute') OR has_function_privilege('anon','public.project_leads_write_boq_bulk_v1(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean)','execute') THEN RAISE EXCEPTION 'Unexpected helper/API grant'; END IF;
 IF (SELECT md5(string_agg(to_jsonb(b)::text,'|' ORDER BY id)) FROM project_leads.boq_lines b WHERE "leadId"='87000000-0000-4000-8000-000000000002') IS DISTINCT FROM current_setting('fixture.boq.source_rows',true) THEN RAISE EXCEPTION 'Source changed'; END IF;
 IF (SELECT to_jsonb(q)::text FROM project_leads.quotes q WHERE id='87000000-0000-4000-8000-000000000009') IS DISTINCT FROM current_setting('fixture.boq.issued_quote',true) THEN RAISE EXCEPTION 'Issued quote changed'; END IF;
 IF (SELECT "procurementListGeneratedAt" IS NOT NULL FROM project_leads.handovers WHERE id='87000000-0000-4000-8000-000000000010')
 OR (SELECT count(*) FROM project_leads.handover_checklist_items WHERE "handoverId"='87000000-0000-4000-8000-000000000010' AND "isComplete")<>1
 OR (SELECT count(*) FROM project_leads.handover_checklist_items i JOIN project_leads.checklist_item_defs d ON d.id=i."definitionId" WHERE i."handoverId"='87000000-0000-4000-8000-000000000010' AND i."isComplete" AND d.key='fixture_bulk_unrelated')<>1
 OR (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='87000000-0000-4000-8000-000000000010' AND action='handover.procurement.invalidated')<>1 THEN RAISE EXCEPTION 'Bulk procurement invalidation mismatch'; END IF;
END $pl$;
UPDATE project_leads.handovers SET "completedAt"=now() WHERE id='87000000-0000-4000-8000-000000000010';
SET LOCAL ROLE authenticated;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';k uuid:='87000000-0000-4000-8000-000000000003';
BEGIN
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,k,5,'import',E'Locked\t1\tboq-fixture','{"description":0,"quantity":1,"unit":2}',false); RAISE EXCEPTION 'Completed handover import accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_bulk_v1(w,k,5,'clone',p_source_lead_id=>'87000000-0000-4000-8000-000000000002',p_include_prices=>false); RAISE EXCEPTION 'Completed handover clone accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 IF public.project_leads_boq_v1(w,k)->>'version'<>'5' OR public.project_leads_boq_v1(w,k)->>'lineCount'<>'212' OR public.project_leads_boq_history_v1(w,k)->>'count'<>'4' THEN RAISE EXCEPTION 'Rejected locked operation persisted'; END IF;
END $pl$;
RESET ROLE;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_BULK_PASS';
