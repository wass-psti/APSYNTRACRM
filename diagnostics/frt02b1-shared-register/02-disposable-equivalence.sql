-- CP-FRT-PARITY-02B: signed disposable register eligibility, pagination, exact facets and read-only behavior.
BEGIN;
CREATE TEMP TABLE frt02b_cases(id uuid PRIMARY KEY,label text NOT NULL);
CREATE TEMP TABLE frt02b_before AS SELECT
 md5(prosrc) body_hash,proowner,proacl,provolatile,prosecdef,proconfig
 FROM pg_proc WHERE oid='public.frt_register_page(uuid,text,text,integer)'::regprocedure;

DO $fixture$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 finance uuid:='00000000-0000-4000-8000-000000000051';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 inactive uuid:='00000000-0000-4000-8000-000000000053';
 unresolved uuid:='99999999-9999-4999-8999-999999999999';
 req uuid; item record;
BEGIN
 -- Two historical names share the same display label; one has no name at all.
 -- A stable UUID, not a name or broad directory, identifies each option.
 UPDATE public.profiles SET display_name='Signed Requestor' WHERE id=inactive;
 INSERT INTO auth.users(id) VALUES(unresolved),('99999999-9999-4999-8999-999999999998'),('99999999-9999-4999-8999-999999999997');
 INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status,display_name) VALUES
  (w,'99999999-9999-4999-8999-999999999998','GENERAL_MANAGER',true,'active','Disposable GM'),
  (w,'99999999-9999-4999-8999-999999999997','FINANCE_APPROVER',true,'active','Disposable Finance Approver');
 -- More than the default first 100 rows. The older requestor is absent from
 -- an unfiltered bounded page, but must remain selectable and fully matched.
 FOR i IN 1..120 LOOP
  INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
   date_needed,description,total_amount,created_at,status)
  SELECT w,id,finance,'QA-FACET-'||gen_random_uuid(),'QA-FACET same '||i,'IT','WASS - CASH IN BANK',
   current_date,'Disposable only',100,now()+(i||' seconds')::interval,'PENDING_APPROVAL'
  FROM public.frt_companies WHERE workspace_id=w AND code='WASS';
 END LOOP;
 FOR item IN SELECT * FROM (VALUES
  ('own filed cross','WASS',requester,'PSTI PNB','PENDING_APPROVAL','FILED',1,false),
  ('own blocked cross','WASS',requester,'CASH IN BANK – PSTI – BPI','BLOCKED','NOT_FILED',2,false),
  ('own same','WASS',requester,'WASS','PENDING_APPROVAL','NOT_FILED',3,false),
  ('own unknown','WASS',requester,'PSTI source not mapped','PENDING_APPROVAL','NOT_FILED',4,false),
  ('own cash','WASS',requester,'CASH ON HAND','PENDING_APPROVAL','NOT_FILED',5,false),
  ('peer cross','WASS',finance,'WAO - CASH IN BANK','PENDING_APPROVAL','NOT_FILED',6,false),
  ('archived cross','WASS',requester,'PSTI - CASH IN BANK','PENDING_APPROVAL','NOT_FILED',7,true),
  ('lending peer','PSTI',finance,'CASH IN BANK – WASS – BPI','PENDING_APPROVAL','NOT_FILED',8,false),
  ('lending own','PSTI',requester,'WASS - CASH IN BANK','PENDING_APPROVAL','NOT_FILED',9,false),
  ('lending other company','WAO',requester,'WASS','PENDING_APPROVAL','NOT_FILED',10,false),
  ('historical duplicate label','WAO',inactive,'WAO - CASH IN BANK','PENDING_APPROVAL','NOT_FILED',11,false),
  ('unresolved historical','WAO',unresolved,'WAO - CASH IN BANK','PENDING_APPROVAL','NOT_FILED',12,false)
 ) t(label,company,owner,source,status,filing,age,archived)
 LOOP
  INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
   date_needed,description,total_amount,created_at,status,filing_status,archived_at)
  SELECT w,id,item.owner,'QA-FACET-'||gen_random_uuid(),'QA-FACET '||item.label,'IT',item.source,
   current_date-item.age,'Disposable only',100,now()-((item.age+1)||' days')::interval,item.status,item.filing,
   CASE WHEN item.archived THEN now() END
  FROM public.frt_companies WHERE workspace_id=w AND code=item.company RETURNING id INTO req;
  INSERT INTO frt02b_cases VALUES(req,item.label);
 END LOOP;
