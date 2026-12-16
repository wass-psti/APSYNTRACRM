-- CP-FRT-OI-PO-VAT-01B: qualification candidate, not registered or applied.
-- Existing request creation/edit RPCs retain their role, workflow, CAS and voucher contracts.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';

ALTER TABLE public.frt_requests
 ADD COLUMN po_expense_number text,
 ADD COLUMN po_expense_order_id uuid,
 ADD COLUMN po_expense_record_kind text,
 ADD CONSTRAINT frt_po_expense_reference_shape CHECK (
  (po_expense_number IS NULL OR length(btrim(po_expense_number)) BETWEEN 1 AND 180)
  AND ((po_expense_order_id IS NULL AND po_expense_record_kind IS NULL)
   OR (po_expense_order_id IS NOT NULL AND po_expense_number IS NOT NULL
    AND po_expense_record_kind IS NOT NULL AND po_expense_record_kind IN ('native','legacy'))));
CREATE INDEX frt_po_expense_active_idx ON public.frt_requests
 (workspace_id,po_expense_record_kind,po_expense_order_id)
 WHERE po_expense_order_id IS NOT NULL AND archived_at IS NULL;

-- Internal helper: allow an unlinked manual reference, or resolve exactly one
-- visible PO. Never guess between duplicate PO numbers. Preserve an unchanged
-- existing association for actors editing a request without Order Intake access.
CREATE FUNCTION private.frt_po_expense_link(w uuid,p jsonb,old_number text,old_id uuid,old_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $fn$
DECLARE n text; oid uuid; kind text; candidate record; hits integer;
BEGIN
 IF NOT (p ? 'poExpenseNumber' OR p ? 'poExpenseOrderId' OR p ? 'poExpenseRecordKind') THEN
  RETURN jsonb_build_object('number',old_number,'id',old_id,'kind',old_kind);
 END IF;
 n:=nullif(btrim(p->>'poExpenseNumber'),'');
 oid:=nullif(p->>'poExpenseOrderId','')::uuid;
 kind:=nullif(p->>'poExpenseRecordKind','');
 IF length(n)>180 OR (oid IS NULL)<>(kind IS NULL)
 OR (kind IS NOT NULL AND kind NOT IN ('native','legacy'))
 OR (n IS NULL AND oid IS NOT NULL) THEN
  RAISE EXCEPTION 'Invalid PO expense reference' USING ERRCODE='22023';
 END IF;
 IF n IS NOT DISTINCT FROM old_number AND oid IS NOT DISTINCT FROM old_id AND kind IS NOT DISTINCT FROM old_kind THEN
  RETURN jsonb_build_object('number',n,'id',oid,'kind',kind);
 END IF;
 IF n IS NULL THEN RETURN jsonb_build_object('number',NULL,'id',NULL,'kind',NULL); END IF;
 IF auth.uid() IS NULL OR w IS DISTINCT FROM public.current_workspace_id(auth.uid())
 OR NOT coalesce(public.has_module_access('order-intake',auth.uid()),false) THEN
  IF oid IS NOT NULL THEN RAISE EXCEPTION 'Order Intake reference unavailable' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('number',n,'id',NULL,'kind',NULL);
 END IF;
 IF oid IS NOT NULL THEN
  SELECT r.id,r.record_kind,r.po_number INTO candidate FROM public.order_intake_operational_registry r
   WHERE r.workspace_id=w AND r.id=oid AND r.record_kind=kind AND r.archived IS NOT TRUE
   AND lower(btrim(r.po_number))=lower(n);
  IF NOT FOUND THEN RAISE EXCEPTION 'Order Intake reference unavailable' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('number',candidate.po_number,'id',candidate.id,'kind',candidate.record_kind);
 END IF;
 SELECT count(*) INTO hits FROM (SELECT 1 FROM public.order_intake_operational_registry r
  WHERE r.workspace_id=w AND r.archived IS NOT TRUE AND lower(btrim(r.po_number))=lower(n) LIMIT 2) matches;
 IF hits=1 THEN
  SELECT r.id,r.record_kind,r.po_number INTO candidate FROM public.order_intake_operational_registry r
  WHERE r.workspace_id=w AND r.archived IS NOT TRUE AND lower(btrim(r.po_number))=lower(n);
  RETURN jsonb_build_object('number',candidate.po_number,'id',candidate.id,'kind',candidate.record_kind);
 END IF;
 RETURN jsonb_build_object('number',n,'id',NULL,'kind',NULL);
END $fn$;
REVOKE ALL ON FUNCTION private.frt_po_expense_link(uuid,jsonb,text,uuid,text) FROM PUBLIC,anon,authenticated;

-- Search through the existing invoker registry; no additional record visibility.
CREATE FUNCTION public.frt_po_expense_options(p_workspace_id uuid,p_search text DEFAULT '',p_limit integer DEFAULT 30)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $fn$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(auth.uid())
 OR NOT private.frt_has_membership(p_workspace_id) THEN
  RAISE EXCEPTION 'FRT workspace unavailable' USING ERRCODE='42501';
 END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 OR length(coalesce(p_search,''))>180 THEN
  RAISE EXCEPTION 'Invalid PO search' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.po_number,q.record_kind,q.id),'[]'::jsonb)
 INTO result FROM (
  SELECT r.id,r.record_kind,r.po_number,r.company,r.currency,r.date_received,
   coalesce(r.client_name,r.historical_client_name) AS client_name
  FROM public.order_intake_operational_registry r
  WHERE r.workspace_id=p_workspace_id AND r.archived IS NOT TRUE
   AND length(btrim(r.po_number)) BETWEEN 1 AND 180
   AND strpos(lower(r.po_number),lower(btrim(coalesce(p_search,''))))>0
  ORDER BY r.po_number,r.record_kind,r.id LIMIT p_limit
 ) q;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'items',result);
