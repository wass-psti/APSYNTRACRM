\set ON_ERROR_STOP on
-- Existing shared fixture is enclosed in a transaction, including this test.
CREATE TEMP TABLE rfq_baseline AS SELECT
 (SELECT jsonb_agg(to_jsonb(b) ORDER BY id) FROM project_leads.boq_lines b) AS boq,
 (SELECT jsonb_agg(to_jsonb(l) ORDER BY id) FROM project_leads.leads l) AS leads,
 (SELECT jsonb_agg(to_jsonb(a) ORDER BY id) FROM project_leads.audit_logs a) AS audits;
-- Force a failure after the first supplier has been inserted, only in this rolled-back fixture.
CREATE FUNCTION pg_temp.rfq_fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $fixture$
BEGIN
 IF EXISTS(SELECT 1 FROM project_leads.rfqs r JOIN project_leads.suppliers s ON s.id=r."supplierId" WHERE r.id=NEW."rfqId" AND r.notes='fixture rollback' AND s.name='RFQ fixture B') THEN RAISE EXCEPTION 'Injected second supplier failure' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $fixture$;
CREATE TRIGGER rfq_fixture_fail BEFORE INSERT ON project_leads.rfq_lines FOR EACH ROW EXECUTE FUNCTION pg_temp.rfq_fixture_fail();
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; other uuid:='87000000-0000-4000-8000-000000000003';
 a uuid; b uuid; first_id uuid; second_id uuid; third_id uuid; req uuid:=gen_random_uuid(); fail_req uuid:=gen_random_uuid(); p jsonb; original jsonb;
 line_a uuid:='87100000-0000-4000-8000-000000000001';line_b uuid:='87100000-0000-4000-8000-000000000004'; archived uuid:='87100000-0000-4000-8000-000000000006';
