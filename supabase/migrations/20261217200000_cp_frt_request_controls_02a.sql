-- CP-FRT-REQUEST-CONTROLS-02A: register page, delete, archive, recover, bulk import,
-- On Behalf Of and OPEX analytics for Fund Tracker.
-- Additive: one nullable column, two private tables, one storage policy and new RPCs.
-- frt_restore_request is the only existing function replaced (Finance may now recover).
-- Requires 20261217064138_cp_frt_transfer_confirmation_plain_text_01a.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $preflight$
BEGIN
 IF to_regclass('public.frt_liquidation_submissions') IS NULL
    OR to_regclass('public.frt_bank_executions') IS NULL
    OR to_regclass('public.frt_request_accounting_lines') IS NULL
    OR to_regprocedure('private.frt_has_role(uuid,text[])') IS NULL
    OR to_regprocedure('public.frt_create_request(uuid,jsonb)') IS NULL
    OR to_regprocedure('public.frt_edit_request_cas(uuid,uuid,text,timestamptz,jsonb)') IS NULL THEN
  RAISE EXCEPTION 'Fund Tracker baseline migrations are missing' USING ERRCODE='55000';
 END IF;
END $preflight$;

-- The person who files stays the requestor; this is an optional typed name.
ALTER TABLE public.frt_requests ADD COLUMN IF NOT EXISTS on_behalf_of text;
DO $constraint$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='frt_requests_on_behalf_of_size'
   AND conrelid='public.frt_requests'::regclass) THEN
  ALTER TABLE public.frt_requests ADD CONSTRAINT frt_requests_on_behalf_of_size
   CHECK(on_behalf_of IS NULL OR length(on_behalf_of) BETWEEN 2 AND 120);
 END IF;
END $constraint$;
CREATE INDEX IF NOT EXISTS frt_requests_opex_filed_idx
 ON public.frt_requests(workspace_id,company_id,request_date);
CREATE INDEX IF NOT EXISTS frt_requests_register_idx
 ON public.frt_requests(workspace_id,company_id,created_at DESC,id DESC) WHERE archived_at IS NULL;

-- Deleting a request cascades to its audit history, so evidence is copied here first.
-- No foreign key to the request: the entry must outlive it. Never readable by clients.
CREATE TABLE IF NOT EXISTS private.frt_deletion_log(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 request_id uuid NOT NULL,
 company_code text NOT NULL,
 voucher_no text NOT NULL,
 title text NOT NULL,
 total_amount numeric(14,2) NOT NULL,
 requestor_id uuid NOT NULL,
 request_status text NOT NULL,
 was_archived boolean NOT NULL,
 reason text NOT NULL,
 deleted_by uuid NOT NULL,
 deleted_by_role text NOT NULL,
 deleted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 object_paths text[] NOT NULL DEFAULT '{}',
 audit_history jsonb NOT NULL DEFAULT '[]'::jsonb,
 CONSTRAINT frt_deletion_log_request_unique UNIQUE(workspace_id,request_id)
);
-- One row per confirmed import: a retried upload can never file the same batch twice.
CREATE TABLE IF NOT EXISTS private.frt_import_batches(
 workspace_id uuid NOT NULL,
 import_key uuid NOT NULL,
 imported_by uuid NOT NULL,
 imported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 receipt jsonb NOT NULL,
 PRIMARY KEY(workspace_id,import_key)
);
ALTER TABLE private.frt_deletion_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.frt_import_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.frt_deletion_log,private.frt_import_batches FROM PUBLIC,anon,authenticated;

