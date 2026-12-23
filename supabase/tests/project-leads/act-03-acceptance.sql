-- Included in a disposable rollback transaction after boq-read-fixture.sql.
UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
UPDATE project_leads.boq_lines SET "archivedAt"=now() WHERE id IN ('87100000-0000-4000-8000-000000000004','87100000-0000-4000-8000-000000000005');
UPDATE project_leads.boq_lines SET note='Verbatim internal note' WHERE id='87100000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; empty_id uuid:='87000000-0000-4000-8000-000000000003';
 f jsonb:='{"showNotes":false,"letterheadName":"Disposable quotation","paymentTerms":"30 days"}'; p jsonb; x jsonb; q uuid; v integer; i integer;
BEGIN
 p:=public.project_leads_quote_preview_v1(w,k,1,f);
 IF p->>'ready'<>'true' OR p->'customerSnapshot'->'totals'->>'subtotal'<>'1026.00' OR p->'customerSnapshot'->'totals'->>'taxTotal'<>'123.12' OR p->'customerSnapshot'->'totals'->>'grandTotal'<>'1149.12' OR p->'customerSnapshot'->'lines'->0->>'note' IS NOT NULL OR p->'customerSnapshot'->'lines'->0?'unitCost' OR p->'customerSnapshot'->'lines'->2->>'lineTotal'<>'0.00' THEN RAISE EXCEPTION 'Quote preview parity: %',p; END IF;
 IF public.project_leads_quote_preview_v1(w,empty_id,1,f)->>'ready'<>'false' THEN RAISE EXCEPTION 'Empty BOQ accepted'; END IF;
 x:=public.project_leads_quote_write_v1(w,k,1,'create',NULL,NULL,f);q:=(x->>'recordId')::uuid;v:=(x->'lead'->>'version')::integer;
 IF v<>2 OR x->'quote'->>'status'<>'DRAFT' OR x->'quote'->>'revision'<>'1' THEN RAISE EXCEPTION 'Draft create: %',x; END IF;
 BEGIN PERFORM public.project_leads_quote_write_v1(w,k,1,'update',q,1,f); RAISE EXCEPTION 'Stale lead accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_quote_write_v1(w,k,v,'revise',q,1,f); RAISE EXCEPTION 'Unissued revision accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 x:=public.project_leads_quote_write_v1(w,k,v,'update',q,1,f||'{"showNotes":true}');
 IF x->'quote'->>'version'<>'2' OR x->'quote'->'customerSnapshot'->'lines'->0->>'note'<>'Verbatim internal note' THEN RAISE EXCEPTION 'Draft edit failed'; END IF;
 FOR i IN 2..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_quotes_v1(w,k,q);
  IF jsonb_array_length(p->'items')<>1 OR p->'items'->0->>'id'<>q::text OR (p->'items'->0?'costTotal') IS DISTINCT FROM (i=2) OR p->'items'->0->'customerSnapshot'->'lines'->0?'unitCost' THEN RAISE EXCEPTION 'Role projection %',i; END IF;
  p:=public.project_leads_quote_draft_document_v1(w,k,q,2);
  IF p->'quote'->'customerSnapshot'->'lines'->0->>'note'<>'Verbatim internal note' OR p->'quote'?'costTotal' OR p->'quote'?'markupPct' THEN RAISE EXCEPTION 'Document projection role %',i; END IF;
  IF i>2 THEN
   BEGIN PERFORM public.project_leads_quote_preview_v1(w,k,3,f); RAISE EXCEPTION 'Ordinary preview accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.project_leads_quote_write_v1(w,k,3,'update',q,2,f); RAISE EXCEPTION 'Ordinary write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
 END LOOP;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_quote_config_v1(w,k,'tax',jsonb_build_object('currencyCode','USD','name','Explicit zero tax','ratePct','0','effectiveFrom',(current_date-1)::text));
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'taxRules') AS rule_item(value) WHERE rule_item.value->>'currencyCode'='USD' AND rule_item.value->>'ratePct'='0') THEN RAISE EXCEPTION 'Tax configuration unavailable'; END IF;
 PERFORM public.project_leads_quote_config_v1(w,k,'policy','{"approvalThreshold":"100","marginFloorPct":"20","followUpDays":[3,7,14]}');
 -- A new SQL statement after the configuration writes will see the effective policy.