END $fixture$;
CREATE TEMP TABLE frt02b_fingerprints AS SELECT
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) FROM public.frt_requests r) AS requests,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(l) ORDER BY id)::text,'')) FROM public.frt_liquidations l) AS liquidations,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(s) ORDER BY id)::text,'')) FROM public.frt_liquidation_submissions s) AS submissions,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(b) ORDER BY id)::text,'')) FROM public.frt_bank_executions b) AS bank,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_audit_logs a) AS audit,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_attachments a) AS attachments;
GRANT SELECT ON frt02b_cases TO authenticated;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 finance uuid:='00000000-0000-4000-8000-000000000051';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 inactive uuid:='00000000-0000-4000-8000-000000000053';
 foreign_actor uuid:='00000000-0000-4000-8000-000000000054';
 a uuid; p integer; global_receipt jsonb; old jsonb; selected jsonb; scoped jsonb; expected uuid;
BEGIN
 FOREACH a IN ARRAY ARRAY[finance,requester,'99999999-9999-4999-8999-999999999998'::uuid,'99999999-9999-4999-8999-999999999997'::uuid] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  global_receipt:=public.frt_register_page_v2(w,'WASS','',100,NULL,'global',NULL,'all','all',NULL,NULL);
  old:=public.frt_register_page(w,'WASS','',100);
  IF global_receipt-'requestors' IS DISTINCT FROM old OR
   (SELECT coalesce(sum((j->>'count')::int),0) FROM jsonb_array_elements(global_receipt->'requestors') j)<>(old->>'matching')::int
   THEN RAISE EXCEPTION 'Default Global fast path did not preserve old projection and exact facets'; END IF;
  FOREACH p IN ARRAY ARRAY[1,5,100,2000] LOOP
   global_receipt:=public.frt_register_page_v2(w,'WASS','QA-FACET',p,NULL,'global','WASS','all','all',NULL,NULL);
   old:=public.frt_register_page(w,'WASS','QA-FACET',p);
   IF global_receipt-'requestors' IS DISTINCT FROM old THEN RAISE EXCEPTION 'Default v2 projection changed original rows/count/totals'; END IF;
   IF (global_receipt->>'matching')::integer<>126 OR jsonb_array_length(global_receipt->'rows')<>least(p,126)
    OR jsonb_array_length(global_receipt->'requestors')<>2
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(global_receipt->'requestors') j
       WHERE (j->>'id')::uuid=requester AND (j->>'count')::int=5 AND j->>'name' IS NOT NULL)
    THEN RAISE EXCEPTION 'Authoritative requestor options or global count invalid'; END IF;
   selected:=public.frt_register_page_v2(w,'WASS','QA-FACET',p,requester,'global','WASS','all','all',NULL,NULL);
   IF (selected->>'matching')::int<>5 OR jsonb_array_length(selected->'rows')<>least(p,5)
    OR selected->'requestors' IS DISTINCT FROM global_receipt->'requestors'
    OR selected->'totals' IS DISTINCT FROM old->'totals'
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(selected->'rows') j WHERE (j->>'requestor_id')::uuid<>requester)
    THEN RAISE EXCEPTION 'Older requestor was not filtered before LIMIT'; END IF;
  END LOOP;
  selected:=public.frt_register_page_v2(w,'WASS','QA-FACET',100,finance,'global','WASS','all','all',NULL,NULL);
  IF (selected->>'matching')::int<>121 OR EXISTS(SELECT 1 FROM jsonb_array_elements(selected->'rows') j WHERE (j->>'requestor_id')::uuid<>finance)
   THEN RAISE EXCEPTION 'Single-select replacement retained previous requestor'; END IF;
  SELECT public.frt_register_page_v2(w,'WASS','QA-FACET',100,NULL,'global',NULL,'all','all',current_date,current_date-1) INTO scoped;
  IF (scoped->>'matching')::int<>0 OR jsonb_array_length(scoped->'requestors')<>0
   THEN RAISE EXCEPTION 'Reversed date range did not reproduce existing empty-result semantics'; END IF;
  -- Exact combination including approval stage/status/file/date and source.
  SELECT id INTO STRICT expected FROM frt02b_cases WHERE label='own filed cross';
  selected:=public.frt_register_page_v2(w,'WASS','QA-FACET',1,requester,'borrowing','WASS',
   'pending_finance_approval','FILED',current_date-1,current_date-1);
  IF (selected->>'matching')::int<>1 OR (selected->'rows'->0->>'id')::uuid IS DISTINCT FROM expected
   THEN RAISE EXCEPTION 'Combined filtering before page failed'; END IF;
  scoped:=public.frt_register_page_v2(w,'WASS','QA-FACET',100,NULL,'borrowing','WASS','all','all',NULL,NULL);
  IF (scoped->>'matching')::int<>(CASE WHEN a<>requester THEN 3 ELSE 2 END)
   OR (a=requester AND EXISTS(SELECT 1 FROM jsonb_array_elements(scoped->'requestors') j WHERE (j->>'id')::uuid<>requester))
   OR scoped->'totals' IS DISTINCT FROM old->'totals'
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(scoped->'rows') j WHERE j ? 'fund_source' OR j ? 'source_company' OR j ? 'recipient_bank')
   THEN RAISE EXCEPTION 'Borrowing scope, privacy, or unfiltered totals invalid'; END IF;
  IF a=requester AND (public.frt_register_page_v2(w,'WASS','QA-FACET',100,finance,'borrowing','WASS','all','all',NULL,NULL)->>'matching')::int<>0
   THEN RAISE EXCEPTION 'Scoped Requestor inferred another actor funding source'; END IF;
  scoped:=public.frt_register_page_v2(w,'PSTI','QA-FACET',100,NULL,'lending','WASS','all','all',NULL,NULL);
  IF (scoped->>'matching')::int<>(CASE WHEN a<>requester THEN 2 ELSE 1 END)
   OR (a=requester AND EXISTS(SELECT 1 FROM jsonb_array_elements(scoped->'rows') j WHERE (j->>'requestor_id')::uuid<>requester))
   THEN RAISE EXCEPTION 'Cross-company lending scope invalid'; END IF;
  IF (public.frt_register_page_v2(w,'WAO','QA-FACET',100,NULL,'lending','WASS','all','all',NULL,NULL)->>'matching')::int<>1
   OR (public.frt_register_page_v2(w,'WASS','QA-FACET',100,NULL,'lending','WASS','all','all',NULL,NULL)->>'matching')::int<>0
   THEN RAISE EXCEPTION 'Lending perspective omitted another company or included same-company funding'; END IF;
  selected:=public.frt_register_page_v2(w,'WAO','QA-FACET',1,NULL,'global','WASS','all','all',NULL,NULL);
  IF (selected->>'matching')::int<>3 OR (SELECT count(*) FROM jsonb_array_elements(selected->'requestors') j WHERE j->>'name'='Signed Requestor')<>2
   OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(selected->'requestors') j WHERE j->>'id'='99999999-9999-4999-8999-999999999999' AND j->'name'='null'::jsonb)
   THEN RAISE EXCEPTION 'Duplicate and unresolved historical identity facets were not preserved'; END IF;
  IF (public.frt_register_page_v2(w,'WASS','QA-FACET',1,foreign_actor,'global','WASS','all','all',NULL,NULL)->>'matching')::int<>0
   THEN RAISE EXCEPTION 'Foreign requestor selection leaked data'; END IF;
 END LOOP;
 FOREACH a IN ARRAY ARRAY[inactive,foreign_actor] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  BEGIN
   PERFORM public.frt_register_page_v2(w,'WASS','',100,NULL,'global','WASS','all','all',NULL,NULL);
   RAISE EXCEPTION 'Unauthorized signed v2 register accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub','',true);
 BEGIN
  PERFORM public.frt_register_page_v2(w,'WASS','',100,NULL,'global','WASS','all','all',NULL,NULL);
  RAISE EXCEPTION 'Missing actor accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 BEGIN
  PERFORM public.frt_register_page_v2(w,'WASS','',100,NULL,'lending','FAKE','all','all',NULL,NULL);
  RAISE EXCEPTION 'Unknown perspective company accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.frt_register_page_v2(w,'WASS','',2001,NULL,'global','WASS','all','all',NULL,NULL);
  RAISE EXCEPTION 'Invalid page limit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $test$;