-- Why a request cannot be deleted, or NULL when it can. Shared by the register and delete RPC.
CREATE OR REPLACE FUNCTION private.frt_delete_block(r public.frt_requests,p_role text,p_actor uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 SELECT CASE
  WHEN p_role IS NULL OR p_actor IS NULL THEN 'DENIED'
  WHEN r.liquidation_status<>'NOT_SUBMITTED' OR r.closed_at IS NOT NULL OR r.status IN ('DONE','CLOSED')
   OR EXISTS(SELECT 1 FROM public.frt_bank_executions b WHERE b.workspace_id=r.workspace_id AND b.fund_request_id=r.id)
   OR EXISTS(SELECT 1 FROM public.frt_liquidation_submissions s WHERE s.workspace_id=r.workspace_id AND s.fund_request_id=r.id)
   THEN 'FUNDS_RELEASED'
  WHEN p_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') THEN NULL
  WHEN r.requestor_id IS DISTINCT FROM p_actor OR r.archived_at IS NOT NULL THEN 'DENIED'
  WHEN r.finance_approved_at IS NOT NULL OR r.transfer_confirmed_at IS NOT NULL THEN 'APPROVED'
  ELSE NULL END
$fn$;

-- Register page: the safe-list fields plus amount, requestor, attachment count and
-- deadline, so the browser no longer needs a follow-up read for each request.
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
 LEFT JOIN public.frt_memberships m ON m.workspace_id=r.workspace_id AND m.user_id=r.requestor_id
 WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
  AND (v_search='' OR r.title ILIKE v_pattern OR r.voucher_no ILIKE v_pattern
   OR m.display_name ILIKE v_pattern OR r.on_behalf_of ILIKE v_pattern);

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
  SELECT r.*,left(nullif(trim(m.display_name),''),180) AS requestor_name,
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
  LEFT JOIN public.frt_memberships m ON m.workspace_id=r.workspace_id AND m.user_id=r.requestor_id
  LEFT JOIN public.frt_bank_executions b ON b.workspace_id=r.workspace_id AND b.fund_request_id=r.id
  WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NULL
   AND (v_search='' OR r.title ILIKE v_pattern OR r.voucher_no ILIKE v_pattern
    OR m.display_name ILIKE v_pattern OR r.on_behalf_of ILIKE v_pattern)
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

-- Permanent deletion. Finance and Admin: any request whose money has not moved.
-- Everyone else: their own request, only while it has never been approved.
CREATE OR REPLACE FUNCTION public.frt_delete_request(p_workspace_id uuid,p_request_id uuid,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE r public.frt_requests; v_role text; v_block text; v_reason text:=trim(coalesce(p_reason,'')); v_paths text[]; v_company text; v_linked boolean;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 IF length(v_reason) NOT BETWEEN 3 AND 500 THEN
  RAISE EXCEPTION 'Enter a deletion reason of 3 to 500 characters' USING ERRCODE='22023';
 END IF;
 SELECT * INTO r FROM public.frt_requests WHERE workspace_id=p_workspace_id AND id=p_request_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='P0002'; END IF;
 v_block:=private.frt_delete_block(r,v_role,auth.uid());
 IF v_block='FUNDS_RELEASED' THEN
  RAISE EXCEPTION 'Released or liquidated requests cannot be deleted. Archive this request instead' USING ERRCODE='23514';
 ELSIF v_block='APPROVED' THEN
  RAISE EXCEPTION 'Approved requests can only be deleted by Finance or an administrator' USING ERRCODE='42501';
 ELSIF v_block IS NOT NULL THEN
  RAISE EXCEPTION 'You can only delete requests you submitted' USING ERRCODE='42501';
 END IF;
 -- An inventory purchase order keeps a soft link to the request that funded it.
 IF to_regclass('inventory.purchase_orders') IS NOT NULL THEN
  EXECUTE 'SELECT EXISTS(SELECT 1 FROM inventory.purchase_orders o WHERE o.workspace_id=$1 AND o.context->>''fund_request_id''=$2)'
   INTO v_linked USING p_workspace_id,p_request_id::text;
  IF v_linked THEN
   RAISE EXCEPTION 'This request funds an inventory purchase order. Unlink it there, or archive this request instead' USING ERRCODE='23514';
  END IF;
 END IF;
 SELECT c.code INTO v_company FROM public.frt_companies c WHERE c.id=r.company_id;
 SELECT coalesce(array_agg(a.object_path ORDER BY a.created_at,a.id),'{}') INTO v_paths
 FROM public.frt_attachments a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=p_request_id;
 INSERT INTO private.frt_deletion_log(workspace_id,request_id,company_code,voucher_no,title,total_amount,requestor_id,
  request_status,was_archived,reason,deleted_by,deleted_by_role,object_paths,audit_history)
 VALUES(p_workspace_id,r.id,v_company,r.voucher_no,r.title,r.total_amount,r.requestor_id,r.status,r.archived_at IS NOT NULL,
  v_reason,auth.uid(),v_role,v_paths,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('action',a.action,'userId',a.user_id,'at',a.created_at,'details',a.details) ORDER BY a.created_at,a.id),'[]'::jsonb)
   FROM public.frt_audit_logs a WHERE a.workspace_id=p_workspace_id AND a.fund_request_id=p_request_id));
 DELETE FROM public.frt_audit_logs WHERE workspace_id=p_workspace_id AND fund_request_id=p_request_id;
 DELETE FROM public.frt_requests WHERE workspace_id=p_workspace_id AND id=p_request_id;
 RETURN jsonb_build_object('ok',true,'requestId',p_request_id,'voucher',r.voucher_no,'objectPaths',to_jsonb(v_paths));
