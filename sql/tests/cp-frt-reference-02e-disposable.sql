DO $check$
BEGIN
 IF has_function_privilege('anon','public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)','EXECUTE')
 OR has_table_privilege('authenticated','public.frt_comments','SELECT')
 OR has_table_privilege('authenticated','public.frt_attachments','SELECT')
 OR has_table_privilege('authenticated','public.frt_audit_logs','SELECT')
 THEN RAISE EXCEPTION 'Unexpected collaboration grants'; END IF;
END $check$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
DO $check$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 r uuid:='00000000-0000-4000-8000-000000000011';
 fw uuid:='00000000-0000-4000-8000-000000000003';
 fr uuid:='00000000-0000-4000-8000-000000000012';
 v jsonb;
BEGIN
 v:=public.frt_reference_read(w,'comments',NULL,r,1,1);
 IF jsonb_array_length(v)<>1 OR v->0->>'body' IS DISTINCT FROM 'second' THEN RAISE EXCEPTION 'Comment order/page'; END IF;
 v:=public.frt_reference_read(w,'audit','WASS',NULL,50,0,'REQUEST_CREATED','Fixture');
 IF jsonb_array_length(v)<>1 OR v->0->'details'->>'voucher' IS DISTINCT FROM 'DV-1'
 OR v::text LIKE '%PRIVATE-ACCOUNT%' THEN RAISE EXCEPTION 'Audit scope/filter/projection'; END IF;
 IF public.frt_reference_read(w,'audit','WASS',NULL,50,0,'NO_MATCH','')<>'[]'::jsonb THEN RAISE EXCEPTION 'Audit empty'; END IF;
 v:=public.frt_reference_read(w,'attachments','WASS',r);
 IF jsonb_array_length(v)<>2 OR v->0->>'object_path' IS NULL OR v->1->>'object_path' IS NOT NULL THEN RAISE EXCEPTION 'Attachment paths'; END IF;
 v:=public.frt_reference_read(w,'attachment_counts','WASS');
 IF jsonb_array_length(v)<>1 OR (v->0->>'count')::int IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Attachment count'; END IF;
 v:=public.frt_reference_read(w,'attachment_counts','WAO');
 IF jsonb_array_length(v)<>1 OR v->0->>'request_id' IS DISTINCT FROM '00000000-0000-4000-8000-000000000013'
 OR (v->0->>'count')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'WAO attachment count/company mapping'; END IF;
 v:=public.frt_reference_read(w,'attachments','WAO','00000000-0000-4000-8000-000000000013');
 IF jsonb_array_length(v)<>1 OR v->0->>'file_name' IS DISTINCT FROM 'wao-receipt.pdf'
 OR v->0->>'object_path' IS NULL THEN RAISE EXCEPTION 'WAO attachment metadata read'; END IF;
 v:=public.frt_reference_read(w,'attachment_counts','PSTI');
 IF jsonb_array_length(v)<>1 OR v->0->>'request_id' IS DISTINCT FROM '00000000-0000-4000-8000-000000000014'
 OR (v->0->>'count')::int IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'PSTI explicit zero attachment count'; END IF;
 v:=public.frt_reference_read(w,'attachments','PSTI','00000000-0000-4000-8000-000000000014');
 IF jsonb_array_length(v)<>0 THEN RAISE EXCEPTION 'PSTI empty attachment list'; END IF;
 BEGIN PERFORM public.frt_reference_read(w,'comments',NULL,fr); RAISE EXCEPTION 'Foreign request accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.frt_reference_read(fw,'audit','WASS'); RAISE EXCEPTION 'Foreign workspace accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.frt_reference_read(w,'attachments','PSTI',r); RAISE EXCEPTION 'Wrong company accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.frt_reference_read(w,'comments',NULL,r,201); RAISE EXCEPTION 'Invalid limit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.frt_reference_read(w,'attachments'); RAISE EXCEPTION 'Missing request accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $check$;
SELECT set_config('request.jwt.claim.sub','',true);
DO $check$
BEGIN
 BEGIN PERFORM public.frt_reference_read('00000000-0000-4000-8000-000000000001','audit','WASS');
 RAISE EXCEPTION 'Missing actor accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $check$;
RESET ROLE;
SELECT 'CP-FRT-REFERENCE-02E scoped read contract assertions passed' AS result;
