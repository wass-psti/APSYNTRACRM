-- CP-FRT-REQUESTOR-IDENTITY-01A: presentation-only identity correction.
-- Preserve request ownership, workflow, financial calculations and reminder delivery.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

-- Workspace directory first (including historical members); legacy FRT name only
-- when no usable workspace profile name exists. Never infer from payee or on-behalf text.
-- Invoker by design: only the existing guarded read RPCs invoke this private helper.
CREATE OR REPLACE FUNCTION private.frt_requestor_display_name(p_workspace_id uuid,p_user_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $fn$
 SELECT left(coalesce(
  (SELECT nullif(trim(p.display_name),'') FROM public.profiles p
    WHERE p.id=p_user_id AND EXISTS (
     SELECT 1 FROM public.workspace_members wm
     WHERE wm.workspace_id=p_workspace_id AND wm.user_id=p.id)),
  (SELECT nullif(trim(m.display_name),'') FROM public.frt_memberships m
    WHERE m.workspace_id=p_workspace_id AND m.user_id=p_user_id)
 ),180);
$fn$;
REVOKE ALL ON FUNCTION private.frt_requestor_display_name(uuid,uuid) FROM PUBLIC,anon,authenticated;

-- Existing signed register, including search and matching count.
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

 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id',q.id,'workspace_id',p_workspace_id,'company_code',p_company,'voucher_no',q.voucher_no,'title',q.title,
   'date_needed',to_char(q.date_needed,'YYYY-MM-DD'),'status',q.status,'liquidation_status',q.liquidation_status,
   'filing_status',q.filing_status,'approval_stage',q.approval_stage,
   'amount',q.total_amount::text,'requestor_name',q.requestor_name,'on_behalf_of',q.on_behalf_of,
   'is_own',q.requestor_id=v_actor,'attachment_count',q.attachment_count,'deadline_at',q.deadline_at,
   'can_edit_own',q.can_edit_own,'delete_block',q.delete_block,
   'can_archive',v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER')
  ) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb) INTO v_rows
 FROM (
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
 ) q;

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