END $fn$;

-- Archive and recover: Finance and Admin.
CREATE OR REPLACE FUNCTION public.frt_archive_request(p_workspace_id uuid,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_at timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NULL OR private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') IS NOT TRUE THEN
  RAISE EXCEPTION 'Only Finance or an administrator can archive requests' USING ERRCODE='42501';
 END IF;
 UPDATE public.frt_requests SET archived_at=v_at,updated_at=v_at
 WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active request unavailable' USING ERRCODE='P0002'; END IF;
 INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action)
 VALUES(p_workspace_id,p_request_id,auth.uid(),'REQUEST_ARCHIVED');
 RETURN jsonb_build_object('ok',true,'requestId',p_request_id,'archivedAt',v_at);
END $fn$;

CREATE OR REPLACE FUNCTION public.frt_restore_request(p_workspace_id uuid,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE v_request public.frt_requests%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') IS NOT TRUE THEN
  RAISE EXCEPTION 'Only Finance or an administrator can recover archived requests' USING ERRCODE='42501';
 END IF;
 SELECT * INTO v_request FROM public.frt_requests
 WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Archived FRT request unavailable' USING ERRCODE='P0002'; END IF;
 UPDATE public.frt_requests SET archived_at=NULL,updated_at=clock_timestamp()
 WHERE workspace_id=p_workspace_id AND id=p_request_id;
 INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action)
 VALUES(p_workspace_id,p_request_id,auth.uid(),'REQUEST_RESTORED');
 RETURN jsonb_build_object('ok',true,'requestId',p_request_id,'archivedAt',null);
END $fn$;

-- Archive Storage with amount, who archived it and whether it can be removed.
CREATE OR REPLACE FUNCTION public.frt_archive_page(p_workspace_id uuid,p_company text,p_limit integer DEFAULT 500)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_role text; v_company uuid; v_rows jsonb;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 2000 THEN RAISE EXCEPTION 'Invalid FRT archive filters' USING ERRCODE='22023'; END IF;
 SELECT c.id INTO v_company FROM public.frt_companies c WHERE c.workspace_id=p_workspace_id AND c.code=p_company;
 IF v_company IS NULL THEN RAISE EXCEPTION 'FRT company unavailable' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('request_id',q.id,'voucher_no',q.voucher_no,'title',q.title,'status',q.status,
   'liquidation_status',q.liquidation_status,'date_needed',to_char(q.date_needed,'YYYY-MM-DD'),'created_at',q.created_at,
   'archived_at',q.archived_at,'amount',q.total_amount::text,'archived_by',q.archived_by,'delete_block',q.delete_block)
   ORDER BY q.archived_at DESC,q.id DESC),'[]'::jsonb) INTO v_rows
 FROM (SELECT r.*,private.frt_delete_block(r,v_role,auth.uid()) delete_block,
   (SELECT left(nullif(trim(m.display_name),''),180) FROM public.frt_audit_logs a
     JOIN public.frt_memberships m ON m.workspace_id=a.workspace_id AND m.user_id=a.user_id
     WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id AND a.action='REQUEST_ARCHIVED'
     ORDER BY a.created_at DESC,a.id DESC LIMIT 1) archived_by
  FROM public.frt_requests r
  WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company AND r.archived_at IS NOT NULL
  ORDER BY r.archived_at DESC,r.id DESC LIMIT p_limit) q;
 RETURN v_rows;
