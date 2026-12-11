-- Disposable qualification only; roll back all fixture rows.
BEGIN;
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'po_received','PO received',30,now()) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","updatedAt") SELECT 'a0400000-0000-4000-8000-000000000001','ACT04-UAT','Handover fixture',id,'50000000-0000-4000-8000-000000000001',now() FROM project_leads.stage_definitions WHERE key='po_received';
INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","autoCheckRule","updatedAt") VALUES
 ('a0400000-0000-4000-8000-000000000002','scope_boq_approved','Scope and BOQ approved',1,NULL,now()),
 ('a0400000-0000-4000-8000-000000000003','procurement_list_issued','Procurement list issued',2,'procurement_list_generated',now()),
 ('a0400000-0000-4000-8000-000000000004','po_checked','PO checked against the quote',3,NULL,now()) ON CONFLICT(key) DO NOTHING;

-- Complete original six-item fixture without overriding custom definitions.
INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","updatedAt") VALUES
 (gen_random_uuid(),'documents_transferred','Documents transferred',30,now()),
 (gen_random_uuid(),'kickoff_scheduled','Kick-off scheduled',50,now()),
 (gen_random_uuid(),'client_informed','Client informed',60,now()) ON CONFLICT(key) DO NOTHING;
-- Relational test fixtures only: "scanned" here is synthetic metadata, not a scan attestation.
INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'PHP','Philippine peso',now()),(gen_random_uuid(),'USD','US dollar',now()),(gen_random_uuid(),'EUR','Euro',now()) ON CONFLICT(code) DO NOTHING;
INSERT INTO project_leads.quotes(id,"leadId","quoteNo",status,"currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot","grandTotal","sentAt","updatedAt") VALUES
 ('a0400000-0000-4000-8000-000000000010','a0400000-0000-4000-8000-000000000001','ACT04-QUOTE','ACCEPTED','PHP',0,'{"quoteCurrencyCode":"PHP","baseCurrencyCode":"PHP","calculationDate":"2026-12-07","rates":[{"fromCurrencyCode":"USD","toCurrencyCode":"PHP","rate":"58","effectiveDate":"2026-12-01"},{"fromCurrencyCode":"USD","toCurrencyCode":"PHP","rate":"60","effectiveDate":"2026-12-08"}]}'::jsonb,'{}',0,580,now(),now());
INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,status,"scannedAt","updatedAt") VALUES
 ('a0400000-0000-4000-8000-000000000011','disposable-fixture/scan','fixture-scanned.pdf','application/pdf',20,repeat('a',64),'READY',now(),now()),
 ('a0400000-0000-4000-8000-000000000012','disposable-fixture/unscanned','fixture-unscanned.pdf','application/pdf',20,repeat('b',64),'READY',NULL,now());
INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId","updatedAt") VALUES
 ('a0400000-0000-4000-8000-000000000013','library_lead','a0400000-0000-4000-8000-000000000001','a0400000-0000-4000-8000-000000000011',now()),
 ('a0400000-0000-4000-8000-000000000014','library_lead','a0400000-0000-4000-8000-000000000001','a0400000-0000-4000-8000-000000000012',now());
