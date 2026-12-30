DO $test$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 r uuid:='00000000-0000-4000-8000-000000000055';
 finance uuid:='00000000-0000-4000-8000-000000000051';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 inactive uuid:='00000000-0000-4000-8000-000000000053';
 foreign_actor uuid:='00000000-0000-4000-8000-000000000054';
 sample record; data jsonb; stripped jsonb; item jsonb; actor uuid;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 FOR sample IN SELECT * FROM actor_names_before LOOP
  data:=public.frt_reference_read(w,sample.kind,CASE WHEN sample.kind='comments' THEN NULL ELSE 'WASS' END,r,50,sample.offset_rows);
  IF sample.kind NOT IN ('audit','comments') THEN
   IF data IS DISTINCT FROM sample.receipt THEN RAISE EXCEPTION 'Non-name projection changed: %',sample.kind; END IF;
   CONTINUE;
  END IF;
  SELECT coalesce(jsonb_agg(value-'user_name' ORDER BY ordinality),'[]'::jsonb) INTO stripped FROM jsonb_array_elements(data) WITH ORDINALITY;
  IF stripped IS DISTINCT FROM sample.receipt THEN RAISE EXCEPTION 'Event order/timestamp/details changed: % %',sample.kind,sample.offset_rows; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(data) LOOP
   actor:=(item->>'user_id')::uuid;
   IF NOT (item?'user_name') OR (item->>'user_name') IS DISTINCT FROM
     (CASE WHEN actor=finance THEN 'Signed Finance' WHEN actor=requester THEN 'Signed Requestor' ELSE NULL END)
    THEN RAISE EXCEPTION 'Actor name did not match active same-workspace identity'; END IF;
  END LOOP;
 END LOOP;
 IF jsonb_array_length(public.frt_reference_read(w,'audit','WASS',r,50,0))<>50 OR
 jsonb_array_length(public.frt_reference_read(w,'audit','WASS',r,50,50))<>5 THEN RAISE EXCEPTION 'Expected exact 50+5 pagination'; END IF;
 PERFORM set_config('request.jwt.claim.sub',requester::text,true);
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.frt_reference_read(w,'audit','WASS',r,50,0)) x WHERE x->>'user_name'='Signed Finance') THEN
  RAISE EXCEPTION 'Ordinary requestor cannot resolve signed co-member'; END IF;
 FOREACH actor IN ARRAY ARRAY[inactive,foreign_actor] LOOP
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  BEGIN PERFORM public.frt_reference_read(w,'audit','WASS',r);
   RAISE EXCEPTION 'Unauthorized actor accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub','',true);
 BEGIN PERFORM public.frt_reference_read(w,'audit','WASS',r);
  RAISE EXCEPTION 'Missing actor accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('anon','public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Collaboration ACL changed'; END IF;
 IF EXISTS(SELECT 1 FROM actor_names_data_before b WHERE
 b.audit IS DISTINCT FROM (SELECT md5(jsonb_agg(to_jsonb(a) ORDER BY id)::text) FROM public.frt_audit_logs a) OR
 b.comments IS DISTINCT FROM (SELECT md5(jsonb_agg(to_jsonb(c) ORDER BY id)::text) FROM public.frt_comments c) OR
 b.requests IS DISTINCT FROM (SELECT md5(jsonb_agg(to_jsonb(rq) ORDER BY id)::text) FROM public.frt_requests rq))
 THEN RAISE EXCEPTION 'Original financial or history data changed'; END IF;
END $test$;
SELECT 'CP_FRT_ACTIVITY_ACTOR_NAMES_PASS: 55 exact audit rows, 2 comments, inactive/foreign/system unresolved, signed ordinary and Finance, unchanged ACL and record fingerprints' AS result;
