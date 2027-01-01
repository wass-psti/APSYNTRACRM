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


-- Separate attribution experiment. Each invocation is a new psql session
-- and rolls back the identical 10k seed. None of these replace release CI.
SELECT set_config('frt_diag.scenario',:'scenario',true);
SELECT set_config('frt_diag.actor',:'actor',true);
SELECT set_config('frt_diag.first',:'first',true);
SELECT set_config('plan_cache_mode',:'plan_mode',true);
\if :capture_plans
LOAD 'auto_explain';
SET LOCAL auto_explain.log_nested_statements=on;
SET LOCAL auto_explain.log_analyze=on;
SET LOCAL auto_explain.log_buffers=on;
SET LOCAL auto_explain.log_verbose=on;
SET LOCAL auto_explain.log_level='notice';
SET LOCAL auto_explain.log_format='json';
SET LOCAL auto_explain.log_min_duration='5ms';
SET LOCAL client_min_messages='notice';
\endif
SET LOCAL ROLE authenticated;
DO $diag$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 scenario text:=current_setting('frt_diag.scenario'); actor_role text:=current_setting('frt_diag.actor');
 first_variant text:=current_setting('frt_diag.first'); plan_mode text:=current_setting('plan_cache_mode');
 actor uuid; n int; warm_n int; old_calls int:=0; new_calls int:=0; old_first boolean;
 started timestamptz; old_receipt jsonb; new_receipt jsonb; old_time numeric; new_time numeric;
 old_ms numeric[]:='{}';new_ms numeric[]:='{}';old_med numeric;new_med numeric;old_p95 numeric;new_p95 numeric;
 old_warm_ms numeric[]:='{}';new_warm_ms numeric[]:='{}';
BEGIN
 IF scenario NOT IN ('fresh','warmed','asymmetric','plans-fresh','plans-asymmetric')
 OR actor_role NOT IN ('finance','requestor') OR first_variant NOT IN ('old','new')
 OR plan_mode NOT IN ('auto','force_custom_plan','force_generic_plan')
 THEN RAISE EXCEPTION 'Invalid selective attribution mode'; END IF;
 actor:=CASE WHEN actor_role='requestor' THEN requester ELSE '00000000-0000-4000-8000-000000000051'::uuid END;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 warm_n:=CASE WHEN scenario IN ('warmed','asymmetric','plans-asymmetric') THEN 7 ELSE 0 END;
 FOR n IN 1..warm_n LOOP
  IF scenario='warmed' AND n%2=1 THEN
   RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=prewarm variant=old ordinal=% mode=%',scenario,actor_role,old_calls+1,plan_mode;
   started:=clock_timestamp();
   old_receipt:=public.frt_02b1_baseline_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
   old_warm_ms:=array_append(old_warm_ms,extract(epoch FROM clock_timestamp()-started)*1000); old_calls:=old_calls+1;
  END IF;
  RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=prewarm variant=new ordinal=% mode=%',scenario,actor_role,new_calls+1,plan_mode;
  started:=clock_timestamp();
  new_receipt:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
  new_warm_ms:=array_append(new_warm_ms,extract(epoch FROM clock_timestamp()-started)*1000);new_calls:=new_calls+1;
  IF scenario='warmed' AND n%2=0 THEN
   RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=prewarm variant=old ordinal=% mode=%',scenario,actor_role,old_calls+1,plan_mode;
   started:=clock_timestamp();
   old_receipt:=public.frt_02b1_baseline_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
   old_warm_ms:=array_append(old_warm_ms,extract(epoch FROM clock_timestamp()-started)*1000);old_calls:=old_calls+1;
  END IF;
  IF (new_receipt->>'matching')::int<>20 OR jsonb_array_length(new_receipt->'rows')<>20
   OR (scenario='warmed' AND old_receipt::text IS DISTINCT FROM new_receipt::text)
   THEN RAISE EXCEPTION 'Prewarm selective response mismatch'; END IF;
 END LOOP;
 RAISE NOTICE 'FRT_SELECTIVE_PREWARM scenario=% role=% first=% mode=% old_calls=% new_calls=% old_ms=% new_ms=%',scenario,actor_role,first_variant,plan_mode,old_calls,new_calls,old_warm_ms,new_warm_ms;
 FOR n IN 0..6 LOOP
  old_first:=((n%2=0)=(first_variant='old'));
  IF old_first THEN
   RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=pair variant=old pair=% ordinal=% mode=%',scenario,actor_role,n,old_calls+1,plan_mode;
   started:=clock_timestamp();old_receipt:=public.frt_02b1_baseline_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
   old_time:=extract(epoch FROM clock_timestamp()-started)*1000;old_calls:=old_calls+1;
   RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=pair variant=new pair=% ordinal=% mode=%',scenario,actor_role,n,new_calls+1,plan_mode;
   started:=clock_timestamp();new_receipt:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
   new_time:=extract(epoch FROM clock_timestamp()-started)*1000;new_calls:=new_calls+1;
  ELSE
   RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=pair variant=new pair=% ordinal=% mode=%',scenario,actor_role,n,new_calls+1,plan_mode;
   started:=clock_timestamp();new_receipt:=public.frt_register_page_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
   new_time:=extract(epoch FROM clock_timestamp()-started)*1000;new_calls:=new_calls+1;
   RAISE NOTICE 'FRT_SELECTIVE_CALL scenario=% role=% phase=pair variant=old pair=% ordinal=% mode=%',scenario,actor_role,n,old_calls+1,plan_mode;
   started:=clock_timestamp();old_receipt:=public.frt_02b1_baseline_v2(w,'PSTI','QA-FACET-PERF',100,requester,'global',NULL,'all','all',NULL,NULL);
   old_time:=extract(epoch FROM clock_timestamp()-started)*1000;old_calls:=old_calls+1;
  END IF;
  IF old_receipt::text IS DISTINCT FROM new_receipt::text OR (new_receipt->>'matching')::int<>20
   OR jsonb_array_length(new_receipt->'rows')<>20 OR EXISTS(SELECT 1 FROM jsonb_array_elements(new_receipt->'rows') j WHERE (j->>'requestor_id')::uuid<>requester)
   THEN RAISE EXCEPTION 'Selective paired canonical response mismatch'; END IF;
  IF n>0 THEN old_ms:=array_append(old_ms,old_time);new_ms:=array_append(new_ms,new_time); END IF;
 END LOOP;
 SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO old_med,old_p95 FROM unnest(old_ms) x;
 SELECT percentile_cont(.5) WITHIN GROUP(ORDER BY x),percentile_disc(.95) WITHIN GROUP(ORDER BY x) INTO new_med,new_p95 FROM unnest(new_ms) x;
 RAISE NOTICE 'FRT_SELECTIVE_DIAGNOSTIC scenario=% role=% first=% mode=% old_calls=% new_calls=% old_ms=% new_ms=% old_median=% new_median=% old_p95=% new_p95=% median_within_original_gate=% p95_within_original_gate=%',scenario,actor_role,first_variant,plan_mode,old_calls,new_calls,old_ms,new_ms,old_med,new_med,old_p95,new_p95,new_med<=greatest(old_med*1.15,old_med+5),new_p95<=greatest(old_p95*1.25,old_p95+10);
END $diag$;
RESET ROLE;
ROLLBACK;