END $pl$;
RESET ROLE;
DO $pl$ BEGIN
 IF (SELECT count(*) FROM project_leads.quote_lines x JOIN project_leads.quotes q ON q.id=x."quoteId" WHERE q."leadId"='87000000-0000-4000-8000-000000000002' AND x."archivedAt" IS NULL)<>3 THEN RAISE EXCEPTION 'Draft line preservation'; END IF;
 IF has_function_privilege('authenticated','project_leads.quote_calculate(uuid,uuid,integer,jsonb)','EXECUTE') OR has_function_privilege('anon','public.project_leads_quotes_v1(uuid,uuid,uuid,integer,integer,text)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected helper grants'; END IF;
END $pl$;
-- A hidden internal note change invalidates export for all roles.
UPDATE project_leads.boq_lines SET note='Changed note' WHERE id='87100000-0000-4000-8000-000000000001';
SET LOCAL ROLE authenticated;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; q uuid; i integer;
BEGIN
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  q:=(public.project_leads_quotes_v1(w,k)->'items'->0->>'id')::uuid;
  BEGIN PERFORM public.project_leads_quote_draft_document_v1(w,k,q,2); RAISE EXCEPTION 'Stale document accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 END LOOP;
END $pl$;
RESET ROLE;
UPDATE project_leads.boq_lines SET note='Verbatim internal note' WHERE id='87100000-0000-4000-8000-000000000001';
-- Disposable policy effective timestamp is aligned to the test statement so the native
-- quote preview observes the rule in the next signed transaction statement.
UPDATE project_leads.settings SET "effectiveFrom"=statement_timestamp()-interval '1 second' WHERE key='quote_policy';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; q uuid; r jsonb;
BEGIN
 r:=public.project_leads_quotes_v1(w,k);q:=(r->'items'->0->>'id')::uuid;
 r:=public.project_leads_quote_write_v1(w,k,3,'request_approval',q,2,'{}');
 IF r->'quote'->>'status'<>'PENDING_APPROVAL' OR r->'lead'->>'version'<>'4' THEN RAISE EXCEPTION 'Approval request not persisted'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 BEGIN PERFORM public.project_leads_quote_write_v1(w,k,4,'approve',q,3,'{}'); RAISE EXCEPTION 'Nonadmin approval accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_quote_config_v1(w,k,'policy','{"approvalThreshold":null,"marginFloorPct":"20","followUpDays":[]}'); RAISE EXCEPTION 'Nonadmin policy write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 r:=public.project_leads_quote_write_v1(w,k,4,'approve',q,3,'{}');
 IF r->'quote'->>'status'<>'DRAFT' OR r->'quote'->>'version'<>'4' THEN RAISE EXCEPTION 'Approval not recorded'; END IF;
END $pl$;
RESET ROLE;
DO $pl$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM project_leads.audit_logs WHERE action='quote.approved' AND diff->>'approvedVersion'='4') THEN RAISE EXCEPTION 'Missing approval evidence'; END IF;
END $pl$;
-- The earlier stage-gate suite rolls back its stage definitions; seed the exact existing stage for this transaction only.
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt")
 VALUES(gen_random_uuid(),'po_received','PO received',14,now()) ON CONFLICT(key) DO NOTHING;
-- Historical issued quotation fixture only: this does not exercise or certify issuance.
UPDATE project_leads.quotes SET status='SENT',"sentAt"=now(),"sentById"='20000000-0000-4000-8000-000000000001' WHERE "leadId"='87000000-0000-4000-8000-000000000002';
INSERT INTO project_leads.quote_follow_ups(id,"leadId","quoteId","scheduledAt","updatedAt")
 SELECT gen_random_uuid(),"leadId",id,now(),now() FROM project_leads.quotes WHERE "leadId"='87000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; q uuid; r jsonb; f jsonb; old_content jsonb;
BEGIN
 r:=public.project_leads_quotes_v1(w,k);q:=(r->'items'->0->>'id')::uuid;old_content:=r->'items'->0->'customerSnapshot';f:=r->'followUps'->0;
 PERFORM public.project_leads_quote_write_v1(w,k,5,'complete_followup',(f->>'id')::uuid,1,'{"notes":"Disposable contact outcome"}');
 BEGIN PERFORM public.project_leads_quote_write_v1(w,k,5,'update',q,4,'{"showNotes":false}'); RAISE EXCEPTION 'Issued content editable'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.project_leads_quote_write_v1(w,k,5,'revise',q,4,'{"showNotes":true,"letterheadName":"Disposable quotation","paymentTerms":"60 days"}');
 IF r->'quote'->>'revision'<>'2' OR r->'quote'->>'status'<>'DRAFT' OR r->'lead'->>'version'<>'6' THEN RAISE EXCEPTION 'Revision not persisted'; END IF;
 r:=public.project_leads_quotes_v1(w,k,q);
 IF r->'items'->0->>'status'<>'SENT' OR r->'items'->0->'customerSnapshot' IS DISTINCT FROM old_content THEN RAISE EXCEPTION 'Issued revision changed prematurely'; END IF;
 r:=public.project_leads_quote_write_v1(w,k,6,'decide',q,4,'{"status":"ACCEPTED"}');
 IF r->'quote'->>'status'<>'ACCEPTED' OR r->'lead'->'stage'->>'key'<>'po_received' OR r->'quote'->'customerSnapshot' IS DISTINCT FROM old_content THEN RAISE EXCEPTION 'Decision or original content mismatch'; END IF;
