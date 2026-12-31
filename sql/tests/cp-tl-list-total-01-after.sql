-- CP-TL-LIST-TOTAL-01: post-migration signed parity, real saved revisions
-- and adversarial malformed-input tests. Disposable PostgreSQL only.
\set ON_ERROR_STOP on
INSERT INTO tl_total_before VALUES('derived_baseline',(SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) ORDER BY c.document_id)::text)) FROM private.tl03_document_commercial_totals c));
BEGIN;
CREATE FUNCTION private.tl03_total_qa_without_commercial_total(p jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
 SELECT p||pg_catalog.jsonb_build_object('rows',
  coalesce((SELECT pg_catalog.jsonb_agg(value-'commercialTotal' ORDER BY ord) FROM pg_catalog.jsonb_array_elements(p->'rows') WITH ORDINALITY AS a(value,ord)),'[]'::jsonb))
$$;
GRANT EXECUTE ON FUNCTION private.tl03_total_qa_without_commercial_total(jsonb) TO authenticated;

DO $unchanged$
BEGIN
 IF (SELECT payload FROM tl_total_before WHERE label='documents_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) ORDER BY d.id)::text)) FROM public.tradelink_documents d)
  OR (SELECT payload FROM tl_total_before WHERE label='events_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(e) ORDER BY e.event_id)::text)) FROM public.tradelink_document_events e) THEN
  RAISE EXCEPTION 'Migration changed operational records';
 END IF;
 IF (SELECT payload FROM tl_total_before WHERE label='history_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(h) ORDER BY h.document_id,h.revision)::text)) FROM private.tradelink_document_revision_snapshots h)
 OR (SELECT payload FROM tl_total_before WHERE label='guard_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',n.nspname||'.'||p.proname,'body',pg_catalog.md5(pg_catalog.pg_get_functiondef(p.oid)),'acl',p.proacl::text,'definer',p.prosecdef) ORDER BY n.nspname,p.proname)
   FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname IN ('public','private') AND p.proname IN ('tl03_guard_document_visibility','tl03_guard_document_revision_snapshot','tl03_capture_document_revision_snapshot','tl03_save','tl03_commit','tl03_document_revision_bundle','tl03_can_view_documents','tl03_can_manage','tl03_documents_bulk_action'))
 OR (SELECT payload FROM tl_total_before WHERE label='source_rls') IS DISTINCT FROM
  (SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',polname,'qual',pg_catalog.pg_get_expr(polqual,polrelid),'roles',polroles::text) ORDER BY polname) FROM pg_catalog.pg_policy WHERE polrelid='public.tradelink_documents'::regclass)
 THEN RAISE EXCEPTION 'Existing approval, visibility, RLS or immutable history changed'; END IF;
 IF (SELECT count(*) FROM private.tl03_document_commercial_totals) IS DISTINCT FROM
  (SELECT count(*) FROM public.tradelink_documents WHERE document_type IN ('quotation','esi') AND deleted_at IS NULL)
  OR EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals c JOIN public.tradelink_documents d ON d.id=c.document_id
   WHERE c.document_revision<>d.revision OR c.commercial_total IS DISTINCT FROM private.tl03_repository_commercial_total(d.document_type,d.content))
  OR EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals WHERE document_id='30000000-0000-4000-8000-000000000001')
 THEN RAISE EXCEPTION 'Derived backfill count, exact source value or terminal deletion is incorrect'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 PASS: deterministic private backfill, historical snapshots, source records, visibility/write guards and RLS unchanged.';
END $unchanged$;
DO $helper$
BEGIN
 -- Invalid pricing must be unavailable, not a fabricated zero.
 IF private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"BAD","vatType":"12","items":[{"kind":"item","quantity":1,"unitPrice":1}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('esi','{"documentType":"esi","currency":"PHP","vatType":"12","items":[{"kind":"item","quantity":"2","unitPrice":9}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"PHP","vatType":"12","discountValue":5,"items":[{"kind":"item","quantity":1,"unitPrice":10}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('po','{"documentType":"po","currency":"PHP","vatType":"12","items":[{"kind":"item","quantity":1,"unitPrice":10}]}'::jsonb) IS NOT NULL THEN RAISE EXCEPTION 'Malformed pricing produced an amount'; END IF;
 IF private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"PHP","vatType":"zero","items":[{"kind":"item","quantity":0.5,"unitPrice":3.02}]}'::jsonb) IS DISTINCT FROM '{"currency":"PHP","amount":"1.51"}'::jsonb
  OR private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"PHP","vatType":"zero","items":[{"kind":"item","quantity":0.1,"unitPrice":0.35}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('esi',pg_catalog.jsonb_build_object('documentType','esi','currency','USD','vatType','12','items',(SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kind','item','quantity',0.5,'unitPrice',5)) FROM pg_catalog.generate_series(1,250)))) IS DISTINCT FROM '{"currency":"USD","amount":"700.00"}'::jsonb
 THEN RAISE EXCEPTION 'Fractional quantity, conflicting cent precision or full 250 lines failed'; END IF;

 IF pg_catalog.has_function_privilege('authenticated','private.tl03_repository_commercial_total(text,jsonb)','EXECUTE')
  OR pg_catalog.has_function_privilege('authenticated','private.tl03_refresh_document_commercial_total()','EXECUTE')
  OR pg_catalog.has_table_privilege('authenticated','private.tl03_document_commercial_totals','INSERT,UPDATE,DELETE')
 THEN RAISE EXCEPTION 'Derived pricing writer or calculator exposed'; END IF;
END $helper$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $verify$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; doc uuid:='10000000-0000-4000-8000-000000000001';
 first_page jsonb; second_page jsonb; rows jsonb; entry jsonb; expected jsonb;
 legacy jsonb; exact_read jsonb; receipt jsonb; revised_payload jsonb; started timestamptz; i integer; cache_version text; after_cache text; old_history jsonb; new_history jsonb; new_doc uuid:='30000000-0000-4000-8000-000000000002';
BEGIN
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 second_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50);
 IF private.tl03_total_qa_without_commercial_total(first_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_page1')
  OR private.tl03_total_qa_without_commercial_total(second_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_page2')
 THEN RAISE EXCEPTION 'Manager page changed except new commercialTotal'; END IF;
 rows:=(first_page->'rows')||(second_page->'rows');
 IF public.tl03_documents_query(board,'TOTAL-QA-058','quotation','all','archived','visible',NULL,NULL,'updatedAt','desc',NULL,50)->'rows'->0->'commercialTotal' IS DISTINCT FROM '{"currency":"JPY","amount":"101.01"}'::jsonb THEN
  RAISE EXCEPTION 'Archived document no longer exposes its authorized amount';
 END IF;
 IF pg_catalog.jsonb_array_length(rows)<>60 OR (SELECT count(DISTINCT value->>'documentId') FROM pg_catalog.jsonb_array_elements(rows))<>60 THEN
  RAISE EXCEPTION '60 unique documents across 50+10 pages required'; END IF;
 FOR entry IN SELECT value FROM pg_catalog.jsonb_array_elements(rows) LOOP
  i:=((pg_catalog.substr(entry->>'documentNumber',10)::integer-1)%10)+1;
  expected:=CASE i WHEN 1 THEN '{"currency":"PHP","amount":"201.65"}'::jsonb
   WHEN 2 THEN '{"currency":"USD","amount":"425.50"}'::jsonb
   WHEN 3 THEN '{"currency":"EUR","amount":"0.00"}'::jsonb
   WHEN 4 THEN '{"currency":"SGD","amount":"100.12"}'::jsonb
   WHEN 7 THEN '{"currency":"AUD","amount":"0.00"}'::jsonb
   WHEN 8 THEN '{"currency":"JPY","amount":"101.01"}'::jsonb
   ELSE 'null'::jsonb END;
  IF entry->'commercialTotal' IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Incorrect amount on disposable fixture %',i; END IF;
 END LOOP;
 legacy:=public.tl03_documents_list(board,100);
 IF (SELECT pg_catalog.jsonb_agg(value-'commercialTotal' ORDER BY ord) FROM pg_catalog.jsonb_array_elements(legacy) WITH ORDINALITY AS a(value,ord))
  IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_legacy') THEN RAISE EXCEPTION 'Legacy list changed other fields'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(legacy) l JOIN pg_catalog.jsonb_array_elements(rows) r ON l->>'documentId'=r->>'documentId' WHERE l->'commercialTotal' IS DISTINCT FROM r->'commercialTotal') THEN RAISE EXCEPTION 'Legacy list total differs'; END IF;
 exact_read:=public.tl03_document_read(board,doc);
 IF exact_read-'commercialTotal' IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_read')
  OR exact_read->'commercialTotal' IS DISTINCT FROM '{"currency":"PHP","amount":"201.65"}'::jsonb THEN RAISE EXCEPTION 'Exact signed document read mismatch'; END IF;
 FOR i IN 1..6 LOOP
  started:=clock_timestamp();
  PERFORM public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
  INSERT INTO tl_total_timings VALUES('candidate',extract(epoch from clock_timestamp()-started)*1000);
 END LOOP;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 PASS: 60 exact totals and unchanged row/cursor/list/detail JSON; null and zero distinct';

 PERFORM set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
 PERFORM set_config('request.jwt.claim.session_id','66666666-6666-4666-8666-666666666666',true);
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 second_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50);
 IF private.tl03_total_qa_without_commercial_total(first_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='viewer_page1')
  OR private.tl03_total_qa_without_commercial_total(second_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='viewer_page2')
  OR first_page->>'totalCount'<>'59'
  OR EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements((first_page->'rows')||(second_page->'rows')) r WHERE r->>'documentNumber'='TOTAL-QA-060')
 THEN RAISE EXCEPTION 'Signed ordinary viewer access changed'; END IF;
 PERFORM set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
 PERFORM set_config('request.jwt.claim.session_id','22222222-2222-4222-8222-222222222222',true);
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 second_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50);
 IF private.tl03_total_qa_without_commercial_total(first_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='reviewer_page1')
  OR private.tl03_total_qa_without_commercial_total(second_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='reviewer_page2')
  OR NOT EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(first_page->'rows') r WHERE r->>'assignedStage'='primary')
 THEN RAISE EXCEPTION 'Assigned reviewer projection changed'; END IF;
 -- Direct SELECT adds no new source scope and cannot expose hidden rows.
 IF EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals c WHERE c.document_id='10000000-0000-4000-8000-000000000060')
  OR EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals c LEFT JOIN public.tradelink_documents d ON d.id=c.document_id WHERE d.id IS NULL OR d.revision<>c.document_revision)
 THEN RAISE EXCEPTION 'Derived read policy exposed a hidden or inaccessible source row'; END IF;
 BEGIN
  INSERT INTO private.tl03_document_commercial_totals(document_id,document_revision,commercial_total) VALUES('10000000-0000-4000-8000-000000000001',1,NULL);
  RAISE EXCEPTION 'Ordinary reviewer can insert derived prices';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  UPDATE private.tl03_document_commercial_totals SET commercial_total=NULL WHERE document_id='10000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'Ordinary reviewer can update derived prices';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  DELETE FROM private.tl03_document_commercial_totals WHERE document_id='10000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'Ordinary reviewer can delete derived prices';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 -- Foreign workspace and revoked session must stay denied.
 PERFORM set_config('request.jwt.claim.sub','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);
 PERFORM set_config('request.jwt.claim.session_id','44444444-4444-4444-8444-444444444444',true);
 BEGIN
  PERFORM public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
  RAISE EXCEPTION 'Foreign workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals) THEN RAISE EXCEPTION 'Foreign workspace accessed derived totals'; END IF;
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
 PERFORM set_config('request.jwt.claim.session_id','99999999-9999-4999-8999-999999999999',true);
 BEGIN
  PERFORM public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
  RAISE EXCEPTION 'Invalid session accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals) THEN RAISE EXCEPTION 'Revoked session accessed derived totals'; END IF;
 PERFORM set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
 exact_read:=public.tl03_document_read(board,doc);
 old_history:=public.tl03_document_revision_bundle(board,doc,1)->'selected';
 revised_payload:=exact_read->'content'||'{"currency":"USD","vatType":"exempt","discountType":"fixed","discountValue":0,"items":[{"id":"rev","kind":"item","quantity":2,"unitPrice":123.45}]}'::jsonb;
 receipt:=public.tl03_document_save(board,doc,1,'update',revised_payload,'draft');
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 IF receipt->>'revision'<>'2' OR first_page->'rows'->0->>'documentId' IS DISTINCT FROM doc::text
  OR first_page->'rows'->0->'commercialTotal' IS DISTINCT FROM '{"currency":"USD","amount":"246.90"}'::jsonb
  OR public.tl03_document_read(board,doc)->'commercialTotal' IS DISTINCT FROM first_page->'rows'->0->'commercialTotal'
  OR first_page->'rows'->0->>'createdAt' IS DISTINCT FROM exact_read->>'created_at'
 THEN RAISE EXCEPTION 'Signed revised amount or ordering incorrect'; END IF;
 SELECT xmin::text||':'||ctid::text INTO cache_version FROM private.tl03_document_commercial_totals WHERE document_id=doc AND document_revision=2;
 receipt:=public.tl03_document_save(board,doc,2,'update',revised_payload,'draft');
 SELECT xmin::text||':'||ctid::text INTO after_cache FROM private.tl03_document_commercial_totals WHERE document_id=doc AND document_revision=2;
 new_history:=public.tl03_document_revision_bundle(board,doc,1)->'selected';
 IF new_history->'content' IS DISTINCT FROM old_history->'content'
  OR new_history->>'revision'<>'1' OR new_history ? 'commercialTotal'
  OR cache_version IS NULL OR cache_version IS DISTINCT FROM after_cache
 THEN RAISE EXCEPTION 'Old immutable revision or unchanged derived row was modified'; END IF;
 IF receipt->>'idempotent'<>'true' OR public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50) IS DISTINCT FROM first_page
 THEN RAISE EXCEPTION 'Identical save changed amount/order'; END IF;
 -- Signed new create, hide/unhide and terminal delete must maintain the
 -- derived value without altering the existing source visibility contract.
 revised_payload:=pg_catalog.jsonb_build_object('documentType','esi','documentNumber','TOTAL-POST-CREATE','currency','EUR','vatType','zero',
  'items','[{"id":"post","kind":"item","quantity":1,"unitPrice":9.75}]'::jsonb,
  'verifiedBy','qa-reviewer-one@example.test','verifiedByEmail','qa-reviewer-one@example.test',
  'approvedBy','qa-reviewer-two@example.test','approvedByEmail','qa-reviewer-two@example.test');
 receipt:=public.tl03_document_save(board,new_doc,0,'create',revised_payload,'draft');
 IF receipt->>'revision'<>'1' OR public.tl03_document_read(board,new_doc)->'commercialTotal' IS DISTINCT FROM '{"currency":"EUR","amount":"9.75"}'::jsonb
 THEN RAISE EXCEPTION 'Derived trigger did not create a current signed amount'; END IF;
 SELECT xmin::text||':'||ctid::text INTO cache_version FROM private.tl03_document_commercial_totals WHERE document_id=new_doc;
 PERFORM public.tl03_documents_bulk_action(board,'hide',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',new_doc,'revision',1)));
 IF public.tl03_documents_query(board,'TOTAL-POST-CREATE','esi','all','all','visible',NULL,NULL,'updatedAt','desc',NULL,50)->>'totalCount'<>'0'
  OR public.tl03_documents_query(board,'TOTAL-POST-CREATE','esi','all','all','hidden',NULL,NULL,'updatedAt','desc',NULL,50)->'rows'->0->'commercialTotal' IS DISTINCT FROM '{"currency":"EUR","amount":"9.75"}'::jsonb
 THEN RAISE EXCEPTION 'Hide changed amount or listing scope'; END IF;
 PERFORM public.tl03_documents_bulk_action(board,'unhide',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',new_doc,'revision',1)));
 SELECT xmin::text||':'||ctid::text INTO after_cache FROM private.tl03_document_commercial_totals WHERE document_id=new_doc;
 IF cache_version IS DISTINCT FROM after_cache THEN RAISE EXCEPTION 'Hide/unhide unnecessarily rewrote derived total'; END IF;
 PERFORM public.tl03_documents_bulk_action(board,'delete',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',new_doc,'revision',1)));
 IF public.tl03_documents_query(board,'TOTAL-POST-CREATE','esi','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50)->>'totalCount'<>'0'
  OR public.tl03_document_read(board,new_doc) IS NOT NULL
  OR EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals WHERE document_id=new_doc)
 THEN RAISE EXCEPTION 'Terminal deleted document remained visible'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 PASS: viewer/reviewer access, hidden/deleted, foreign/revoked denial, signed create, revised currency, stable no-op, immutable history';
END $verify$;
RESET ROLE;
-- Preserve the existing archived-source restore transition. The disposable
-- older archive RPC is not activated here, so exercise its source metadata
-- transition directly without granting new capability.
DO $archive_restore$
DECLARE cv text; av text;
BEGIN
 SELECT xmin::text||':'||ctid::text INTO cv FROM private.tl03_document_commercial_totals WHERE document_id='10000000-0000-4000-8000-000000000058';
 UPDATE public.tradelink_documents SET archived_at=NULL WHERE id='10000000-0000-4000-8000-000000000058';
 SELECT xmin::text||':'||ctid::text INTO av FROM private.tl03_document_commercial_totals WHERE document_id='10000000-0000-4000-8000-000000000058';
 IF cv IS NULL OR cv IS DISTINCT FROM av THEN RAISE EXCEPTION 'Archive restoration unnecessarily rewrote pricing'; END IF;
 -- The existing production visibility guard explicitly prohibits restoring
 -- a terminal deleted record. Verify the projection does not bypass it.
 BEGIN
  UPDATE public.tradelink_documents SET deleted_at=NULL,deleted_by=NULL WHERE id='30000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'Terminal deleted record was improperly restored';
 EXCEPTION WHEN SQLSTATE 'PT410' THEN NULL; END;
 IF EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals WHERE document_id='30000000-0000-4000-8000-000000000001')
  OR NOT EXISTS(SELECT 1 FROM public.tradelink_documents WHERE id='30000000-0000-4000-8000-000000000001' AND deleted_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Terminal deletion guard or derived exclusion changed'; END IF;
END $archive_restore$;
INSERT INTO tl_total_before VALUES('atomic_before',(
 SELECT pg_catalog.jsonb_build_object('record',pg_catalog.to_jsonb(d),'derived',pg_catalog.to_jsonb(c),
  'history',(SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(h) ORDER BY h.revision) FROM private.tradelink_document_revision_snapshots h WHERE h.document_id=d.id),
  'events',(SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(ev) ORDER BY ev.event_id) FROM public.tradelink_document_events ev WHERE ev.document_id=d.id))
 FROM public.tradelink_documents d JOIN private.tl03_document_commercial_totals c ON c.document_id=d.id
 WHERE d.id='10000000-0000-4000-8000-000000000001'
));
CREATE FUNCTION private.tl03_total_qa_reject_write() RETURNS trigger LANGUAGE plpgsql AS $fail$
BEGIN
 IF NEW.document_id='10000000-0000-4000-8000-000000000001'::uuid AND NEW.document_revision=3 THEN
  RAISE EXCEPTION 'Disposable derived write failure' USING ERRCODE='PT409';
 END IF;
 RETURN NEW;
END $fail$;
CREATE TRIGGER tl03_total_qa_reject_write BEFORE UPDATE ON private.tl03_document_commercial_totals
 FOR EACH ROW EXECUTE FUNCTION private.tl03_total_qa_reject_write();
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $atomic$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; doc uuid:='10000000-0000-4000-8000-000000000001';
 payload jsonb;
BEGIN
 payload:=(public.tl03_document_read(board,doc)->'content')||'{"currency":"EUR","vatType":"12"}'::jsonb;
 BEGIN
  PERFORM public.tl03_document_save(board,doc,2,'update',payload,'draft');
  RAISE EXCEPTION 'Derived write failure did not abort source commit';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF SQLERRM<>'Disposable derived write failure' THEN RAISE; END IF;
 END;
END $atomic$;
RESET ROLE;
DO $atomic_verify$
BEGIN
 IF (SELECT payload FROM tl_total_before WHERE label='atomic_before') IS DISTINCT FROM (
  SELECT pg_catalog.jsonb_build_object('record',pg_catalog.to_jsonb(d),'derived',pg_catalog.to_jsonb(c),
   'history',(SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(h) ORDER BY h.revision) FROM private.tradelink_document_revision_snapshots h WHERE h.document_id=d.id),
   'events',(SELECT pg_catalog.jsonb_agg(pg_catalog.to_jsonb(ev) ORDER BY ev.event_id) FROM public.tradelink_document_events ev WHERE ev.document_id=d.id))
  FROM public.tradelink_documents d JOIN private.tl03_document_commercial_totals c ON c.document_id=d.id
  WHERE d.id='10000000-0000-4000-8000-000000000001'
 ) THEN RAISE EXCEPTION 'Derived trigger failure partially committed source, cache or history'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 PASS: archive restore stability and transactional failure rollback';
END $atomic_verify$;
DROP TRIGGER tl03_total_qa_reject_write ON private.tl03_document_commercial_totals;
DROP FUNCTION private.tl03_total_qa_reject_write();

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $write_candidate$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; doc uuid; i integer; payload jsonb; receipt jsonb; started timestamptz;
BEGIN
 FOR i IN 1..6 LOOP
  doc:=('20000000-0000-4000-8000-'||pg_catalog.lpad(i::text,12,'0'))::uuid;
  payload:=(public.tl03_document_read(board,doc)->'content')||pg_catalog.jsonb_build_object('remarks','Candidate full-capacity revision '||i);
  started:=clock_timestamp();
  receipt:=public.tl03_document_save(board,doc,2,'update',payload,'draft');
  INSERT INTO tl_total_timings VALUES('write-candidate',extract(epoch from clock_timestamp()-started)*1000);
  IF receipt->>'revision'<>'3' OR public.tl03_document_read(board,doc)->'commercialTotal' IS DISTINCT FROM '{"currency":"USD","amount":"700.00"}'::jsonb
   OR NOT EXISTS(SELECT 1 FROM private.tl03_document_commercial_totals WHERE document_id=doc AND document_revision=3)
   THEN RAISE EXCEPTION 'Capacity signed save did not update derived revision atomically'; END IF;
 END LOOP;
END $write_candidate$;

-- Six alternating pairs per actual signed manager and ordinary viewer on
-- 50 visible 250-line documents. Both old and new perform the same bounded
-- CTE/query and exercise the same role, filter, order and result envelope.
DO $capacity$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; i integer;
 actor text; role_name text; old_result jsonb; new_result jsonb;
 started timestamptz; old_ms double precision; new_ms double precision;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['manager','viewer'] LOOP
  actor:=CASE role_name WHEN 'manager' THEN 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' ELSE '55555555-5555-4555-8555-555555555555' END;
  PERFORM set_config('request.jwt.claim.sub',actor,true);
  PERFORM set_config('request.jwt.claim.session_id',CASE role_name WHEN 'manager' THEN '11111111-1111-4111-8111-111111111111' ELSE '66666666-6666-4666-8666-666666666666' END,true);
  PERFORM private.tl03_total_qa_baseline_query(board,'TOTAL-CAP-','all','all','active','visible',NULL,NULL,'updatedAt','desc',NULL,50);
  PERFORM public.tl03_documents_query(board,'TOTAL-CAP-','all','all','active','visible',NULL,NULL,'updatedAt','desc',NULL,50);
  FOR i IN 1..6 LOOP
   IF i%2=1 THEN
    started:=clock_timestamp();
    old_result:=private.tl03_total_qa_baseline_query(board,'TOTAL-CAP-','all','all','active','visible',NULL,NULL,'updatedAt','desc',NULL,50);
    old_ms:=extract(epoch from clock_timestamp()-started)*1000;
    started:=clock_timestamp();
    new_result:=public.tl03_documents_query(board,'TOTAL-CAP-','all','all','active','visible',NULL,NULL,'updatedAt','desc',NULL,50);
    new_ms:=extract(epoch from clock_timestamp()-started)*1000;
   ELSE
    started:=clock_timestamp();
    new_result:=public.tl03_documents_query(board,'TOTAL-CAP-','all','all','active','visible',NULL,NULL,'updatedAt','desc',NULL,50);
    new_ms:=extract(epoch from clock_timestamp()-started)*1000;
    started:=clock_timestamp();
    old_result:=private.tl03_total_qa_baseline_query(board,'TOTAL-CAP-','all','all','active','visible',NULL,NULL,'updatedAt','desc',NULL,50);
    old_ms:=extract(epoch from clock_timestamp()-started)*1000;
   END IF;
   INSERT INTO tl_total_timings VALUES(role_name||'-capacity-baseline',old_ms),(role_name||'-capacity-candidate',new_ms);
   IF private.tl03_total_qa_without_commercial_total(new_result) IS DISTINCT FROM old_result
     OR new_result->>'totalCount'<>'50' OR pg_catalog.jsonb_array_length(new_result->'rows')<>50
     OR EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(new_result->'rows') r WHERE r->'commercialTotal' IS DISTINCT FROM '{"currency":"USD","amount":"700.00"}'::jsonb)
    THEN RAISE EXCEPTION 'Full 50x250 capacity results not exact for %',role_name; END IF;
  END LOOP;
 END LOOP;
