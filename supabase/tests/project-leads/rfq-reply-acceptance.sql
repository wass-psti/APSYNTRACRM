\set ON_ERROR_STOP on
-- Shared BOQ fixture and all RFQ mutations are rolled back.
CREATE TEMP TABLE reply_baseline AS SELECT
 (SELECT jsonb_agg(to_jsonb(b) ORDER BY id) FROM project_leads.boq_lines b) AS boq,
 (SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM project_leads.leads l) AS leads,
 (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM project_leads.audit_logs a) AS audits;
UPDATE project_leads.currencies SET "isActive"=false WHERE code='SGD';
CREATE FUNCTION pg_temp.rfq_reply_fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $fixture$
BEGIN
 IF NEW."supplierNote"='injected reply failure' THEN RAISE EXCEPTION 'Injected second reply row failure' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $fixture$;
CREATE TRIGGER rfq_reply_fixture_fail BEFORE UPDATE ON project_leads.rfq_lines FOR EACH ROW EXECUTE FUNCTION pg_temp.rfq_reply_fixture_fail();
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; lead_id uuid:='87000000-0000-4000-8000-000000000002';
 boq_a uuid:='87100000-0000-4000-8000-000000000001';boq_b uuid:='87100000-0000-4000-8000-000000000004';
 supplier uuid; k uuid; other uuid; a uuid; b uuid; old_id uuid; foreign_id uuid;
 p jsonb; before_reply jsonb; other_before jsonb; current_reply jsonb; first_line jsonb; second_line jsonb; patch jsonb; bad jsonb; bad_fields jsonb[];
