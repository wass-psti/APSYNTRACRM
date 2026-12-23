-- Positive and negative original cross-module gate cases, disposable only.
BEGIN;
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") SELECT gen_random_uuid(),key,key,ord::int+10,now() FROM unnest(ARRAY['engineering','costing','quoted','po_received','handed_over']) WITH ORDINALITY v(key,ord) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","designObjectives","updatedAt") SELECT '84000000-0000-4000-8000-000000000001','GATE-TEST','Gate test',id,'50000000-0000-4000-8000-000000000001','Engineering review',now() FROM project_leads.stage_definitions WHERE key='new';
INSERT INTO project_leads.lead_assignees(id,"leadId","userId","updatedAt") VALUES(gen_random_uuid(),'84000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',now());
INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","updatedAt") VALUES(gen_random_uuid(),'engineering_review_required:84000000-0000-4000-8000-000000000001','true',now()::timestamptz(3),now());
-- A future setting must never override the currently effective required review.
INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","updatedAt") VALUES(gen_random_uuid(),'engineering_review_required:84000000-0000-4000-8000-000000000001','false',now()+interval '1 hour',now());
INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'PHP','Peso',now()) ON CONFLICT(code) DO NOTHING;
INSERT INTO project_leads.units(id,code,label,"updatedAt") VALUES('84000000-0000-4000-8000-000000000002','gate-unit','Gate unit',now());
INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","updatedAt") VALUES('84000000-0000-4000-8000-000000000003','84000000-0000-4000-8000-000000000001',1,'Gate line',1,'84000000-0000-4000-8000-000000000002',now());
INSERT INTO project_leads.quotes(id,"leadId","quoteNo",status,"currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot","updatedAt") VALUES('84000000-0000-4000-8000-000000000004','84000000-0000-4000-8000-000000000001','GATE-Q','SENT','PHP',0,'{}','{}',0,now());
INSERT INTO project_leads.quote_lines(id,"quoteId","boqLineId",description,quantity,unit,"unitPrice","lineTotal","updatedAt") VALUES(gen_random_uuid(),'84000000-0000-4000-8000-000000000004','84000000-0000-4000-8000-000000000003','Gate line',1,'gate-unit',1,1,now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='84000000-0000-4000-8000-000000000001';
BEGIN
 BEGIN PERFORM public.project_leads_change_stage_v1(w,k,1,'{"stageKey":"costing"}'); RAISE EXCEPTION 'Required technical review bypassed'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_change_stage_v1(w,k,1,'{"stageKey":"quoted"}'); RAISE EXCEPTION 'Unpriced quote accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $pl$;
RESET ROLE;
INSERT INTO project_leads.design_deliverables(id,"leadId",kind,title,status,"reviewedById","reviewedAt","updatedAt") VALUES(gen_random_uuid(),'84000000-0000-4000-8000-000000000001','Technical review','Review','APPROVED','20000000-0000-4000-8000-000000000001',now(),now());
UPDATE project_leads.boq_lines SET "priceStatus"='PRICED',"buyingPrice"=1,"buyingCurrencyCode"='PHP' WHERE id='84000000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='84000000-0000-4000-8000-000000000001'; a jsonb;
BEGIN
 a:=public.project_leads_change_stage_v1(w,k,1,'{"stageKey":"costing"}');
 IF a->'lead'->'stage'->>'key' IS DISTINCT FROM 'costing' THEN RAISE EXCEPTION 'Approved technical review denied'; END IF;
 a:=public.project_leads_change_stage_v1(w,k,2,'{"stageKey":"quoted"}');
 IF a->'lead'->'stage'->>'key' IS DISTINCT FROM 'quoted' THEN RAISE EXCEPTION 'Priced sent quote denied'; END IF;
END $pl$;
RESET ROLE;
UPDATE project_leads.quotes SET status='ACCEPTED' WHERE id='84000000-0000-4000-8000-000000000004';
SET LOCAL ROLE authenticated;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='84000000-0000-4000-8000-000000000001'; a jsonb;
BEGIN
 a:=public.project_leads_change_stage_v1(w,k,3,'{"stageKey":"po_received"}');
 IF a->'lead'->'stage'->>'key' IS DISTINCT FROM 'po_received' THEN RAISE EXCEPTION 'Accepted quote denied'; END IF;
END $pl$;
RESET ROLE;
INSERT INTO project_leads.handovers(id,"leadId","completedAt","updatedAt") VALUES(gen_random_uuid(),'84000000-0000-4000-8000-000000000001',now(),now());
SET LOCAL ROLE authenticated;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='84000000-0000-4000-8000-000000000001';
BEGIN
 BEGIN PERFORM public.project_leads_change_stage_v1(w,k,4,'{"stageKey":"engineering"}'); RAISE EXCEPTION 'Completed handover bypassed'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 IF (public.project_leads_lead_overview_v1(w,k)->'lead'->>'version')::int<>4 THEN RAISE EXCEPTION 'Denied transition mutated lead'; END IF;
END $pl$;
RESET ROLE;
ROLLBACK;
SELECT 'PROJECT_LEADS_ORIGINAL_STAGE_GATES_PASS';
