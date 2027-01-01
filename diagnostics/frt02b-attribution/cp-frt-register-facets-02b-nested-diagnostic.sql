-- CP-FRT-PARITY-02B performance gate, synthetic disposable records only.
BEGIN;
INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
 date_needed,description,total_amount,created_at,status)
SELECT '00000000-0000-4000-8000-000000000001',c.id,
 CASE WHEN i<=9980 THEN '00000000-0000-4000-8000-000000000051'::uuid ELSE '00000000-0000-4000-8000-000000000052'::uuid END,
 'QA-PERF-'||gen_random_uuid(),'QA-FACET-PERF '||i,'IT',
 CASE WHEN i<=9980 THEN 'PSTI - CASH IN BANK' ELSE 'WASS - CASH IN BANK' END,
 current_date,'Disposable 10k filter test',100,now()-i*interval '1 second','PENDING_APPROVAL'
FROM generate_series(1,10000) i CROSS JOIN public.frt_companies c
WHERE c.workspace_id='00000000-0000-4000-8000-000000000001' AND c.code='PSTI';
ANALYZE public.frt_requests;


-- Additive diagnostic only. Run against the same disposable PG17 fixture, as
-- postgres (never production). Reuse original signed roles for actual RPCs.
-- Outer EXPLAIN cannot account for nested PL/pgSQL statement execution.
-- No threshold changes, no schema changes and no persistent data.
CREATE TEMP TABLE frt_diag_results (
  actor_role text, page_limit integer, round integer,
  raw_count_ms numeric, facet_ms numeric, legacy_ms numeric, v2_ms numeric
);
-- Capture the direct SQL nested plans from the actual indexed fixture.
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
 SELECT r.requestor_id,count(*)::integer
 FROM public.frt_requests r
 WHERE r.workspace_id='00000000-0000-4000-8000-000000000001'
 AND r.company_id=(SELECT id FROM public.frt_companies WHERE workspace_id='00000000-0000-4000-8000-000000000001' AND code='PSTI')
 AND r.archived_at IS NULL GROUP BY r.requestor_id;
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
 SELECT count(*) FROM public.frt_requests r
 WHERE r.workspace_id='00000000-0000-4000-8000-000000000001'
 AND r.company_id=(SELECT id FROM public.frt_companies WHERE workspace_id='00000000-0000-4000-8000-000000000001' AND code='PSTI')
 AND r.archived_at IS NULL;
-- The raw grouped-count SQL runs as privileged fixture owner only, mirroring
-- existing security-definer SQL. It never changes an exposed API or grants.
DO $diag$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 a uuid; company uuid; page_limit integer; round integer; label text;
 t timestamptz; raw_ms numeric; facet_ms numeric; legacy_ms numeric; new_ms numeric;
 raw jsonb; facets jsonb; old_receipt jsonb; new_receipt jsonb;