RESET ROLE;
DO $test$
BEGIN
 IF (SELECT body_hash FROM frt02b_before)<>'1a71a28de1ac17f46d23011d0ad7dcf4' OR EXISTS(SELECT 1 FROM frt02b_before b,pg_proc p
 WHERE p.oid='public.frt_register_page(uuid,text,text,integer)'::regprocedure AND
 ROW(b.body_hash,b.proowner,b.proacl,b.provolatile,b.prosecdef,b.proconfig) IS DISTINCT FROM
 ROW(md5(p.prosrc),p.proowner,p.proacl,p.provolatile,p.prosecdef,p.proconfig))
 OR has_function_privilege('anon','public.frt_register_page_v2(uuid,text,text,integer,uuid,text,text,text,text,date,date)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.frt_register_page_v2(uuid,text,text,integer,uuid,text,text,text,text,date,date)','EXECUTE')
 THEN RAISE EXCEPTION 'Original register changed or v2 permissions invalid'; END IF;
 IF EXISTS(SELECT 1 FROM frt02b_fingerprints b WHERE
   b.requests IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) FROM public.frt_requests r) OR
   b.liquidations IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(l) ORDER BY id)::text,'')) FROM public.frt_liquidations l) OR
   b.submissions IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(s) ORDER BY id)::text,'')) FROM public.frt_liquidation_submissions s) OR
   b.bank IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(b) ORDER BY id)::text,'')) FROM public.frt_bank_executions b) OR
   b.audit IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_audit_logs a) OR
   b.attachments IS DISTINCT FROM (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_attachments a)) THEN
   RAISE EXCEPTION 'Financial/audit records changed'; END IF;
