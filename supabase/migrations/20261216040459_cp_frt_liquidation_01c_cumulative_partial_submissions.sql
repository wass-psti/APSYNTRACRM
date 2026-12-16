-- CP-FRT-LIQUIDATION-01C — cumulative partial liquidation history and reconciliation.
BEGIN;
CREATE TABLE IF NOT EXISTS public.frt_liquidation_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 liquidation_id uuid NOT NULL REFERENCES public.frt_liquidations(id) ON DELETE RESTRICT,
 fund_request_id uuid NOT NULL REFERENCES public.frt_requests(id) ON DELETE RESTRICT,
 submitted_by uuid,submitted_at timestamptz NOT NULL,notes text,total_spent numeric(14,2) NOT NULL CHECK(total_spent>=0),
 cumulative_spent numeric(14,2) NOT NULL CHECK(cumulative_spent>=total_spent),remaining_amount numeric(14,2) NOT NULL,
 submission_key uuid NOT NULL,submission_hash text NOT NULL,submission_revision timestamptz NOT NULL,
 items jsonb NOT NULL DEFAULT '[]'::jsonb,attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
 reviewed_by uuid,reviewed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT frt_liquidation_submissions_workspace_key_unique UNIQUE(workspace_id,submission_key)
);
ALTER TABLE public.frt_liquidation_submissions ENABLE ROW LEVEL SECURITY;
DO $preflight$
BEGIN
 IF EXISTS(SELECT 1 FROM public.frt_liquidations WHERE submission_key IS NOT NULL GROUP BY workspace_id,submission_key HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Duplicate legacy liquidation idempotency keys require reconciliation before migration'; END IF;
END $preflight$;
INSERT INTO public.frt_liquidation_submissions(workspace_id,liquidation_id,fund_request_id,submitted_by,submitted_at,notes,total_spent,cumulative_spent,remaining_amount,submission_key,submission_hash,submission_revision,items,attachments,reviewed_by,reviewed_at)
SELECT l.workspace_id,l.id,l.fund_request_id,l.submitted_by,COALESCE(l.submitted_at,l.created_at),l.notes,l.total_spent,l.total_spent,l.excess_or_deficit,
 COALESCE(l.submission_key,gen_random_uuid()),COALESCE(l.submission_hash,md5('legacy:'||l.id::text)),COALESCE(l.submission_revision,l.updated_at),
 COALESCE((SELECT jsonb_agg(jsonb_build_object('description',i.description,'vendor',i.vendor,'orInvoiceNo',i.or_invoice_no,'receiptDate',i.receipt_date,'amount',i.amount::text,'requestedAmount',i.requested_amount::text,'vendorAddress',i.vendor_address,'vendorTin',i.vendor_tin) ORDER BY i.created_at,i.id) FROM public.frt_liquidation_items i WHERE i.workspace_id=l.workspace_id AND i.liquidation_id=l.id),'[]'::jsonb),
 COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'name',a.file_name,'type',a.mime_type,'size',a.file_size,'path',a.object_path) ORDER BY a.created_at,a.id) FROM public.frt_attachments a WHERE a.workspace_id=l.workspace_id AND a.liquidation_id=l.id),'[]'::jsonb),
 l.reviewed_by,l.reviewed_at
FROM public.frt_liquidations l
WHERE l.submitted_at IS NOT NULL OR l.submission_key IS NOT NULL;
UPDATE public.frt_liquidations l SET submission_key=s.submission_key,submission_hash=s.submission_hash,submission_revision=s.submission_revision
FROM public.frt_liquidation_submissions s WHERE s.workspace_id=l.workspace_id AND s.liquidation_id=l.id
 AND (l.submission_key IS NULL OR l.submission_hash IS NULL OR l.submission_revision IS NULL);