END $pl$;
RESET ROLE;
-- Test the private lifecycle contract with disposable metadata. Actual storage/mailbox
-- byte verification is separate; no email or object is created by this SQL fixture.
INSERT INTO project_leads.contacts(id,"clientId",name,email,"updatedAt") VALUES('a0300000-0000-4000-8000-000000000010','50000000-0000-4000-8000-000000000001','Disposable Quote Contact','quotes@example.test',now());
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='87000000-0000-4000-8000-000000000002'; contact_id uuid:='a0300000-0000-4000-8000-000000000010';
 q uuid; old_id uuid; r jsonb; v integer; reference text; f jsonb; receipt jsonb; n jsonb; ts timestamptz;
BEGIN
 r:=public.project_leads_quotes_v1(w,k);q:=(r->'items'->0->>'id')::uuid;old_id:=(r->'items'->1->>'id')::uuid;
 v:=(r->'lead'->>'version')::integer;
 BEGIN PERFORM project_leads.quote_prepare_issue(w,k,q,v,1,contact_id); RAISE EXCEPTION 'Missing approval accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 r:=public.project_leads_quote_write_v1(w,k,v,'request_approval',q,1,'{}');
 r:=public.project_leads_quote_write_v1(w,k,v+1,'approve',q,2,'{}');v:=v+2;
 r:=project_leads.quote_prepare_issue(w,k,q,v,3,contact_id);reference:=(r->'quote'->>'quoteNo')||'-R'||(r->'quote'->>'revision');
 f:=jsonb_build_array(jsonb_build_object('filename',reference||'.pdf','mimeType','application/pdf','storageKey','quote/'||q||'/'||gen_random_uuid(),'sizeBytes',100,'checksum',repeat('a',64)),jsonb_build_object('filename',reference||'.docx','mimeType','application/vnd.openxmlformats-officedocument.wordprocessingml.document','storageKey','quote/'||q||'/'||gen_random_uuid(),'sizeBytes',200,'checksum',repeat('b',64)));
 receipt:=jsonb_build_object('delivery','CAPTURED_BY_DISPOSABLE_MAILBOX','recipient','quotes@example.test','messageId','disposable-sql-fixture','filename',reference||'.pdf','checksum',repeat('c',64));
 BEGIN PERFORM project_leads.quote_commit_issue(w,k,q,v,3,contact_id,f,receipt); RAISE EXCEPTION 'Mismatched delivery checksum accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 IF EXISTS(SELECT 1 FROM project_leads.attachments WHERE "ownerType"='quote' AND "ownerId"=q) THEN RAISE EXCEPTION 'Failed issuance retained records'; END IF;
 receipt:=receipt||jsonb_build_object('checksum',repeat('a',64));
 r:=project_leads.quote_commit_issue(w,k,q,v,3,contact_id,f,receipt);
 IF r->'quote'->>'status'<>'SENT' OR (SELECT status FROM project_leads.quotes WHERE id=old_id)<>'SUPERSEDED' OR (SELECT count(*) FROM project_leads.quote_follow_ups WHERE "quoteId"=q AND status='SCHEDULED')<>3 THEN RAISE EXCEPTION 'Issue lifecycle failed'; END IF;
 IF project_leads.quote_issued_object(w,q,'pdf')->>'checksum'<>repeat('a',64) OR project_leads.quote_issued_object(w,q,'docx')->>'checksum'<>repeat('b',64) THEN RAISE EXCEPTION 'Original issued file selection failed'; END IF;
 SELECT "sentAt" INTO ts FROM project_leads.quotes WHERE id=q;
 n:=project_leads.quote_run_due(ts+interval '4 days');IF n->>'reminders'<>'1' THEN RAISE EXCEPTION 'Follow-up due processing: %',n; END IF;
 n:=project_leads.quote_run_due(ts+interval '4 days');IF n->>'reminders'<>'0' THEN RAISE EXCEPTION 'Reminder duplicate'; END IF;
 n:=project_leads.quote_run_due(ts+interval '40 days');IF n->>'expired'<>'1' OR EXISTS(SELECT 1 FROM project_leads.quote_follow_ups WHERE "quoteId"=q AND status='SCHEDULED') THEN RAISE EXCEPTION 'Expiry processing: %',n; END IF;
 IF project_leads.quote_issued_object(w,q,'pdf')->>'checksum'<>repeat('a',64) THEN RAISE EXCEPTION 'Expired issued file lost'; END IF;
 IF has_function_privilege('authenticated','project_leads.quote_commit_issue(uuid,uuid,uuid,integer,integer,uuid,jsonb,jsonb)','EXECUTE') OR has_function_privilege('authenticated','project_leads.quote_run_due(timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'Private processor exposed'; END IF;
END $pl$;

-- Isolated CAD case, no collision with existing RFQ/BOQ FX fixtures.
INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'CAD','Canadian dollar',now()) ON CONFLICT(code) DO NOTHING;
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","contactId","quoteCurrencyCode","updatedAt") VALUES('a0300000-0000-4000-8000-000000000020','ACT03-CAD','CAD approval fixture','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','a0300000-0000-4000-8000-000000000010','CAD',now());
INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","buyingPrice","buyingCurrencyCode","priceStatus","updatedAt") VALUES(gen_random_uuid(),'a0300000-0000-4000-8000-000000000020',1,'CAD item',2,'87000000-0000-4000-8000-000000000001',100,'CAD','PRICED',now());
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0300000-0000-4000-8000-000000000020'; p jsonb; f jsonb:='{"showNotes":false,"letterheadName":"CAD fixture"}';
BEGIN
 p:=public.project_leads_quote_preview_v1(w,k,1,f);
 IF p->>'ready'<>'false' THEN RAISE EXCEPTION 'Missing foreign tax rule accepted'; END IF;
 PERFORM public.project_leads_quote_config_v1(w,k,'tax',jsonb_build_object('currencyCode','CAD','name','CAD zero tax','ratePct','0','effectiveFrom',(current_date-1)::text));