BEGIN
 SELECT c.id INTO company FROM public.frt_companies c WHERE c.workspace_id=w AND c.code='PSTI';
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,'00000000-0000-4000-8000-000000000052'::uuid] LOOP
  label:=CASE WHEN a='00000000-0000-4000-8000-000000000051' THEN 'finance' ELSE 'requestor' END;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  FOREACH page_limit IN ARRAY ARRAY[100,2000] LOOP
   FOR round IN 0..6 LOOP
    -- Measure direct SQL independently. No row identity/name output in logs.
    t:=clock_timestamp();
    SELECT coalesce(jsonb_agg(to_jsonb(g) ORDER BY g.requestor_id),'[]'::jsonb)
    INTO raw FROM (
      SELECT r.requestor_id,count(*)::integer AS count FROM public.frt_requests r
      WHERE r.workspace_id=w AND r.company_id=company AND r.archived_at IS NULL GROUP BY r.requestor_id
    ) g;
    raw_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
    t:=clock_timestamp();
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',counts.requestor_id,'name',counts.requestor_name,'count',counts.count)
        ORDER BY counts.requestor_name NULLS LAST,counts.requestor_id),'[]'::jsonb)
    INTO facets
    FROM (
      SELECT ids.requestor_id,private.frt_requestor_display_name(w,ids.requestor_id) AS requestor_name,ids.count
      FROM (
       SELECT r.requestor_id,count(*)::integer AS count FROM public.frt_requests r
       WHERE r.workspace_id=w AND r.company_id=company AND r.archived_at IS NULL GROUP BY r.requestor_id
      ) ids
    ) counts;
    facet_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
    -- SET ROLE mimics the genuine fixture's authenticated claim semantics.
    SET LOCAL ROLE authenticated;
    IF round%2=0 THEN
      t:=clock_timestamp(); old_receipt:=public.frt_register_page(w,'PSTI','',page_limit);
      legacy_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
      t:=clock_timestamp(); new_receipt:=public.frt_register_page_v2(w,'PSTI','',page_limit,NULL,'global',NULL,'all','all',NULL,NULL);
      new_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
    ELSE
      t:=clock_timestamp(); new_receipt:=public.frt_register_page_v2(w,'PSTI','',page_limit,NULL,'global',NULL,'all','all',NULL,NULL);
      new_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
      t:=clock_timestamp(); old_receipt:=public.frt_register_page(w,'PSTI','',page_limit);
      legacy_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
    END IF;
    RESET ROLE;
    IF old_receipt IS DISTINCT FROM new_receipt-'requestors' OR facets IS DISTINCT FROM new_receipt->'requestors'
      OR (new_receipt->>'matching')::int<10000 OR jsonb_array_length(new_receipt->'rows')<>page_limit
      THEN RAISE EXCEPTION 'diagnostic receipt parity mismatch'; END IF;
    IF round>0 THEN
      INSERT INTO frt_diag_results VALUES(label,page_limit,round,raw_ms,facet_ms,legacy_ms,new_ms);
    END IF;
   END LOOP;
  END LOOP;
 END LOOP;
END $diag$;
SELECT actor_role,page_limit,
 array_agg(raw_count_ms ORDER BY round) AS raw_count_ms,
 array_agg(facet_ms ORDER BY round) AS facet_ms,
 array_agg(legacy_ms ORDER BY round) AS legacy_ms,
 array_agg(v2_ms ORDER BY round) AS v2_ms,
 percentile_cont(.5) WITHIN GROUP(ORDER BY facet_ms) AS facet_median,
 percentile_cont(.5) WITHIN GROUP(ORDER BY (v2_ms-legacy_ms)) AS added_median,
 percentile_cont(.5) WITHIN GROUP(ORDER BY legacy_ms) AS legacy_median,
 percentile_cont(.5) WITHIN GROUP(ORDER BY v2_ms) AS v2_median,
 percentile_disc(.95) WITHIN GROUP(ORDER BY legacy_ms) AS legacy_p95,
 percentile_disc(.95) WITHIN GROUP(ORDER BY v2_ms) AS v2_p95,
 percentile_cont(.5) WITHIN GROUP(ORDER BY v2_ms)<=greatest(
  percentile_cont(.5) WITHIN GROUP(ORDER BY legacy_ms)*1.15,
  percentile_cont(.5) WITHIN GROUP(ORDER BY legacy_ms)+5) AS diagnostic_median_within_gate,
 percentile_disc(.95) WITHIN GROUP(ORDER BY v2_ms)<=greatest(
  percentile_disc(.95) WITHIN GROUP(ORDER BY legacy_ms)*1.25,
  percentile_disc(.95) WITHIN GROUP(ORDER BY legacy_ms)+10) AS diagnostic_p95_within_gate
FROM frt_diag_results GROUP BY actor_role,page_limit ORDER BY actor_role,page_limit;