CREATE INDEX IF NOT EXISTS frt_liquidation_submissions_request_history_idx ON public.frt_liquidation_submissions(workspace_id,fund_request_id,submitted_at,id);
COMMENT ON TABLE public.frt_liquidation_submissions IS 'Append-only receipt and attachment snapshots for each partial liquidation submission. Parent frt_liquidations.total_spent stores the cumulative exact-cent total.';
ALTER FUNCTION public.frt_submit_liquidation_v2(uuid,uuid,jsonb) SET SCHEMA private;
ALTER FUNCTION private.frt_submit_liquidation_v2(uuid,uuid,jsonb) RENAME TO frt_submit_liquidation_v2_legacy;
REVOKE ALL ON FUNCTION private.frt_submit_liquidation_v2_legacy(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.frt_liquidation_snapshot(p_workspace_id uuid,p_request_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','private','pg_temp'
AS $function$
DECLARE v_role text; v_request public.frt_requests; v_liquidation public.frt_liquidations; v_items jsonb; v_attachments jsonb;
 v_submissions jsonb; v_submission_count integer; v_latest_submission_id uuid; v_spent numeric(14,2); v_remaining numeric(14,2);
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING errcode='42501'; END IF;
 SELECT * INTO v_request FROM public.frt_requests WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 IF v_role='REQUESTOR' AND v_request.requestor_id<>auth.uid() THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 SELECT * INTO v_liquidation FROM public.frt_liquidations WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 v_spent:=COALESCE(v_liquidation.total_spent,0); v_remaining:=v_request.total_amount-v_spent;
 SELECT count(*) INTO v_submission_count FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 SELECT id INTO v_latest_submission_id FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id ORDER BY submitted_at DESC,id DESC LIMIT 1;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('description',i.description,'vendor',i.vendor,'orInvoiceNo',i.or_invoice_no,'receiptDate',i.receipt_date,'amount',i.amount::text,'requestedAmount',i.requested_amount::text,'vendorAddress',i.vendor_address,'vendorTin',i.vendor_tin) ORDER BY i.created_at,i.id),'[]'::jsonb)
 INTO v_items FROM public.frt_liquidation_items i WHERE i.workspace_id=p_workspace_id AND i.liquidation_id=v_liquidation.id;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'name',a.file_name,'type',a.mime_type,'size',a.file_size,'path',a.object_path,'available',EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='frt-attachments' AND o.name=a.object_path AND o.metadata->>'size'=a.file_size::text)) ORDER BY a.created_at,a.id),'[]'::jsonb)
 INTO v_attachments FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=p_request_id AND a.liquidation_id=v_liquidation.id;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',s.id,'revision',s.submission_revision::text,'submittedAt',s.submitted_at,'notes',s.notes,'totalSpent',s.total_spent::text,'cumulativeSpentAmount',s.cumulative_spent::text,'remainingAmount',s.remaining_amount::text,'reviewedAt',s.reviewed_at,'items',s.items,'attachments',s.attachments) ORDER BY s.submitted_at,s.id),'[]'::jsonb)
 INTO v_submissions FROM public.frt_liquidation_submissions s WHERE s.workspace_id=p_workspace_id AND s.fund_request_id=p_request_id;
 RETURN jsonb_build_object('detailVersion',1,'attachments',v_attachments,'submissions',v_submissions,'submissionCount',v_submission_count,'latestSubmissionId',v_latest_submission_id,
  'requestId',v_request.id,'workspaceId',p_workspace_id,'status',v_request.status,'liquidationStatus',v_request.liquidation_status,
  'eligible',v_request.finance_approved_at IS NOT NULL AND v_request.status NOT IN ('CLOSED','REJECTED') AND v_remaining>0,
  'requestedAmount',v_request.total_amount::text,'spentAmount',v_spent::text,'remainingAmount',v_remaining::text,'settled',v_remaining<=0,
  'reconciliationState',CASE WHEN v_submission_count=0 THEN 'NOT_SUBMITTED' WHEN v_remaining=0 THEN 'BALANCED' WHEN v_remaining>0 THEN 'UNLIQUIDATED' ELSE 'OVERAGE_RECORDED' END,
  'revision',CASE WHEN v_liquidation.id IS NULL THEN NULL ELSE v_liquidation.updated_at::text END,'submittedAt',v_liquidation.submitted_at,'notes',v_liquidation.notes,'items',v_items);