END $pl$;
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0300000-0000-4000-8000-000000000020'; p jsonb; f jsonb:='{"showNotes":false,"letterheadName":"CAD fixture"}';
BEGIN
 p:=public.project_leads_quote_preview_v1(w,k,1,f);
 IF p->>'ready'<>'true' OR p->'customerSnapshot'->'totals'->>'taxTotal'<>'0.00' OR p->'commercial'->>'approvalFxMissing'<>'true' THEN RAISE EXCEPTION 'Zero tax or missing threshold FX: %',p; END IF;
END $pl$;
INSERT INTO project_leads.fx_rates(id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate","updatedAt") VALUES(gen_random_uuid(),'CAD','PHP',40,current_date-1,now());
INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","updatedAt") VALUES(gen_random_uuid(),'quote_policy','{"approvalThreshold":"100","marginFloorPct":"90","followUpDays":[3,7,14]}',statement_timestamp()-interval '1 millisecond',now());
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0300000-0000-4000-8000-000000000020'; p jsonb; f jsonb:='{"showNotes":false,"letterheadName":"CAD fixture"}'; q uuid;
BEGIN
 p:=public.project_leads_quote_preview_v1(w,k,1,f);
 IF p->'commercial'->>'approvalRequired'<>'true' OR p->'commercial'->>'approvalFxMissing'<>'false' OR p->'commercial'->>'marginWarning'<>'true' OR (p->'commercial'->>'baseTotal')::numeric<>10800 THEN RAISE EXCEPTION 'CAD approval/margin parity: %',p; END IF;
 p:=public.project_leads_quote_write_v1(w,k,1,'create',NULL,NULL,f);q:=(p->'quote'->>'id')::uuid;
 PERFORM public.project_leads_quote_write_v1(w,k,2,'request_approval',q,1,'{}');
 PERFORM public.project_leads_quote_write_v1(w,k,3,'approve',q,2,'{}');
 PERFORM project_leads.quote_prepare_issue(w,k,q,4,3,'a0300000-0000-4000-8000-000000000010');
END $pl$;
INSERT INTO project_leads.fx_rates(id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate","updatedAt") VALUES(gen_random_uuid(),'CAD','PHP',41,current_date,now());
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0300000-0000-4000-8000-000000000020'; q uuid;
BEGIN
 SELECT id INTO q FROM project_leads.quotes WHERE "leadId"=k;
 BEGIN PERFORM project_leads.quote_prepare_issue(w,k,q,4,3,'a0300000-0000-4000-8000-000000000010'); RAISE EXCEPTION 'Stale FX approval accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 IF (SELECT status FROM project_leads.quotes WHERE id=q)<>'DRAFT' THEN RAISE EXCEPTION 'Stale approval mutated draft'; END IF;
END $pl$;
SELECT 'PROJECT_LEADS_ACT_03_CAD_APPROVAL_PARITY_PASS';

ROLLBACK;
SELECT 'PROJECT_LEADS_ACT_03_PRIVATE_ISSUE_CONTRACT_PASS';
SELECT 'PROJECT_LEADS_ACT_03_DRAFT_CONTRACT_PASS';
SELECT 'PROJECT_LEADS_ACT_03_APPROVAL_REVISION_DECISION_PASS';
