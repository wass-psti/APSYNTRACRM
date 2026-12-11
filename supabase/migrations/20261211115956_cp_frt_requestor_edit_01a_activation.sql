-- CP-FRT-REQUESTOR-EDIT-01A qualification candidate; no production activation.
CREATE OR REPLACE FUNCTION public.frt_edit_request_snapshot(p_workspace_id uuid,p_request_id uuid,p_company text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE r public.frt_requests%ROWTYPE; eligible boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER','REQUESTOR') THEN
  RAISE EXCEPTION 'FRT edit denied' USING ERRCODE='42501';
 END IF;
 SELECT q.* INTO r FROM public.frt_requests q JOIN public.frt_companies c
 ON c.id=q.company_id AND c.workspace_id=q.workspace_id
 WHERE q.workspace_id=p_workspace_id AND q.id=p_request_id AND c.code=p_company AND q.archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501'; END IF;
 IF private.frt_has_role(p_workspace_id,'REQUESTOR') AND r.requestor_id IS DISTINCT FROM auth.uid() THEN
  RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501';
 END IF;
 eligible:=r.status='PENDING_APPROVAL' AND r.finance_approved_at IS NULL
 AND r.transfer_confirmed_at IS NULL AND r.closed_at IS NULL AND r.liquidation_status='NOT_SUBMITTED'
 AND NOT EXISTS(SELECT 1 FROM public.frt_request_accounting_lines a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id)
 AND NOT EXISTS(SELECT 1 FROM public.frt_bank_executions b WHERE b.workspace_id=r.workspace_id AND b.fund_request_id=r.id)
 AND NOT EXISTS(SELECT 1 FROM public.frt_liquidations l WHERE l.workspace_id=r.workspace_id AND l.fund_request_id=r.id);
 IF private.frt_has_role(p_workspace_id,'REQUESTOR') AND NOT eligible THEN
  RAISE EXCEPTION 'Request is no longer eligible for editing' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('requestId',r.id,'workspaceId',r.workspace_id,'companyCode',p_company,
 'voucherNumber',r.voucher_no,'revision',r.updated_at,'canEditFinancial',eligible,
 'filingStatus',r.filing_status,'requestStatus',r.status,'title',r.title,'requestDate',r.request_date,
 'dateNeeded',r.date_needed,'department',r.department,'fundSource',r.fund_source,'description',r.description,
 'recipientName',coalesce(r.recipient_name,''),'recipientBank',coalesce(r.recipient_bank,''),
 'hasDestinationAccount',coalesce(length(r.recipient_account),0)>0,
 'checkNo',coalesce(r.check_no,''),'orderIntakeNo',coalesce(r.order_intake_no,''),
 'totalAmount',r.total_amount::text,'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'category',i.category,'amount',i.amount::text) ORDER BY i.created_at,i.id)
 FROM public.frt_request_items i WHERE i.workspace_id=r.workspace_id AND i.fund_request_id=r.id),'[]'::jsonb));
END $fn$;