END $test$;
SELECT 'CP_FRT_PARITY_02B_REGISTER_PASS: four signed roles, full-scope requestor facets before 1/5/100/2000 pages, cross-company lending/borrowing, old JSON/ACL/financial fingerprints, signed denials' AS result;

-- Exact canonical text across all original signed roles, companies, page
-- limits and filter branches; no financial or identity semantics changed.
SET LOCAL ROLE authenticated;
DO $equiv$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 requester uuid:='00000000-0000-4000-8000-000000000052'; a uuid; co text; n int; q text;
 x record; old jsonb; fresh jsonb; checks int:=0;
BEGIN
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,requester,
 '99999999-9999-4999-8999-999999999998'::uuid,'99999999-9999-4999-8999-999999999997'::uuid] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  FOREACH co IN ARRAY ARRAY['WASS','WAO','PSTI'] LOOP
   FOREACH n IN ARRAY ARRAY[1,5,100,2000] LOOP
    FOREACH q IN ARRAY ARRAY['','QA-FACET','impossible needle'] LOOP
     old:=public.frt_02b1_baseline_v1(w,co,q,n);fresh:=public.frt_register_page(w,co,q,n);
     IF old::text IS DISTINCT FROM fresh::text THEN RAISE EXCEPTION 'v1 canonical response changed'; END IF;
     checks:=checks+1;
    END LOOP;
    FOR x IN SELECT * FROM (VALUES
      ('',NULL::uuid,'global',NULL::text,'all','all',NULL::date,NULL::date),
      ('',NULL::uuid,'global','WASS','all','all',NULL,NULL),
      ('QA-FACET',NULL::uuid,'global','WASS','all','all',NULL,NULL),
      ('QA-FACET',requester,'global','WASS','all','all',NULL,NULL),
      ('QA-FACET',NULL::uuid,'global','WASS','pending','all',NULL,NULL),
      ('QA-FACET',requester,'borrowing','WASS','pending_finance_approval','FILED',current_date-1,current_date-1),
      ('QA-FACET',NULL::uuid,'lending','WASS','all','all',NULL,NULL),
      ('QA-FACET',NULL::uuid,'global',NULL,'all','all',current_date,current_date-1),
      ('impossible needle',NULL::uuid,'global',NULL,'all','all',NULL,NULL)
    ) v(search,person,perspective,perspective_company,status,filing,date_from,date_to) LOOP
     old:=public.frt_02b1_baseline_v2(w,co,x.search,n,x.person,x.perspective,x.perspective_company,x.status,x.filing,x.date_from,x.date_to);
     fresh:=public.frt_register_page_v2(w,co,x.search,n,x.person,x.perspective,x.perspective_company,x.status,x.filing,x.date_from,x.date_to);
     IF old::text IS DISTINCT FROM fresh::text THEN RAISE EXCEPTION 'v2 canonical response changed'; END IF;
     checks:=checks+1;
    END LOOP;
   END LOOP;
  END LOOP;
 END LOOP;
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000053'::uuid,'00000000-0000-4000-8000-000000000054'::uuid,NULL::uuid] LOOP
  PERFORM set_config('request.jwt.claim.sub',coalesce(a::text,''),true);
  BEGIN PERFORM public.frt_register_page(w,'WASS','',100);RAISE EXCEPTION 'Unauthorized v1 accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;END;
  BEGIN PERFORM public.frt_register_page_v2(w,'WASS','',100,NULL,'global',NULL,'all','all',NULL,NULL);RAISE EXCEPTION 'Unauthorized v2 accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 END LOOP;
 RAISE NOTICE 'CP_FRT_02B1_EXACT_RESPONSE_PASS % canonical comparisons',checks;
END $equiv$;
RESET ROLE;
DO $acl$
BEGIN
 IF EXISTS(SELECT 1 FROM private.frt_02b1_baseline_contract b JOIN pg_proc p ON p.proname=b.proname AND p.pronamespace='public'::regnamespace
 WHERE ROW(b.proowner,b.proacl,b.provolatile,b.prosecdef,b.proconfig,b.proargdefaults,b.proargnames,b.prorettype,b.prolang,b.prokind)
  IS DISTINCT FROM ROW(p.proowner,p.proacl,p.provolatile,p.prosecdef,p.proconfig,p.proargdefaults::text,p.proargnames,p.prorettype,p.prolang,p.prokind))
 OR has_function_privilege('anon','private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)','EXECUTE')
 OR has_function_privilege('authenticated','private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)','EXECUTE')
 OR has_function_privilege('service_role','private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)','EXECUTE')
 OR (SELECT prosecdef FROM pg_proc WHERE oid='private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)'::regprocedure)
 THEN RAISE EXCEPTION 'External function metadata or private helper execution boundary changed'; END IF;
END $acl$;
SELECT 'CP_FRT_02B1_EXACT_ACL_PASS';
ROLLBACK;
