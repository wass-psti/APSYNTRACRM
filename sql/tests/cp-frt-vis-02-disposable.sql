-- CP-FRT-VIS-02 disposable acceptance. Synthetic records only.
INSERT INTO public.frt_requests(
 workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
 date_needed,description,total_amount,created_at
)
SELECT '00000000-0000-4000-8000-000000000001',c.id,
 '00000000-0000-4000-8000-000000000002',
 'VIS02-'||c.code||'-'||n,
 'VIS02 synthetic '||c.code||' '||n,
 'IT','OPEX',CURRENT_DATE,'VIS-02 disposable cursor fixture',100.00,
 '2026-12-17 00:00:00+00'::timestamptz
FROM public.frt_companies c CROSS JOIN generate_series(1,125) n
WHERE c.workspace_id='00000000-0000-4000-8000-000000000001'
 AND c.code IN ('WAO','WASS','PSTI');

INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details)
SELECT r.workspace_id,r.id,'00000000-0000-4000-8000-000000000003',
 'REQUEST_CREATED',jsonb_build_object('voucher',r.voucher_no)
FROM public.frt_requests r
JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
WHERE r.workspace_id='00000000-0000-4000-8000-000000000001'
 AND c.code='WAO' AND r.title LIKE 'VIS02 synthetic WAO %';

DO $test$
DECLARE
 v_workspace uuid:='00000000-0000-4000-8000-000000000001';
 v_company text;
 v_page jsonb;
 v_cursor jsonb;
 v_rows jsonb;
 v_ids uuid[];
 v_id uuid;
 v_total integer;
 v_count integer;
 v_pages integer;
 v_audit jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 IF NOT EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='frt_requests_company_created_cursor_idx') THEN
  RAISE EXCEPTION 'VIS02_CURSOR_INDEX_MISSING';
 END IF;
 IF NOT has_function_privilege('authenticated',
   'public.frt_board_list_page_safe(uuid,text,text,timestamp with time zone,uuid,integer)','EXECUTE') THEN
  RAISE EXCEPTION 'VIS02_AUTHENTICATED_READ_GRANT_MISSING';
 END IF;
 IF has_function_privilege('anon',
   'public.frt_board_list_page_safe(uuid,text,text,timestamp with time zone,uuid,integer)','EXECUTE') THEN
  RAISE EXCEPTION 'VIS02_ANONYMOUS_READ_GRANT_UNEXPECTED';
 END IF;
 IF NOT has_function_privilege('authenticated',
   'public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)','EXECUTE')
 OR has_function_privilege('anon',
   'public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)','EXECUTE') THEN
  RAISE EXCEPTION 'VIS02_COLLABORATION_PRIVILEGES_CHANGED';
 END IF;
 FOREACH v_company IN ARRAY ARRAY['WAO','WASS','PSTI'] LOOP
  v_ids:=ARRAY[]::uuid[];v_pages:=0;v_cursor:=NULL;
  v_page:=public.frt_board_list_page_safe(v_workspace,v_company,'VIS02 synthetic',NULL,NULL,50);
  v_total:=(v_page->>'totalCount')::integer;
  IF v_total<>125 THEN RAISE EXCEPTION 'VIS02_COUNT_MISMATCH_%: %',v_company,v_total; END IF;
  LOOP
   v_pages:=v_pages+1;
   IF v_pages>5 THEN RAISE EXCEPTION 'VIS02_PAGE_LOOP_%',v_company; END IF;
   v_rows:=v_page->'rows';
   IF jsonb_array_length(v_rows)>50 THEN RAISE EXCEPTION 'VIS02_PAGE_SIZE_%',v_company; END IF;
   FOR v_id IN SELECT (value->>'id')::uuid FROM jsonb_array_elements(v_rows) LOOP
    IF v_id=ANY(v_ids) THEN RAISE EXCEPTION 'VIS02_DUPLICATE_ROW_%: %',v_company,v_id; END IF;
    v_ids:=array_append(v_ids,v_id);
   END LOOP;
   IF coalesce((v_page->>'hasMore')::boolean,false)=false THEN
    IF v_page->'nextCursor' IS NOT NULL AND v_page->'nextCursor'<>'null'::jsonb THEN
     RAISE EXCEPTION 'VIS02_FINAL_CURSOR_UNEXPECTED_%',v_company;
    END IF;
    EXIT;
   END IF;
   v_cursor:=v_page->'nextCursor';
   IF v_cursor IS NULL OR v_cursor='null'::jsonb THEN RAISE EXCEPTION 'VIS02_CURSOR_MISSING_%',v_company; END IF;
   v_page:=public.frt_board_list_page_safe(v_workspace,v_company,'VIS02 synthetic',
    (v_cursor->>'createdAt')::timestamptz,(v_cursor->>'id')::uuid,50);
  END LOOP;
  IF cardinality(v_ids)<>125 OR v_pages<>3 THEN
   RAISE EXCEPTION 'VIS02_COVERAGE_MISMATCH_% rows=% pages=%',v_company,cardinality(v_ids),v_pages;
  END IF;
  IF v_ids IS DISTINCT FROM ARRAY(
   SELECT r.id FROM public.frt_requests r
   JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
   WHERE r.workspace_id=v_workspace AND c.code=v_company
    AND r.title LIKE 'VIS02 synthetic %'
   ORDER BY r.created_at DESC,r.id DESC
  ) THEN
   RAISE EXCEPTION 'VIS02_ORDER_MISMATCH_%',v_company;
  END IF;
 END LOOP;
 v_audit:=public.frt_reference_read(v_workspace,'audit','WAO',NULL,200,0,'','');
 IF jsonb_array_length(v_audit)<125 THEN
  RAISE EXCEPTION 'VIS02_COLLABORATION_AUDIT_INCOMPLETE: %',jsonb_array_length(v_audit);
 END IF;
END
$test$;