END
$function$;
CREATE OR REPLACE FUNCTION public.frt_submit_liquidation_v2(p_workspace_id uuid,p_request_id uuid,p_payload jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','private','pg_temp'
AS $function$
DECLARE v_role text; r public.frt_requests; l public.frt_liquidations; v_existing public.frt_liquidation_submissions;
 v_reply jsonb; v_legacy_payload jsonb; v_key uuid; v_hash text; v_partial boolean; v_replace boolean:=false;
 v_submission_count integer; v_previous numeric(14,2):=0; v_submission_total numeric(14,2):=0;
 v_cumulative numeric(14,2):=0; v_remaining numeric(14,2):=0; v_submission_id uuid;
 v_revision timestamptz; v_expected_revision timestamptz; v_submission_at timestamptz; v_latest_submitted_at timestamptz;
 v_items jsonb; v_attachments jsonb; v_files jsonb; v_legacy_hash text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING errcode='42501'; END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR p_payload->>'submissionKey' IS NULL
  OR p_payload->>'submissionKey' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
 THEN RAISE EXCEPTION 'Invalid liquidation payload' USING errcode='22023'; END IF;
 v_key:=(p_payload->>'submissionKey')::uuid; v_partial:=COALESCE(p_payload->>'submissionMode','')='PARTIAL';
 IF p_payload ? 'submissionMode' AND NOT v_partial THEN RAISE EXCEPTION 'Unsupported liquidation submission mode' USING errcode='22023'; END IF;
 v_files:=COALESCE(p_payload->'attachments','[]'::jsonb);
 IF jsonb_typeof(v_files)<>'array' THEN RAISE EXCEPTION 'Invalid liquidation attachment list' USING errcode='22023'; END IF;
 v_legacy_hash:=md5((CASE WHEN p_payload->>'detailVersion'='1' THEN jsonb_build_object('items',p_payload->'items','notes',COALESCE(p_payload->>'notes',''),'detailVersion',1,'attachments',v_files)
  ELSE jsonb_build_object('items',p_payload->'items','notes',COALESCE(p_payload->>'notes','')) END)::text);
 IF v_partial THEN
  v_hash:=md5(jsonb_build_object('items',p_payload->'items','notes',COALESCE(p_payload->>'notes',''),
   'detailVersion',CASE WHEN p_payload->>'detailVersion'='1' THEN 1 ELSE NULL END,'attachments',v_files,'submissionMode','PARTIAL')::text);
 ELSE
  v_hash:=v_legacy_hash;
 END IF;
 SELECT * INTO r FROM public.frt_requests WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 IF v_role='REQUESTOR' AND r.requestor_id<>auth.uid() THEN RAISE EXCEPTION 'Request unavailable' USING errcode='42501'; END IF;
 SELECT * INTO l FROM public.frt_liquidations WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id FOR UPDATE;
 SELECT * INTO v_existing FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND submission_key=v_key FOR UPDATE;
 IF FOUND THEN
  IF v_existing.fund_request_id<>p_request_id OR (v_existing.submission_hash IS DISTINCT FROM v_hash AND (NOT v_partial OR v_existing.submission_hash IS DISTINCT FROM v_legacy_hash)) THEN RAISE EXCEPTION 'Submission key reused with different content' USING errcode='23505'; END IF;
  RETURN jsonb_build_object('ok',true,'replayed',true,'submissionId',v_existing.id,'revision',v_existing.submission_revision::text,
   'submissionTotal',v_existing.total_spent::text,'spentAmount',v_existing.cumulative_spent::text,'remainingAmount',v_existing.remaining_amount::text);
 END IF;
 IF r.finance_approved_at IS NULL OR r.status IN ('CLOSED','REJECTED') OR (v_partial AND COALESCE(l.total_spent,0)>=r.total_amount)
  OR (NOT v_partial AND r.liquidation_status='APPROVED') THEN RAISE EXCEPTION 'Request not eligible for liquidation' USING errcode='23514'; END IF;
 SELECT count(*),max(submitted_at) INTO v_submission_count,v_latest_submitted_at FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 -- The request row is already locked. Compare the signed revision against the
 -- latest parent revision before any partial write so concurrent submissions
 -- with the same snapshot cannot both append.
 IF v_partial THEN
  IF l.id IS NULL THEN
   IF NULLIF(p_payload->>'expectedRevision','') IS NOT NULL THEN
    RAISE EXCEPTION 'Liquidation changed; refresh before submitting' USING errcode='40001';
   END IF;
  ELSE
   BEGIN
    v_expected_revision:=NULLIF(p_payload->>'expectedRevision','')::timestamptz;
   EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'Liquidation changed; refresh before submitting' USING errcode='40001';
   END;
   IF v_expected_revision IS NULL OR v_expected_revision IS DISTINCT FROM l.updated_at THEN
    RAISE EXCEPTION 'Liquidation changed; refresh before submitting' USING errcode='40001';
   END IF;
  END IF;
 END IF;
 IF NOT v_partial THEN
  IF v_submission_count>1 THEN RAISE EXCEPTION 'Refresh Fund Tracker to preserve cumulative liquidation history' USING errcode='40001'; END IF;
  IF v_submission_count=1 THEN
   SELECT * INTO v_existing FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id ORDER BY submitted_at DESC,id DESC LIMIT 1 FOR UPDATE;
   IF v_existing.reviewed_at IS NOT NULL THEN RAISE EXCEPTION 'Refresh Fund Tracker before editing an approved liquidation' USING errcode='40001'; END IF;
   v_replace:=true; v_submission_id:=v_existing.id; v_previous:=COALESCE(l.total_spent,0)-v_existing.total_spent;
  ELSE v_previous:=COALESCE(l.total_spent,0); END IF;
 ELSE v_previous:=COALESCE(l.total_spent,0); END IF;
 IF v_partial AND r.liquidation_status='APPROVED' THEN
  UPDATE public.frt_requests SET liquidation_status='SUBMITTED' WHERE workspace_id=p_workspace_id AND id=p_request_id;
  UPDATE public.frt_liquidations SET reviewed_by=NULL,reviewed_at=NULL,submission_revision=updated_at
   WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 END IF;
 v_legacy_payload:=p_payload-'submissionMode';
 v_reply:=private.frt_submit_liquidation_v2_legacy(p_workspace_id,p_request_id,v_legacy_payload);
 IF COALESCE((v_reply->>'ok')::boolean,false) IS NOT TRUE THEN RETURN v_reply; END IF;
 v_submission_total:=COALESCE((v_reply->>'spentAmount')::numeric,0); v_revision:=(v_reply->>'revision')::timestamptz;
 v_cumulative:=v_previous+v_submission_total; v_remaining:=r.total_amount-v_cumulative;
 SELECT * INTO l FROM public.frt_liquidations WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 v_submission_at:=GREATEST(clock_timestamp(),COALESCE(v_latest_submitted_at+interval '1 millisecond','-infinity'::timestamptz));
 UPDATE public.frt_liquidations SET total_spent=v_cumulative,excess_or_deficit=v_remaining,
  submission_hash=v_hash,submitted_at=v_submission_at
 WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('description',i.description,'vendor',i.vendor,'orInvoiceNo',i.or_invoice_no,'receiptDate',i.receipt_date,'amount',i.amount::text,'requestedAmount',i.requested_amount::text,'vendorAddress',i.vendor_address,'vendorTin',i.vendor_tin) ORDER BY i.created_at,i.id),'[]'::jsonb)
 INTO v_items FROM public.frt_liquidation_items i WHERE i.workspace_id=p_workspace_id AND i.liquidation_id=l.id;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('id',a.id,'name',a.file_name,'type',a.mime_type,'size',a.file_size,'path',a.object_path,'available',EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='frt-attachments' AND o.name=a.object_path AND o.metadata->>'size'=a.file_size::text)) ORDER BY a.created_at,a.id),'[]'::jsonb)
 INTO v_attachments FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=p_request_id AND a.liquidation_id=l.id
  AND a.object_path IN (SELECT x->>'path' FROM jsonb_array_elements(v_files) x);
 IF v_replace THEN
  UPDATE public.frt_liquidation_submissions SET submitted_by=auth.uid(),submitted_at=v_submission_at,notes=l.notes,total_spent=v_submission_total,
   cumulative_spent=v_cumulative,remaining_amount=v_remaining,submission_key=v_key,submission_hash=v_hash,submission_revision=v_revision,
   items=v_items,attachments=COALESCE(v_existing.attachments,'[]'::jsonb)||v_attachments,reviewed_by=NULL,reviewed_at=NULL
  WHERE id=v_submission_id AND workspace_id=p_workspace_id;
 ELSE
  INSERT INTO public.frt_liquidation_submissions(workspace_id,liquidation_id,fund_request_id,submitted_by,submitted_at,notes,total_spent,cumulative_spent,
   remaining_amount,submission_key,submission_hash,submission_revision,items,attachments)
  VALUES(p_workspace_id,l.id,p_request_id,auth.uid(),v_submission_at,l.notes,v_submission_total,v_cumulative,v_remaining,v_key,v_hash,v_revision,v_items,v_attachments)
  RETURNING id INTO v_submission_id;
 END IF;
 SELECT count(*) INTO v_submission_count FROM public.frt_liquidation_submissions WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 RETURN jsonb_build_object('ok',true,'replayed',false,'submissionId',v_submission_id,'revision',v_revision::text,'submissionTotal',v_submission_total::text,
  'spentAmount',v_cumulative::text,'remainingAmount',v_remaining::text,'submissionCount',v_submission_count);