CREATE OR REPLACE FUNCTION public.frt_edit_request_cas(p_workspace_id uuid,p_request_id uuid,p_company text,p_expected_revision timestamptz,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE r public.frt_requests%ROWTYPE; before_edit jsonb; result jsonb; line jsonb; line_id uuid;
 kept uuid[]:=ARRAY[]::uuid[]; total numeric:=0; amount numeric; categories text[]:=ARRAY[]::text[];
 visible_categories text[]:=ARRAY[]::text[]; category_name text; summary text; suffix text;
 marker text; candidate text; category_limit integer; idx integer; remaining integer;
 next_title text; items_changed boolean; next_account text;
BEGIN
 IF auth.uid() IS NULL OR NOT private.frt_has_role(p_workspace_id,'FINANCE_MANAGER','FINANCE_APPROVER','GENERAL_MANAGER','REQUESTOR') THEN
  RAISE EXCEPTION 'FRT edit denied' USING ERRCODE='42501';
 END IF;
 SELECT q.* INTO r FROM public.frt_requests q JOIN public.frt_companies c
 ON c.id=q.company_id AND c.workspace_id=q.workspace_id
 WHERE q.workspace_id=p_workspace_id AND q.id=p_request_id AND c.code=p_company AND q.archived_at IS NULL FOR UPDATE OF q;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501'; END IF;
 IF private.frt_has_role(p_workspace_id,'REQUESTOR') AND r.requestor_id IS DISTINCT FROM auth.uid() THEN
  RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501';
 END IF;
 before_edit:=public.frt_edit_request_snapshot(p_workspace_id,p_request_id,p_company);
 IF p_expected_revision IS NULL OR r.updated_at IS DISTINCT FROM p_expected_revision OR before_edit->'canEditFinancial' IS DISTINCT FROM 'true'::jsonb THEN
  RAISE EXCEPTION 'Request changed or is no longer eligible for financial editing' USING ERRCODE='40001';
 END IF;
 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid edit data' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('dateNeeded','department','fundSource','description','recipientName','recipientBank','recipientAccount','checkNo','orderIntakeNo','items')) OR
 NOT (p_payload ?& ARRAY['dateNeeded','department','fundSource','description','recipientName','recipientBank','checkNo','orderIntakeNo','items']) THEN
  RAISE EXCEPTION 'Invalid edit fields' USING ERRCODE='22023';
 END IF;
 IF coalesce(p_payload->>'dateNeeded','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR
 length(btrim(coalesce(p_payload->>'department',''))) NOT BETWEEN 2 AND 180 OR
 length(btrim(coalesce(p_payload->>'fundSource',''))) NOT BETWEEN 2 AND 180 OR
 length(btrim(coalesce(p_payload->>'description',''))) NOT BETWEEN 3 AND 2500 OR
 length(coalesce(p_payload->>'recipientName',''))>180 OR
 (btrim(coalesce(p_payload->>'recipientName',''))<>'' AND length(btrim(p_payload->>'recipientName'))<2) OR
 length(coalesce(p_payload->>'recipientBank',''))>180 OR
 length(coalesce(p_payload->>'checkNo',''))>180 OR length(coalesce(p_payload->>'orderIntakeNo',''))>180 OR
 (nullif(btrim(p_payload->>'recipientAccount'),'') IS NOT NULL AND length(btrim(p_payload->>'recipientAccount')) NOT BETWEEN 3 AND 180) THEN
  RAISE EXCEPTION 'Invalid request data' USING ERRCODE='22023';
 END IF;
 IF jsonb_typeof(p_payload->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid expense lines' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_payload->'items') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid expense count' USING ERRCODE='22023'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(p_payload->'items') LOOP
  IF jsonb_typeof(line) IS DISTINCT FROM 'object' OR
   length(btrim(coalesce(line->>'category',''))) NOT BETWEEN 1 AND 180 OR
   coalesce(line->>'amount','') !~ '^[0-9]{1,12}([.][0-9]{1,2})?$' THEN
   RAISE EXCEPTION 'Invalid expense line' USING ERRCODE='22023';
  END IF;
  amount:=(line->>'amount')::numeric;
  IF amount<=0 THEN RAISE EXCEPTION 'Invalid expense amount' USING ERRCODE='22023'; END IF;
  total:=total+amount;
  category_name:=btrim(line->>'category');
  IF NOT category_name=ANY(categories) THEN categories:=array_append(categories,category_name); END IF;
  IF nullif(line->>'id','') IS NOT NULL THEN
   line_id:=(line->>'id')::uuid;
   IF line_id=ANY(kept) OR NOT EXISTS(SELECT 1 FROM public.frt_request_items i WHERE i.id=line_id AND i.workspace_id=r.workspace_id AND i.fund_request_id=r.id) THEN
    RAISE EXCEPTION 'Invalid expense identity' USING ERRCODE='22023';
   END IF;
   kept:=array_append(kept,line_id);
  END IF;
 END LOOP;
 IF total>999999999999.99 THEN RAISE EXCEPTION 'Total outside supported range' USING ERRCODE='22023'; END IF;
 items_changed:=jsonb_array_length(before_edit->'items')<>jsonb_array_length(p_payload->'items') OR EXISTS(
  SELECT 1 FROM jsonb_array_elements(p_payload->'items') x
  WHERE nullif(x->>'id','') IS NULL OR NOT EXISTS(SELECT 1 FROM public.frt_request_items i
  WHERE i.id=(x->>'id')::uuid AND i.workspace_id=r.workspace_id AND i.fund_request_id=r.id
  AND i.category=btrim(x->>'category') AND i.amount=(x->>'amount')::numeric));
 next_title:=r.title;
 IF items_changed THEN
  summary:=array_to_string(categories,', ');suffix:=' - '||p_company||' - '||to_char(total,'FM999,999,999,999,990.00');
  category_limit:=250-length(suffix);
  IF length(summary)>category_limit THEN
   FOR idx IN 1..cardinality(categories) LOOP
    remaining:=cardinality(categories)-idx;
    candidate:=array_to_string(visible_categories||categories[idx],', ');
    marker:=CASE WHEN remaining>0 THEN ', +'||remaining::text||' more' ELSE '' END;
    EXIT WHEN length(candidate)+length(marker)>category_limit;
    visible_categories:=array_append(visible_categories,categories[idx]);
   END LOOP;
   summary:=CASE WHEN cardinality(visible_categories)=0 THEN left(categories[1],category_limit)
    ELSE array_to_string(visible_categories,', ')||' +'||(cardinality(categories)-cardinality(visible_categories))::text||' more' END;
  END IF;
  next_title:=summary||suffix;
  -- Remove only explicitly omitted expense lines from the selected request.
  DELETE FROM public.frt_request_items i WHERE i.workspace_id=r.workspace_id AND i.fund_request_id=r.id AND NOT i.id=ANY(kept);
  FOR line IN SELECT value FROM jsonb_array_elements(p_payload->'items') LOOP
   IF nullif(line->>'id','') IS NULL THEN
    INSERT INTO public.frt_request_items(workspace_id,fund_request_id,category,amount,created_at)
    VALUES(r.workspace_id,r.id,btrim(line->>'category'),(line->>'amount')::numeric,clock_timestamp());
   ELSE
    UPDATE public.frt_request_items i SET category=btrim(line->>'category'),amount=(line->>'amount')::numeric
    WHERE i.workspace_id=r.workspace_id AND i.fund_request_id=r.id AND i.id=(line->>'id')::uuid;
   END IF;
  END LOOP;
 END IF;
 next_account:=coalesce(nullif(btrim(p_payload->>'recipientAccount'),''),r.recipient_account);
 UPDATE public.frt_requests SET title=next_title,department=btrim(p_payload->>'department'),
 fund_source=btrim(p_payload->>'fundSource'),date_needed=(p_payload->>'dateNeeded')::date,
 description=btrim(p_payload->>'description'),recipient_name=nullif(btrim(p_payload->>'recipientName'),''),
 recipient_bank=nullif(btrim(p_payload->>'recipientBank'),''),recipient_account=next_account,
 check_no=nullif(btrim(p_payload->>'checkNo'),''),order_intake_no=nullif(btrim(p_payload->>'orderIntakeNo'),''),
 total_amount=total,updated_at=clock_timestamp()
 WHERE id=r.id AND workspace_id=r.workspace_id;
 INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details)
 VALUES(r.workspace_id,r.id,auth.uid(),'REQUEST_CORRECTED',jsonb_build_object('voucher',r.voucher_no,
 'previousTotal',r.total_amount,'total',total,'expenseLinesChanged',items_changed,
 'destinationAccountChanged',next_account IS DISTINCT FROM r.recipient_account));
 result:=public.frt_edit_request_snapshot(p_workspace_id,p_request_id,p_company);
 RETURN result||jsonb_build_object('ok',true);
END $fn$;

CREATE OR REPLACE FUNCTION public.frt_board_list_safe(
 p_workspace_id uuid,p_company text,p_search text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $fn$
DECLARE v_rows jsonb; v_role text;
BEGIN
 v_role:=private.frt_current_role(p_workspace_id);
 IF v_role IS NULL THEN
  RAISE EXCEPTION 'FRT access denied' USING ERRCODE='42501';
 END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' OR
    length(coalesce(p_search,''))>120 THEN
  RAISE EXCEPTION 'Invalid FRT list filters' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',q.id,'workspace_id',p_workspace_id,'company_code',p_company,
  'voucher_no',q.voucher_no,'title',q.title,
  'date_needed',q.date_needed,'status',q.status,
  'liquidation_status',q.liquidation_status,'filing_status',q.filing_status)
  || CASE WHEN q.can_edit_own THEN jsonb_build_object('can_edit_own',true) ELSE '{}'::jsonb END
  ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb)
 INTO v_rows
 FROM (
  SELECT r.id,r.voucher_no,r.title,to_char(r.date_needed,'YYYY-MM-DD') date_needed,
         r.status,r.liquidation_status,r.filing_status,r.created_at,
         (v_role='REQUESTOR' AND r.requestor_id=auth.uid() AND r.status='PENDING_APPROVAL'
          AND r.finance_approved_at IS NULL AND r.transfer_confirmed_at IS NULL
          AND r.closed_at IS NULL AND r.liquidation_status='NOT_SUBMITTED'
          AND NOT EXISTS(SELECT 1 FROM public.frt_request_accounting_lines a WHERE a.workspace_id=r.workspace_id AND a.fund_request_id=r.id)
          AND NOT EXISTS(SELECT 1 FROM public.frt_bank_executions b WHERE b.workspace_id=r.workspace_id AND b.fund_request_id=r.id)
          AND NOT EXISTS(SELECT 1 FROM public.frt_liquidations x WHERE x.workspace_id=r.workspace_id AND x.fund_request_id=r.id)) AS can_edit_own
  FROM public.frt_requests AS r
  JOIN public.frt_companies AS c ON c.id=r.company_id
       AND c.workspace_id=r.workspace_id
  WHERE r.workspace_id=p_workspace_id AND c.code=p_company
   AND r.archived_at IS NULL
   AND (coalesce(p_search,'')='' OR r.title ILIKE '%'||p_search||'%'
        OR r.voucher_no ILIKE '%'||p_search||'%')
  ORDER BY r.created_at DESC,r.id DESC LIMIT 100
 ) AS q;
 RETURN v_rows;
END $fn$;
