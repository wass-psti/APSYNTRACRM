-- CP-FRT-VIS-02: additive, stable keyset pagination for the Fund Tracker register.
-- Preserve frt_board_list_safe(uuid,text,text) and all existing finance projections.
BEGIN;
DO $guard$
BEGIN
 IF to_regprocedure('private.frt_current_role(uuid)') IS NULL OR
    to_regprocedure('public.frt_board_list_safe(uuid,text,text)') IS NULL OR
    to_regprocedure('public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)') IS NULL OR
    to_regclass('public.frt_requests') IS NULL OR to_regclass('public.frt_companies') IS NULL OR
    to_regclass('public.frt_bank_executions') IS NULL THEN
  RAISE EXCEPTION 'FRT_VIS02_REQUIRED_BASELINE_MISSING' USING ERRCODE='55000';
 END IF;
 IF to_regprocedure('public.frt_board_list_page_safe(uuid,text,text,timestamp with time zone,uuid,integer)') IS NOT NULL THEN
  RAISE EXCEPTION 'FRT_VIS02_PAGE_RPC_ALREADY_EXISTS' USING ERRCODE='55000';
 END IF;
END $guard$;
-- Match the active company filter and the stable descending cursor order.
CREATE INDEX IF NOT EXISTS frt_requests_company_created_cursor_idx
 ON public.frt_requests(workspace_id,company_id,created_at DESC,id DESC)
 WHERE archived_at IS NULL;

