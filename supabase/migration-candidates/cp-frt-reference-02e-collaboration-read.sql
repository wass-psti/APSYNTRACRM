-- CANDIDATE ONLY: qualify in disposable PostgreSQL. Explicit production activation required.
-- Existing membership, request visibility, direct table grants and RLS are unchanged.
CREATE FUNCTION public.frt_reference_read(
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
  SELECT coalesce(array_agg((entry->>'id')::uuid),ARRAY[]::uuid[]) INTO ids
   FROM jsonb_array_elements(public.frt_board_list_safe(p_workspace_id,p_company,'')) entry;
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
    '/[0-9a-fA-F-]{36}([.][A-Za-z0-9]{1,12})?$')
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
REVOKE ALL ON FUNCTION public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.frt_reference_read(uuid,text,text,uuid,integer,integer,text,text)
 TO authenticated;
