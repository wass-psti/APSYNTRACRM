-- CP-FRT-APPROVAL-WORKFLOW-01A.3: review candidate only, not registered or activated.
-- Based on cumulative liquidation head 0be34d9622d9e6b64b912a28f561ac316d33fe0b.
-- Requires reconciled signed detail previews, legacy status consumers, reversal rules,
-- production function parity and disposable acceptance before promotion to migration.
BEGIN;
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
   if not private.frt_has_role(p_workspace_id,'FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   if r.status<>'PENDING_APPROVAL' then raise exception 'Request is not eligible for approval'; end if;
   if r.requestor_id=auth.uid() then raise exception 'Self approval is not permitted' using errcode='42501'; end if;
   remarks:=nullif(trim(coalesce(p_payload->>'remarks','')),'');
   if length(remarks)>500 then raise exception 'Approval remarks exceed 500 characters' using errcode='22023'; end if;
   update public.frt_requests set status='IN_PROGRESS',finance_approved_by=auth.uid(),finance_approved_at=now(),updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'FINANCE_APPROVED',jsonb_build_object('stage','finance','decision','approved','remarks',remarks));
 elsif p_action='approve/revoke' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Revocation reason is required'; end if;
   if r.finance_approved_at is null or r.status in ('CLOSED','REJECTED') then raise exception 'Request has no revocable Finance approval'; end if;
   if r.liquidation_status<>'NOT_SUBMITTED' then raise exception 'Finance approval cannot be revoked after liquidation has started'; end if;
   if exists(select 1 from public.frt_bank_executions where workspace_id=p_workspace_id and fund_request_id=p_request_id) then raise exception 'Recorded bank execution requires an audited correction' using errcode='23514'; end if;
   gm_cleared:=r.transfer_confirmed_at is not null;
   update public.frt_requests set status='PENDING_APPROVAL',finance_approved_by=null,finance_approved_at=null,transfer_confirmed_by=null,transfer_confirmed_at=null,transfer_reference=null,updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'FINANCE_APPROVAL_REVOKED',jsonb_build_object('reason',reason,'previousFinanceApproverId',r.finance_approved_by,'gmVerificationCleared',gm_cleared));
   return jsonb_build_object('ok',true,'gmVerificationCleared',gm_cleared);
 elsif p_action='reject' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Rejection reason is required'; end if;
   if r.status<>'PENDING_APPROVAL' then raise exception 'Request is not eligible for rejection'; end if;
   update public.frt_requests set status='REJECTED',updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'REQUEST_REJECTED',jsonb_build_object('reason',reason));
 elsif p_action='transfer' then
   if not private.frt_has_role(p_workspace_id,'GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   if r.finance_approved_at is null or r.transfer_confirmed_at is not null or r.status in ('CLOSED','REJECTED') then raise exception 'Request is not eligible for General Manager verification'; end if;
   if r.requestor_id=auth.uid() then raise exception 'Self approval is not permitted' using errcode='42501'; end if;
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
   if not private.frt_has_role(p_workspace_id,'FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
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

CREATE OR REPLACE FUNCTION public.frt_record_bank_execution(
 p_workspace_id uuid,p_request_id uuid,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','private','pg_temp'
AS $fn$
DECLARE v_role text; r public.frt_requests; b public.frt_bank_executions;
 v_executed timestamptz; v_bank text; v_reference text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL OR v_role NOT IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') THEN
  RAISE EXCEPTION 'FRT bank recording denied' USING errcode='42501';
 END IF;
 SELECT * INTO r FROM public.frt_requests
 WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 IF r.finance_approved_at IS NULL OR r.transfer_confirmed_at IS NULL
    OR r.status IN ('CLOSED','REJECTED') THEN
  RAISE EXCEPTION 'Finance approval and GM verification must precede bank recording' USING errcode='23514';
 END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR length(coalesce(p_payload->>'bankName','')) NOT BETWEEN 1 AND 120
   OR length(coalesce(p_payload->>'transactionReference','')) NOT BETWEEN 1 AND 180
   OR coalesce(p_payload->>'executedAt','') !~
     '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}' THEN
  RAISE EXCEPTION 'Bank execution evidence requires bank, reference and timestamp' USING errcode='22023';
 END IF;
 v_bank:=trim(p_payload->>'bankName');
 v_reference:=trim(p_payload->>'transactionReference');
 IF v_bank='' OR v_reference='' THEN RAISE EXCEPTION 'Bank evidence cannot be blank' USING errcode='22023'; END IF;
 v_executed:=(p_payload->>'executedAt')::timestamptz;
 IF v_executed>clock_timestamp()+interval '5 minutes' OR
   v_executed<r.created_at OR v_executed<r.finance_approved_at THEN
  RAISE EXCEPTION 'Bank execution timestamp outside request lifecycle' USING errcode='22023';
 END IF;
 SELECT * INTO b FROM public.frt_bank_executions
 WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id FOR UPDATE;
 IF FOUND THEN
  IF b.executed_at=v_executed AND b.bank_name=v_bank AND
     b.transaction_reference=v_reference THEN
   RETURN jsonb_build_object('ok',true,'replayed',true,'executedAt',b.executed_at,
    'deadlineAt',b.executed_at+interval '3 days');
  END IF;
  RAISE EXCEPTION 'Bank execution already recorded; use an audited correction workflow' USING errcode='23505';
 END IF;
 INSERT INTO public.frt_bank_executions(workspace_id,fund_request_id,executed_at,bank_name,transaction_reference,recorded_by)
 VALUES(p_workspace_id,p_request_id,v_executed,v_bank,v_reference,auth.uid())
 RETURNING * INTO b;
 UPDATE public.frt_requests SET status='DONE',updated_at=clock_timestamp()
 WHERE workspace_id=p_workspace_id AND id=p_request_id;
 INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details)
 VALUES(p_workspace_id,p_request_id,auth.uid(),'BANK_EXECUTION_RECORDED',
 jsonb_build_object('executedAt',v_executed,'bankName',v_bank,
 'transactionReference',v_reference,'bankSource','STAFF_RECORDED_BANK_EVIDENCE'));
 RETURN jsonb_build_object('ok',true,'replayed',false,'executedAt',b.executed_at,
  'deadlineAt',b.executed_at+interval '3 days');
END $fn$;
COMMIT;