BEGIN
 supplier:=(public.project_leads_catalog_write_v1(w,'supplier.create',p_fields=>'{"name":"Reply fixture","brands":[]}')->'record'->>'id')::uuid;
 p:=public.project_leads_rfq_write_v1(w,'create',lead_id,1,p_supplier_ids=>ARRAY[supplier],p_line_ids=>ARRAY[boq_a,boq_b],p_reply_due_date=>current_date+3,p_request_id=>gen_random_uuid());
 k:=(p->'records'->0->>'id')::uuid; old_id:=(p->'records'->0->'lines'->0->>'id')::uuid;
 p:=public.project_leads_rfq_write_v1(w,'update',lead_id,1,k,1,ARRAY[supplier],ARRAY[boq_a,boq_b],current_date+3,'PHP','Reply fixture');
 a:=(p->'records'->0->'lines'->0->>'id')::uuid;b:=(p->'records'->0->'lines'->1->>'id')::uuid;
 patch:=jsonb_build_object('id',a,'version',1,'quotedPrice','1250.1234','quotedCurrencyCode',' usd ','quotedLeadTimeDays',0,'supplierNote','First offer');
 BEGIN PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,2,jsonb_build_array(patch));RAISE EXCEPTION 'Draft reply accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 p:=public.project_leads_rfq_write_v1(w,'issue',lead_id,p_id=>k,p_expected_version=>2);
 before_reply:=p->'records'->0;
 p:=public.project_leads_rfq_write_v1(w,'create',lead_id,1,p_supplier_ids=>ARRAY[supplier],p_line_ids=>ARRAY[boq_a],p_request_id=>gen_random_uuid());
 other_before:=p->'records'->0;other:=(other_before->>'id')::uuid;foreign_id:=(other_before->'lines'->0->>'id')::uuid;
 -- The first row is updated before the second trigger fails: no header, line or audit may survive.
 BEGIN
  PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,3,jsonb_build_array(patch,jsonb_build_object('id',b,'version',1,'supplierNote','injected reply failure')));
  RAISE EXCEPTION 'Injected reply failure not raised';
 EXCEPTION WHEN check_violation THEN NULL;END;
 IF public.project_leads_rfq_v1(w,p_id=>k)->'record' IS DISTINCT FROM before_reply THEN RAISE EXCEPTION 'Partial reply survived rollback';END IF;
 p:=public.project_leads_rfq_reply_v1(w,lead_id,k,3,jsonb_build_array(patch,jsonb_build_object('id',b,'version',1,'quotedPrice','99999999999999.9999','quotedCurrencyCode','PHP','quotedLeadTimeDays',3650,'supplierNote','Maximum offer')));
 current_reply:=p->'record';
 SELECT value INTO first_line FROM jsonb_array_elements(current_reply->'lines') WHERE value->>'id'=a::text;
 SELECT value INTO second_line FROM jsonb_array_elements(current_reply->'lines') WHERE value->>'id'=b::text;
 IF p->>'contract' IS DISTINCT FROM 'project-leads-rfq-reply-v1' OR current_reply->>'version' IS DISTINCT FROM '4' OR current_reply->>'status' IS DISTINCT FROM 'SENT'
 OR first_line->>'quotedPrice' IS DISTINCT FROM '1250.1234' OR first_line->>'quotedCurrencyCode' IS DISTINCT FROM 'USD' OR first_line->>'quotedLeadTimeDays' IS DISTINCT FROM '0'
 OR first_line->>'supplierNote' IS DISTINCT FROM 'First offer' OR first_line->>'version' IS DISTINCT FROM '2'
 OR second_line->>'quotedPrice' IS DISTINCT FROM '99999999999999.9999' OR second_line->>'version' IS DISTINCT FROM '2' OR second_line->>'quotedLeadTimeDays' IS DISTINCT FROM '3650'
 OR current_reply->'sourceVersions' IS DISTINCT FROM before_reply->'sourceVersions'
 OR current_reply->'replyReceivedAt' IS DISTINCT FROM before_reply->'replyReceivedAt'
 OR jsonb_array_length(current_reply->'history')<>jsonb_array_length(before_reply->'history')+1 THEN RAISE EXCEPTION 'Reply receipt invalid: %',p;END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(current_reply->'history') h WHERE h->>'action'='rfq.reply.saved' AND h->'diff'->>'rfqVersion'='4' AND jsonb_array_length(h->'diff'->'lines')=2 AND h->'diff'->'lines'->0->'after'->>'quotedPrice'='1250.1234') THEN RAISE EXCEPTION 'Missing commercial audit';END IF;
 -- Rejected submissions preserve the entire current receipt, including history.
 BEGIN PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,3,jsonb_build_array(patch));RAISE EXCEPTION 'Stale header accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 FOR bad IN SELECT value FROM jsonb_array_elements(jsonb_build_array(patch,jsonb_build_object('id',foreign_id,'version',1),jsonb_build_object('id',old_id,'version',2))) LOOP
  BEGIN PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,4,jsonb_build_array(bad));RAISE EXCEPTION 'Stale, foreign or archived row accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 END LOOP;
 patch:=jsonb_build_object('id',a,'version',2);
 BEGIN PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,4,jsonb_build_array(patch,patch));RAISE EXCEPTION 'Duplicate reply row accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 bad_fields:=ARRAY['{"quotedPrice":"-1"}','{"quotedPrice":"1.23456"}','{"quotedPrice":"100000000000000"}','{"quotedPrice":12.34}','{"quotedCurrencyCode":"ZZZ"}','{"quotedCurrencyCode":"SGD"}','{"quotedCurrencyCode":null}','{"quotedLeadTimeDays":3651}','{"quotedLeadTimeDays":1.5}','{"quotedLeadTimeDays":-1}','{"supplierNote":42}','{"description":"Changed"}']::jsonb[];
 FOREACH bad IN ARRAY bad_fields LOOP
  BEGIN PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,4,jsonb_build_array(patch||bad));RAISE EXCEPTION 'Invalid reply accepted: %',bad;EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 END LOOP;
 IF public.project_leads_rfq_v1(w,p_id=>k)->'record' IS DISTINCT FROM current_reply THEN RAISE EXCEPTION 'Rejected reply changed record';END IF;
 p:=public.project_leads_rfq_reply_v1(w,lead_id,k,4,jsonb_build_array(patch||'{"supplierNote":"Revised note"}'::jsonb));
 SELECT value INTO first_line FROM jsonb_array_elements(p->'record'->'lines') WHERE value->>'id'=a::text;
 IF first_line->>'quotedPrice' IS DISTINCT FROM '1250.1234' OR first_line->>'quotedCurrencyCode' IS DISTINCT FROM 'USD' OR first_line->>'quotedLeadTimeDays' IS DISTINCT FROM '0' OR first_line->>'supplierNote' IS DISTINCT FROM 'Revised note' OR first_line->>'version' IS DISTINCT FROM '3' THEN RAISE EXCEPTION 'Omitted fields changed';END IF;
 p:=public.project_leads_rfq_reply_v1(w,lead_id,k,5,jsonb_build_array(jsonb_build_object('id',a,'version',3,'quotedPrice','0','quotedLeadTimeDays',NULL,'supplierNote',NULL)));
 SELECT value INTO first_line FROM jsonb_array_elements(p->'record'->'lines') WHERE value->>'id'=a::text;
 IF first_line->>'quotedPrice' IS DISTINCT FROM '0' OR first_line->>'quotedCurrencyCode' IS DISTINCT FROM 'USD' OR first_line->>'quotedLeadTimeDays' IS NOT NULL OR first_line->>'supplierNote' IS NOT NULL THEN RAISE EXCEPTION 'Zero or explicit null not preserved';END IF;
 p:=public.project_leads_rfq_reply_v1(w,lead_id,k,6,jsonb_build_array(jsonb_build_object('id',a,'version',4,'quotedPrice',NULL,'quotedCurrencyCode',NULL)));
 SELECT value INTO first_line FROM jsonb_array_elements(p->'record'->'lines') WHERE value->>'id'=a::text;
 IF first_line->>'quotedPrice' IS NOT NULL OR first_line->>'quotedCurrencyCode' IS NOT NULL OR p->'record'->>'version' IS DISTINCT FROM '7' THEN RAISE EXCEPTION 'Explicit price/currency clear failed';END IF;
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'record'->'lines') x WHERE x=second_line)
 OR public.project_leads_rfq_v1(w,p_id=>other)->'record' IS DISTINCT FROM other_before
 OR p->'record'->'sourceVersions' IS DISTINCT FROM before_reply->'sourceVersions'
 OR ((p->'record')-ARRAY['version','updatedAt','updatedById','history','lines']) IS DISTINCT FROM (before_reply-ARRAY['version','updatedAt','updatedById','history','lines'])
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(before_reply->'lines') old WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'record'->'lines') new WHERE new->>'id'=old->>'id' AND (new-ARRAY['version','updatedAt','updatedById','quotedPrice','quotedCurrencyCode','quotedLeadTimeDays','supplierNote'])=(old-ARRAY['version','updatedAt','updatedById','quotedPrice','quotedCurrencyCode','quotedLeadTimeDays','supplierNote'])))
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(before_reply->'history') old WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'record'->'history') new WHERE new=old)) THEN RAISE EXCEPTION 'Original RFQ snapshot, unrelated reply or history changed';END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
 BEGIN PERFORM public.project_leads_rfq_reply_v1(w,lead_id,k,7,jsonb_build_array(jsonb_build_object('id',a,'version',5)));RAISE EXCEPTION 'Ordinary reply access accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $pl$;
RESET ROLE;
DO $pl$
DECLARE original record;
BEGIN
 SELECT * INTO original FROM reply_baseline;
 IF original.boq IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM project_leads.boq_lines x)
 OR original.leads IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM project_leads.leads x)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(original.audits) a WHERE NOT EXISTS(SELECT 1 FROM project_leads.audit_logs x WHERE x.id=(a->>'id')::uuid AND to_jsonb(x)=a))
 OR (SELECT count(*) FROM project_leads.audit_logs WHERE action='rfq.reply.saved')<>4
 OR (SELECT count(*) FROM project_leads.rfq_lines WHERE "archivedAt" IS NOT NULL AND "quotedPrice" IS NULL)<>2
 OR has_function_privilege('anon','public.project_leads_rfq_reply_v1(uuid,uuid,uuid,integer,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Preservation or reply access failed';END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_RFQ_M4_REPLY_ACCEPTANCE_PASS';
