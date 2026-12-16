-- CP-FRT-APPROVAL-WORKFLOW-02A.1: compatible transfer evidence storage.
-- Existing records remain byte-for-byte unchanged. RPC integration follows
-- in this same feature branch before qualification and promotion.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

ALTER TABLE public.frt_bank_executions
 ADD COLUMN confirmation_details text,
 ALTER COLUMN bank_name DROP NOT NULL,
 ALTER COLUMN transaction_reference DROP NOT NULL;

ALTER TABLE public.frt_bank_executions
 ADD CONSTRAINT frt_bank_execution_evidence_format CHECK (
  (confirmation_details IS NULL AND bank_name IS NOT NULL
    AND transaction_reference IS NOT NULL)
  OR
  (confirmation_details IS NOT NULL AND length(btrim(confirmation_details)) > 0
    AND bank_name IS NULL AND transaction_reference IS NULL)
 );

CREATE OR REPLACE FUNCTION public.frt_request_action(p_workspace_id uuid, p_request_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare r public.frt_requests; reason text; reference text; remarks text; gm_cleared boolean:=false; v_liquidation_total numeric(14,2); v_reviewed_at timestamptz; begin
 select * into r from public.frt_requests where workspace_id=p_workspace_id and id=p_request_id and archived_at is null for update;
 if r.id is null then raise exception 'Request not found'; end if;
 if p_action='approve' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   if r.status<>'PENDING_APPROVAL' then raise exception 'Request is not eligible for approval'; end if;
   remarks:=nullif(trim(coalesce(p_payload->>'remarks','')),'');
   if length(remarks)>500 then raise exception 'Approval remarks exceed 500 characters' using errcode='22023'; end if;
   update public.frt_requests set status='IN_PROGRESS',finance_approved_by=auth.uid(),finance_approved_at=now(),updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'FINANCE_APPROVED',jsonb_build_object('stage','finance','decision','approved','remarks',remarks,'gmApprovalRequired',r.total_amount>=100000.00,'approvedAmount',r.total_amount));
 elsif p_action='approve/revoke' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Revocation reason is required'; end if;
   if r.finance_approved_at is null or r.status in ('CLOSED','REJECTED') then raise exception 'Request has no revocable Finance approval'; end if;
   if r.liquidation_status<>'NOT_SUBMITTED' then raise exception 'Finance approval cannot be revoked after liquidation has started'; end if;
   if exists(select 1 from public.frt_bank_executions where workspace_id=p_workspace_id and fund_request_id=p_request_id) then raise exception 'Recorded bank execution requires an audited correction' using errcode='23514'; end if;
   gm_cleared:=r.transfer_confirmed_at is not null;
   update public.frt_requests set status='PENDING_APPROVAL',finance_approved_by=null,finance_approved_at=null,transfer_confirmed_by=null,transfer_confirmed_at=null,transfer_reference=null,updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'FINANCE_APPROVAL_REVOKED',jsonb_build_object('reason',reason,'previousFinanceApproverId',r.finance_approved_by,'gmVerificationCleared',gm_cleared));
   return jsonb_build_object('ok',true,'gmVerificationCleared',gm_cleared);
 elsif p_action='reject' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Rejection reason is required'; end if;
   if r.status<>'PENDING_APPROVAL' then raise exception 'Request is not eligible for rejection'; end if;
   update public.frt_requests set status='REJECTED',updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'REQUEST_REJECTED',jsonb_build_object('reason',reason));
 elsif p_action='transfer' then
   if not private.frt_has_role(p_workspace_id,'GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   if r.total_amount<100000.00 or r.finance_approved_at is null or r.transfer_confirmed_at is not null or r.status in ('CLOSED','REJECTED') then raise exception 'Request is not eligible for General Manager verification'; end if;
   reference:=nullif(trim(coalesce(p_payload->>'reference','')),'');
   remarks:=nullif(trim(coalesce(p_payload->>'remarks','')),'');
   if length(remarks)>500 or length(reference)>120 then raise exception 'Invalid GM approval remarks or reference' using errcode='22023'; end if;
   update public.frt_requests set transfer_confirmed_by=auth.uid(),transfer_confirmed_at=now(),transfer_reference=reference,updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'GM_VERIFIED',jsonb_build_object('stage','gm','decision','approved','reference',reference,'remarks',remarks));
 elsif p_action='transfer/revoke' then
   if not private.frt_has_role(p_workspace_id,'GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Revocation reason is required'; end if;
   if r.transfer_confirmed_at is null or r.status in ('CLOSED','REJECTED') then raise exception 'Request has no revocable General Manager verification'; end if;
   if exists(select 1 from public.frt_bank_executions where workspace_id=p_workspace_id and fund_request_id=p_request_id) then raise exception 'Recorded bank execution requires an audited correction' using errcode='23514'; end if;
   update public.frt_requests set transfer_confirmed_by=null,transfer_confirmed_at=null,transfer_reference=null,updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'GM_VERIFICATION_REVOKED',jsonb_build_object('reason',reason));
 elsif p_action='close' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   select coalesce(l.total_spent,0) into v_liquidation_total from public.frt_liquidations l where l.workspace_id=p_workspace_id and l.fund_request_id=p_request_id;
   if r.finance_approved_at is null or r.status in ('CLOSED','REJECTED') or r.liquidation_status<>'APPROVED' or coalesce(v_liquidation_total,0)<r.total_amount then raise exception 'Only fully reconciled requests with approved liquidation can be closed'; end if;
   update public.frt_requests set status='CLOSED',closed_by=auth.uid(),closed_at=now(),updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action) values(p_workspace_id,p_request_id,auth.uid(),'REQUEST_CLOSED');
 elsif p_action='archive' then
   if not private.frt_has_role(p_workspace_id,'GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   update public.frt_requests set archived_at=now(),updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action) values(p_workspace_id,p_request_id,auth.uid(),'REQUEST_ARCHIVED');
 elsif p_action='liquidation/approve' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   if r.finance_approved_at is null or r.status in ('CLOSED','REJECTED') or r.liquidation_status<>'SUBMITTED' then raise exception 'Request has no eligible submitted liquidation'; end if;
   v_reviewed_at:=clock_timestamp();
   update public.frt_requests set liquidation_status='APPROVED',updated_at=v_reviewed_at where workspace_id=p_workspace_id and id=p_request_id;
   update public.frt_liquidations set reviewed_by=auth.uid(),reviewed_at=v_reviewed_at,
    updated_at=GREATEST(v_reviewed_at,updated_at+interval '1 microsecond')
   where workspace_id=p_workspace_id and fund_request_id=p_request_id and submitted_at is not null;
   if not found then raise exception 'Submitted liquidation record not found'; end if;
   update public.frt_liquidation_submissions set reviewed_by=auth.uid(),reviewed_at=v_reviewed_at
   where workspace_id=p_workspace_id and liquidation_id=(select id from public.frt_liquidations where workspace_id=p_workspace_id and fund_request_id=p_request_id) and reviewed_at is null;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action) values(p_workspace_id,p_request_id,auth.uid(),'LIQUIDATION_APPROVED');
 else raise exception 'Unsupported request action: %',p_action;
 end if;
 return jsonb_build_object('ok',true);