END
$function$;
REVOKE ALL ON FUNCTION public.frt_submit_liquidation_v2(uuid,uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.frt_submit_liquidation_v2(uuid,uuid,jsonb) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.frt_request_action(p_workspace_id uuid, p_request_id uuid, p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare r public.frt_requests; reason text; reference text; gm_cleared boolean:=false; v_liquidation_total numeric(14,2); v_reviewed_at timestamptz; begin
 select * into r from public.frt_requests where workspace_id=p_workspace_id and id=p_request_id and archived_at is null for update;
 if r.id is null then raise exception 'Request not found'; end if;
 if p_action='approve' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   if r.status<>'PENDING_APPROVAL' then raise exception 'Request is not eligible for approval'; end if;
   update public.frt_requests set status='DONE',finance_approved_by=auth.uid(),finance_approved_at=now(),updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action) values(p_workspace_id,p_request_id,auth.uid(),'FINANCE_APPROVED');
 elsif p_action='approve/revoke' then
   if not private.frt_has_role(p_workspace_id,'FINANCE_APPROVER','GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Revocation reason is required'; end if;
   if r.finance_approved_at is null or r.status in ('CLOSED','REJECTED') then raise exception 'Request has no revocable Finance approval'; end if;
   if r.liquidation_status<>'NOT_SUBMITTED' then raise exception 'Finance approval cannot be revoked after liquidation has started'; end if;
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
   reference:=nullif(trim(coalesce(p_payload->>'reference','')),'');
   update public.frt_requests set transfer_confirmed_by=auth.uid(),transfer_confirmed_at=now(),transfer_reference=reference,updated_at=now() where workspace_id=p_workspace_id and id=p_request_id;
   insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'GM_VERIFIED',case when reference is null then '{}'::jsonb else jsonb_build_object('reference',reference) end);
 elsif p_action='transfer/revoke' then
   if not private.frt_has_role(p_workspace_id,'GENERAL_MANAGER') then raise exception 'Insufficient permissions'; end if;
   reason:=trim(coalesce(p_payload->>'reason','')); if length(reason)<3 then raise exception 'Revocation reason is required'; end if;
   if r.transfer_confirmed_at is null or r.status in ('CLOSED','REJECTED') then raise exception 'Request has no revocable General Manager verification'; end if;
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

CREATE OR REPLACE FUNCTION public.frt_restricted_request_detail(p_workspace_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE r record; v_role text; v_actions jsonb; v_liquidation public.frt_liquidations; v_cumulative numeric(14,2); v_remaining numeric(14,2); v_submission_count integer; v_settled boolean;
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

 v_actions:=(
  SELECT jsonb_agg(jsonb_build_object(
   'code',a.code,'eligible',a.eligible,
   'authority','SERVER_ROLE_AND_LIFECYCLE_PREVIEW_ONLY'
  ) ORDER BY a.ord)
  FROM (VALUES
   (1,'approve',(v_role IN ('FINANCE_APPROVER','GENERAL_MANAGER') AND r.status='PENDING_APPROVAL')),
   (2,'approve/revoke',(v_role IN ('FINANCE_APPROVER','GENERAL_MANAGER') AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND r.liquidation_status='NOT_SUBMITTED')),
   (3,'reject',(v_role IN ('FINANCE_APPROVER','GENERAL_MANAGER') AND r.status='PENDING_APPROVAL')),
   (4,'transfer',(v_role='GENERAL_MANAGER' AND r.finance_approved_at IS NOT NULL AND r.transfer_confirmed_at IS NULL AND r.status NOT IN ('CLOSED','REJECTED'))),
   (5,'transfer/revoke',(v_role='GENERAL_MANAGER' AND r.transfer_confirmed_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED'))),
   (6,'close',(v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND r.liquidation_status='APPROVED' AND v_settled)),
   (7,'archive',(v_role='GENERAL_MANAGER' AND r.archived_at IS NULL)),
   (8,'liquidation/approve',(v_role IN ('FINANCE_APPROVER','GENERAL_MANAGER') AND r.finance_approved_at IS NOT NULL AND r.status NOT IN ('CLOSED','REJECTED') AND r.liquidation_status='SUBMITTED'))
  ) AS a(ord,code,eligible)
 );

 RETURN jsonb_build_object(
  'id',r.id,'workspace_id',r.workspace_id,'company_code',r.company_code,
  'voucher_no',r.voucher_no,'title',r.title,'status',r.status,
  'liquidation_status',r.liquidation_status,
  'liquidation_settled',v_settled,
  'liquidation_balance',CASE WHEN v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') THEN jsonb_build_object('requested_amount',r.total_amount::text,'cumulative_spent_amount',v_cumulative::text,'remaining_amount',v_remaining::text,'submission_count',v_submission_count,'settled',v_settled) ELSE NULL END,
  'date_needed',r.date_needed,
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
  'eligible',r.finance_approved_at IS NOT NULL AND r.transfer_confirmed_at IS NOT NULL
      AND r.status NOT IN ('CLOSED','REJECTED'),
  'recorded',b.id IS NOT NULL,
  'executedAt',b.executed_at,'bankName',b.bank_name,
  'transactionReference',b.transaction_reference,
  'recordedAt',b.recorded_at,
  'deadlineAt',CASE WHEN b.id IS NULL THEN NULL ELSE b.executed_at+interval '3 days' END,
  'liquidationStatus',r.liquidation_status,
  'liquidationSettled',v_settled,'submissionCount',v_submission_count,
  'reconciliationState',CASE WHEN v_submission_count=0 THEN 'NOT_SUBMITTED'
   WHEN v_remaining=0 THEN 'BALANCED' WHEN v_remaining<0 THEN 'OVERAGE_RECORDED'
   ELSE 'UNLIQUIDATED' END,
  'overdue',CASE WHEN b.id IS NULL OR v_settled THEN false ELSE (b.executed_at+interval '3 days')<now() END,
  'source',CASE WHEN b.id IS NULL THEN 'NO_BANK_EXECUTION' ELSE 'STAFF_RECORDED_BANK_EVIDENCE' END
 );
END $function$;

CREATE OR REPLACE FUNCTION public.frt_liquidation_aging_company(p_workspace_id uuid, p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_role text; v_company_id uuid; v_out jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING errcode='42501'; END IF;
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING errcode='42501'; END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' THEN
  RAISE EXCEPTION 'Invalid FRT company' USING errcode='22023';
 END IF;
 SELECT id INTO v_company_id FROM public.frt_companies
 WHERE workspace_id=p_workspace_id AND code=p_company;

 SELECT jsonb_build_object(
  'company_code',p_company,
  'pending_total',(count(*) FILTER(WHERE r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount))::integer,
  'awaiting_bank_execution',(count(*) FILTER(WHERE (r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount) AND b.executed_at IS NULL))::integer,
  'on_track',(count(*) FILTER(WHERE (r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount)
    AND b.executed_at IS NOT NULL AND b.executed_at+interval '3 days'>now()+interval '24 hours'))::integer,
  'due_soon',(count(*) FILTER(WHERE (r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount)
    AND b.executed_at IS NOT NULL AND b.executed_at+interval '3 days'>=now()
    AND b.executed_at+interval '3 days'<=now()+interval '24 hours'))::integer,
  'overdue',(count(*) FILTER(WHERE (r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount)
    AND b.executed_at IS NOT NULL AND b.executed_at+interval '3 days'<now()))::integer,
  'completed',(count(*) FILTER(WHERE r.liquidation_status='APPROVED' AND COALESCE(l.total_spent,0)>=r.total_amount AND b.executed_at IS NOT NULL))::integer,
  'source','STAFF_RECORDED_BANK_EVIDENCE',
  'deadline_hours',72
 ) INTO v_out
 FROM public.frt_requests r
 LEFT JOIN public.frt_liquidations l ON l.fund_request_id=r.id AND l.workspace_id=r.workspace_id
 LEFT JOIN public.frt_bank_executions b
  ON b.fund_request_id=r.id AND b.workspace_id=r.workspace_id
 WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company_id
   AND r.finance_approved_at IS NOT NULL
   AND r.archived_at IS NULL AND r.status<>'REJECTED';
 RETURN v_out;
END $function$;

CREATE OR REPLACE FUNCTION public.frt_board_dashboard_safe(p_workspace_id uuid, p_company text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_role text;
 v_company_id uuid;
 v_summary jsonb;
 v_requested numeric;
 v_spent numeric;
 v_categories jsonb;
 v_months jsonb;
 v_current_month date;
BEGIN
 -- Preserve the existing signed FRT session and workspace membership guard.
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501';
 END IF;
 v_role := private.frt_current_role(p_workspace_id);
 IF v_role IS NULL THEN
  RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501';
 END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' THEN
  RAISE EXCEPTION 'Invalid FRT company' USING ERRCODE='22023';
 END IF;

 SELECT c.id INTO v_company_id
 FROM public.frt_companies AS c
 WHERE c.workspace_id=p_workspace_id AND c.code=p_company;
 -- An unknown company retains the existing safe dashboard's zero-result behavior.

 -- Existing nonmonetary workflow metrics.
 SELECT jsonb_build_object(
  'total_requests',count(*)::integer,
  'pending',(count(*) FILTER (WHERE r.status='PENDING_APPROVAL'))::integer,
  'in_progress',(count(*) FILTER (WHERE r.finance_approved_at IS NOT NULL
    AND r.status NOT IN ('CLOSED','REJECTED')))::integer,
  'completed',(count(*) FILTER (WHERE r.status IN ('DONE','CLOSED')))::integer,
  'pending_liquidation_count',(count(*) FILTER
    (WHERE r.finance_approved_at IS NOT NULL
     AND r.status<>'REJECTED'
     AND (r.status<>'CLOSED' OR COALESCE(l.total_spent,0)<r.total_amount)
     AND (r.liquidation_status<>'APPROVED' OR COALESCE(l.total_spent,0)<r.total_amount)))::integer
 ) INTO v_summary
 FROM public.frt_requests AS r
 LEFT JOIN public.frt_liquidations AS l ON l.workspace_id=r.workspace_id AND l.fund_request_id=r.id
 WHERE r.workspace_id=p_workspace_id
  AND r.company_id=v_company_id
  AND r.archived_at IS NULL;

 -- Company-wide requested total. Individual request amounts never leave SQL.
 SELECT coalesce(sum(r.total_amount),0)
 INTO v_requested
 FROM public.frt_requests AS r
 WHERE r.workspace_id=p_workspace_id
  AND r.company_id=v_company_id
  AND r.archived_at IS NULL;

 -- Actual submitted liquidation totals; unsubmitted drafts are excluded.
 SELECT coalesce(sum(l.total_spent),0)
 INTO v_spent
 FROM public.frt_liquidations AS l
 JOIN public.frt_requests AS r
  ON r.id=l.fund_request_id AND r.workspace_id=l.workspace_id
 WHERE l.workspace_id=p_workspace_id
  AND r.company_id=v_company_id
  AND r.archived_at IS NULL
  AND l.submitted_at IS NOT NULL;

 -- Top five requested expense categories from request line items.
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'category',x.category,
   'requested_amount',x.requested_amount::text
  ) ORDER BY x.requested_amount DESC,x.category ASC),'[]'::jsonb)
 INTO v_categories
 FROM (
  SELECT coalesce(nullif(trim(i.category),''),'Uncategorized') AS category,
         sum(i.amount) AS requested_amount
  FROM public.frt_request_items AS i
  JOIN public.frt_requests AS r
   ON r.id=i.fund_request_id AND r.workspace_id=i.workspace_id
  WHERE i.workspace_id=p_workspace_id
   AND r.company_id=v_company_id
   AND r.archived_at IS NULL
  GROUP BY coalesce(nullif(trim(i.category),''),'Uncategorized')
  ORDER BY sum(i.amount) DESC,
           coalesce(nullif(trim(i.category),''),'Uncategorized') ASC
  LIMIT 5
 ) AS x;

 -- Six database-local calendar months, including the current month.
 -- Requested is grouped by request creation; spent by liquidation submission.
 v_current_month := date_trunc('month',CURRENT_DATE)::date;
 WITH month_range AS (
  SELECT generate_series(
   v_current_month - interval '5 months',
   v_current_month,
   interval '1 month'
  )::date AS month_start
 ),
 requested AS (
  SELECT date_trunc('month',r.created_at)::date AS month_start,
         sum(r.total_amount) AS amount
  FROM public.frt_requests AS r
  WHERE r.workspace_id=p_workspace_id
   AND r.company_id=v_company_id
   AND r.archived_at IS NULL
   AND r.created_at >= (v_current_month - interval '5 months')
   AND r.created_at < (v_current_month + interval '1 month')
  GROUP BY date_trunc('month',r.created_at)::date
 ),
 spent AS (
  SELECT date_trunc('month',s.submitted_at)::date AS month_start,sum(s.total_spent) AS amount
  FROM public.frt_liquidation_submissions AS s
  JOIN public.frt_requests AS r ON r.id=s.fund_request_id AND r.workspace_id=s.workspace_id
  WHERE s.workspace_id=p_workspace_id AND r.company_id=v_company_id AND r.archived_at IS NULL
   AND s.submitted_at >= (v_current_month - interval '5 months') AND s.submitted_at < (v_current_month + interval '1 month')
  GROUP BY date_trunc('month',s.submitted_at)::date
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'month',to_char(m.month_start,'YYYY-MM'),
   'requested_amount',coalesce(q.amount,0)::text,
   'spent_amount',coalesce(s.amount,0)::text
  ) ORDER BY m.month_start),'[]'::jsonb)
 INTO v_months
 FROM month_range AS m
 LEFT JOIN requested AS q ON q.month_start=m.month_start
 LEFT JOIN spent AS s ON s.month_start=m.month_start;

 -- Return the original five counts plus aggregate-only analytics.
 RETURN v_summary || jsonb_build_object(
  'company_code',p_company,
  'requested_total',v_requested::text,
  'spent_total',v_spent::text,
  'top_categories',v_categories,
  'monthly_trend',v_months
 );
END;
$function$;

COMMIT;