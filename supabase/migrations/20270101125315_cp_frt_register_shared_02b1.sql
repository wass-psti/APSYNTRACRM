-- DISPOSABLE CANDIDATE ONLY; separate production migration approval required.
-- CP-FRT-02B.1: fuse count and requestor facets, construct the v2 JSON once.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $guard$
DECLARE v1 record; v2 record;
BEGIN
 SELECT * INTO STRICT v1 FROM pg_proc WHERE oid='public.frt_register_page(uuid,text,text,integer)'::regprocedure;
 SELECT * INTO STRICT v2 FROM pg_proc WHERE oid='public.frt_register_page_v2(uuid,text,text,integer,uuid,text,text,text,text,date,date)'::regprocedure;
 IF md5(btrim(replace(v1.prosrc,chr(13),''),chr(10)||' '))<>'0dba1233accfaa2a095cb9f1980ce641'
 OR md5(btrim(replace(v2.prosrc,chr(13),''),chr(10)||' '))<>'59ac729e7d73bb0ab9e59d28204a6de0'
 OR NOT v1.prosecdef OR NOT v2.prosecdef OR v1.provolatile<>'s' OR v2.provolatile<>'s'
 OR v1.proowner<>v2.proowner OR pg_get_userbyid(v1.proowner)<>current_user
 OR to_regprocedure('private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)') IS NOT NULL
 THEN RAISE EXCEPTION 'CP-FRT-02B.1 source/owner drift; do not apply'; END IF;
END $guard$;

