\set ON_ERROR_STOP on
-- Enclosing transaction seeds the shared B1 fixture and rolls back all B2 rows.
INSERT INTO project_leads.unit_aliases(id,"unitId",alias,"normalizedAlias","updatedAt") VALUES(gen_random_uuid(),'87000000-0000-4000-8000-000000000001','fixture alias','fixture alias',now());
INSERT INTO project_leads.handovers(id,"leadId","procurementListGeneratedAt","updatedAt")
 VALUES('87000000-0000-4000-8000-000000000005','87000000-0000-4000-8000-000000000003',now(),now());
INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","autoCheckRule","updatedAt")
 VALUES('87000000-0000-4000-8000-000000000006','scope_boq_approved','Scope approved',1,NULL,now()),('87000000-0000-4000-8000-000000000007','fixture_procurement','Procurement generated',2,'procurement_list_generated',now()),('87000000-0000-4000-8000-000000000008','fixture_unrelated','Unrelated',3,NULL,now())
 ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.handover_checklist_items(id,"handoverId","definitionId","isComplete","completedAt","updatedAt")
 SELECT gen_random_uuid(),'87000000-0000-4000-8000-000000000005',id,true,now(),now() FROM project_leads.checklist_item_defs WHERE key IN ('scope_boq_approved','fixture_procurement','fixture_unrelated');
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000003'; p jsonb; first_id uuid; second_id uuid; first_revision uuid; original jsonb; fields jsonb:='{"description":"Zero price","quantity":"1.25","unit":"fixture alias","section":"Controls","note":"X","buyingPrice":"0","buyingCurrencyCode":"PHP"}';
BEGIN
 IF public.project_leads_configuration_v1(w)->>'boqLineLifecycle'<>'true' THEN RAISE EXCEPTION 'Missing B2 capability'; END IF;
 p:=public.project_leads_write_boq_v1(w,k,1,'create',NULL,NULL,fields);
 IF p->>'version'<>'2' OR p->'lines'->0->>'pricingState'<>'PRICED' OR p->'lines'->0->>'buyingPrice'<>'0' OR p->'lines'->0->>'noteFlag'<>'LOW_INFORMATION' THEN RAISE EXCEPTION 'Zero price or alias mismatch: %',p; END IF;
 first_id:=(p->'mutation'->>'lineId')::uuid; first_revision:=(p->'mutation'->>'revisionId')::uuid;
 original:=public.project_leads_boq_history_v1(w,k,25,0,first_revision)->'selected'->'snapshot';
 p:=public.project_leads_write_boq_v1(w,k,2,'create',NULL,NULL,fields||'{"description":"Pending","buyingPrice":null,"buyingCurrencyCode":null}');
 IF p->'lines'->1->>'pricingState'<>'PENDING_PRICE' OR p->'totals'->>'priced'<>'1' OR p->'totals'->>'pending'<>'1' THEN RAISE EXCEPTION 'Pending price mismatch'; END IF;
 second_id:=(p->'mutation'->>'lineId')::uuid;
 BEGIN PERFORM public.project_leads_write_boq_v1(w,k,3,'update',first_id,1,fields||'{"quantity":"-1"}'); RAISE EXCEPTION 'Invalid quantity accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_boq_v1(w,k,3,'archive','87100000-0000-4000-8000-000000000001',1); RAISE EXCEPTION 'Foreign line accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_write_boq_v1(w,k,3,'archive',first_id,1);
 IF p->>'version'<>'4' OR p->>'lineCount'<>'1' THEN RAISE EXCEPTION 'Archive failed'; END IF;
 p:=public.project_leads_write_boq_v1(w,k,4,'create',NULL,NULL,fields||'{"description":"Third"}');
 IF p->'lines'->1->>'position'<>'3' THEN RAISE EXCEPTION 'Archived slot reused'; END IF;
 p:=public.project_leads_write_boq_v1(w,k,5,'reorder',NULL,NULL,NULL,ARRAY[(p->'mutation'->>'lineId')::uuid,second_id]);
 IF p->'lines'->0->>'position'<>'2' OR p->'lines'->1->>'position'<>'3' OR p->'lines'->1->>'id'<>second_id::text THEN RAISE EXCEPTION 'Reorder slot mismatch'; END IF;
 IF public.project_leads_boq_history_v1(w,k,25,0,first_revision)->'selected'->'snapshot' IS DISTINCT FROM original THEN RAISE EXCEPTION 'Immutable snapshot changed'; END IF;
 IF public.project_leads_boq_history_v1(w,k)->>'count'<>'5' THEN RAISE EXCEPTION 'Rejected mutation created audit'; END IF;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT "procurementListGeneratedAt" IS NOT NULL FROM project_leads.handovers WHERE id='87000000-0000-4000-8000-000000000005') OR
 (SELECT count(*) FROM project_leads.handover_checklist_items i JOIN project_leads.checklist_item_defs d ON d.id=i."definitionId" WHERE i."handoverId"='87000000-0000-4000-8000-000000000005' AND i."isComplete" AND d.key='fixture_unrelated')<>1 OR
 (SELECT count(*) FROM project_leads.handover_checklist_items WHERE "handoverId"='87000000-0000-4000-8000-000000000005' AND "isComplete")<>1 OR
 (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='87000000-0000-4000-8000-000000000005' AND action='handover.procurement.invalidated')<>1 THEN RAISE EXCEPTION 'Procurement invalidation mismatch'; END IF;
 IF has_function_privilege('authenticated','project_leads.boq_workspace_internal(uuid,uuid,integer,integer,boolean,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Commercial snapshot helper exposed'; END IF;
END $pl$;
UPDATE project_leads.handovers SET "completedAt"=now() WHERE id='87000000-0000-4000-8000-000000000005';
SET LOCAL ROLE authenticated;
DO $pl$
BEGIN
 BEGIN PERFORM public.project_leads_write_boq_v1('00000000-0000-4000-8000-000000000001','87000000-0000-4000-8000-000000000003',6,'reorder',NULL,NULL,NULL,'{}'); RAISE EXCEPTION 'Completed handover accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $pl$;
RESET ROLE;
ROLLBACK;
SELECT 'PROJECT_LEADS_BOQ_LINE_LIFECYCLE_PASS';