END $fn$;

-- On Behalf Of wraps the existing create and edit RPCs; their checks are unchanged.
CREATE OR REPLACE FUNCTION private.frt_on_behalf_of(p_payload jsonb)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $fn$
DECLARE v text:=nullif(regexp_replace(trim(coalesce(p_payload->>'onBehalfOf','')),'\s+',' ','g'),'');
BEGIN
 IF v IS NOT NULL AND length(v) NOT BETWEEN 2 AND 120 THEN
  RAISE EXCEPTION 'On Behalf Of must be 2 to 120 characters' USING ERRCODE='22023';
 END IF;
 RETURN v;
END $fn$;
CREATE OR REPLACE FUNCTION public.frt_file_request(p_workspace_id uuid,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_name text:=private.frt_on_behalf_of(p_payload); v_row jsonb;
BEGIN
 v_row:=public.frt_create_request(p_workspace_id,p_payload-'onBehalfOf');
 IF v_name IS NOT NULL THEN
  UPDATE public.frt_requests SET on_behalf_of=v_name WHERE workspace_id=p_workspace_id AND id=(v_row->>'id')::uuid;
 END IF;
 RETURN v_row||jsonb_build_object('on_behalf_of',v_name);
END $fn$;
CREATE OR REPLACE FUNCTION public.frt_revise_request(
 p_workspace_id uuid,p_request_id uuid,p_company text,p_expected_revision timestamptz,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_name text:=private.frt_on_behalf_of(p_payload); v_receipt jsonb;
BEGIN
 v_receipt:=public.frt_edit_request_cas(p_workspace_id,p_request_id,p_company,p_expected_revision,p_payload-'onBehalfOf');
 IF p_payload ? 'onBehalfOf' THEN
  UPDATE public.frt_requests SET on_behalf_of=v_name WHERE workspace_id=p_workspace_id AND id=p_request_id;
 END IF;
 RETURN v_receipt||jsonb_build_object('onBehalfOf',v_name);
END $fn$;

-- Bulk import: every row goes through the normal create RPC in one transaction.
-- Any invalid row files nothing and reports every row that failed.
CREATE OR REPLACE FUNCTION public.frt_bulk_import_requests(
 p_workspace_id uuid,p_import_key uuid,p_rows jsonb,p_allow_duplicates boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_row jsonb; v_index integer:=0; v_created jsonb:='[]'::jsonb; v_errors jsonb:='[]'::jsonb;
 v_duplicates jsonb:='[]'::jsonb; v_result jsonb; v_saved jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER') IS NOT TRUE THEN
  RAISE EXCEPTION 'Only Finance or an administrator can import requests' USING ERRCODE='42501';
 END IF;
 IF p_import_key IS NULL OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 200 THEN
  RAISE EXCEPTION 'Import between 1 and 200 requests' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_workspace_id::text||'|frt-import|'||p_import_key::text,0));
 SELECT b.receipt INTO v_saved FROM private.frt_import_batches b
 WHERE b.workspace_id=p_workspace_id AND b.import_key=p_import_key AND b.imported_by=auth.uid();
 IF FOUND THEN RETURN v_saved||jsonb_build_object('replayed',true); END IF;
 BEGIN
  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
   v_index:=v_index+1;
   BEGIN
    v_result:=public.frt_file_request(p_workspace_id,v_row||jsonb_build_object('allowPotentialDuplicate',coalesce(p_allow_duplicates,false)));
    v_created:=v_created||jsonb_build_object('row',v_index,'id',v_result->>'id','voucher',v_result->>'voucher_no');
   EXCEPTION
    WHEN unique_violation THEN
     IF SQLERRM ILIKE 'Potential duplicate%' THEN v_duplicates:=v_duplicates||to_jsonb(v_index);
     ELSE v_errors:=v_errors||jsonb_build_object('row',v_index,'message','This request could not be numbered. Try again.'); END IF;
    WHEN invalid_parameter_value OR datetime_field_overflow OR invalid_datetime_format OR insufficient_privilege OR check_violation THEN
     v_errors:=v_errors||jsonb_build_object('row',v_index,'message',left(SQLERRM,200));
   END;
  END LOOP;
  IF v_errors<>'[]'::jsonb OR v_duplicates<>'[]'::jsonb THEN
   RAISE EXCEPTION 'frt import rejected' USING ERRCODE='P0F01';
  END IF;
 EXCEPTION WHEN SQLSTATE 'P0F01' THEN
  RETURN jsonb_build_object('ok',false,'imported',0,'errors',v_errors,'duplicates',v_duplicates);
 END;
 v_saved:=jsonb_build_object('ok',true,'imported',v_index,'created',v_created);
 INSERT INTO private.frt_import_batches(workspace_id,import_key,imported_by,receipt)
 VALUES(p_workspace_id,p_import_key,auth.uid(),v_saved);
 RETURN v_saved;
END $fn$;

-- OPEX analytics. Archived requests count; deleted ones no longer exist.
-- The range and all groupings use the date filed. Department totals and a custom
-- range are Finance and Admin only; other members keep the company totals.
CREATE OR REPLACE FUNCTION public.frt_opex_analytics(p_workspace_id uuid,p_company text,p_from date DEFAULT NULL,p_to date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE v_role text; v_finance boolean; v_company uuid; v_first date; v_last date; v_result jsonb;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF auth.uid() IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501'; END IF;
 v_finance:=v_role IN ('FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER');
 IF (p_from IS NOT NULL OR p_to IS NOT NULL) AND NOT v_finance THEN
  RAISE EXCEPTION 'Only Finance or an administrator can change the OPEX date range' USING ERRCODE='42501';
 END IF;
 IF (p_from IS NULL)<>(p_to IS NULL) OR p_from>p_to OR p_to-p_from>1096 THEN
  RAISE EXCEPTION 'Choose a date range of up to three years' USING ERRCODE='22023';
 END IF;
 SELECT c.id INTO v_company FROM public.frt_companies c WHERE c.workspace_id=p_workspace_id AND c.code=p_company;
 IF v_company IS NULL THEN RAISE EXCEPTION 'FRT company unavailable' USING ERRCODE='42501'; END IF;
 v_last:=date_trunc('month',coalesce(p_to,(now() AT TIME ZONE 'Asia/Manila')::date))::date;
 v_first:=CASE WHEN p_from IS NULL THEN (v_last-interval '5 months')::date ELSE date_trunc('month',p_from)::date END;
 WITH base AS MATERIALIZED (
  SELECT r.id,r.request_date,r.total_amount,coalesce(nullif(trim(r.department),''),'No department') department,
   CASE WHEN l.submitted_at IS NOT NULL THEN coalesce(l.total_spent,0) ELSE 0 END spent
  FROM public.frt_requests r
  LEFT JOIN public.frt_liquidations l ON l.workspace_id=r.workspace_id AND l.fund_request_id=r.id
  WHERE r.workspace_id=p_workspace_id AND r.company_id=v_company
   AND (p_from IS NULL OR r.request_date BETWEEN p_from AND p_to)
 ),months AS (
  SELECT m::date AS m FROM generate_series(v_first::timestamp,v_last::timestamp,interval '1 month') m
 )
 SELECT jsonb_build_object('company_code',p_company,'from',p_from,'to',p_to,
  'request_count',(SELECT count(*) FROM base),
  'requested_total',(SELECT coalesce(sum(total_amount),0)::text FROM base),
  'spent_total',(SELECT coalesce(sum(spent),0)::text FROM base),
  'top_categories',(SELECT coalesce(jsonb_agg(jsonb_build_object('category',x.category,'requested_amount',x.amount::text) ORDER BY x.amount DESC,x.category),'[]'::jsonb)
   FROM (SELECT coalesce(nullif(trim(i.category),''),'Uncategorized') category,sum(i.amount) amount
    FROM public.frt_request_items i JOIN base b ON b.id=i.fund_request_id WHERE i.workspace_id=p_workspace_id
    GROUP BY 1 ORDER BY 2 DESC,1 LIMIT 5) x),
  'monthly_trend',(SELECT jsonb_agg(jsonb_build_object('month',to_char(months.m,'YYYY-MM'),'requested_amount',coalesce(t.requested,0)::text,'spent_amount',coalesce(t.spent,0)::text) ORDER BY months.m)
   FROM months LEFT JOIN (SELECT date_trunc('month',request_date)::date m,sum(total_amount) requested,sum(spent) spent FROM base GROUP BY 1) t ON t.m=months.m),
  'departments',CASE WHEN v_finance THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('department',d.department,'request_count',d.n,'requested_amount',d.requested::text,'spent_amount',d.spent::text) ORDER BY d.requested DESC,d.department),'[]'::jsonb)
   FROM (SELECT department,count(*) n,sum(total_amount) requested,sum(spent) spent FROM base GROUP BY department) d) END
 ) INTO v_result;
 RETURN v_result;