BEGIN
 a:=(public.project_leads_catalog_write_v1(w,'supplier.create',p_fields=>'{"name":"RFQ fixture A","brands":[]}')->'record'->>'id')::uuid;
 b:=(public.project_leads_catalog_write_v1(w,'supplier.create',p_fields=>'{"name":"RFQ fixture B","brands":[]}')->'record'->>'id')::uuid;
 IF public.project_leads_rfq_v1(w,p_lead_id=>k)->>'count'<>'0' THEN RAISE EXCEPTION 'RFQ fixture not empty';END IF;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a,b],p_line_ids=>ARRAY[line_a],p_notes=>'fixture rollback',p_request_id=>fail_req);RAISE EXCEPTION 'Injected failure not raised';EXCEPTION WHEN check_violation THEN NULL;END;
 IF public.project_leads_rfq_v1(w,p_lead_id=>k)->>'count'<>'0' THEN RAISE EXCEPTION 'Mid-batch failure left partial RFQ';END IF;
 -- Reuse the failed request identity; success proves its audit reservation rolled back too.
 p:=public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a,b],p_line_ids=>ARRAY[line_a,line_b],p_reply_due_date=>current_date+3,p_currency=>'php',p_request_id=>fail_req);
 req:=fail_req;
 IF jsonb_array_length(p->'records')<>2 THEN RAISE EXCEPTION 'Batch creation failed';END IF;
 first_id:=(p->'records'->0->>'id')::uuid;second_id:=(p->'records'->1->>'id')::uuid;
 original:=p->'records'->0;
 IF first_id=second_id OR original->>'rfqNo'=p->'records'->1->>'rfqNo' OR original->>'status'<>'DRAFT' OR original->>'currencyRequestedCode'<>'PHP' OR original->>'lineCount'<>'2' OR original->'sourceVersions'->>line_a::text<>'1' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(original->'lines') x WHERE x->>'boqLineId'=line_a::text AND x->>'quantity'='2' AND x->>'unit'='boq-fixture' AND x->>'description'='Local') THEN RAISE EXCEPTION 'Snapshot mismatch: %',original;END IF;
 IF public.project_leads_rfq_v1(w,p_lead_id=>k,p_limit=>1)->>'count'<>'2' OR jsonb_array_length(public.project_leads_rfq_v1(w,p_lead_id=>k,p_limit=>1,p_offset=>1)->'items')<>1 OR public.project_leads_rfq_v1(w,p_id=>first_id)->'record' IS DISTINCT FROM original THEN RAISE EXCEPTION 'Registry/detail mismatch';END IF;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a,b],p_line_ids=>ARRAY[line_a,line_b],p_request_id=>req);RAISE EXCEPTION 'Duplicate request accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a,a],p_line_ids=>ARRAY[line_a],p_request_id=>gen_random_uuid());RAISE EXCEPTION 'Duplicate supplier accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a,b],p_line_ids=>ARRAY[line_a,line_a],p_request_id=>gen_random_uuid());RAISE EXCEPTION 'Duplicate line accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a,gen_random_uuid()],p_line_ids=>ARRAY[line_a],p_request_id=>gen_random_uuid());RAISE EXCEPTION 'Unavailable supplier accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a],p_line_ids=>ARRAY[archived],p_request_id=>gen_random_uuid());RAISE EXCEPTION 'Archived line accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',other,1,p_supplier_ids=>ARRAY[a],p_line_ids=>ARRAY[line_a],p_request_id=>gen_random_uuid());RAISE EXCEPTION 'Foreign line accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'create',k,99,p_supplier_ids=>ARRAY[a],p_line_ids=>ARRAY[line_a],p_request_id=>gen_random_uuid());RAISE EXCEPTION 'Stale BOQ accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 IF public.project_leads_rfq_v1(w,p_lead_id=>k)->>'count'<>'2' THEN RAISE EXCEPTION 'Rejected batch persisted';END IF;
 p:=public.project_leads_rfq_write_v1(w,'update',k,1,first_id,1,ARRAY[a],ARRAY[line_b],current_date-1,'USD','Revised request');
 IF p->'records'->0->>'version'<>'2' OR p->'records'->0->>'notes'<>'Revised request' OR p->'records'->0->>'lineCount'<>'1' OR p->'records'->0->'sourceVersions' ? line_a::text OR jsonb_array_length(p->'records'->0->'history')<>2 THEN RAISE EXCEPTION 'Draft update failed: %',p;END IF;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'update',k,1,first_id,1,ARRAY[a],ARRAY[line_a]);RAISE EXCEPTION 'Stale RFQ accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 p:=public.project_leads_rfq_write_v1(w,'issue',k,p_id=>first_id,p_expected_version=>2);
 IF p->'records'->0->>'status'<>'SENT' OR p->'records'->0->>'version'<>'3' OR p->'records'->0->>'overdue'<>'true' OR p->'records'->0->>'sentAt' IS NULL THEN RAISE EXCEPTION 'Manual issuance failed: %',p;END IF;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'update',k,1,first_id,3,ARRAY[a],ARRAY[line_a]);RAISE EXCEPTION 'Sent draft changed';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'issue',k,p_id=>first_id,p_expected_version=>3);RAISE EXCEPTION 'Duplicate issuance accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 p:=public.project_leads_rfq_write_v1(w,'cancel',k,p_id=>first_id,p_expected_version=>3);
 IF p->'records'->0->>'status'<>'CANCELLED' OR p->'records'->0->>'version'<>'4' OR jsonb_array_length(p->'records'->0->'history')<>4 THEN RAISE EXCEPTION 'Cancellation/history failed';END IF;
 p:=public.project_leads_rfq_write_v1(w,'cancel',k,p_id=>second_id,p_expected_version=>1);
 IF p->'records'->0->>'status'<>'CANCELLED' OR p->'records'->0->>'lineCount'<>'2' THEN RAISE EXCEPTION 'Draft cancellation failed';END IF;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'cancel',k,p_id=>second_id,p_expected_version=>2);RAISE EXCEPTION 'Repeated cancellation accepted';EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;END;
 p:=public.project_leads_rfq_write_v1(w,'create',k,1,p_supplier_ids=>ARRAY[a],p_line_ids=>ARRAY[line_a],p_request_id=>gen_random_uuid());
 third_id:=(p->'records'->0->>'id')::uuid;
 BEGIN PERFORM public.project_leads_rfq_write_v1(w,'issue',k,p_id=>third_id,p_expected_version=>1);RAISE EXCEPTION 'Issuance without due date accepted';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 IF public.project_leads_rfq_v1(w,p_id=>third_id)->'record'->>'version'<>'1' THEN RAISE EXCEPTION 'Rejected issuance changed record';END IF;
END $pl$;
RESET ROLE;
DO $pl$
DECLARE b record;
BEGIN
 SELECT * INTO b FROM rfq_baseline;
 IF b.boq IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM project_leads.boq_lines x) OR b.leads IS DISTINCT FROM (SELECT jsonb_agg(to_jsonb(x) ORDER BY id) FROM project_leads.leads x) OR EXISTS(SELECT 1 FROM jsonb_array_elements(b.audits) a WHERE NOT EXISTS(SELECT 1 FROM project_leads.audit_logs x WHERE x.id=(a->>'id')::uuid AND to_jsonb(x)=a)) THEN RAISE EXCEPTION 'Original records changed';END IF;
 IF (SELECT count(*) FROM project_leads.rfq_lines WHERE "archivedAt" IS NOT NULL)<>2 OR (SELECT count(*) FROM project_leads.audit_logs WHERE "entityType"='rfq' AND action='rfq.sent.manual' AND diff->>'transport'='manual')<>1 THEN RAISE EXCEPTION 'Historical lines or issuance audit missing';END IF;
 IF has_function_privilege('anon','public.project_leads_rfq_v1(uuid,uuid,uuid,integer,integer)','EXECUTE') OR has_function_privilege('authenticated','project_leads.rfq_projection(uuid,boolean)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected RFQ access';END IF;
END $pl$;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
DO $pl$
BEGIN
 BEGIN PERFORM public.project_leads_rfq_v1('00000000-0000-4000-8000-000000000001');RAISE EXCEPTION 'Ordinary RFQ access accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
END $pl$;
RESET ROLE;
ROLLBACK;
SELECT 'PROJECT_LEADS_RFQ_M2_ACCEPTANCE_PASS';