CREATE FUNCTION public.frt_board_list_page_safe(
 p_workspace_id uuid,p_company text,p_search text DEFAULT ''::text,
 p_after_created_at timestamptz DEFAULT NULL,p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_role text; v_result jsonb;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$'
 OR length(coalesce(p_search,''))>120 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
 OR ((p_after_created_at IS NULL)<>(p_after_id IS NULL)) THEN
  RAISE EXCEPTION 'Invalid FRT page filters' USING ERRCODE='22023';
 END IF;
 WITH matching AS NOT MATERIALIZED (
  SELECT r.id,r.workspace_id,c.code company_code,r.voucher_no,r.title,
   to_char(r.date_needed,'YYYY-MM-DD') date_needed,r.status,r.liquidation_status,
   r.filing_status,r.created_at,r.total_amount,r.finance_approved_at,
   r.transfer_confirmed_at,r.closed_at,r.requestor_id
  FROM public.frt_requests r
  JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
  WHERE r.workspace_id=p_workspace_id AND c.code=p_company AND r.archived_at IS NULL
   AND (coalesce(p_search,'')='' OR r.title ILIKE '%'||p_search||'%' OR r.voucher_no ILIKE '%'||p_search||'%')
 ),

 page AS MATERIALIZED (
  SELECT m.*,
   CASE WHEN m.status='REJECTED' THEN 'rejected'
    WHEN m.status='BLOCKED' THEN 'blocked'
    WHEN m.finance_approved_at IS NULL AND m.transfer_confirmed_at IS NULL AND b.id IS NULL AND m.status<>'CLOSED' THEN 'pending_finance_approval'
    WHEN m.finance_approved_at IS NOT NULL AND m.total_amount>=100000.00 AND m.transfer_confirmed_at IS NULL AND b.id IS NULL AND m.status<>'CLOSED' THEN 'pending_gm_approval'
    WHEN m.finance_approved_at IS NOT NULL AND (m.total_amount<100000.00 OR m.transfer_confirmed_at IS NOT NULL)
     AND (m.transfer_confirmed_at IS NULL OR m.transfer_confirmed_at>=m.finance_approved_at)
     AND b.id IS NULL AND m.status<>'CLOSED' THEN 'approved_for_release'
    WHEN m.finance_approved_at IS NOT NULL AND (m.total_amount<100000.00 OR m.transfer_confirmed_at IS NOT NULL)
     AND (m.transfer_confirmed_at IS NULL OR m.transfer_confirmed_at>=m.finance_approved_at)
     AND b.id IS NOT NULL AND b.executed_at>=m.finance_approved_at
     AND (m.transfer_confirmed_at IS NULL OR b.executed_at>=m.transfer_confirmed_at)
     THEN CASE WHEN m.status='CLOSED' THEN 'closed' ELSE 'released' END
    ELSE 'unknown' END approval_stage,
   (v_role='REQUESTOR' AND m.requestor_id=auth.uid() AND m.status='PENDING_APPROVAL'
    AND m.finance_approved_at IS NULL AND m.transfer_confirmed_at IS NULL AND m.closed_at IS NULL
    AND m.liquidation_status='NOT_SUBMITTED'
    AND NOT EXISTS(SELECT 1 FROM public.frt_request_accounting_lines a WHERE a.workspace_id=m.workspace_id AND a.fund_request_id=m.id)
    AND NOT EXISTS(SELECT 1 FROM public.frt_bank_executions bx WHERE bx.workspace_id=m.workspace_id AND bx.fund_request_id=m.id)
    AND NOT EXISTS(SELECT 1 FROM public.frt_liquidations x WHERE x.workspace_id=m.workspace_id AND x.fund_request_id=m.id)) can_edit_own
  FROM matching m
  LEFT JOIN public.frt_bank_executions b ON b.workspace_id=m.workspace_id AND b.fund_request_id=m.id
  WHERE p_after_created_at IS NULL OR (m.created_at,m.id)<(p_after_created_at,p_after_id)
  ORDER BY m.created_at DESC,m.id DESC LIMIT p_limit+1
 ),
 visible AS MATERIALIZED (SELECT * FROM page ORDER BY created_at DESC,id DESC LIMIT p_limit),
 page_meta AS (SELECT count(*)>p_limit has_more FROM page),
 cursor_row AS (SELECT created_at,id FROM visible ORDER BY created_at ASC,id ASC LIMIT 1)
 SELECT jsonb_build_object(
  'rows',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',v.id,'workspace_id',v.workspace_id,'company_code',v.company_code,
   'voucher_no',v.voucher_no,'title',v.title,'date_needed',v.date_needed,'status',v.status,
   'liquidation_status',v.liquidation_status,'filing_status',v.filing_status,'approval_stage',v.approval_stage
  )||CASE WHEN v.can_edit_own THEN jsonb_build_object('can_edit_own',true) ELSE '{}'::jsonb END
  ORDER BY v.created_at DESC,v.id DESC) FROM visible v),'[]'::jsonb),
  'nextCursor',CASE WHEN (SELECT has_more FROM page_meta)
   THEN (SELECT jsonb_build_object('createdAt',created_at,'id',id) FROM cursor_row) ELSE NULL END,
  'hasMore',(SELECT has_more FROM page_meta),
  'totalCount',(SELECT count(*)::bigint FROM matching)
 ) INTO v_result;
 RETURN v_result;