-- Original domain pricing parity: direct, effective-date, inverse, triangulation,
-- precision, missing and malformed rates, including same-currency validation.
DO $pl$
DECLARE snapshot jsonb:='{"quoteCurrencyCode":"PHP","baseCurrencyCode":"PHP","calculationDate":"2026-12-07","rates":[{"fromCurrencyCode":"USD","toCurrencyCode":"PHP","rate":"58","effectiveDate":"2026-12-01"},{"fromCurrencyCode":"USD","toCurrencyCode":"PHP","rate":"60","effectiveDate":"2026-12-08"}]}'; x jsonb;
BEGIN
 IF project_leads.handover_po_variance(580,580,'PHP','PHP',snapshot)<>0 OR project_leads.handover_po_variance(581,580,'PHP','PHP',snapshot)<>1 OR project_leads.handover_po_variance(579,580,'PHP','PHP',snapshot)<>-1 OR project_leads.handover_po_variance(10,580,'USD','PHP',snapshot)<>0 THEN RAISE EXCEPTION 'Direct/date/positive/negative variance mismatch'; END IF;
 x:=jsonb_set(snapshot,'{rates}','[{"fromCurrencyCode":"PHP","toCurrencyCode":"USD","rate":"0.02","effectiveDate":"2026-12-01"}]');
 IF project_leads.handover_po_variance(10,580,'USD','PHP',x)<>-80 THEN RAISE EXCEPTION 'Inverse FX mismatch'; END IF;
 x:=jsonb_set(jsonb_set(snapshot,'{quoteCurrencyCode}','"EUR"'),'{rates}','[{"fromCurrencyCode":"USD","toCurrencyCode":"PHP","rate":"60","effectiveDate":"2026-12-01"},{"fromCurrencyCode":"EUR","toCurrencyCode":"PHP","rate":"75","effectiveDate":"2026-12-01"}]');
 IF project_leads.handover_po_variance(10,8,'USD','EUR',x)<>0 THEN RAISE EXCEPTION 'Triangulation mismatch'; END IF;
 x:=jsonb_set(snapshot,'{rates}','[{"fromCurrencyCode":"USD","toCurrencyCode":"PHP","rate":"1.23455","effectiveDate":"2026-12-01"}]');
 IF project_leads.handover_po_variance(1,1.2345,'USD','PHP',x)<>0.0001 THEN RAISE EXCEPTION 'Four-decimal rounding mismatch'; END IF;
 BEGIN PERFORM project_leads.handover_po_variance(10,580,'EUR','PHP',snapshot); RAISE EXCEPTION 'Missing FX accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM project_leads.handover_po_variance(1,580,'PHP','PHP',jsonb_set(snapshot,'{rates,0,rate}','"0"')); RAISE EXCEPTION 'Invalid FX accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM project_leads.handover_po_variance(99999999999999,580,'USD','PHP',snapshot); RAISE EXCEPTION 'Overflow accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $pl$;

INSERT INTO project_leads.units(id,code,label,"updatedAt") VALUES('a0400000-0000-4000-8000-000000000020','act04-ea','Each',now());
INSERT INTO project_leads.suppliers(id,name,"normalizedName",status,"updatedAt") VALUES('a0400000-0000-4000-8000-000000000021','ACT04 supplier','act04 supplier','active',now());
INSERT INTO project_leads.boq_lines(id,"leadId",position,description,"modelPartNo",quantity,"unitId",note,"supplierId","buyingPrice","buyingCurrencyCode","priceStatus","updatedAt") VALUES('a0400000-0000-4000-8000-000000000022','a0400000-0000-4000-8000-000000000001',1,'PLC fixture','ACT04-PLC',2,'a0400000-0000-4000-8000-000000000020','Fixture note','a0400000-0000-4000-8000-000000000021',60,'PHP','PRICED',now());
INSERT INTO project_leads.quote_lines(id,"quoteId","boqLineId",description,note,quantity,unit,"unitPrice","lineTotal","unitCost","updatedAt") VALUES('a0400000-0000-4000-8000-000000000023','a0400000-0000-4000-8000-000000000010','a0400000-0000-4000-8000-000000000022','PLC fixture','Fixture note',2,'act04-ea',290,580,60,now());
UPDATE project_leads.quotes SET "costTotal"=120,"customerSnapshot"='{"schemaVersion":1,"currencyCode":"PHP","minorUnit":2,"lines":[{"boqLineId":"a0400000-0000-4000-8000-000000000022","position":1,"description":"PLC fixture","partNo":"ACT04-PLC","quantity":"2","unit":"act04-ea","note":null}]}'::jsonb WHERE id='a0400000-0000-4000-8000-000000000010';

UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0400000-0000-4000-8000-000000000001'; manager uuid:='20000000-0000-4000-8000-000000000001'; p jsonb; def uuid; automatic uuid; po_def uuid; i integer; po uuid; order_fields jsonb:='{"id":null,"version":null,"quoteId":"a0400000-0000-4000-8000-000000000010","poNo":"ACT04-PO","poDate":"2026-12-11","amount":"10","currencyCode":"USD","attachmentId":"a0400000-0000-4000-8000-000000000013","note":""}'::jsonb;
BEGIN
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_handover_v1(w,k);
  IF p->>'editable' IS DISTINCT FROM (i<=2)::text OR p->'handover'<>'null'::jsonb OR jsonb_array_length(p->'blockers')<1 THEN RAISE EXCEPTION 'Handover read or role mismatch'; END IF;
 END LOOP;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,1,'manager',jsonb_build_object('managerId',manager)); RAISE EXCEPTION 'Viewer mutation accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_handover_v1(w,k);
 SELECT (value->>'id')::uuid INTO def FROM jsonb_array_elements(p->'checklist') WHERE value->>'key'='scope_boq_approved';
 SELECT (value->>'id')::uuid INTO automatic FROM jsonb_array_elements(p->'checklist') WHERE value->>'key'='procurement_list_issued';
 SELECT (value->>'id')::uuid INTO po_def FROM jsonb_array_elements(p->'checklist') WHERE value->>'key'='po_checked';
 p:=public.project_leads_handover_write_v1(w,k,1,'manager',jsonb_build_object('managerId',manager));
 IF p->'handover'->>'managerId'<>manager::text OR p->'lead'->>'version'<>'2' THEN RAISE EXCEPTION 'Manager receipt mismatch'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,1,'manager',jsonb_build_object('managerId',manager)); RAISE EXCEPTION 'Stale mutation accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,2,'checklist',jsonb_build_object('definitionId',automatic,'complete',true)); RAISE EXCEPTION 'Automatic evidence bypass'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,2,'checklist',jsonb_build_object('definitionId',po_def,'complete',true)); RAISE EXCEPTION 'PO gate bypass'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_handover_write_v1(w,k,2,'checklist',jsonb_build_object('definitionId',def,'complete',true,'notes','Fixture approved'));
 IF p->'lead'->>'version'<>'3' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'checklist') WHERE value->>'id'=def::text AND value->>'complete'='true' AND value->>'notes'='Fixture approved' AND value->>'completedAt' IS NOT NULL) THEN RAISE EXCEPTION 'Checklist persistence mismatch'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 p:=public.project_leads_handover_v1(w,k);
 IF p->'lead'->>'version'<>'3' OR p->'handover'->>'managerId'<>manager::text THEN RAISE EXCEPTION 'Second account readback mismatch'; END IF;
 p:=public.project_leads_handover_write_v1(w,k,3,'checklist',jsonb_build_object('definitionId',def,'complete',false));
 IF p->'lead'->>'version'<>'4' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'checklist') WHERE value->>'id'=def::text AND value->>'complete'='false' AND value->>'completedAt' IS NULL) THEN RAISE EXCEPTION 'Checklist reopen mismatch'; END IF;

 -- Create and update under the same signed lead lock; failed attempts roll back.
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,4,'order',order_fields||'{"amount":"11"}'); RAISE EXCEPTION 'Nonzero variance without note accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,4,'order',order_fields||'{"attachmentId":"a0400000-0000-4000-8000-000000000014"}'); RAISE EXCEPTION 'Unscanned PO accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_handover_write_v1(w,k,4,'order',order_fields);
 po:=(p->'orders'->0->>'id')::uuid;
 IF p->'procurement'->'preview'->>'budgetTotal' IS DISTINCT FROM '120.00' OR p->'procurement'->'preview'->'rows'->0->>'budgetUnitCost' IS DISTINCT FROM '60.0000' OR p->'procurement'->'preview'->'rows'->0->>'supplier' IS DISTINCT FROM 'ACT04 supplier' THEN RAISE EXCEPTION 'Reconciled procurement mismatch: %',p->'procurement'; END IF;
 IF p->'lead'->>'version'<>'5' OR p->'orders'->0->>'varianceVsQuote'<>'0.0000' OR p->'orders'->0->>'documentAssociated'<>'true' OR p->'orders'->0->>'verifiedAt' IS NOT NULL THEN RAISE EXCEPTION 'PO creation mismatch: %',p->'orders'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,5,'order',order_fields); RAISE EXCEPTION 'Duplicate PO accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_handover_write_v1(w,k,5,'checklist',jsonb_build_object('definitionId',po_def,'complete',true));
 IF p->'orders'->0->>'verifiedAt' IS NULL OR p->'orders'->0->>'version'<>'2' THEN RAISE EXCEPTION 'PO verification not persisted'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,6,'order',order_fields||jsonb_build_object('id',po,'version',1)); RAISE EXCEPTION 'Stale PO accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_handover_write_v1(w,k,6,'order',order_fields||jsonb_build_object('id',po,'version',2,'amount','11','note','Approved variance'));
 IF p->'lead'->>'version'<>'7' OR p->'orders'->0->>'varianceVsQuote'<>'58.0000' OR p->'orders'->0->>'verifiedAt' IS NOT NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(p->'checklist') WHERE value->>'id'=po_def::text AND value->>'complete'='true') THEN RAISE EXCEPTION 'PO edit did not invalidate verification'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,7,'reopen','{"reason":"not completed"}'); RAISE EXCEPTION 'Seller reopened project'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$ BEGIN
 IF (SELECT count(*) FROM project_leads.handovers WHERE "leadId"='a0400000-0000-4000-8000-000000000001')<>1 OR EXISTS(SELECT 1 FROM project_leads.projects WHERE "leadId"='a0400000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Unexpected handover or project count'; END IF;
 IF has_function_privilege('anon','public.project_leads_handover_v1(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous read enabled'; END IF;
END $pl$;

SET LOCAL ROLE authenticated;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000004',true);
DO $pl$
DECLARE p jsonb;
BEGIN
 p:=public.project_leads_handover_v1('00000000-0000-4000-8000-000000000001','a0400000-0000-4000-8000-000000000001')->'procurement'->'preview';
 IF p->'rows'->0->>'description' IS DISTINCT FROM 'PLC fixture' OR p ? 'budgetTotal' OR p->'rows'->0 ? 'budgetUnitCost' OR p->'rows'->0 ? 'budgetCost' THEN RAISE EXCEPTION 'Public procurement projection mismatch'; END IF;
END $pl$;
RESET ROLE;
DO $pl$
DECLARE k uuid:='a0400000-0000-4000-8000-000000000001'; b uuid:='a0400000-0000-4000-8000-000000000022'; m jsonb;
BEGIN
 UPDATE project_leads.boq_lines SET quantity=3 WHERE id=b;
 m:=project_leads.handover_procurement_model(k);
 IF m->'preview' IS DISTINCT FROM 'null'::jsonb OR jsonb_array_length(m->'blockers')=0 THEN RAISE EXCEPTION 'Changed scope accepted'; END IF;
 UPDATE project_leads.boq_lines SET quantity=2,"buyingPrice"=61 WHERE id=b;
 IF project_leads.handover_procurement_model(k)->'preview' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Changed price accepted'; END IF;
 UPDATE project_leads.boq_lines SET "buyingPrice"=60 WHERE id=b;
 UPDATE project_leads.suppliers SET status='inactive' WHERE id='a0400000-0000-4000-8000-000000000021';
 IF project_leads.handover_procurement_model(k)->'preview' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Inactive supplier accepted'; END IF;
 UPDATE project_leads.suppliers SET status='active' WHERE id='a0400000-0000-4000-8000-000000000021';
 IF project_leads.handover_procurement_model(k)->'preview'->>'budgetTotal' IS DISTINCT FROM '120.00' THEN RAISE EXCEPTION 'Restored procurement mismatch'; END IF;
END $pl$;

-- The following is actual transaction acceptance with synthetic relational
-- scan metadata ONLY; it does not claim that any fixture bytes were scanned.
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'handed_over','Handed over',31,now()) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.lead_assignees(id,"leadId","userId","updatedAt") VALUES(gen_random_uuid(),'a0400000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',now()) ON CONFLICT("leadId","userId") DO NOTHING;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0400000-0000-4000-8000-000000000001'; p jsonb; item jsonb;
BEGIN
 p:=public.project_leads_handover_v1(w,k);
 FOR item IN SELECT value FROM jsonb_array_elements(p->'checklist') WHERE value->>'complete'='false' AND value->>'autoCheckRule' IS NULL LOOP
  p:=public.project_leads_handover_write_v1(w,k,(p->'lead'->>'version')::integer,'checklist',jsonb_build_object('definitionId',item->'id','complete',true));
 END LOOP;
 IF jsonb_array_length(p->'checklist')<>6 OR p->>'canComplete'<>'false' THEN RAISE EXCEPTION 'Five manual checklist items should not bypass official evidence'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,(p->'lead'->>'version')::integer,'complete','{}'); RAISE EXCEPTION 'Missing evidence conversion accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM project_leads.handover_record_procurement(w,k,(p->'lead'->>'version')::integer,true,'forged','[]'); RAISE EXCEPTION 'Public evidence registration accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0400000-0000-4000-8000-000000000001'; source jsonb; files jsonb:='[]'; hid uuid; fid uuid; variant text; format text; checksum text; v integer; first_file uuid;