end $function$;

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
 prepared.display_name prepared_by,
 finance_approver.display_name finance_approver_name,
 general_manager.display_name general_manager_name
 INTO r
 FROM public.frt_requests fr
 JOIN public.frt_companies fc ON fc.id=fr.company_id
  AND fc.workspace_id=fr.workspace_id
 LEFT JOIN public.frt_memberships prepared
  ON prepared.workspace_id=fr.workspace_id AND prepared.user_id=fr.requestor_id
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

CREATE OR REPLACE FUNCTION public.frt_record_bank_execution(
 p_workspace_id uuid,p_request_id uuid,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','private','pg_temp'
AS $fn$
DECLARE v_role text; r public.frt_requests; b public.frt_bank_executions;
 v_executed timestamptz; v_bank text; v_reference text; v_details text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL OR v_role NOT IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') THEN
  RAISE EXCEPTION 'FRT bank recording denied' USING errcode='42501';
 END IF;
 SELECT * INTO r FROM public.frt_requests
 WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 IF r.finance_approved_at IS NULL OR (r.total_amount>=100000.00 AND r.transfer_confirmed_at IS NULL)
    OR r.status IN ('CLOSED','REJECTED') THEN
  RAISE EXCEPTION 'Required release authorization must precede bank recording' USING errcode='23514';
 END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR coalesce(p_payload->>'executedAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' THEN
  RAISE EXCEPTION 'Actual execution timestamp with timezone is required' USING errcode='22023';
 END IF;
 IF p_payload ? 'confirmationDetails' THEN
  IF v_role NOT IN ('FINANCE_MANAGER','FINANCE_APPROVER') THEN
   RAISE EXCEPTION 'Finance confirms actual fund transfer' USING errcode='42501';
  END IF;
  IF jsonb_typeof(p_payload->'confirmationDetails') IS DISTINCT FROM 'string'
    OR coalesce(length(btrim(p_payload->>'confirmationDetails')),0)=0
    OR p_payload ? 'bankName' OR p_payload ? 'transactionReference' THEN
   RAISE EXCEPTION 'Provide complete transfer confirmation details only' USING errcode='22023';
  END IF;
  v_details:=p_payload->>'confirmationDetails';
 ELSE
  IF length(coalesce(p_payload->>'bankName','')) NOT BETWEEN 1 AND 120
    OR length(coalesce(p_payload->>'transactionReference','')) NOT BETWEEN 1 AND 180 THEN
   RAISE EXCEPTION 'Legacy bank evidence requires bank and reference' USING errcode='22023';
  END IF;
  v_bank:=trim(p_payload->>'bankName');
  v_reference:=trim(p_payload->>'transactionReference');
  IF v_bank='' OR v_reference='' THEN RAISE EXCEPTION 'Bank evidence cannot be blank' USING errcode='22023'; END IF;
 END IF;
 v_executed:=(p_payload->>'executedAt')::timestamptz;
 IF v_details IS NOT NULL THEN
  IF split_part(v_details,E'\n',1) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
   RAISE EXCEPTION 'Transfer confirmation must begin with an execution timestamp' USING errcode='22023';
  END IF;
  IF split_part(v_details,E'\n',1)::timestamptz IS DISTINCT FROM v_executed THEN
   RAISE EXCEPTION 'Transfer confirmation timestamp does not match actual execution time' USING errcode='22023';
  END IF;
 END IF;
 IF v_executed>clock_timestamp()+interval '5 minutes' OR
   v_executed<r.created_at OR v_executed<r.finance_approved_at OR
   (r.transfer_confirmed_at IS NOT NULL AND v_executed<r.transfer_confirmed_at) THEN
  RAISE EXCEPTION 'Bank execution timestamp must follow Finance approval and GM verification' USING errcode='22023';
 END IF;
 SELECT * INTO b FROM public.frt_bank_executions
 WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id FOR UPDATE;
 IF FOUND THEN
  IF b.executed_at=v_executed AND b.bank_name IS NOT DISTINCT FROM v_bank AND
     b.transaction_reference IS NOT DISTINCT FROM v_reference AND
     b.confirmation_details IS NOT DISTINCT FROM v_details THEN
   RETURN jsonb_build_object('ok',true,'replayed',true,'executedAt',b.executed_at,
    'deadlineAt',b.executed_at+interval '72 hours');
  END IF;
  RAISE EXCEPTION 'Bank execution already recorded; use an audited correction workflow' USING errcode='23505';
 END IF;
 INSERT INTO public.frt_bank_executions(workspace_id,fund_request_id,executed_at,bank_name,transaction_reference,confirmation_details,recorded_by)
 VALUES(p_workspace_id,p_request_id,v_executed,v_bank,v_reference,v_details,auth.uid())
 RETURNING * INTO b;
 UPDATE public.frt_requests SET status='DONE',updated_at=clock_timestamp()
 WHERE workspace_id=p_workspace_id AND id=p_request_id;
 INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details)
 VALUES(p_workspace_id,p_request_id,auth.uid(),'BANK_EXECUTION_RECORDED',
 jsonb_build_object('executedAt',v_executed,'bankName',v_bank,
 'transactionReference',v_reference,'confirmationDetails',v_details,'bankSource','STAFF_RECORDED_BANK_EVIDENCE'));
 RETURN jsonb_build_object('ok',true,'replayed',false,'executedAt',b.executed_at,
  'deadlineAt',b.executed_at+interval '72 hours');
END $fn$;

CREATE OR REPLACE FUNCTION public.frt_bank_execution_snapshot(p_workspace_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_role text; r public.frt_requests; b public.frt_bank_executions; l public.frt_liquidations; v_remaining numeric(14,2); v_settled boolean; v_submission_count integer;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING errcode='42501'; END IF;
 SELECT * INTO r FROM public.frt_requests
 WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 IF v_role='REQUESTOR' AND r.requestor_id<>auth.uid() THEN
  RAISE EXCEPTION 'Request unavailable' USING errcode='42501';
 END IF;
 SELECT * INTO b FROM public.frt_bank_executions
 WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 SELECT * INTO l FROM public.frt_liquidations WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 v_remaining:=r.total_amount-COALESCE(l.total_spent,0); v_settled:=COALESCE(l.total_spent,0)>=r.total_amount;
 SELECT count(*) INTO v_submission_count FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 RETURN jsonb_build_object(
  'workspaceId',p_workspace_id,'requestId',p_request_id,
  'financeApproved',r.finance_approved_at IS NOT NULL,
  'gmVerified',r.transfer_confirmed_at IS NOT NULL,
  'gmApprovalRequired',r.total_amount>=100000.00,
  'eligible',r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL)
      AND r.status NOT IN ('CLOSED','REJECTED'),
  'recorded',b.id IS NOT NULL,
  'executedAt',b.executed_at,'bankName',b.bank_name,
  'transactionReference',b.transaction_reference,
  'confirmationDetails',b.confirmation_details,'recordedBy',b.recorded_by,
  'recordedAt',b.recorded_at,
  'deadlineAt',CASE WHEN b.id IS NULL THEN NULL ELSE b.executed_at+interval '72 hours' END,
  'liquidationStatus',r.liquidation_status,
  'liquidationSettled',v_settled,'submissionCount',v_submission_count,
  'reconciliationState',CASE WHEN v_submission_count=0 THEN 'NOT_SUBMITTED'
   WHEN v_remaining=0 THEN 'BALANCED' WHEN v_remaining<0 THEN 'OVERAGE_RECORDED'
   ELSE 'UNLIQUIDATED' END,
  'overdue',CASE WHEN b.id IS NULL OR v_settled THEN false ELSE (b.executed_at+interval '72 hours')<now() END,
  'source',CASE WHEN b.id IS NULL THEN 'NO_BANK_EXECUTION' ELSE 'STAFF_RECORDED_BANK_EVIDENCE' END
 );
END $function$;

CREATE OR REPLACE FUNCTION public.frt_board_list_safe(p_workspace_id uuid, p_company text, p_search text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_rows jsonb; v_role text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_role IS NULL THEN
  RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501';
 END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$'
 OR
    length(coalesce(p_search,''))>120 THEN
  RAISE EXCEPTION 'Invalid FRT list filters' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',q.id,'workspace_id',p_workspace_id,'company_code',p_company,
  'voucher_no',q.voucher_no,'title',q.title,
  'date_needed',q.date_needed,'status',q.status,
  'liquidation_status',q.liquidation_status,'filing_status',q.filing_status,'approval_stage',q.approval_stage)
  || CASE WHEN q.can_edit_own THEN jsonb_build_object('can_edit_own',true) ELSE '{}'::jsonb END
  ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb)
 INTO v_rows
 FROM (
  SELECT r.id,r.voucher_no,r.title,to_char(r.date_needed,'YYYY-MM-DD') date_needed,
         r.status,r.liquidation_status,r.filing_status,r.created_at,
         CASE WHEN r.status='REJECTED' THEN 'rejected'
          WHEN r.status='BLOCKED' THEN 'blocked'
          WHEN r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_finance_approval'
          WHEN r.finance_approved_at IS NOT NULL AND r.total_amount>=100000.00 AND r.transfer_confirmed_at IS NULL AND b.id IS NULL AND r.status<>'CLOSED' THEN 'pending_gm_approval'
          WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NULL AND r.status<>'CLOSED' THEN 'approved_for_release'
          WHEN r.finance_approved_at IS NOT NULL AND (r.total_amount<100000.00 OR r.transfer_confirmed_at IS NOT NULL) AND (r.transfer_confirmed_at IS NULL OR r.transfer_confirmed_at>=r.finance_approved_at) AND b.id IS NOT NULL AND b.executed_at>=r.finance_approved_at AND (r.transfer_confirmed_at IS NULL OR b.executed_at>=r.transfer_confirmed_at) THEN CASE WHEN r.status='CLOSED' THEN 'closed' ELSE 'released' END
          ELSE 'unknown' END AS approval_stage,
         (v_role='REQUESTOR' AND r.requestor_id=auth.uid() AND r.status='PENDING_APPROVAL'
          AND r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL
          AND r.closed_at IS NULL AND r.liquidation_status='NOT_SUBMITTED'
          AND NOT EXISTS(SELECT 1 FROM public.frt_request_accounting_lines a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id)
          AND NOT EXISTS(SELECT 1 FROM public.frt_bank_executions b WHERE b.workspace_id=r.workspace_id AND b.fund_request_id=r.id)
          AND NOT EXISTS(SELECT 1 FROM public.frt_liquidations x WHERE x.workspace_id=r.workspace_id AND x.fund_request_id=r.id)) AS can_edit_own
  FROM public.frt_requests AS r
  JOIN public.frt_companies AS c ON c.id=r.company_id
       AND c.workspace_id=r.workspace_id
  LEFT JOIN public.frt_bank_executions b ON b.workspace_id=r.workspace_id AND b.fund_request_id=r.id
  WHERE r.workspace_id=p_workspace_id AND c.code=p_company
   AND r.archived_at IS NULL
   AND (coalesce(p_search,'')='' OR r.title ILIKE '%'||p_search||'%'
        OR r.voucher_no ILIKE '%'||p_search||'%')
  ORDER BY r.created_at DESC,r.id DESC LIMIT 100
 ) AS q;
 RETURN v_rows;
END $function$;

COMMIT;