-- Reuse exact selective fixture and gate semantics (six alternating pairs per
-- role, 20 of 10000 rows). Report, not replace, the original release gate.
CREATE TEMP TABLE frt_diag_selective(actor_role text, round integer, legacy_ms numeric, v2_ms numeric);
DO $selective$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 requester uuid:='00000000-0000-4000-8000-000000000052'; a uuid; round int;
 t timestamptz; legacy_ms numeric; new_ms numeric; old_receipt jsonb; new_receipt jsonb;
BEGIN
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,requester] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  FOR round IN 0..6 LOOP
   SET LOCAL ROLE authenticated;
   IF round%2=0 THEN
    t:=clock_timestamp();old_receipt:=public.frt_register_page(w,'PSTI','QA-FACET-PERF',2000);
    legacy_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
    t:=clock_timestamp();new_receipt:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    new_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
   ELSE
    t:=clock_timestamp();new_receipt:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    new_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
    t:=clock_timestamp();old_receipt:=public.frt_register_page(w,'PSTI','QA-FACET-PERF',2000);
    legacy_ms:=extract(epoch FROM clock_timestamp()-t)*1000;
   END IF;
   RESET ROLE;
   IF (new_receipt->>'matching')::int<>20 OR jsonb_array_length(new_receipt->'rows')<>20
      OR (old_receipt->>'matching')::int<>10000 OR
      EXISTS(SELECT 1 FROM jsonb_array_elements(new_receipt->'rows') j WHERE (j->>'requestor_id')::uuid<>requester)
     THEN RAISE EXCEPTION 'diagnostic selective parity failed'; END IF;
   IF round>0 THEN
    INSERT INTO frt_diag_selective VALUES(CASE WHEN a=requester THEN 'requestor' ELSE 'finance' END,round,legacy_ms,new_ms);
   END IF;
  END LOOP;
 END LOOP;
END $selective$;
SELECT actor_role,array_agg(legacy_ms ORDER BY round) AS legacy_ms,array_agg(v2_ms ORDER BY round) AS v2_ms,
 percentile_cont(.5) WITHIN GROUP(ORDER BY legacy_ms) AS legacy_median,
 percentile_cont(.5) WITHIN GROUP(ORDER BY v2_ms) AS v2_median
FROM frt_diag_selective GROUP BY actor_role ORDER BY actor_role;

-- Capture actual nested plans *after* clean paired measurements. This is
-- deliberately a separate attribution mode: instrumented execution time
-- isn't a release metric. Use the official PG17 image's auto_explain
-- extension; NOTICE logs make the JSON plans available in CI. Keep the
-- cutoff at 2ms so thousands of sub-millisecond per-row function calls do
-- not swamp the log. Raw grouped-count and legacy-count plans above are
-- always captured regardless of time.
LOAD 'auto_explain';
SET LOCAL auto_explain.log_nested_statements=on;
SET LOCAL auto_explain.log_analyze=on;
SET LOCAL auto_explain.log_buffers=on;
SET LOCAL auto_explain.log_level='notice';
SET LOCAL auto_explain.log_format='json';
SET LOCAL auto_explain.log_min_duration='2ms';
SET LOCAL client_min_messages='notice';
SET LOCAL ROLE authenticated;
DO $plans$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; a uuid; n integer;
 requester uuid:='00000000-0000-4000-8000-000000000052';
BEGIN
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,requester] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  FOREACH n IN ARRAY ARRAY[100,2000] LOOP
   RAISE NOTICE 'FRT_DIAG_NESTED role=% limit=%',CASE WHEN a=requester THEN 'requestor' ELSE 'finance' END,n;
   PERFORM public.frt_register_page_v2(w,'PSTI','',n,NULL,'global',NULL,'all','all',NULL,NULL);
  END LOOP;
  RAISE NOTICE 'FRT_DIAG_NESTED selective role=%',CASE WHEN a=requester THEN 'requestor' ELSE 'finance' END;
  PERFORM public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
 END LOOP;
END $plans$;
RESET ROLE;
ROLLBACK;
