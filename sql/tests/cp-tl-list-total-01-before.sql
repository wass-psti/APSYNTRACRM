-- CP-TL-LIST-TOTAL-01, disposable PostgreSQL ONLY. Seed signed documents
-- and capture exact old response envelopes before installing the candidate.
\set ON_ERROR_STOP on
BEGIN;
-- Disposable fixture only: match the actual installed shared source RLS.
-- Existing production policy is not modified by the migration.
ALTER POLICY tl03_docs_read ON public.tradelink_documents USING (private.tl03_can_view_documents(board_id) IS TRUE);
CREATE TEMP TABLE tl_total_before(label text primary key,payload jsonb);
CREATE TEMP TABLE tl_total_timings(label text,elapsed_ms double precision);
GRANT INSERT,SELECT ON tl_total_before,tl_total_timings TO authenticated;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $fixtures$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 doc uuid;
 payload jsonb;
 extra jsonb;
 kind text;
 i integer;
 receipt jsonb;
BEGIN
 FOR i IN 1..60 LOOP
  doc:=('10000000-0000-4000-8000-'||pg_catalog.lpad(i::text,12,'0'))::uuid;
  kind:=CASE ((i-1)%10)+1 WHEN 2 THEN 'esi' WHEN 4 THEN 'esi' WHEN 5 THEN 'po' WHEN 7 THEN 'esi' WHEN 9 THEN 'packing' WHEN 10 THEN 'esi' ELSE 'quotation' END;
  extra:=CASE ((i-1)%10)+1
   WHEN 1 THEN '{"currency":"PHP","vatType":"12","discountType":"percentage","discountValue":10,"items":[{"id":"a","kind":"item","quantity":2,"unitPrice":99.95},{"id":"b","kind":"item","quantity":3,"unitPrice":0.05},{"id":"c","kind":"note","quantity":100,"unitPrice":100}]}'::jsonb
   WHEN 2 THEN '{"currency":"USD","vatType":"15_ksa","discountType":"fixed","discountValue":6.2,"items":[{"id":"a","kind":"item","quantity":3,"unitPrice":125.4}]}'::jsonb
   WHEN 3 THEN '{"currency":"EUR","vatType":"zero","items":[{"id":"a","kind":"item","quantity":3,"unitPrice":0}]}'::jsonb
   WHEN 4 THEN '{"currency":"SGD","vatType":"exempt","exchangeRate":47,"items":[{"id":"a","kind":"item","quantity":1,"unitPrice":100.12}]}'::jsonb
   WHEN 5 THEN '{"currency":"PHP","vatType":"12","items":[{"id":"a","kind":"item","quantity":2,"unitPrice":10}]}'::jsonb
   WHEN 6 THEN '{"currency":"PHP","items":[{"id":"a","kind":"item","quantity":1,"unitPrice":10}]}'::jsonb
   WHEN 7 THEN '{"currency":"AUD","vatType":"15_tkm","discountType":"percentage","discountValue":100,"items":[{"id":"a","kind":"item","quantity":1,"unitPrice":100}]}'::jsonb
   WHEN 8 THEN '{"currency":"JPY","vatType":"zero","items":[{"id":"a","kind":"item","quantity":1,"unitPrice":101.005}]}'::jsonb
   WHEN 9 THEN '{"items":[{"id":"a","kind":"item","quantity":1,"unitPrice":1}]}'::jsonb
   ELSE '{"currency":"PHP","vatType":"zero","items":[{"id":"a","kind":"note","description":"No priced line"}]}'::jsonb END;
  payload:=pg_catalog.jsonb_build_object('documentType',kind,'documentNumber','TOTAL-QA-'||pg_catalog.lpad(i::text,3,'0'),
   'customerName','Disposable total fixture','date','2026-12-31',
   'verifiedBy','qa-reviewer-one@example.test','verifiedByEmail','qa-reviewer-one@example.test',
   'approvedBy','qa-reviewer-two@example.test','approvedByEmail','qa-reviewer-two@example.test')||extra;
  receipt:=public.tl03_document_save(board,doc,0,'create',payload,'draft');
  IF receipt->>'documentId'<>doc::text OR receipt->>'revision'<>'1' THEN RAISE EXCEPTION 'Signed total fixture save failed'; END IF;
 END LOOP;
 -- The fixture now uses the registered production capacity validator.
 -- All 250-line documents are created by the genuine signed save and
 -- therefore also captured by the installed immutable history trigger.
 FOR i IN 1..50 LOOP
  doc:=('20000000-0000-4000-8000-'||pg_catalog.lpad(i::text,12,'0'))::uuid;
  kind:=CASE WHEN i%2=0 THEN 'esi' ELSE 'quotation' END;
  payload:=pg_catalog.jsonb_build_object('documentType',kind,'documentNumber','TOTAL-CAP-'||pg_catalog.lpad(i::text,3,'0'),
    'customerName','Disposable capacity fixture','currency','USD','vatType','12','discountType','fixed','discountValue',0,
    'items',(SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id','capacity-'||n,'kind','item',
       'description','Capacity priced item '||n,'quantity',0.5,'unitPrice',5) ORDER BY n)
      FROM pg_catalog.generate_series(1,250) n),
    'verifiedBy','qa-reviewer-one@example.test','verifiedByEmail','qa-reviewer-one@example.test',
    'approvedBy','qa-reviewer-two@example.test','approvedByEmail','qa-reviewer-two@example.test');
  receipt:=public.tl03_document_save(board,doc,0,'create',payload,'draft');
  IF receipt->>'documentId'<>doc::text THEN RAISE EXCEPTION 'Capacity seed save failed'; END IF;
 END LOOP;
 doc:='30000000-0000-4000-8000-000000000001';
 payload:=pg_catalog.jsonb_build_object('documentType','quotation','documentNumber','TOTAL-DELETED-BASE',
  'currency','USD','vatType','zero','items','[{"id":"old","kind":"item","quantity":1,"unitPrice":1}]'::jsonb,
  'verifiedBy','qa-reviewer-one@example.test','verifiedByEmail','qa-reviewer-one@example.test',
  'approvedBy','qa-reviewer-two@example.test','approvedByEmail','qa-reviewer-two@example.test');
 receipt:=public.tl03_document_save(board,doc,0,'create',payload,'draft');
 receipt:=public.tl03_documents_bulk_action(board,'delete',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',doc,'revision',1)));
 IF receipt->>'applied'<>'1' THEN RAISE EXCEPTION 'Terminal deleted baseline fixture failed'; END IF;
END $fixtures$;
DO $write_baseline$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; doc uuid; payload jsonb; receipt jsonb; started timestamptz; i integer;
BEGIN
 FOR i IN 1..6 LOOP
  doc:=('20000000-0000-4000-8000-'||pg_catalog.lpad(i::text,12,'0'))::uuid;
  payload:=(public.tl03_document_read(board,doc)->'content')||pg_catalog.jsonb_build_object('remarks','Baseline full-capacity revision '||i);
  started:=clock_timestamp();
  receipt:=public.tl03_document_save(board,doc,1,'update',payload,'draft');
  INSERT INTO tl_total_timings VALUES('write-baseline',extract(epoch from clock_timestamp()-started)*1000);
  IF receipt->>'revision'<>'2' THEN RAISE EXCEPTION 'Signed baseline capacity save failed'; END IF;
 END LOOP;
END $write_baseline$;
RESET ROLE;
DO $capacity_baseline$
DECLARE definition text;
BEGIN
 IF (SELECT count(*) FROM public.tradelink_documents d WHERE d.document_number LIKE 'TOTAL-CAP-%'
      AND jsonb_array_length(d.content->'items')=250 AND octet_length(d.content::text)<=2097152)<>50
 THEN RAISE EXCEPTION 'Full page of registered-capacity documents missing'; END IF;
 definition:=pg_catalog.pg_get_functiondef('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure);
 IF pg_catalog.strpos(definition,'CREATE OR REPLACE FUNCTION private.tl03_documents_query(')<>1 THEN RAISE EXCEPTION 'Capacity query baseline definition drift'; END IF;
 EXECUTE pg_catalog.replace(definition,'CREATE OR REPLACE FUNCTION private.tl03_documents_query(','CREATE FUNCTION private.tl03_total_qa_baseline_query(');
END $capacity_baseline$;
REVOKE ALL ON FUNCTION private.tl03_total_qa_baseline_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_total_qa_baseline_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer) TO authenticated;

-- Make an older document land on page two; manager-only hidden row 60 and
-- archived row 59 exercise unchanged visibility/paging. Disposable only.
UPDATE public.tradelink_documents
 SET created_at=timestamptz '2026-11-01 00:00:00+00',
 updated_at=timestamptz '2026-11-01 00:00:00+00'+pg_catalog.substr(document_number,10)::integer*interval '1 minute'
 WHERE document_number LIKE 'TOTAL-QA-%';
UPDATE public.tradelink_documents SET hidden_at=now(),hidden_by='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' WHERE document_number='TOTAL-QA-060';
UPDATE public.tradelink_documents SET archived_at=now() WHERE document_number='TOTAL-QA-058';
INSERT INTO tl_total_before VALUES('documents_fingerprint',(SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) ORDER BY d.id)::text)) FROM public.tradelink_documents d)),
 ('events_fingerprint',(SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(e) ORDER BY e.event_id)::text)) FROM public.tradelink_document_events e)),
 ('history_fingerprint',(SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(h) ORDER BY h.document_id,h.revision)::text)) FROM private.tradelink_document_revision_snapshots h)),
 ('guard_fingerprint',(SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',n.nspname||'.'||p.proname,'body',pg_catalog.md5(pg_catalog.pg_get_functiondef(p.oid)),'acl',p.proacl::text,'definer',p.prosecdef) ORDER BY n.nspname,p.proname)
  FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname IN ('public','private') AND p.proname IN ('tl03_guard_document_visibility','tl03_guard_document_revision_snapshot','tl03_capture_document_revision_snapshot','tl03_save','tl03_commit','tl03_document_revision_bundle','tl03_can_view_documents','tl03_can_manage','tl03_documents_bulk_action'))),
 ('source_rls',(SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',polname,'qual',pg_catalog.pg_get_expr(polqual,polrelid),'roles',polroles::text) ORDER BY polname) FROM pg_catalog.pg_policy WHERE polrelid='public.tradelink_documents'::regclass)),
 ('old_functions',(SELECT pg_catalog.jsonb_agg(pg_catalog.pg_get_functiondef(signature::regprocedure) ORDER BY signature)
   FROM (VALUES('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'),('public.tl03_documents_list(uuid,integer)'),('public.tl03_document_read(uuid,uuid)')) AS v(signature)));

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $capture$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; first_page jsonb; started timestamptz; i integer;
BEGIN
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 INSERT INTO tl_total_before VALUES('manager_page1',first_page),
 ('manager_page2',public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50)),
 ('manager_legacy',public.tl03_documents_list(board,100)),
 ('manager_read',public.tl03_document_read(board,'10000000-0000-4000-8000-000000000001'));
 FOR i IN 1..6 LOOP
  started:=clock_timestamp();
  PERFORM public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
  INSERT INTO tl_total_timings VALUES('baseline',extract(epoch from clock_timestamp()-started)*1000);
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
 PERFORM set_config('request.jwt.claim.session_id','66666666-6666-4666-8666-666666666666',true);
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 INSERT INTO tl_total_before VALUES('viewer_page1',first_page),
 ('viewer_page2',public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50));
 PERFORM set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
 PERFORM set_config('request.jwt.claim.session_id','22222222-2222-4222-8222-222222222222',true);
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(first_page->'rows') r WHERE r->>'assignedStage'='primary')
 THEN RAISE EXCEPTION 'Assigned reviewer fixture unavailable'; END IF;
 INSERT INTO tl_total_before VALUES('reviewer_page1',first_page),
 ('reviewer_page2',public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50));
END $capture$;
RESET ROLE;
COMMIT;