BEGIN
 source:=project_leads.handover_procurement_source(k);
 IF source IS NULL THEN RAISE EXCEPTION 'Approved source unavailable'; END IF;
 hid:=(source->>'handoverId')::uuid;
 SELECT version INTO v FROM project_leads.leads WHERE id=k;
 FOREACH variant IN ARRAY ARRAY['public','commercial'] LOOP
  FOREACH format IN ARRAY ARRAY['pdf','xlsx'] LOOP
   fid:=gen_random_uuid();checksum:=encode(sha256(convert_to(variant||format,'UTF8')),'hex');
   IF first_file IS NULL THEN first_file:=fid; END IF;
   INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,status,"scannedAt","updatedAt")
   VALUES(fid,'procurement/'||hid::text||'/'||fid::text||'.'||format,variant||'-procurement.'||format,CASE WHEN format='pdf' THEN 'application/pdf' ELSE 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' END,100,checksum,'READY',now(),now());
   INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId","updatedAt") VALUES(gen_random_uuid(),'procurement_'||variant,hid,fid,now());
   files:=files||jsonb_build_array(jsonb_build_object('fileId',fid,'variant',variant,'format',format,'checksum',checksum));
  END LOOP;
 END LOOP;
 BEGIN PERFORM project_leads.handover_record_procurement(w,k,v,false,source->>'sourceHash',files); RAISE EXCEPTION 'Supplier confirmation bypass'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM project_leads.handover_record_procurement(w,k,v,true,repeat('0',64),files); RAISE EXCEPTION 'Stale source accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM project_leads.handover_record_procurement(w,k,v,true,source->>'sourceHash',files-0); RAISE EXCEPTION 'Incomplete artifact set accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 UPDATE project_leads.stored_files SET "scannedAt"=NULL WHERE id=first_file;
 BEGIN PERFORM project_leads.handover_record_procurement(w,k,v,true,source->>'sourceHash',files); RAISE EXCEPTION 'Unscanned artifact accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 UPDATE project_leads.stored_files SET "scannedAt"=now() WHERE id=first_file;
 PERFORM project_leads.handover_record_procurement(w,k,v,true,source->>'sourceHash',files);
 IF project_leads.handover_current_procurement(k) IS NULL THEN RAISE EXCEPTION 'Generation receipt not current'; END IF;
 BEGIN PERFORM project_leads.handover_record_procurement(w,k,v+1,true,source->>'sourceHash',files); RAISE EXCEPTION 'Duplicate generation accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 UPDATE project_leads.boq_lines SET version=version+1 WHERE "leadId"=k;
 IF project_leads.handover_current_procurement(k) IS NOT NULL THEN RAISE EXCEPTION 'Changed BOQ revision retained stale evidence'; END IF;
 UPDATE project_leads.boq_lines SET version=version-1 WHERE "leadId"=k;
 IF project_leads.handover_current_procurement(k) IS NULL THEN RAISE EXCEPTION 'Restored fixture source mismatch'; END IF;
END $pl$;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000004',true);
DO $pl$
DECLARE p jsonb;
BEGIN
 p:=public.project_leads_handover_v1('00000000-0000-4000-8000-000000000001','a0400000-0000-4000-8000-000000000001');
 IF p->>'canComplete'<>'false' OR jsonb_array_length(p->'procurement'->'generation'->'documents')<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p->'procurement'->'generation'->'documents') WHERE value->>'filename' NOT LIKE 'public-%') THEN RAISE EXCEPTION 'Public artifact projection mismatch'; END IF;