-- Existing restricted detail; only requestor and on-behalf projection change.
CREATE OR REPLACE FUNCTION public.frt_restricted_request_detail(p_workspace_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE r record; v_role text; v_actions jsonb; v_liquidation public.frt_liquidations; v_cumulative numeric(14,2); v_remaining numeric(14,2); v_submission_count integer; v_settled boolean; v_bank_recorded boolean;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_role IS NULL OR auth.uid() IS NULL THEN
   RAISE EXCEPTION 'FRT access denied' USING errcode='42501';
 END IF;

 SELECT fr.id,fr.workspace_id,fc.code company_code,fc.name company_name,
 fc.registered_address company_address,fc.contact_phone company_phone,
 fc.contact_email company_email,fc.logo_path company_logo_path,
 fr.voucher_no,fr.title,fr.status,fr.liquidation_status,
 to_char(fr.date_needed,'YYYY-MM-DD') date_needed,
 fr.finance_approved_at,fr.transfer_confirmed_at,fr.closed_at,fr.archived_at,
 fr.requestor_id,fr.department,fr.fund_source,fr.recipient_name,fr.recipient_bank,
 fr.description,fr.order_intake_no,fr.check_no,fr.total_amount,fr.created_at,
 fr.finance_approved_by,fr.transfer_confirmed_by,fr.transfer_reference,
 private.frt_requestor_display_name(fr.workspace_id,fr.requestor_id) prepared_by,
 fr.on_behalf_of,
 finance_approver.display_name finance_approver_name,
 general_manager.display_name general_manager_name
 INTO r
 FROM public.frt_requests fr
 JOIN public.frt_companies fc ON fc.id=fr.company_id
  AND fc.workspace_id=fr.workspace_id
 LEFT JOIN public.frt_memberships finance_approver
  ON finance_approver.workspace_id=fr.workspace_id
  AND finance_approver.user_id=fr.finance_approved_by
 LEFT JOIN public.frt_memberships general_manager
  ON general_manager.workspace_id=fr.workspace_id
  AND general_manager.user_id=fr.transfer_confirmed_by
 WHERE fr.workspace_id=p_workspace_id AND fr.id=p_request_id
  AND fr.archived_at IS NULL;

 IF NOT FOUND THEN
  RAISE EXCEPTION 'Request unavailable' USING errcode='42501';
 END IF;
 SELECT * INTO v_liquidation FROM public.frt_liquidations WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 v_cumulative:=COALESCE(v_liquidation.total_spent,0); v_remaining:=r.total_amount-v_cumulative; v_settled:=v_cumulative>=r.total_amount;
 SELECT count(*) INTO v_submission_count FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;

 SELECT EXISTS(SELECT 1 FROM public.frt_bank_executions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id) INTO v_bank_recorded;
 v_actions:=(
  SELECT jsonb_agg(jsonb_build_object(
   'code',a.code,'eligible',a.eligible,
   'authority','SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY'
  ) ORDER BY a.ord)
  FROM (VALUES
   (1,'approve',(v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') AND r.status='PENDING_APPROVAL')),
   (2,'approve/revoke',(v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND r.liquidation_status='NOT_SUBMITTED' AND NOT v_bank_recorded)),
   (3,'reject',(v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') AND r.status='PENDING_APPROVAL')),
   (4,'transfer',(v_role='GENERAL_MANAGER' AND r.total_amount>=100000.00 AND r.finance_approved_at IS NOT NULL AND r.transfer_confirmed_at IS NULL AND r.status NOT IN ('CLOSED','REJECTED'))),
   (5,'transfer/revoke',(v_role='GENERAL_MANAGER' AND r.transfer_confirmed_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND NOT v_bank_recorded)),
   (6,'close',(v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND r.liquidation_status='APPROVED' AND v_settled)),
   (7,'archive',(v_role='GENERAL_MANAGER' AND r.archived_at IS NULL)),
   (8,'liquidation/approve',(v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND r.liquidation_status='SUBMITTED'))
  ) AS a(ord,code,eligible)
 );

 RETURN jsonb_build_object(
  'id',r.id,'workspace_id',r.workspace_id,'company_code',r.company_code,
  'voucher_no',r.voucher_no,'title',r.title,'status',r.status,
  'on_behalf_of',r.on_behalf_of,
  'liquidation_status',r.liquidation_status,
  'liquidation_settled',v_settled,
  'liquidation_balance',CASE WHEN v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') THEN jsonb_build_object('requested_amount',r.total_amount::text,'cumulative_spent_amount',v_cumulative::text,'remaining_amount',v_remaining::text,'submission_count',v_submission_count,'settled',v_settled) ELSE NULL END,
  'date_needed',r.date_needed,
  'gm_approval_required',r.total_amount>=100000.00,
  'finance_approved_at',r.finance_approved_at,
  'transfer_confirmed_at',r.transfer_confirmed_at,
  'closed_at',r.closed_at,'archived_at',r.archived_at,
  'workflow',v_actions,
  'voucher',jsonb_build_object(
   'workspaceId',r.workspace_id,
   'requestId',r.id,
   'company',jsonb_build_object(
    'code',r.company_code,
    'name',r.company_name,
    'address',r.company_address,
    'phone',r.company_phone,
    'email',r.company_email,
    'logoPath',r.company_logo_path
   ),
   'voucherNumber',r.voucher_no,
   'voucherDate',r.created_at,
   'requestReference',jsonb_build_object(
    'orderIntakeNo',r.order_intake_no,
    'checkNo',r.check_no
   ),
   'title',r.title,
   'department',r.department,
   'fundSource',r.fund_source,
   'payee',r.recipient_name,
   'payeeBank',r.recipient_bank,
   'dateNeeded',r.date_needed,
   'description',r.description,
   'totalAmount',r.total_amount::text,
   'requestStatus',r.status,
   'liquidationStatus',r.liquidation_status,
   'preparedBy',r.prepared_by,
   'preparedAt',r.created_at,
   'financeApproval',jsonb_build_object(
    'approvedBy',r.finance_approver_name,
    'approvedAt',r.finance_approved_at
   ),
   'gmVerification',jsonb_build_object(
    'verifiedBy',r.general_manager_name,
    'verifiedAt',r.transfer_confirmed_at,
    'reference',r.transfer_reference
   ),
   'items',coalesce((
    SELECT jsonb_agg(jsonb_build_object(
     'category',i.category,
     'description',i.notes,
     'amount',i.amount::text,
     'createdAt',i.created_at
    ) ORDER BY i.created_at,i.id)
    FROM public.frt_request_items AS i
    WHERE i.workspace_id=r.workspace_id
     AND i.fund_request_id=r.id
   ),'[]'::jsonb),
   'itemsTotal',coalesce((
    SELECT sum(i.amount)
    FROM public.frt_request_items AS i
    WHERE i.workspace_id=r.workspace_id
     AND i.fund_request_id=r.id
   ),0)::text,
   'reconciled',coalesce((
    SELECT sum(i.amount)
    FROM public.frt_request_items AS i
    WHERE i.workspace_id=r.workspace_id
     AND i.fund_request_id=r.id
   ),0)=r.total_amount
   , 'accounting', public.frt_request_accounting_snapshot(p_workspace_id,r.id)
  )
 );
END $function$;

-- Existing Finance-only follow-up; only identity projection changes.
CREATE OR REPLACE FUNCTION public.frt_liquidation_followup_company(p_workspace_id uuid, p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_company_id uuid; v_rows jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.frt_current_role(p_workspace_id) IS NULL THEN
  RAISE EXCEPTION 'FRT access denied' USING errcode='42501';
 END IF;
 IF NOT private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') THEN
  RAISE EXCEPTION 'Insufficient permissions' USING errcode='42501';
 END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' THEN
  RAISE EXCEPTION 'Invalid FRT company' USING errcode='22023';
 END IF;
 SELECT id INTO v_company_id FROM public.frt_companies WHERE workspace_id=p_workspace_id AND code=p_company;
 IF v_company_id IS NULL THEN RAISE EXCEPTION 'Invalid FRT company' USING errcode='22023'; END IF;

 SELECT COALESCE(jsonb_agg(jsonb_build_object(
   'requestId',q.id,
   'voucher',q.voucher_no,
   'title',q.title,
   'requestorName',q.requestor_name,
   'onBehalfOf',q.on_behalf_of,
   'liquidationStatus',q.liquidation_status,
   'executedAt',q.executed_at,
   'deadlineAt',q.deadline_at,
   'deadlineState',CASE WHEN q.deadline_at<now() THEN 'OVERDUE'
                        WHEN q.deadline_at<=now()+interval '24 hours' THEN 'DUE_SOON'
                        ELSE 'ON_TRACK' END,
   'daysOverdue',CASE WHEN q.deadline_at<now()
                      THEN floor(extract(epoch FROM (now()-q.deadline_at))/86400)::integer ELSE 0 END,
   'releasedAmount',q.total_amount::text,
   'spentAmount',q.spent::text,
   'balanceToReturn',GREATEST(q.total_amount-q.spent,0)::numeric(14,2)::text,
   'reimbursementDue',GREATEST(q.spent-q.total_amount,0)::numeric(14,2)::text,
   'submissionCount',q.submission_count,
   'lastReminderAt',q.last_reminder_at
  ) ORDER BY q.deadline_at ASC,q.id ASC),'[]'::jsonb)
 INTO v_rows
 FROM (
  SELECT r.id,r.voucher_no,r.title,r.liquidation_status,r.total_amount,
         private.frt_requestor_display_name(r.workspace_id,r.requestor_id) AS requestor_name,r.on_behalf_of,
         b.executed_at,b.executed_at+interval '3 days' AS deadline_at,
         COALESCE(l.total_spent,0)::numeric(14,2) AS spent,
         (SELECT count(*)::integer FROM public.frt_liquidation_submissions s
           WHERE s.workspace_id=r.workspace_id AND s.fund_request_id=r.id) AS submission_count,
         (SELECT max(a.created_at) FROM public.frt_audit_logs a
           WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id
             AND a.action='LIQUIDATION_REMINDER_SENT') AS last_reminder_at
  FROM public.frt_requests r
  JOIN public.frt_bank_executions b ON b.workspace_id=r.workspace_id AND b.fund_request_id=r.id
  LEFT JOIN public.frt_liquidations l ON l.workspace_id=r.workspace_id AND l.fund_request_id=r.id
  WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company_id
    AND r.finance_approved_at IS NOT NULL
    AND r.archived_at IS NULL AND r.status NOT IN ('REJECTED','CLOSED')
    AND (r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount)
  ORDER BY b.executed_at ASC,r.id ASC
  LIMIT 200
 ) q;
 RETURN jsonb_build_object('companyCode',p_company,'source','STAFF_RECORDED_BANK_EVIDENCE',
  'deadlineHours',72,'generatedAt',now(),'rows',v_rows);
END $function$;
-- Existing function owners and grants are retained by CREATE OR REPLACE.
COMMIT;
