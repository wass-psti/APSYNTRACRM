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

SET LOCAL ROLE authenticated;
DO $perf$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 a uuid; baseline_kind integer; page_limit integer; round integer; started timestamptz; old_receipt jsonb; new_receipt jsonb;
 old_time numeric; new_time numeric; old_ms numeric[]; new_ms numeric[];
 old_med numeric; new_med numeric; old_p95 numeric; new_p95 numeric; label text;
 plan jsonb; selective jsonb;
 selective_ms numeric[]; full_ms numeric[]; select_med numeric; full_med numeric; select_p95 numeric; full_p95 numeric;
 gate_failed boolean:=false; temp_read integer; temp_written integer;
 old_selective_calls integer:=0; new_selective_calls integer:=0;
BEGIN
 -- Only the additional old/new v2 selective comparison moves ahead of the
 -- unfiltered and legacy-v1/selective workloads. Both v2 function plans
 -- receive exactly the same call history across both roles (one warmup/six
 -- pairs per role). The old run prewarmed only new-v2 seven times, proven
 -- by PG17 auto_explain to switch candidate to generic plan on ordinal 6
 -- while its baseline was still custom. No plan forcing or changed gate.
 IF current_setting('plan_cache_mode')<>'auto' THEN
  RAISE EXCEPTION 'Qualification requires default auto plan_cache_mode';
 END IF;
 RAISE NOTICE 'CP_FRT_02B1_BALANCED_SELECTIVE default plan mode; equal old/new call history before comparison';
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,requester] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  label:=CASE WHEN a=requester THEN 'requestor' ELSE 'finance' END;
  selective_ms:='{}';full_ms:='{}';
  IF old_selective_calls<>new_selective_calls OR old_selective_calls<>(CASE WHEN a=requester THEN 7 ELSE 0 END) THEN RAISE EXCEPTION 'Unexpected prior selective call history'; END IF;
  RAISE NOTICE 'CP_FRT_02B1_BALANCED_HISTORY role=% old=% new=%',label,old_selective_calls,new_selective_calls;
  FOR round IN 0..6 LOOP
   IF old_selective_calls<>new_selective_calls THEN RAISE EXCEPTION 'Unequal selective pair history'; END IF;
   IF (round%2=0)=(a<>requester) THEN
    started:=clock_timestamp();old_receipt:=public.frt_02b1_baseline_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    old_time:=extract(epoch FROM clock_timestamp()-started)*1000;old_selective_calls:=old_selective_calls+1;
    started:=clock_timestamp();selective:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    new_time:=extract(epoch FROM clock_timestamp()-started)*1000;new_selective_calls:=new_selective_calls+1;
   ELSE
    started:=clock_timestamp();selective:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    new_time:=extract(epoch FROM clock_timestamp()-started)*1000;new_selective_calls:=new_selective_calls+1;
    started:=clock_timestamp();old_receipt:=public.frt_02b1_baseline_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    old_time:=extract(epoch FROM clock_timestamp()-started)*1000;old_selective_calls:=old_selective_calls+1;
   END IF;
   IF old_selective_calls<>new_selective_calls THEN RAISE EXCEPTION 'Unbalanced completed selective pair'; END IF;
   IF old_receipt::text IS DISTINCT FROM selective::text THEN RAISE EXCEPTION 'Selective old/new v2 canonical mismatch'; END IF;
   IF round>0 THEN full_ms:=array_append(full_ms,old_time);selective_ms:=array_append(selective_ms,new_time); END IF;
  END LOOP;
  RAISE NOTICE 'CP_FRT_02B1_BALANCED_HISTORY_COMPLETE role=% old=% new=%',label,old_selective_calls,new_selective_calls;
  SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO full_med,full_p95 FROM unnest(full_ms) x;
  SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO select_med,select_p95 FROM unnest(selective_ms) x;
  RAISE NOTICE 'CP_FRT_02B1_SELECTIVE role=% old_v2_ms=% new_v2_ms=% old_median=% new_median=% old_p95=% new_p95=%',label,full_ms,selective_ms,full_med,select_med,full_p95,select_p95;
  IF select_med>greatest(full_med*1.15,full_med+5) OR select_p95>greatest(full_p95*1.25,full_p95+10)
    THEN gate_failed:=true;RAISE WARNING 'Selective old/new v2 performance regressed'; END IF;
 END LOOP;
 FOREACH a IN ARRAY ARRAY['00000000-0000-4000-8000-000000000051'::uuid,requester] LOOP
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  label:=CASE WHEN a=requester THEN 'requestor' ELSE 'finance' END;
  FOREACH baseline_kind IN ARRAY ARRAY[1,2,3] LOOP
  FOREACH page_limit IN ARRAY ARRAY[100,2000] LOOP
   old_ms:='{}';new_ms:='{}';
   FOR round IN 0..6 LOOP
    IF round%2=0 THEN
     started:=clock_timestamp();old_receipt:=CASE WHEN baseline_kind IN (1,3) THEN public.frt_02b1_baseline_v1(w,'PSTI','',page_limit) ELSE public.frt_02b1_baseline_v2(w,'PSTI','',page_limit,NULL,'global',NULL,'all','all',NULL,NULL) END;
     old_time:=extract(epoch FROM clock_timestamp()-started)*1000;
     started:=clock_timestamp();new_receipt:=CASE WHEN baseline_kind=3 THEN public.frt_register_page(w,'PSTI','',page_limit) ELSE public.frt_register_page_v2(w,'PSTI','',page_limit,NULL,'global',NULL,'all','all',NULL,NULL) END;
     new_time:=extract(epoch FROM clock_timestamp()-started)*1000;
    ELSE
     started:=clock_timestamp();new_receipt:=CASE WHEN baseline_kind=3 THEN public.frt_register_page(w,'PSTI','',page_limit) ELSE public.frt_register_page_v2(w,'PSTI','',page_limit,NULL,'global',NULL,'all','all',NULL,NULL) END;
     new_time:=extract(epoch FROM clock_timestamp()-started)*1000;
     started:=clock_timestamp();old_receipt:=CASE WHEN baseline_kind IN (1,3) THEN public.frt_02b1_baseline_v1(w,'PSTI','',page_limit) ELSE public.frt_02b1_baseline_v2(w,'PSTI','',page_limit,NULL,'global',NULL,'all','all',NULL,NULL) END;
     old_time:=extract(epoch FROM clock_timestamp()-started)*1000;
    END IF;
    IF old_receipt::text IS DISTINCT FROM (CASE baseline_kind WHEN 1 THEN new_receipt-'requestors' ELSE new_receipt END)::text
     OR (new_receipt->>'matching')::int<10000 OR jsonb_array_length(new_receipt->'rows')<>page_limit
     THEN RAISE EXCEPTION '10k unfiltered original row/order/count/total parity failed'; END IF;
    IF round>0 THEN old_ms:=array_append(old_ms,old_time);new_ms:=array_append(new_ms,new_time); END IF;
   END LOOP;
   SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO old_med,old_p95 FROM unnest(old_ms) x;
   SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO new_med,new_p95 FROM unnest(new_ms) x;
   RAISE NOTICE 'CP_FRT_02B1_10K_PERF baseline=% role=% limit=% old_ms=% v2_ms=% old_median=% v2_median=% old_p95=% v2_p95=%',
    baseline_kind,label,page_limit,old_ms,new_ms,old_med,new_med,old_p95,new_p95;
   IF new_med>greatest(old_med*1.15,old_med+5) OR new_p95>greatest(old_p95*1.25,old_p95+10)
    THEN gate_failed:=true; RAISE WARNING '10k signed register performance gate failed for baseline % % limit %',baseline_kind,label,page_limit; END IF;
   IF baseline_kind=2 AND new_med>=old_med THEN gate_failed:=true; RAISE WARNING 'Optimized v2 median did not improve for % limit %',label,page_limit; END IF;
   EXECUTE format('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT public.frt_register_page_v2(%L::uuid,%L,%L,%s,NULL,%L,NULL,%L,%L,NULL,NULL)',
    w,'PSTI','',page_limit,'global','all','all') INTO plan;
   temp_read:=coalesce((plan->0->'Plan'->>'Temp Read Blocks')::int,0);
   temp_written:=coalesce((plan->0->'Plan'->>'Temp Written Blocks')::int,0);
   RAISE NOTICE 'CP_FRT_02B_10K_EXPLAIN role=% limit=% temp_read=% temp_written=% execution_ms=%',
    label,page_limit,temp_read,temp_written,plan->0->>'Execution Time';
   IF temp_read<>0 OR temp_written<>0
    THEN gate_failed:=true; RAISE WARNING '10k register spilled temporary buffers'; END IF;
  END LOOP;
  END LOOP;
  selective_ms:='{}';full_ms:='{}';
  FOR round IN 0..6 LOOP
   IF round%2=0 THEN
    started:=clock_timestamp();old_receipt:=public.frt_02b1_baseline_v1(w,'PSTI','QA-FACET-PERF',2000);
    old_time:=extract(epoch FROM clock_timestamp()-started)*1000;
    started:=clock_timestamp();selective:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    new_time:=extract(epoch FROM clock_timestamp()-started)*1000;
   ELSE
    started:=clock_timestamp();selective:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
    new_time:=extract(epoch FROM clock_timestamp()-started)*1000;
    started:=clock_timestamp();old_receipt:=public.frt_02b1_baseline_v1(w,'PSTI','QA-FACET-PERF',2000);
    old_time:=extract(epoch FROM clock_timestamp()-started)*1000;
   END IF;
   IF (selective->>'matching')::int<>20 OR jsonb_array_length(selective->'rows')<>20
    OR (old_receipt->>'matching')::int<>10000 OR
    EXISTS(SELECT 1 FROM jsonb_array_elements(selective->'rows') j WHERE (j->>'requestor_id')::uuid<>requester)
    THEN RAISE EXCEPTION '10k selective filter was not applied before bounded pagination'; END IF;
   IF round>0 THEN full_ms:=array_append(full_ms,old_time);selective_ms:=array_append(selective_ms,new_time); END IF;
  END LOOP;
  SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO full_med,full_p95 FROM unnest(full_ms) x;
  SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO select_med,select_p95 FROM unnest(selective_ms) x;
  RAISE NOTICE 'CP_FRT_02B_SELECTIVE_10K role=% full_ms=% selective_ms=% full_median=% selective_median=% full_p95=% selective_p95=%',
   label,full_ms,selective_ms,full_med,select_med,full_p95,select_p95;
  IF select_med>=full_med THEN gate_failed:=true;RAISE WARNING 'Selective signed register does not beat bounded unfiltered load'; END IF;
 END LOOP;
 IF gate_failed THEN RAISE EXCEPTION '02B 10k performance gate failed; retain all paired evidence and hold release'; END IF;
END $perf$;
RESET ROLE;
SELECT 'CP_FRT_02B1_10K_PAIRED_PASS: 6 paired signed reads per role/limit; exact old projection, median and p95 gate, no temp spill; selective 20 of 10000 faster' AS result;
ROLLBACK;
