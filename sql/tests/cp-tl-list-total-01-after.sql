-- CP-TL-LIST-TOTAL-01: post-migration signed parity, real saved revisions
-- and adversarial malformed-input tests. Disposable PostgreSQL only.
\set ON_ERROR_STOP on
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
END $unchanged$;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $verify$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; doc uuid:='10000000-0000-4000-8000-000000000001';
 first_page jsonb; second_page jsonb; rows jsonb; entry jsonb; expected jsonb;
 legacy jsonb; exact_read jsonb; receipt jsonb; revised_payload jsonb; started timestamptz; i integer;
BEGIN
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 second_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',first_page->'nextCursor',50);
 IF private.tl03_total_qa_without_commercial_total(first_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_page1')
  OR private.tl03_total_qa_without_commercial_total(second_page) IS DISTINCT FROM (SELECT payload FROM tl_total_before WHERE label='manager_page2')
 THEN RAISE EXCEPTION 'Manager page changed except new commercialTotal'; END IF;
 rows:=(first_page->'rows')||(second_page->'rows');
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
 -- Invalid pricing must be unavailable, not a fabricated zero.
 IF private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"BAD","vatType":"12","items":[{"kind":"item","quantity":1,"unitPrice":1}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('esi','{"documentType":"esi","currency":"PHP","vatType":"12","items":[{"kind":"item","quantity":"2","unitPrice":9}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"PHP","vatType":"12","discountValue":5,"items":[{"kind":"item","quantity":1,"unitPrice":10}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('po','{"documentType":"po","currency":"PHP","vatType":"12","items":[{"kind":"item","quantity":1,"unitPrice":10}]}'::jsonb) IS NOT NULL THEN RAISE EXCEPTION 'Malformed pricing produced an amount'; END IF;
 IF private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"PHP","vatType":"zero","items":[{"kind":"item","quantity":0.5,"unitPrice":3.02}]}'::jsonb) IS DISTINCT FROM '{"currency":"PHP","amount":"1.51"}'::jsonb
  OR private.tl03_repository_commercial_total('quotation','{"documentType":"quotation","currency":"PHP","vatType":"zero","items":[{"kind":"item","quantity":0.1,"unitPrice":0.35}]}'::jsonb) IS NOT NULL
  OR private.tl03_repository_commercial_total('esi',pg_catalog.jsonb_build_object('documentType','esi','currency','USD','vatType','12','items',(SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kind','item','quantity',0.5,'unitPrice',5)) FROM pg_catalog.generate_series(1,250)))) IS DISTINCT FROM '{"currency":"USD","amount":"700.00"}'::jsonb
 THEN RAISE EXCEPTION 'Fractional quantity, conflicting cent precision or full 250 lines failed'; END IF;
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
 -- Foreign workspace and revoked session must stay denied.
 PERFORM set_config('request.jwt.claim.sub','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);
 PERFORM set_config('request.jwt.claim.session_id','44444444-4444-4444-8444-444444444444',true);
 BEGIN
  PERFORM public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
  RAISE EXCEPTION 'Foreign workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
 PERFORM set_config('request.jwt.claim.session_id','99999999-9999-4999-8999-999999999999',true);
 BEGIN
  PERFORM public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
  RAISE EXCEPTION 'Invalid session accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
 exact_read:=public.tl03_document_read(board,doc);
 revised_payload:=exact_read->'content'||'{"currency":"USD","vatType":"exempt","discountType":"fixed","discountValue":0,"items":[{"id":"rev","kind":"item","quantity":2,"unitPrice":123.45}]}'::jsonb;
 receipt:=public.tl03_document_save(board,doc,1,'update',revised_payload,'draft');
 first_page:=public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50);
 IF receipt->>'revision'<>'2' OR first_page->'rows'->0->>'documentId' IS DISTINCT FROM doc::text
  OR first_page->'rows'->0->'commercialTotal' IS DISTINCT FROM '{"currency":"USD","amount":"246.90"}'::jsonb
  OR public.tl03_document_read(board,doc)->'commercialTotal' IS DISTINCT FROM first_page->'rows'->0->'commercialTotal'
  OR first_page->'rows'->0->>'createdAt' IS DISTINCT FROM exact_read->>'created_at'
 THEN RAISE EXCEPTION 'Signed revised amount or ordering incorrect'; END IF;
 receipt:=public.tl03_document_save(board,doc,2,'update',revised_payload,'draft');
 IF receipt->>'idempotent'<>'true' OR public.tl03_documents_query(board,'TOTAL-QA-','all','all','all','all',NULL,NULL,'updatedAt','desc',NULL,50) IS DISTINCT FROM first_page
 THEN RAISE EXCEPTION 'Identical save changed amount/order'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 PASS: viewer access/hidden, foreign/revoked denial, revised currency/amount and stable no-op';
END $verify$;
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
 IF gate_failed THEN RAISE EXCEPTION 'Repository median or capacity p95 performance gate failed'; END IF;
 RAISE NOTICE 'CP-TL-LIST-TOTAL-01 performance PASS: normal and full 50x250 page median/p95 gates';
 IF pg_catalog.has_function_privilege('anon','public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)','EXECUTE')
  OR pg_catalog.has_function_privilege('anon','private.tl03_repository_commercial_total(text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous total projection grant'; END IF;
END $timing$;
ROLLBACK;
