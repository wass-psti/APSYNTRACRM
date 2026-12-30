-- Disposable readback after applying candidate exactly once.
GRANT SELECT ON frt_outstanding_cases,frt_outstanding_before TO authenticated;
SET ROLE authenticated;
DO $test$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 finance uuid:='00000000-0000-4000-8000-000000000051';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 inactive uuid:='00000000-0000-4000-8000-000000000053';
 foreign_actor uuid:='00000000-0000-4000-8000-000000000054';
 old_row record; item jsonb; expected record; a uuid; receipt jsonb; stripped jsonb; bank jsonb; count_rows integer;
BEGIN
 FOR old_row IN SELECT * FROM frt_outstanding_before ORDER BY actor,limit_rows LOOP
  PERFORM set_config('request.jwt.claim.sub',old_row.actor::text,true);
  receipt:=public.frt_register_page(w,'WASS','QA outstanding',old_row.limit_rows);
  SELECT coalesce(jsonb_agg(value-'liquidation_outstanding' ORDER BY ordinality),'[]'::jsonb) INTO stripped
   FROM jsonb_array_elements(receipt->'rows') WITH ORDINALITY;
  IF jsonb_set(receipt,'{rows}',stripped) IS DISTINCT FROM old_row.receipt THEN
   RAISE EXCEPTION 'Existing register row/order/totals/limit values changed';
  END IF;
  count_rows:=0;
  FOR item IN SELECT value FROM jsonb_array_elements(receipt->'rows') LOOP
   SELECT * INTO STRICT expected FROM frt_outstanding_cases WHERE id=(item->>'id')::uuid;
   IF jsonb_typeof(item->'liquidation_outstanding') IS DISTINCT FROM 'boolean' OR
      (item->>'liquidation_outstanding')::boolean IS DISTINCT FROM expected.expected_outstanding OR
      ((item->>'liquidation_outstanding')::boolean AND coalesce((item->>'deadline_at')::timestamptz<now(),false))
       IS DISTINCT FROM expected.expected_overdue THEN
    RAISE EXCEPTION 'Outstanding/deadline projection mismatch for %',expected.title;
   END IF;
   bank:=public.frt_bank_execution_snapshot(w,expected.id);
   IF expected.title NOT LIKE '%Rejected legacy' AND (bank->>'overdue')::boolean IS DISTINCT FROM expected.expected_overdue THEN
    RAISE EXCEPTION 'Signed bank overdue mismatch for %',expected.title;
   END IF;
   count_rows:=count_rows+1;
  END LOOP;
  IF count_rows<>least(old_row.limit_rows,9) THEN RAISE EXCEPTION 'Unexpected bounded page size'; END IF;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 IF jsonb_array_length(public.frt_register_page(w,'WAO','QA outstanding',100)->'rows')<>0 THEN
  RAISE EXCEPTION 'Requesting company scope changed'; END IF;
 FOREACH a IN ARRAY ARRAY[inactive,foreign_actor] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  BEGIN
   PERFORM public.frt_register_page(w,'WASS','QA outstanding',100);
   RAISE EXCEPTION 'Unauthorized signed register accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub','',true);
 BEGIN
  PERFORM public.frt_register_page(w,'WASS','QA outstanding',100);
  RAISE EXCEPTION 'Missing actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
DO $test$
BEGIN
 IF EXISTS(SELECT 1 FROM frt_outstanding_metadata b,pg_proc p
   WHERE p.oid='public.frt_register_page(uuid,text,text,integer)'::regprocedure AND
   ROW(b.proowner,b.proacl,b.provolatile,b.prosecdef,b.proconfig,b.prorettype) IS DISTINCT FROM
   ROW(p.proowner,p.proacl,p.provolatile,p.prosecdef,p.proconfig,p.prorettype)) OR
   has_function_privilege('anon','public.frt_register_page(uuid,text,text,integer)','EXECUTE') OR
   NOT has_function_privilege('authenticated','public.frt_register_page(uuid,text,text,integer)','EXECUTE') THEN
   RAISE EXCEPTION 'Existing ACL/owner/function attributes changed'; END IF;
 IF EXISTS(SELECT 1 FROM frt_outstanding_fingerprints b WHERE
   b.requests IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) FROM public.frt_requests r) OR
   b.liquidations IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(l) ORDER BY id)::text,'')) FROM public.frt_liquidations l) OR
   b.submissions IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(s) ORDER BY id)::text,'')) FROM public.frt_liquidation_submissions s) OR
   b.bank IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(b) ORDER BY id)::text,'')) FROM public.frt_bank_executions b) OR
   b.audit IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_audit_logs a) OR
   b.attachments IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_attachments a)) THEN
   RAISE EXCEPTION 'Existing financial/audit records changed'; END IF;
END $test$;
SELECT 'CP_FRT_LIQUIDATION_OUTSTANDING_PASS: 9 scenarios, signed Finance/Requestor, exact 1/5/100 pages, no false settled overdue, revoked/foreign/missing denied, unchanged ACL and financial fingerprints' AS result;