CREATE OR REPLACE FUNCTION private.frt_register_page_shared_02b1(
 p_workspace_id uuid,p_company text,p_search text,p_limit integer,p_include_requestors boolean
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $fn$
DECLARE v_role text; v_actor uuid:=auth.uid(); v_company uuid; v_rows jsonb; v_totals jsonb; v_matching integer; v_requestors jsonb;
 v_search text:=trim(coalesce(p_search,'')); v_pattern text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_actor IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' OR length(v_search)>120
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 2000
    OR p_include_requestors IS NULL OR (p_include_requestors AND v_search<>'') THEN
  RAISE EXCEPTION 'Invalid FRT register filters' USING ERRCODE='22023';
 END IF;
 SELECT c.id INTO v_company FROM public.frt_companies c WHERE c.workspace_id=p_workspace_id AND c.code=p_company;
 IF v_company IS NULL THEN RAISE EXCEPTION 'FRT company unavailable' USING ERRCODE='42501'; END IF;
 v_pattern:='%'||v_search||'%';

 -- Only unfiltered v2 needs requestor facets. Compute the matching count
 -- from the same groups; v1 keeps its existing count/search expression.
 IF p_include_requestors THEN
  SELECT coalesce(sum(counts.count),0)::integer,
   coalesce(jsonb_agg(jsonb_build_object('id',counts.requestor_id,'name',counts.requestor_name,'count',counts.count)
    ORDER BY counts.requestor_name NULLS LAST,counts.requestor_id),'[]'::jsonb)
  INTO v_matching,v_requestors
  FROM (
   SELECT ids.requestor_id,private.frt_requestor_display_name(p_workspace_id,ids.requestor_id) AS requestor_name,ids.count
   FROM (
    SELECT r.requestor_id,count(*)::integer AS count FROM public.frt_requests r
    WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
    GROUP BY r.requestor_id
   ) ids
  ) counts;
 ELSE
 SELECT count(*) INTO v_matching FROM public.frt_requests r

 WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
  AND (v_search='' OR r.title ILIKE v_pattern OR r.voucher_no ILIKE v_pattern
   OR private.frt_requestor_display_name(r.workspace_id,r.requestor_id) ILIKE v_pattern OR r.on_behalf_of ILIKE v_pattern);
 END IF;

 WITH bounded_page AS MATERIALIZED (
  SELECT r.*,private.frt_requestor_display_name(r.workspace_id,r.requestor_id) AS requestor_name,
   CASE WHEN b.id IS NOT NULL THEN b.executed_at+interval '3 days' END AS deadline_at,
   (SELECT count(*)::integer FROM public.frt_attachments a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id) AS attachment_count,
   private.frt_delete_block(r,v_role,v_actor) AS delete_block,
   CASE WHEN r.status='REJECTED' THEN 'rejected'
    WHEN r.status='BLOCKED' THEN 'blocked'
    WHEN r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_finance_approval'
    WHEN r.finance_approved_at IS NOT NULL AND r.total_amount>=100000.00 AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_gm_approval'
    WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NULL AND r.status<>'CLOSED' THEN 'approved_for_release'
    WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NOT NULL AND b.executed_at>=r.finance_approved_at AND (r.transfer_confirmed_at IS NULL OR b.executed_at>=r.transfer_confirmed_at) THEN CASE WHEN r.status='CLOSED' THEN 'closed' ELSE 'released' END
    ELSE 'unknown' END AS approval_stage,
   (v_role='REQUESTOR' AND r.requestor_id=v_actor AND r.status='PENDING_APPROVAL'
    AND r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL AND r.closed_at IS NULL
    AND r.liquidation_status='NOT_SUBMITTED' AND b.id IS NULL
    AND NOT EXISTS(SELECT 1 FROM public.frt_request_accounting_lines a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id)
    AND NOT EXISTS(SELECT 1 FROM public.frt_liquidations x WHERE x.workspace_id=r.workspace_id AND x.fund_request_id=r.id)) AS can_edit_own
  FROM public.frt_requests r

  LEFT JOIN public.frt_bank_executions b ON b.workspace_id=r.workspace_id AND b.fund_request_id=r.id
  WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
   AND (v_search='' OR r.title ILIKE v_pattern OR r.voucher_no ILIKE v_pattern
    OR private.frt_requestor_display_name(r.workspace_id,r.requestor_id) ILIKE v_pattern OR r.on_behalf_of ILIKE v_pattern)
  ORDER BY r.created_at DESC,r.id DESC LIMIT p_limit
 ),
 outstanding_liquidation AS MATERIALIZED (
  SELECT l.fund_request_id,l.total_spent
  FROM public.frt_liquidations l WHERE l.workspace_id=p_workspace_id
    AND l.fund_request_id=ANY(ARRAY(SELECT id FROM bounded_page))
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',q.id,'workspace_id',p_workspace_id,'company_code',p_company,'voucher_no',q.voucher_no,'title',q.title,
   'date_needed',to_char(q.date_needed,'YYYY-MM-DD'),'status',q.status,'liquidation_status',q.liquidation_status,
   'filing_status',q.filing_status,'approval_stage',q.approval_stage,
   'amount',q.total_amount::text,'requestor_name',q.requestor_name,'requestor_id',q.requestor_id,'on_behalf_of',q.on_behalf_of,
   'is_own',q.requestor_id=v_actor,'attachment_count',q.attachment_count,'deadline_at',q.deadline_at,
   'liquidation_outstanding',q.finance_approved_at IS NOT NULL AND q.status<>'REJECTED'
    AND COALESCE(outstanding_liquidation.total_spent,0)<q.total_amount,
   'can_edit_own',q.can_edit_own,'delete_block',q.delete_block,
   'can_archive',v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER')
  ) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO v_rows
 FROM bounded_page q
 LEFT JOIN outstanding_liquidation ON outstanding_liquidation.fund_request_id=q.id;

 -- Same status groups as the dashboard counts, so each amount matches the number above it.
 SELECT jsonb_build_object(
  'requested',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL),0)::text,
  'completed',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL AND r.status IN ('DONE','CLOSED')),0)::text,
  'in_progress',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED')),0)::text,
  'blocked',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL AND r.status='BLOCKED'),0)::text,
  'pending_liquidation',coalesce(sum(greatest(r.total_amount-coalesce(l.total_spent,0),0)) FILTER (WHERE r.archived_at IS NULL
    AND r.finance_approved_at IS NOT NULL AND r.status<>'REJECTED'
    AND (r.status<>'CLOSED' OR coalesce(l.total_spent,0)<r.total_amount)
    AND (r.liquidation_status<>'APPROVED' OR coalesce(l.total_spent,0)<r.total_amount)),0)::text,
  'blocked_count',count(*) FILTER (WHERE r.archived_at IS NULL AND r.status='BLOCKED'),
  'archived_count',count(*) FILTER (WHERE r.archived_at IS NOT NULL)
 ) INTO v_totals
 FROM public.frt_requests r
 LEFT JOIN public.frt_liquidations l ON l.workspace_id=r.workspace_id AND l.fund_request_id=r.id
 WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company;
 IF p_include_requestors THEN
  RETURN jsonb_build_object('company_code',p_company,'matching',v_matching,'rows',v_rows,'totals',v_totals,'requestors',v_requestors);
 END IF;
 RETURN jsonb_build_object('company_code',p_company,'matching',v_matching,'rows',v_rows,'totals',v_totals);