END $pl$;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0400000-0000-4000-8000-000000000001'; p jsonb; v integer; pid text; code text;
BEGIN
 p:=public.project_leads_handover_v1(w,k);v:=(p->'lead'->>'version')::integer;
 IF p->>'canComplete'<>'true' OR jsonb_array_length(p->'checklist')<>6 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p->'checklist') WHERE value->>'complete'<>'true') THEN RAISE EXCEPTION 'Complete checklist and current evidence not recognized: %',p->'blockers'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,v-1,'complete','{}'); RAISE EXCEPTION 'Stale conversion accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_handover_write_v1(w,k,v,'complete','{}');pid:=p->'project'->>'id';code:=p->'project'->>'code';
 IF p->>'locked'<>'true' OR p->>'canReopen'<>'true' OR p->'lead'->'stage'->>'key'<>'handed_over' OR pid IS NULL OR code!~'^PRJ-[0-9]{4}-[0-9]{3,9}$' OR (p->'lead'->>'version')::integer<>v+1 THEN RAISE EXCEPTION 'Atomic conversion mismatch'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,v+1,'complete','{}'); RAISE EXCEPTION 'Duplicate conversion accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,v+1,'reopen','{"reason":"seller"}'); RAISE EXCEPTION 'Seller reopened completed handover'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_handover_write_v1(w,k,v+1,'reopen','{"reason":"Disposable reopen"}');
 IF p->'project'->>'id'<>pid OR p->'project'->>'code'<>code OR p->'lead'->'stage'->>'key'<>'po_received' OR p->>'canComplete'<>'true' THEN RAISE EXCEPTION 'Reopening identity mismatch'; END IF;
 p:=public.project_leads_handover_write_v1(w,k,v+2,'complete','{}');
 IF p->'project'->>'id'<>pid OR p->'project'->>'code'<>code OR p->'lead'->'stage'->>'key'<>'handed_over' THEN RAISE EXCEPTION 'Recompletion identity mismatch'; END IF;
END $pl$;
RESET ROLE;
DO $pl$
DECLARE k uuid:='a0400000-0000-4000-8000-000000000001';
BEGIN
 IF (SELECT count(*) FROM project_leads.projects WHERE "leadId"=k)<>1 OR (SELECT count(*) FROM project_leads.stage_history WHERE "leadId"=k)<>3
 OR (SELECT count(*) FROM project_leads.notifications WHERE "entityId"=k AND payload->>'event'='handover.completed')<>4
 OR (SELECT count(*) FROM project_leads.notifications WHERE "entityId"=k AND payload->>'event'='handover.reopened')<>1
 OR (SELECT count(*) FROM project_leads.audit_logs WHERE action='handover.completed' AND diff->>'leadId'=k::text)<>2
 OR has_function_privilege('authenticated','project_leads.handover_record_procurement(uuid,uuid,integer,boolean,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Project, notification, audit, or evidence grant mismatch'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_ACT04_HANDOVER_PREPARATION_PASS';
SELECT 'PROJECT_LEADS_ACT04_ATOMIC_CONVERSION_RELATIONAL_PASS';
