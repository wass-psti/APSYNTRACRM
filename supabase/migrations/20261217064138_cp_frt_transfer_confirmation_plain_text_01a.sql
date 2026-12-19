BEGIN;

-- CP-FRT-TRANSFER-CONFIRMATION-PLAINTEXT-01A
-- Keep executedAt as independent system metadata; confirmationDetails is unrestricted plain text.
-- The existing 72-hour deadline, signed readback, replay behavior, and audit event remain unchanged.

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

COMMIT;
