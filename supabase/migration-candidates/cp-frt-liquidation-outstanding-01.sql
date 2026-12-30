-- CP-FRT-LIQUIDATION-OUTSTANDING-01: candidate, not activated.
-- Keep the installed register's signed access, page, order, fields and totals.
-- Derive only a financial-outstanding bit from the cumulative liquidation;
-- this is not the pending-review status, and does not reveal another amount.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

CREATE OR REPLACE FUNCTION public.frt_register_page(
 p_workspace_id uuid,p_company text,p_search text DEFAULT '',p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_role text; v_actor uuid:=auth.uid(); v_company uuid; v_rows jsonb; v_totals jsonb; v_matching integer;
 v_search text:=trim(coalesce(p_search,'')); v_pattern text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_actor IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' OR length(v_search)>120
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 2000 THEN
  RAISE EXCEPTION 'Invalid FRT register filters' USING ERRCODE='22023';
 END IF;
 SELECT c.id INTO v_company FROM public.frt_companies c WHERE c.workspace_id=p_workspace_id AND c.code=p_company;
 IF v_company IS NULL THEN RAISE EXCEPTION 'FRT company unavailable' USING ERRCODE='42501'; END IF;
 v_pattern:='%'||v_search||'%';

 SELECT count(*) INTO v_matching FROM public.frt_requests r

 WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
  AND (v_search='' OR r.title ILIKE v_pattern OR r.voucher_no ILIKE v_pattern
   OR private.frt_requestor_display_name(r.workspace_id,r.requestor_id) ILIKE v_pattern OR r.on_behalf_of ILIKE v_pattern);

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
 RETURN jsonb_build_object('company_code',p_company,'matching',v_matching,'rows',v_rows,'totals',v_totals);
END $fn$;

COMMIT;