END $function$;
REVOKE ALL ON FUNCTION public.frt_board_list_page_safe(uuid,text,text,timestamptz,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.frt_board_list_page_safe(uuid,text,text,timestamptz,uuid,integer) TO authenticated;
-- Collaboration audit request IDs must cover the same complete company population.
CREATE OR REPLACE FUNCTION public.frt_reference_read(
 p_workspace_id uuid,p_kind text,p_company text DEFAULT NULL,
 p_request_id uuid DEFAULT NULL,p_limit integer DEFAULT 50,p_offset integer DEFAULT 0,
 p_action text DEFAULT '',p_search text DEFAULT ''
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE rows jsonb; ids uuid[]; company text;
BEGIN
 IF auth.uid() IS NULL OR private.frt_current_role(p_workspace_id) IS NULL THEN
  RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501';
 END IF;
 IF p_kind IS NULL OR p_kind NOT IN ('comments','audit','attachments','attachment_counts')
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 200
 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
 OR length(coalesce(p_action,''))>100 OR length(coalesce(p_search,''))>80
 OR (p_company IS NOT NULL AND p_company !~ '^[A-Za-z0-9_-]{1,32}$') THEN
  RAISE EXCEPTION 'Invalid collaboration filters' USING ERRCODE='22023';
 END IF;
 IF p_request_id IS NOT NULL THEN
  SELECT c.code INTO company FROM public.frt_requests r JOIN public.frt_companies c
   ON c.id=r.company_id AND c.workspace_id=r.workspace_id
  WHERE r.workspace_id=p_workspace_id AND r.id=p_request_id AND r.archived_at IS NULL;
  IF NOT FOUND OR (p_company IS NOT NULL AND p_company<>company) THEN
   RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501';
  END IF;
  ids:=ARRAY[p_request_id];
 ELSE
  IF p_kind NOT IN ('audit','attachment_counts') OR p_company IS NULL THEN
   RAISE EXCEPTION 'Request or company required' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(array_agg(r.id ORDER BY r.created_at DESC,r.id DESC),ARRAY[]::uuid[]) INTO ids
   FROM public.frt_requests r
   JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
   WHERE r.workspace_id=p_workspace_id AND c.code=p_company AND r.archived_at IS NULL;
 END IF;
 IF p_kind='comments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at,q.id),'[]'::jsonb) INTO rows
  FROM (SELECT c.id,c.workspace_id,c.fund_request_id,c.user_id,c.body,c.created_at
   FROM public.frt_comments c WHERE c.workspace_id=p_workspace_id AND c.fund_request_id=ANY(ids)
   ORDER BY c.created_at,c.id LIMIT p_limit OFFSET p_offset) q;
 ELSIF p_kind='audit' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO rows
  FROM (SELECT a.id,a.workspace_id,a.fund_request_id,a.user_id,a.action,a.created_at,
   (SELECT coalesce(jsonb_object_agg(d.key,d.value),'{}'::jsonb)
    FROM jsonb_each(CASE WHEN jsonb_typeof(a.details)='object' THEN a.details ELSE '{}'::jsonb END) d
    WHERE d.key IN ('voucher','company','total','reason','reference','gmVerificationCleared',
      'executedAt','bankName','transactionReference','bankSource','expectedStatus','nextStatus',
      'filingStatus','from','to','file','category')
    AND jsonb_typeof(d.value) IN ('string','number','boolean')) details
   FROM public.frt_audit_logs a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   AND (coalesce(p_action,'')='' OR a.action=p_action)
   AND (coalesce(p_search,'')='' OR strpos(lower(a.action),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'reason','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'voucher','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'company','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'reference','')),lower(p_search))>0)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSIF p_kind='attachments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO rows
  FROM (SELECT a.id,a.workspace_id,a.fund_request_id,a.file_name,a.mime_type,a.file_size,a.category,a.created_at,
   CASE WHEN a.object_path ~ ('^'||p_workspace_id::text||'/'||a.fund_request_id::text||
    '/[0-9a-fA-F-]{36}([.][A-Za-z0-9]{1,12})$')
     AND o.name=a.object_path AND o.metadata->>'size'=a.file_size::text)
    THEN a.object_path ELSE NULL END object_path
   FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSE
  SELECT coalesce(jsonb_agg(jsonb_build_object('request_id',q.request_id,'count',q.count)
   ORDER BY q.request_id),'[]'::jsonb) INTO rows
  FROM (SELECT r.request_id,count(a.id) count FROM unnest(ids) r(request_id)
   LEFT JOIN public.frt_attachments a ON a.workspace_id=p_workspace_id AND a.fund_request_id=r.request_id
   GROUP BY r.request_id ORDER BY r.request_id LIMIT p_limit OFFSET p_offset) q;
 END IF;
 RETURN rows;
END
$fn$;
COMMIT;
) THEN
  RAISE EXCEPTION 'Invalid collaboration filters' USING ERRCODE='22023';
 END IF;
 IF p_request_id IS NOT NULL THEN
  SELECT c.code INTO company FROM public.frt_requests r JOIN public.frt_companies c
   ON c.id=r.company_id AND c.workspace_id=r.workspace_id
  WHERE r.workspace_id=p_workspace_id AND r.id=p_request_id AND r.archived_at IS NULL;
  IF NOT FOUND OR (p_company IS NOT NULL AND p_company<>company) THEN
   RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501';
  END IF;
  ids:=ARRAY[p_request_id];
 ELSE
  IF p_kind NOT IN ('audit','attachment_counts') OR p_company IS NULL THEN
   RAISE EXCEPTION 'Request or company required' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(array_agg(r.id ORDER BY r.created_at DESC,r.id DESC),ARRAY[]::uuid[]) INTO ids
   FROM public.frt_requests r
   JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
   WHERE r.workspace_id=p_workspace_id AND c.code=p_company AND r.archived_at IS NULL;
 END IF;
 IF p_kind='comments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at,q.id),'[]'::jsonb) INTO rows
  FROM (SELECT c.id,c.workspace_id,c.fund_request_id,c.user_id,c.body,c.created_at
   FROM public.frt_comments c WHERE c.workspace_id=p_workspace_id AND c.fund_request_id=ANY(ids)
   ORDER BY c.created_at,c.id LIMIT p_limit OFFSET p_offset) q;
 ELSIF p_kind='audit' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO rows
  FROM (SELECT a.id,a.workspace_id,a.fund_request_id,a.user_id,a.action,a.created_at,
   (SELECT coalesce(jsonb_object_agg(d.key,d.value),'{}'::jsonb)
    FROM jsonb_each(CASE WHEN jsonb_typeof(a.details)='object' THEN a.details ELSE '{}'::jsonb END) d
    WHERE d.key IN ('voucher','company','total','reason','reference','gmVerificationCleared',
      'executedAt','bankName','transactionReference','bankSource','expectedStatus','nextStatus',
      'filingStatus','from','to','file','category')
    AND jsonb_typeof(d.value) IN ('string','number','boolean')) details
   FROM public.frt_audit_logs a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   AND (coalesce(p_action,'')='' OR a.action=p_action)
   AND (coalesce(p_search,'')='' OR strpos(lower(a.action),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'reason','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'voucher','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'company','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'reference','')),lower(p_search))>0)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSIF p_kind='attachments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO rows
  FROM (SELECT a.id,a.workspace_id,a.fund_request_id,a.file_name,a.mime_type,a.file_size,a.category,a.created_at,
   CASE WHEN a.object_path ~ ('^'||p_workspace_id::text||'/'||a.fund_request_id::text||
    '/[0-9a-fA-F-]{36}([.][A-Za-z0-9]{1,12})$')
    AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='frt-attachments'
     AND o.name=a.object_path AND o.metadata->>'size'=a.file_size::text)
    THEN a.object_path ELSE NULL END object_path
   FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSE
  SELECT coalesce(jsonb_agg(jsonb_build_object('request_id',q.request_id,'count',q.count)
   ORDER BY q.request_id),'[]'::jsonb) INTO rows
  FROM (SELECT r.request_id,count(a.id) count FROM unnest(ids) r(request_id)
   LEFT JOIN public.frt_attachments a ON a.workspace_id=p_workspace_id AND a.fund_request_id=r.request_id
   GROUP BY r.request_id ORDER BY r.request_id LIMIT p_limit OFFSET p_offset) q;
 END IF;
 RETURN rows;
END
$fn$;
COMMIT;
)
    AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='frt-attachments'
     AND o.name=a.object_path AND o.metadata->>'size'=a.file_size::text)
    THEN a.object_path ELSE NULL END object_path
   FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSE
  SELECT coalesce(jsonb_agg(jsonb_build_object('request_id',q.request_id,'count',q.count)
   ORDER BY q.request_id),'[]'::jsonb) INTO rows
  FROM (SELECT r.request_id,count(a.id) count FROM unnest(ids) r(request_id)
   LEFT JOIN public.frt_attachments a ON a.workspace_id=p_workspace_id AND a.fund_request_id=r.request_id
   GROUP BY r.request_id ORDER BY r.request_id LIMIT p_limit OFFSET p_offset) q;
 END IF;
 RETURN rows;
END
$fn$;
COMMIT;
) THEN
  RAISE EXCEPTION 'Invalid collaboration filters' USING ERRCODE='22023';
 END IF;
 IF p_request_id IS NOT NULL THEN
  SELECT c.code INTO company FROM public.frt_requests r JOIN public.frt_companies c
   ON c.id=r.company_id AND c.workspace_id=r.workspace_id
  WHERE r.workspace_id=p_workspace_id AND r.id=p_request_id AND r.archived_at IS NULL;
  IF NOT FOUND OR (p_company IS NOT NULL AND p_company<>company) THEN
   RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501';
  END IF;
  ids:=ARRAY[p_request_id];
 ELSE
  IF p_kind NOT IN ('audit','attachment_counts') OR p_company IS NULL THEN
   RAISE EXCEPTION 'Request or company required' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(array_agg(r.id ORDER BY r.created_at DESC,r.id DESC),ARRAY[]::uuid[]) INTO ids
   FROM public.frt_requests r
   JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
   WHERE r.workspace_id=p_workspace_id AND c.code=p_company AND r.archived_at IS NULL;
 END IF;
 IF p_kind='comments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at,q.id),'[]'::jsonb) INTO rows
  FROM (SELECT c.id,c.workspace_id,c.fund_request_id,c.user_id,c.body,c.created_at
   FROM public.frt_comments c WHERE c.workspace_id=p_workspace_id AND c.fund_request_id=ANY(ids)
   ORDER BY c.created_at,c.id LIMIT p_limit OFFSET p_offset) q;
 ELSIF p_kind='audit' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO rows
  FROM (SELECT a.id,a.workspace_id,a.fund_request_id,a.user_id,a.action,a.created_at,
   (SELECT coalesce(jsonb_object_agg(d.key,d.value),'{}'::jsonb)
    FROM jsonb_each(CASE WHEN jsonb_typeof(a.details)='object' THEN a.details ELSE '{}'::jsonb END) d
    WHERE d.key IN ('voucher','company','total','reason','reference','gmVerificationCleared',
      'executedAt','bankName','transactionReference','bankSource','expectedStatus','nextStatus',
      'filingStatus','from','to','file','category')
    AND jsonb_typeof(d.value) IN ('string','number','boolean')) details
   FROM public.frt_audit_logs a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   AND (coalesce(p_action,'')='' OR a.action=p_action)
   AND (coalesce(p_search,'')='' OR strpos(lower(a.action),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'reason','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'voucher','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'company','')),lower(p_search))>0
    OR strpos(lower(coalesce(a.details->>'reference','')),lower(p_search))>0)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSIF p_kind='attachments' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO rows
  FROM (SELECT a.id,a.workspace_id,a.fund_request_id,a.file_name,a.mime_type,a.file_size,a.category,a.created_at,
   CASE WHEN a.object_path ~ ('^'||p_workspace_id::text||'/'||a.fund_request_id::text||
    '/[0-9a-fA-F-]{36}([.][A-Za-z0-9]{1,12})$')
    AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='frt-attachments'
     AND o.name=a.object_path AND o.metadata->>'size'=a.file_size::text)
    THEN a.object_path ELSE NULL END object_path
   FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=ANY(ids)
   ORDER BY a.created_at DESC,a.id DESC LIMIT p_limit OFFSET p_offset) q;
 ELSE
  SELECT coalesce(jsonb_agg(jsonb_build_object('request_id',q.request_id,'count',q.count)
   ORDER BY q.request_id),'[]'::jsonb) INTO rows
  FROM (SELECT r.request_id,count(a.id) count FROM unnest(ids) r(request_id)
   LEFT JOIN public.frt_attachments a ON a.workspace_id=p_workspace_id AND a.fund_request_id=r.request_id
   GROUP BY r.request_id ORDER BY r.request_id LIMIT p_limit OFFSET p_offset) q;
 END IF;
 RETURN rows;
END
$fn$;
COMMIT;