END $fn$;

REVOKE ALL ON FUNCTION private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.frt_register_page(
 p_workspace_id uuid,p_company text,p_search text DEFAULT '',p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 RETURN private.frt_register_page_shared_02b1(p_workspace_id,p_company,p_search,p_limit,false);
END $fn$;

CREATE OR REPLACE FUNCTION public.frt_register_page_v2(
 p_workspace_id uuid,p_company text,p_search text,p_limit integer,
 p_requestor_id uuid,p_perspective text,p_perspective_company text,
 p_status text,p_filing text,p_date_from date,p_date_to date
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 v_role text; v_actor uuid:=auth.uid(); v_company uuid; v_perspective_company uuid;
 v_rows jsonb; v_totals jsonb; v_matching integer; v_requestors jsonb;
 v_search text:=trim(coalesce(p_search,'')); v_pattern text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_actor IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' OR length(v_search)>120
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 2000
    OR p_perspective IS NULL OR p_perspective NOT IN ('global','lending','borrowing')
    OR p_status IS NULL OR NOT (p_status IN ('all','pending','in_progress','completed','pending_finance_approval',
       'pending_gm_approval','approved_for_release','released','closed','blocked','rejected','unknown')
       OR p_status ~ '^[A-Z][A-Z0-9_]{0,69}$')
    OR p_filing IS NULL OR p_filing NOT IN ('all','FILED','NOT_FILED')
    OR (p_date_from IS NOT NULL AND NOT isfinite(p_date_from))
    OR (p_date_to IS NOT NULL AND NOT isfinite(p_date_to))
    OR (p_perspective<>'global' AND p_perspective_company IS NULL)
    OR (p_perspective_company IS NOT NULL AND p_perspective_company !~ '^[A-Za-z0-9_-]{1,32}$') THEN
  RAISE EXCEPTION 'Invalid FRT register filters' USING ERRCODE='22023';
 END IF;
 SELECT c.id INTO v_company FROM public.frt_companies c WHERE c.workspace_id=p_workspace_id AND c.code=p_company;
 IF v_company IS NULL THEN RAISE EXCEPTION 'FRT company unavailable' USING ERRCODE='42501'; END IF;
 IF p_perspective_company IS NOT NULL THEN
  SELECT c.id INTO v_perspective_company FROM public.frt_companies c
   WHERE c.workspace_id=p_workspace_id AND c.code=p_perspective_company;
  IF v_perspective_company IS NULL THEN RAISE EXCEPTION 'FRT perspective company unavailable' USING ERRCODE='42501'; END IF;
 END IF;
 v_pattern:='%'||v_search||'%';

 -- The existing signed Global fast path now builds both projections once.
 IF p_perspective='global' AND p_requestor_id IS NULL AND v_search=''
    AND p_status='all' AND p_filing='all' AND p_date_from IS NULL AND p_date_to IS NULL THEN
  RETURN private.frt_register_page_shared_02b1(p_workspace_id,p_company,'',p_limit,true);
 END IF;

 -- The exact Fund Source Account values in frt-dropdown-config.js, including
 -- its explicitly mapped historical aliases. Unknown, legacy unassigned and
 -- cash-on-hand never imply a company. This is funding perspective, not an
 -- intercompany obligation, settlement, payment, or actual bank account.
 WITH source_map(value,code) AS (
  VALUES ('CASH IN BANK – WASS – BPI','WASS'),('CASH IN BANK – WASS – BDO','WASS'),
   ('CASH IN BANK – WASS – UBP','WASS'),('CASH IN BANK – WASS – PNB','WASS'),
   ('CASH IN BANK – PSTI – BPI','PSTI'),('CASH IN BANK – PSTI – BPI USD','PSTI'),
   ('CASH IN BANK – PSTI – RCBC','PSTI'),('CASH IN BANK – PSTI – PNB','PSTI'),
   ('CASH IN BANK – WAO – BPI','WAO'),('WASS - CASH IN BANK','WASS'),
   ('PSTI - CASH IN BANK','PSTI'),('WAO - CASH IN BANK','WAO'),
   ('PSTI PNB','PSTI'),('WASS','WASS')
 ),
 scope AS MATERIALIZED (
  SELECT r.id,r.requestor_id,r.created_at,
   CASE WHEN v_search<>'' THEN r.title END AS title,
   CASE WHEN v_search<>'' THEN r.voucher_no END AS voucher_no,
   CASE WHEN v_search<>'' THEN r.on_behalf_of END AS on_behalf_of,
   CASE WHEN p_status<>'all' THEN r.status::text END AS status,
   CASE WHEN p_status IN ('pending_finance_approval','pending_gm_approval','approved_for_release','released','closed','blocked','rejected','unknown') THEN
    CASE WHEN r.status='REJECTED' THEN 'rejected'
    WHEN r.status='BLOCKED' THEN 'blocked'
    WHEN r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_finance_approval'
    WHEN r.finance_approved_at IS NOT NULL AND r.total_amount>=100000.00 AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_gm_approval'
    WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NULL AND r.status<>'CLOSED' THEN 'approved_for_release'
    WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NOT NULL AND b.executed_at>=r.finance_approved_at AND (r.transfer_confirmed_at IS NULL OR b.executed_at>=r.transfer_confirmed_at) THEN CASE WHEN r.status='CLOSED' THEN 'closed' ELSE 'released' END
    ELSE 'unknown' END
   END AS approval_stage
  FROM public.frt_requests r
  LEFT JOIN public.frt_bank_executions b ON p_status IN ('pending_finance_approval','pending_gm_approval','approved_for_release','released','closed','blocked','rejected','unknown')
   AND b.workspace_id=r.workspace_id AND b.fund_request_id=r.id
  LEFT JOIN source_map m ON p_perspective<>'global' AND m.value=btrim(r.fund_source)
  LEFT JOIN public.frt_companies source_company ON source_company.workspace_id=r.workspace_id AND source_company.code=m.code
  WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
   AND (p_filing='all' OR r.filing_status::text=p_filing)
   AND (p_date_from IS NULL OR r.date_needed>=p_date_from)
   AND (p_date_to IS NULL OR r.date_needed<=p_date_to)
   AND (p_perspective='global' OR (
    (v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') OR r.requestor_id=v_actor)
    AND source_company.id IS NOT NULL AND source_company.id<>r.company_id
    AND ((p_perspective='lending' AND source_company.id=v_perspective_company)
      OR (p_perspective='borrowing' AND r.company_id=v_perspective_company))
   ))
 ),
 names AS MATERIALIZED (
  SELECT ids.requestor_id,private.frt_requestor_display_name(p_workspace_id,ids.requestor_id) AS requestor_name
  FROM (SELECT DISTINCT requestor_id FROM scope) ids
 ),
 -- Search/status/date/filing/perspective all precede the bounded page;
 -- requestor options intentionally omit only the current requestor filter.
 eligible AS MATERIALIZED (
  SELECT s.id,s.requestor_id,s.created_at
  FROM scope s LEFT JOIN names ON v_search<>'' AND names.requestor_id=s.requestor_id
  WHERE (v_search='' OR s.title ILIKE v_pattern OR s.voucher_no ILIKE v_pattern
   OR names.requestor_name ILIKE v_pattern OR s.on_behalf_of ILIKE v_pattern)
   AND (p_status='all' OR CASE p_status
    WHEN 'pending' THEN upper(s.status) LIKE '%PENDING%'
    WHEN 'completed' THEN upper(s.status) IN ('CLOSED','DONE','COMPLETED','APPROVED')
    WHEN 'in_progress' THEN upper(s.status) NOT LIKE '%PENDING%'
      AND upper(s.status) NOT IN ('CLOSED','DONE','COMPLETED','APPROVED')
      AND (upper(s.status) LIKE '%PROGRESS%' OR upper(s.status) LIKE '%WORKING%' OR upper(s.status)='PROCESSING')
    WHEN 'pending_finance_approval' THEN s.approval_stage=p_status
    WHEN 'pending_gm_approval' THEN s.approval_stage=p_status
    WHEN 'approved_for_release' THEN s.approval_stage=p_status
    WHEN 'released' THEN s.approval_stage=p_status
    WHEN 'closed' THEN s.approval_stage=p_status
    WHEN 'blocked' THEN s.approval_stage=p_status
    WHEN 'rejected' THEN s.approval_stage=p_status
    WHEN 'unknown' THEN s.approval_stage=p_status
    ELSE s.status=p_status END)
 ),
 facet_counts AS (
  SELECT requestor_id,count(*)::integer AS count FROM eligible GROUP BY requestor_id
 ),
 facets AS (
  SELECT facet_counts.requestor_id,names.requestor_name,facet_counts.count
  FROM facet_counts JOIN names USING(requestor_id)
 ),
 chosen AS MATERIALIZED (
  SELECT * FROM eligible WHERE p_requestor_id IS NULL OR requestor_id=p_requestor_id
  ORDER BY created_at DESC,id DESC LIMIT p_limit
 ),
 bounded_page AS MATERIALIZED (
  SELECT r.*,names.requestor_name,
   CASE WHEN b.id IS NOT NULL THEN b.executed_at+interval '3 days' END AS deadline_at,
   (SELECT count(*)::integer FROM public.frt_attachments a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id) AS attachment_count,
   private.frt_delete_block(r,v_role,v_actor) AS delete_block,
   CASE WHEN r.status='REJECTED' THEN 'rejected'
    WHEN r.status='BLOCKED' THEN 'blocked'
    WHEN r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_finance_approval'
    WHEN r.finance_approved_at IS NOT NULL AND r.total_amount>=100000.00 AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_gm_approval'
    WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NULL AND r.status<>'CLOSED' THEN 'approved_for_release'
    WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NOT NULL AND b.executed_at>=r.finance_approved_at AND (r.transfer_confirmed_at IS NULL OR b.executed_at>=r.transfer_confirmed_at) THEN CASE WHEN r.status='CLOSED' THEN 'closed' ELSE 'released' END
    ELSE 'unknown' END AS approval_stage,
   (v_role='REQUESTOR' AND r.requestor_id=v_actor AND r.status='PENDING_APPROVAL'
    AND r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL AND r.closed_at IS NULL
    AND r.liquidation_status='NOT_SUBMITTED' AND b.id IS NULL
    AND NOT EXISTS(SELECT 1 FROM public.frt_request_accounting_lines a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id)
    AND NOT EXISTS(SELECT 1 FROM public.frt_liquidations x WHERE x.workspace_id=r.workspace_id AND x.fund_request_id=r.id)) AS can_edit_own
  FROM chosen JOIN public.frt_requests r ON r.workspace_id=p_workspace_id AND r.id=chosen.id
  JOIN names ON names.requestor_id=r.requestor_id
  LEFT JOIN public.frt_bank_executions b ON b.workspace_id=r.workspace_id AND b.fund_request_id=r.id
 ),
 outstanding_liquidation AS MATERIALIZED (
  SELECT l.fund_request_id,l.total_spent
  FROM public.frt_liquidations l WHERE l.workspace_id=p_workspace_id
    AND l.fund_request_id=ANY(ARRAY(SELECT id FROM bounded_page))
 )
 SELECT (SELECT coalesce(sum(count) FILTER (WHERE p_requestor_id IS NULL OR requestor_id=p_requestor_id),0)::integer FROM facets),
  (SELECT coalesce(jsonb_agg(jsonb_build_object('id',requestor_id,'name',requestor_name,'count',count)
    ORDER BY requestor_name NULLS LAST,requestor_id),'[]'::jsonb) FROM facets),
  coalesce(jsonb_agg(jsonb_build_object(
   'id',q.id,'workspace_id',p_workspace_id,'company_code',p_company,'voucher_no',q.voucher_no,'title',q.title,
   'date_needed',to_char(q.date_needed,'YYYY-MM-DD'),'status',q.status,'liquidation_status',q.liquidation_status,
   'filing_status',q.filing_status,'approval_stage',q.approval_stage,
   'amount',q.total_amount::text,'requestor_name',q.requestor_name,'requestor_id',q.requestor_id,'on_behalf_of',q.on_behalf_of,
   'is_own',q.requestor_id=v_actor,'attachment_count',q.attachment_count,'deadline_at',q.deadline_at,
   'liquidation_outstanding',q.finance_approved_at IS NOT NULL AND q.status<>'REJECTED'
    AND COALESCE(outstanding_liquidation.total_spent,0)<q.total_amount,
   'can_edit_own',q.can_edit_own,'delete_block',q.delete_block,
   'can_archive',v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER')
  ) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO v_matching,v_requestors,v_rows
 FROM bounded_page q
 LEFT JOIN outstanding_liquidation ON outstanding_liquidation.fund_request_id=q.id;
 -- Same status groups as the dashboard counts, so each amount matches the number above it.
 SELECT jsonb_build_object(
  'requested',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL),0)::text,
  'completed',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL AND r.status IN ('DONE','CLOSED')),0)::text,
  'in_progress',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED')),0)::text,
  'blocked',coalesce(sum(r.total_amount) FILTER (WHERE r.archived_at IS NULL AND r.status='BLOCKED'),0)::text,
  'pending_liquidation',coalesce(sum(greatest(r.total_amount-coalesce(l.total_spent,0),0)) FILTER (WHERE r.archived_at IS NULL
    AND r.finance_approved_at IS NOT NULL AND r.status<>'REJECTED'
    AND (r.status<>'CLOSED' OR coalesce(l.total_spent,0)<r.total_amount)
    AND (r.liquidation_status<>'APPROVED' OR coalesce(l.total_spent,0)<r.total_amount)),0)::text,
  'blocked_count',count(*) FILTER (WHERE r.archived_at IS NULL AND r.status='BLOCKED'),
  'archived_count',count(*) FILTER (WHERE r.archived_at IS NOT NULL)
 ) INTO v_totals
 FROM public.frt_requests r
 LEFT JOIN public.frt_liquidations l ON l.workspace_id=r.workspace_id AND l.fund_request_id=r.id
 WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company;

 RETURN jsonb_build_object('company_code',p_company,'matching',v_matching,'rows',v_rows,'totals',v_totals,'requestors',v_requestors);
END $fn$;

COMMIT;