END $fn$;

-- After a confirmed deletion the same person may remove that request's stored files.
CREATE OR REPLACE FUNCTION private.frt_deleted_object(p_name text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $fn$
 SELECT EXISTS(SELECT 1 FROM private.frt_deletion_log d
  WHERE d.deleted_by=auth.uid() AND p_name=ANY(d.object_paths)
   AND private.frt_current_role(d.workspace_id) IS NOT NULL)
$fn$;
DROP POLICY IF EXISTS frt_storage_delete_removed_request ON storage.objects;
CREATE POLICY frt_storage_delete_removed_request ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='frt-attachments' AND private.frt_deleted_object(name));

REVOKE ALL ON FUNCTION private.frt_delete_block(public.frt_requests,text,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.frt_on_behalf_of(jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.frt_deleted_object(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.frt_deleted_object(text) TO authenticated;
REVOKE ALL ON FUNCTION public.frt_register_page(uuid,text,text,integer),public.frt_delete_request(uuid,uuid,text),
 public.frt_archive_request(uuid,uuid),public.frt_restore_request(uuid,uuid),public.frt_archive_page(uuid,text,integer),
 public.frt_file_request(uuid,jsonb),public.frt_revise_request(uuid,uuid,text,timestamptz,jsonb),
 public.frt_bulk_import_requests(uuid,uuid,jsonb,boolean),public.frt_opex_analytics(uuid,text,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.frt_register_page(uuid,text,text,integer),public.frt_delete_request(uuid,uuid,text),
 public.frt_archive_request(uuid,uuid),public.frt_restore_request(uuid,uuid),public.frt_archive_page(uuid,text,integer),
 public.frt_file_request(uuid,jsonb),public.frt_revise_request(uuid,uuid,text,timestamptz,jsonb),
 public.frt_bulk_import_requests(uuid,uuid,jsonb,boolean),public.frt_opex_analytics(uuid,text,date,date) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