END $fn$;
REVOKE ALL ON FUNCTION public.frt_po_expense_options(uuid,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.frt_po_expense_options(uuid,text,integer) TO authenticated;

-- Order Intake readers receive only the total, count and currency of requests
-- linked to an already-readable order; never expose individual FRT records.
-- Use a fresh sum of committed request totals, not incremental counters.
CREATE FUNCTION public.order_intake_linked_expenses(p_workspace_id uuid,p_order_id uuid,p_record_kind text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE n bigint; total numeric;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(auth.uid())
 OR NOT coalesce(public.has_module_access('order-intake',auth.uid()),false)
 OR NOT EXISTS (SELECT 1 FROM public.order_intake_operational_registry r
 WHERE r.workspace_id=p_workspace_id AND r.id=p_order_id AND r.record_kind=p_record_kind) THEN
  RAISE EXCEPTION 'Order Intake reference unavailable' USING ERRCODE='42501';
 END IF;
 SELECT count(*),coalesce(sum(r.total_amount),0) INTO n,total
 FROM public.frt_requests r WHERE r.workspace_id=p_workspace_id
 AND r.po_expense_order_id=p_order_id AND r.po_expense_record_kind=p_record_kind AND r.archived_at IS NULL;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'orderId',p_order_id,'recordKind',p_record_kind,
  'currency','PHP','requestCount',n,'total',total::numeric(38,2)::text);
END $fn$;
REVOKE ALL ON FUNCTION public.order_intake_linked_expenses(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.order_intake_linked_expenses(uuid,uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.frt_create_request(
 p_workspace_id uuid,p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'public','private','pg_temp'
AS $function$
DECLARE
 v_company public.frt_companies;
 v_request public.frt_requests;
 v_item jsonb;
 v_item_category text;
 v_item_amount numeric;
 v_total numeric(14,2):=0;
 v_request_date date;
 v_date_needed date;
 v_year integer;
 v_month integer;
 v_sequence integer;
 v_payee text;
 v_account text;
 v_duplicate_key text;
 v_allow_duplicate boolean:=false;
 v_categories text[];
 v_visible_categories text[]:=ARRAY[]::text[];
 v_category_summary text;
 v_title_suffix text;
 v_generated_title text;
 v_candidate text;
 v_marker text;
 v_category_limit integer;
 v_remaining integer;
 v_index integer;
 v_po jsonb;
BEGIN
 IF NOT private.frt_has_membership(p_workspace_id) THEN
  RAISE EXCEPTION 'Active Fund Released Tracker membership is required'
   USING ERRCODE='42501';
 END IF;

 IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid fund request payload' USING ERRCODE='22023';
 END IF;

 IF length(trim(coalesce(p_payload->>'department',''))) NOT BETWEEN 2 AND 180
    OR length(trim(coalesce(p_payload->>'fundSource',''))) NOT BETWEEN 2 AND 180
    OR length(trim(coalesce(p_payload->>'description',''))) NOT BETWEEN 3 AND 2500
    OR coalesce(p_payload->>'dateNeeded','') !~ '^\d{4}-\d{2}-\d{2}$'
    OR coalesce(p_payload->>'requestDate','') !~ '^\d{4}-\d{2}-\d{2}$' THEN
  RAISE EXCEPTION 'Invalid request data' USING ERRCODE='22023';
 END IF;

 v_request_date:=(p_payload->>'requestDate')::date;
 v_date_needed:=(p_payload->>'dateNeeded')::date;
 v_year:=extract(year FROM v_request_date)::integer;
 v_month:=extract(month FROM v_request_date)::integer;

 v_payee:=nullif(trim(coalesce(p_payload->>'recipientName','')),'');
 v_account:=trim(coalesce(p_payload->>'recipientAccount',''));
 IF (v_payee IS NOT NULL AND length(v_payee) NOT BETWEEN 2 AND 180)
    OR length(v_account) NOT BETWEEN 3 AND 180
    OR length(coalesce(p_payload->>'recipientBank',''))>180
    OR length(coalesce(p_payload->>'orderIntakeNo',''))>180
    OR length(coalesce(p_payload->>'checkNo',''))>180 THEN
  RAISE EXCEPTION 'Valid beneficiary name and destination account are required'
   USING ERRCODE='22023';
 END IF;

 SELECT * INTO v_company
 FROM public.frt_companies
 WHERE workspace_id=p_workspace_id AND code=p_payload->>'company';
 IF v_company.id IS NULL THEN
  RAISE EXCEPTION 'Invalid company' USING ERRCODE='22023';
 END IF;

 IF jsonb_typeof(p_payload->'items') IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_payload->'items') NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'At least one expense category is required'
   USING ERRCODE='22023';
 END IF;

 FOR v_item IN SELECT value FROM jsonb_array_elements(p_payload->'items') LOOP
  IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
     OR length(trim(coalesce(v_item->>'category',''))) NOT BETWEEN 1 AND 180
     OR coalesce(v_item->>'amount','') !~ '^\d{1,12}(\.\d{1,2})?$' THEN
   RAISE EXCEPTION 'Invalid expense category or amount' USING ERRCODE='22023';
  END IF;
  v_item_category:=trim(v_item->>'category');
  v_item_amount:=(v_item->>'amount')::numeric;
  IF v_item_amount<=0 THEN
   RAISE EXCEPTION 'Expense amounts must be positive' USING ERRCODE='22023';
  END IF;
  v_total:=v_total+v_item_amount;
 END LOOP;

 IF v_total<=0 OR v_total>999999999999.99 THEN
  RAISE EXCEPTION 'Total expense amount is outside the supported range'
   USING ERRCODE='22023';
 END IF;

 SELECT array_agg(category ORDER BY first_position)
 INTO v_categories
 FROM (
  SELECT trim(line.item->>'category') AS category,min(line.ordinality) AS first_position
  FROM jsonb_array_elements(p_payload->'items') WITH ORDINALITY AS line(item,ordinality)
  GROUP BY trim(line.item->>'category')
 ) distinct_categories;
 v_category_summary:=array_to_string(v_categories,', ');
 v_title_suffix:=' - '||v_company.code||' - '||
  to_char(v_total,'FM999,999,999,999,990.00');
 v_category_limit:=250-length(v_title_suffix);
 IF v_category_limit<1 THEN
  RAISE EXCEPTION 'Generated request name exceeds the supported limit' USING ERRCODE='22023';
 END IF;
 IF length(v_category_summary)>v_category_limit THEN
  FOR v_index IN 1..array_length(v_categories,1) LOOP
   v_remaining:=array_length(v_categories,1)-v_index;
   v_candidate:=array_to_string(v_visible_categories||v_categories[v_index],', ');
   v_marker:=CASE WHEN v_remaining>0 THEN ', +'||v_remaining::text||' more' ELSE '' END;
   IF length(v_candidate)+length(v_marker)>v_category_limit THEN EXIT; END IF;
   v_visible_categories:=v_visible_categories||v_categories[v_index];
  END LOOP;
  IF cardinality(v_visible_categories)=0 THEN
   v_category_summary:=left(v_categories[1],v_category_limit);
  ELSE
   v_category_summary:=array_to_string(v_visible_categories,', ')||' +'||
    (cardinality(v_categories)-cardinality(v_visible_categories))::text||' more';
  END IF;
 END IF;
 v_generated_title:=v_category_summary||v_title_suffix;

 v_po:=private.frt_po_expense_link(p_workspace_id,p_payload,NULL,NULL,NULL);
 v_allow_duplicate:=coalesce(p_payload->'allowPotentialDuplicate'='true'::jsonb,false);
 IF v_payee IS NOT NULL THEN
  v_duplicate_key:=p_workspace_id::text||'|'||v_company.id::text||'|'||
   lower(regexp_replace(v_payee,'\s+',' ','g'))||'|'||v_total::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_duplicate_key,0));
  IF NOT v_allow_duplicate AND EXISTS(
   SELECT 1 FROM public.frt_requests r
   WHERE r.workspace_id=p_workspace_id
    AND r.company_id=v_company.id
    AND lower(regexp_replace(btrim(r.recipient_name),'\s+',' ','g'))=
        lower(regexp_replace(v_payee,'\s+',' ','g'))
    AND r.total_amount=v_total
    AND r.archived_at IS NULL
    AND r.created_at>=clock_timestamp()-interval '10 minutes'
  ) THEN
   RAISE EXCEPTION 'Potential duplicate fund request: same company, payee and amount were submitted within the last 10 minutes'
    USING ERRCODE='23505';
  END IF;
 END IF;

 INSERT INTO public.frt_voucher_counters(
  workspace_id,company_id,voucher_year,voucher_month,last_number
 ) VALUES(p_workspace_id,v_company.id,v_year,v_month,1)
 ON CONFLICT(workspace_id,company_id,voucher_year,voucher_month)
 DO UPDATE SET last_number=public.frt_voucher_counters.last_number+1
 RETURNING last_number INTO v_sequence;

 INSERT INTO public.frt_requests(
  workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
  recipient_name,recipient_bank,recipient_account,request_date,date_needed,description,
  order_intake_no,check_no,total_amount,po_expense_number,po_expense_order_id,po_expense_record_kind
 ) VALUES(
  p_workspace_id,v_company.id,auth.uid(),
  format('DV-%s-%s-%s',v_company.code,to_char(v_request_date,'YYYYMM'),
   lpad(v_sequence::text,3,'0')),
  v_generated_title,trim(p_payload->>'department'),
  trim(p_payload->>'fundSource'),v_payee,
  nullif(trim(p_payload->>'recipientBank'),''),
  v_account,v_request_date,v_date_needed,trim(p_payload->>'description'),
  nullif(trim(p_payload->>'orderIntakeNo'),''),
  nullif(trim(p_payload->>'checkNo'),''),v_total,
  v_po->>'number',(v_po->>'id')::uuid,v_po->>'kind'
 ) RETURNING * INTO v_request;

 FOR v_item IN SELECT value FROM jsonb_array_elements(p_payload->'items') LOOP
  INSERT INTO public.frt_request_items(
   workspace_id,fund_request_id,category,amount,notes
  ) VALUES(
   p_workspace_id,v_request.id,trim(v_item->>'category'),
   (v_item->>'amount')::numeric,nullif(trim(v_item->>'notes'),'')
  );
 END LOOP;

 INSERT INTO public.frt_audit_logs(
  workspace_id,fund_request_id,user_id,action,details
 ) VALUES(
  p_workspace_id,v_request.id,auth.uid(),'REQUEST_CREATED',
  jsonb_build_object('voucher',v_request.voucher_no,'total',v_total,
   'company',v_company.code,'voucherMonth',to_char(v_request_date,'YYYYMM'))
 );

 RETURN to_jsonb(v_request);
END
$function$;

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
 'poExpenseNumber',coalesce(r.po_expense_number,''),'poExpenseOrderId',r.po_expense_order_id,'poExpenseRecordKind',r.po_expense_record_kind,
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
 next_title text; items_changed boolean; next_account text; next_po jsonb;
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
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('dateNeeded','department','fundSource','description','recipientName','recipientBank','recipientAccount','checkNo','orderIntakeNo','items','poExpenseNumber','poExpenseOrderId','poExpenseRecordKind')) OR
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
 next_po:=private.frt_po_expense_link(p_workspace_id,p_payload,r.po_expense_number,r.po_expense_order_id,r.po_expense_record_kind);
 next_account:=coalesce(nullif(btrim(p_payload->>'recipientAccount'),''),r.recipient_account);
 UPDATE public.frt_requests SET title=next_title,department=btrim(p_payload->>'department'),
 fund_source=btrim(p_payload->>'fundSource'),date_needed=(p_payload->>'dateNeeded')::date,
 description=btrim(p_payload->>'description'),recipient_name=nullif(btrim(p_payload->>'recipientName'),''),
 recipient_bank=nullif(btrim(p_payload->>'recipientBank'),''),recipient_account=next_account,
 check_no=nullif(btrim(p_payload->>'checkNo'),''),order_intake_no=nullif(btrim(p_payload->>'orderIntakeNo'),''),
 po_expense_number=next_po->>'number',po_expense_order_id=(next_po->>'id')::uuid,po_expense_record_kind=next_po->>'kind',
 total_amount=total,updated_at=clock_timestamp()
 WHERE id=r.id AND workspace_id=r.workspace_id;
 INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details)
 VALUES(r.workspace_id,r.id,auth.uid(),'REQUEST_CORRECTED',jsonb_build_object('voucher',r.voucher_no,
 'previousTotal',r.total_amount,'total',total,'expenseLinesChanged',items_changed,
 'destinationAccountChanged',next_account IS DISTINCT FROM r.recipient_account));
 result:=public.frt_edit_request_snapshot(p_workspace_id,p_request_id,p_company);
 RETURN result||jsonb_build_object('ok',true);
END $fn$;


COMMIT;
