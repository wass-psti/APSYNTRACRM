-- CP-FRT-LIQUIDATION-FOLLOWUP-01A
-- Additive only. Adds two new Finance-only RPCs and redefines nothing:
--  * frt_liquidation_followup_company: pending liquidations for one company with
--    deadline, whole days overdue and the released-versus-spent reconciliation.
--  * frt_send_liquidation_reminders: records an in-app reminder for selected
--    overdue or due requests as an audit event, which the requestor already
--    receives through the existing Fund Tracker notification feed.
-- The deadline rule is unchanged: 72 hours after the bank execution that
-- Finance recorded (frt_bank_executions.executed_at), matching
-- frt_liquidation_aging_company. Requests stay pending until the liquidation is
-- approved and the cumulative spent amount covers the released amount.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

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

CREATE OR REPLACE FUNCTION public.frt_send_liquidation_reminders(p_workspace_id uuid, p_company text, p_request_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_company_id uuid; v_id uuid; r record; v_sent uuid[]:='{}'; v_skipped jsonb:='[]'::jsonb; v_days integer;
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
 IF p_request_ids IS NULL OR cardinality(p_request_ids)<1 OR cardinality(p_request_ids)>100 THEN
  RAISE EXCEPTION 'Select between 1 and 100 requests' USING errcode='22023';
 END IF;
 SELECT id INTO v_company_id FROM public.frt_companies WHERE workspace_id=p_workspace_id AND code=p_company;
 IF v_company_id IS NULL THEN RAISE EXCEPTION 'Invalid FRT company' USING errcode='22023'; END IF;

 FOREACH v_id IN ARRAY (SELECT array_agg(DISTINCT x) FROM unnest(p_request_ids) x) LOOP
  SELECT req.id,req.voucher_no,b.executed_at+interval '3 days' AS deadline_at,
         (req.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<req.total_amount) AS pending
  INTO r
  FROM public.frt_requests req
  JOIN public.frt_bank_executions b ON b.workspace_id=req.workspace_id AND b.fund_request_id=req.id
  LEFT JOIN public.frt_liquidations l ON l.workspace_id=req.workspace_id AND l.fund_request_id=req.id
  WHERE req.workspace_id=p_workspace_id AND req.company_id=v_company_id AND req.id=v_id
    AND req.finance_approved_at IS NOT NULL AND req.archived_at IS NULL
    AND req.status NOT IN ('REJECTED','CLOSED')
  FOR UPDATE OF req;
  IF NOT FOUND OR NOT r.pending THEN
   v_skipped:=v_skipped||jsonb_build_object('requestId',v_id,'reason','NOT_PENDING_LIQUIDATION');
   CONTINUE;
  END IF;
  IF EXISTS(SELECT 1 FROM public.frt_audit_logs a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=v_id
             AND a.action='LIQUIDATION_REMINDER_SENT' AND a.created_at>now()-interval '12 hours') THEN
   v_skipped:=v_skipped||jsonb_build_object('requestId',v_id,'reason','REMINDED_WITHIN_12_HOURS');
   CONTINUE;
  END IF;
  v_days:=CASE WHEN r.deadline_at<now() THEN floor(extract(epoch FROM (now()-r.deadline_at))/86400)::integer ELSE 0 END;
  INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details)
  VALUES(p_workspace_id,v_id,auth.uid(),'LIQUIDATION_REMINDER_SENT',jsonb_build_object(
   'voucher',r.voucher_no,
   'reason',CASE WHEN r.deadline_at<now() THEN 'Liquidation overdue'||CASE WHEN v_days>0 THEN ' by '||v_days||' day'||CASE WHEN v_days=1 THEN '' ELSE 's' END ELSE '' END
                 ELSE 'Liquidation due '||to_char(r.deadline_at AT TIME ZONE 'Asia/Manila','YYYY-MM-DD HH24:MI')||' (PHT)' END,
   'deadlineAt',r.deadline_at,'daysOverdue',v_days));
  v_sent:=v_sent||v_id;
 END LOOP;
 RETURN jsonb_build_object('ok',true,'sentRequestIds',to_jsonb(v_sent),'skipped',v_skipped);
END $function$;

REVOKE ALL ON FUNCTION public.frt_liquidation_followup_company(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.frt_liquidation_followup_company(uuid,text) TO authenticated,service_role;
REVOKE ALL ON FUNCTION public.frt_send_liquidation_reminders(uuid,text,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.frt_send_liquidation_reminders(uuid,text,uuid[]) TO authenticated,service_role;

COMMIT;