END $capacity$;
RESET ROLE;
DO $timing$
DECLARE b double precision;c double precision;bp double precision;cp double precision;role_name text;gate_failed boolean:=false;
BEGIN
 SELECT percentile_cont(.5) within group(order by elapsed_ms) INTO b FROM tl_total_timings WHERE label='baseline';
 SELECT percentile_cont(.5) within group(order by elapsed_ms) INTO c FROM tl_total_timings WHERE label='candidate';
 IF b IS NULL OR c IS NULL OR c>greatest(b*1.15,b+5) THEN gate_failed:=true; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 normal page: baseline median % ms; candidate median % ms; six reads, unchanged bounds',b,c;
 FOREACH role_name IN ARRAY ARRAY['manager','viewer'] LOOP
  SELECT percentile_cont(.5) within group(order by elapsed_ms),percentile_disc(.95) within group(order by elapsed_ms)
   INTO b,bp FROM tl_total_timings WHERE label=role_name||'-capacity-baseline';
  SELECT percentile_cont(.5) within group(order by elapsed_ms),percentile_disc(.95) within group(order by elapsed_ms)
   INTO c,cp FROM tl_total_timings WHERE label=role_name||'-capacity-candidate';
  RAISE NOTICE 'CP-TL-LIST-TOTAL-01 50x250 %: median % -> % ms; nearest-rank p95 % -> % ms',role_name,b,c,bp,cp;
  IF b IS NULL OR c IS NULL OR bp IS NULL OR cp IS NULL OR c>greatest(b*1.15,b+5) OR cp>greatest(bp*1.25,bp+10)
   THEN gate_failed:=true; END IF;
 END LOOP;
 SELECT percentile_cont(.5) within group(order by elapsed_ms),percentile_disc(.95) within group(order by elapsed_ms)
  INTO b,bp FROM tl_total_timings WHERE label='write-baseline';
 SELECT percentile_cont(.5) within group(order by elapsed_ms),percentile_disc(.95) within group(order by elapsed_ms)
  INTO c,cp FROM tl_total_timings WHERE label='write-candidate';
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 250-line signed writes: median % -> % ms; nearest-rank p95 % -> % ms',b,c,bp,cp;
 IF b IS NULL OR c IS NULL OR bp IS NULL OR cp IS NULL OR c>greatest(b*1.15,b+5) OR cp>greatest(bp*1.25,bp+10) THEN gate_failed:=true; END IF;
 IF gate_failed THEN RAISE EXCEPTION 'Repository or signed write median/p95 performance gate failed'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 performance PASS: normal/full 50x250 queries and 250-line signed write median/p95 gates';
 IF pg_catalog.has_function_privilege('anon','public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)','EXECUTE')
  OR pg_catalog.has_function_privilege('anon','private.tl03_repository_commercial_total(text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous total projection grant'; END IF;
END $timing$;
ROLLBACK;

-- Rehearse removing the additive projection in an isolated transaction.
-- Restoring the exact captured definitions leaves the original data,
-- authorization, visibility guard and history untouched.
BEGIN;
DO $rollback_check$
DECLARE definition text;
BEGIN
 IF (SELECT payload FROM tl_total_before WHERE label='documents_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(d) ORDER BY d.id)::text)) FROM public.tradelink_documents d)
  OR (SELECT payload FROM tl_total_before WHERE label='derived_baseline') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(c) ORDER BY c.document_id)::text)) FROM private.tl03_document_commercial_totals c)
  OR (SELECT payload FROM tl_total_before WHERE label='history_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(h) ORDER BY h.document_id,h.revision)::text)) FROM private.tradelink_document_revision_snapshots h)
  OR (SELECT payload FROM tl_total_before WHERE label='events_fingerprint') IS DISTINCT FROM
  (SELECT pg_catalog.to_jsonb(pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(ev) ORDER BY ev.event_id)::text)) FROM public.tradelink_document_events ev)
 THEN RAISE EXCEPTION 'Acceptance transaction rollback failed to restore exact source/history/events/derived payload'; END IF;
 FOR definition IN SELECT value FROM pg_catalog.jsonb_array_elements_text((SELECT payload FROM tl_total_before WHERE label='old_functions')) LOOP
  EXECUTE definition;
 END LOOP;
END $rollback_check$;
DROP TRIGGER tl03_document_commercial_total_refresh ON public.tradelink_documents;
DROP TABLE private.tl03_document_commercial_totals;
DROP FUNCTION private.tl03_refresh_document_commercial_total();
DROP FUNCTION private.tl03_repository_commercial_total(text,jsonb);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $restored$
BEGIN
 IF public.tl03_documents_query('264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50)
 IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_page1')
 THEN RAISE EXCEPTION 'Exact old signed result not restored by additive rollback'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 PASS: additive rollback restored exact signed output and source/history fingerprints';
END $restored$;
RESET ROLE;
ROLLBACK;
