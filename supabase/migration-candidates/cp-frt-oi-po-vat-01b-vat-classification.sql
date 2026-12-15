-- CP-FRT-OI-PO-VAT-01B: VAT classification qualification candidate, not applied.
-- Source functions were reconciled read-only against the live production catalog.
-- Source fingerprints (before modification): order_intake_create=97365c21506bf81389667b1314ad9a13, order_intake_legacy_update_details=0207740accf69dd028a76b66e7d1e1a0, order_intake_update_details=1c6d418d29f31b27a8e35597c7ca3c7a
-- Existing unknown classifications remain NULL; never infer zero-rated vs exempt.
BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.order_intake_orders ADD COLUMN vat_classification text,
 ADD CONSTRAINT order_intake_vat_classification_check CHECK (
  vat_classification IS NULL OR
  (vat_classification='VATable' AND vat_rate>0) OR
  (vat_classification IN ('Zero-rated','VAT-exempt') AND vat_rate=0));
CREATE OR REPLACE VIEW public.order_intake_registry WITH (security_invoker = true) AS
SELECT n.id,n.workspace_id,'native'::text AS record_kind,
  n.po_number::text AS po_number,
  n.client_name::text AS client_name,
  n.po_date::text AS po_date,
  n.date_received::text AS date_received,
  n.delivery_date::text AS delivery_date,
  n.currency::text AS currency,
  n.po_amount::text AS po_amount,
  n.vat_rate::text AS vat_rate,
  n.vat_exclusive_amount::text AS vat_exclusive_amount,
  n.vat_amount::text AS vat_amount,
  n.procurement_expenses::text AS procurement_expenses,
  n.gross_profit::text AS gross_profit,
  n.company::text AS company,
  n.industry::text AS industry,
  n.account_manager::text AS account_manager,
  n.buyer_in_charge::text AS buyer_in_charge,
  n.end_user_in_charge::text AS end_user_in_charge,
  n.notes::text AS notes,
  n.status,n.fiscal_year,n.archived,n.revision,
  n.status_updated_at,n.updated_at,
  NULL::text AS source_key,NULL::text AS source_item_id,
  NULL::text AS source_locator,NULL::text AS source_group,
  'crm_vat_derived'::text AS financial_basis,
  NULL::text AS historical_client_name,NULL::text AS po_file_reference,
  NULL::text AS confirmation_reference,n.vat_classification
FROM public.order_intake_orders n
UNION ALL
SELECT l.id,l.workspace_id,'legacy'::text,
  l.payload #>> '{values,poNumber}' AS po_number,
  l.payload #>> '{values,clientName}' AS client_name,
  l.payload #>> '{values,poDate}' AS po_date,
  l.payload #>> '{values,dateReceived}' AS date_received,
  l.payload #>> '{values,deliveryDate}' AS delivery_date,
  l.payload #>> '{values,currency}' AS currency,
  l.payload #>> '{values,poAmount}' AS po_amount,
  l.payload #>> '{values,vatRate}' AS vat_rate,
  l.payload #>> '{values,vatExclusiveAmount}' AS vat_exclusive_amount,
  l.payload #>> '{values,vatAmount}' AS vat_amount,
  l.payload #>> '{values,procurementExpenses}' AS procurement_expenses,
  l.payload #>> '{values,grossProfit}' AS gross_profit,
  l.payload #>> '{values,company}' AS company,
  l.payload #>> '{values,industry}' AS industry,
  l.payload #>> '{values,accountManager}' AS account_manager,
  l.payload #>> '{values,buyerInCharge}' AS buyer_in_charge,
  l.payload #>> '{values,endUserInCharge}' AS end_user_in_charge,
  l.payload #>> '{values,notes}' AS notes,
  l.payload->>'sourceStatus',(l.payload->>'sourceFiscalYear')::integer,
  (l.payload->>'sourceArchiveState')::boolean,NULL::integer,
  NULL::timestamptz,NULL::timestamptz,
  l.source_key,l.payload #>> '{identity,itemId}',
  l.payload #>> '{provenance,locator}',l.payload->>'sourceGroup',
  l.payload->>'financialBasis',l.payload #>> '{historicalClientEvidence,clientName}',
  l.payload #>> '{attachments,poFileReference}',l.payload #>> '{attachments,confirmationReference}',NULL::text
FROM public.order_intake_legacy_orders l;

CREATE OR REPLACE VIEW public.order_intake_operational_registry WITH(security_invoker=true) AS
SELECT b.id,b.workspace_id,b.record_kind,b.po_number,CASE WHEN o.detail_overrides ? 'client_name' THEN o.detail_overrides->>'client_name' ELSE b.client_name END AS client_name,CASE WHEN o.detail_overrides ? 'po_date' THEN o.detail_overrides->>'po_date' ELSE b.po_date END AS po_date,CASE WHEN o.detail_overrides ? 'date_received' THEN o.detail_overrides->>'date_received' ELSE b.date_received END AS date_received,CASE WHEN o.detail_overrides ? 'delivery_date' THEN o.detail_overrides->>'delivery_date' ELSE b.delivery_date END AS delivery_date,
 CASE WHEN o.detail_overrides ? 'currency' THEN o.detail_overrides->>'currency' ELSE b.currency END AS currency,CASE WHEN o.detail_overrides ? 'po_amount' THEN o.detail_overrides->>'po_amount' ELSE b.po_amount END AS po_amount,CASE WHEN o.detail_overrides ? 'vat_rate' THEN o.detail_overrides->>'vat_rate' ELSE b.vat_rate END AS vat_rate,CASE WHEN o.detail_overrides ? 'vat_exclusive_amount' THEN o.detail_overrides->>'vat_exclusive_amount' ELSE b.vat_exclusive_amount END AS vat_exclusive_amount,CASE WHEN o.detail_overrides ? 'vat_amount' THEN o.detail_overrides->>'vat_amount' ELSE b.vat_amount END AS vat_amount,CASE WHEN o.detail_overrides ? 'procurement_expenses' THEN o.detail_overrides->>'procurement_expenses' ELSE b.procurement_expenses END AS procurement_expenses,CASE WHEN o.detail_overrides ? 'gross_profit' THEN o.detail_overrides->>'gross_profit' ELSE b.gross_profit END AS gross_profit,
 CASE WHEN o.detail_overrides ? 'company' THEN o.detail_overrides->>'company' ELSE b.company END AS company,CASE WHEN o.detail_overrides ? 'industry' THEN o.detail_overrides->>'industry' ELSE b.industry END AS industry,CASE WHEN o.detail_overrides ? 'account_manager' THEN o.detail_overrides->>'account_manager' ELSE b.account_manager END AS account_manager,CASE WHEN o.detail_overrides ? 'buyer_in_charge' THEN o.detail_overrides->>'buyer_in_charge' ELSE b.buyer_in_charge END AS buyer_in_charge,CASE WHEN o.detail_overrides ? 'end_user_in_charge' THEN o.detail_overrides->>'end_user_in_charge' ELSE b.end_user_in_charge END AS end_user_in_charge,CASE WHEN o.detail_overrides ? 'notes' THEN o.detail_overrides->>'notes' ELSE b.notes END AS notes,
 CASE WHEN o.order_id IS NOT NULL THEN o.status ELSE b.status END AS status,CASE WHEN o.detail_overrides ? 'date_received' THEN extract(year FROM (o.detail_overrides->>'date_received')::date)::integer ELSE b.fiscal_year END AS fiscal_year,
 CASE WHEN o.order_id IS NOT NULL THEN o.archived ELSE b.archived END AS archived,
 CASE WHEN b.record_kind='legacy' THEN coalesce(o.revision,1) ELSE b.revision END AS revision,
 CASE WHEN b.record_kind='legacy' THEN o.status_updated_at ELSE b.status_updated_at END AS status_updated_at,
 CASE WHEN b.record_kind='legacy' THEN o.updated_at ELSE b.updated_at END AS updated_at,
 b.source_key,b.source_item_id,b.source_locator,b.source_group,b.financial_basis,b.historical_client_name,
 b.po_file_reference,b.confirmation_reference,
 CASE WHEN b.record_kind='legacy' THEN b.status END AS source_status,
 CASE WHEN b.record_kind='legacy' THEN b.archived END AS source_archive_state,
 (b.record_kind='legacy') AS historical_details_editable,
 CASE WHEN b.record_kind='legacy' THEN o.detail_overrides->>'vat_classification' ELSE b.vat_classification END AS vat_classification
FROM public.order_intake_registry b LEFT JOIN public.order_intake_legacy_lifecycle o
 ON b.record_kind='legacy' AND o.order_id=b.id AND o.workspace_id=b.workspace_id;


CREATE OR REPLACE FUNCTION public.order_intake_create(p_order jsonb)
 RETURNS order_intake_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  v_user uuid := auth.uid();
  v_workspace uuid;
  v_unknown_key text;
  v_po_number text;
  v_client_name text;
  v_status text;
  v_company text;
  v_industry text;
  v_po_date date;
  v_received date;
  v_delivery date;
  v_amount numeric(18,2);
  v_rate numeric(8,4);
  v_expenses numeric(18,2);
  v_exclusive numeric(18,2);
  v_vat numeric(18,2);
  v_profit numeric(18,2);
  v_created public.order_intake_orders%ROWTYPE;
BEGIN
  IF v_user IS NULL OR NOT public.is_platform_admin(v_user)
      OR NOT public.has_module_access('order-intake', v_user) THEN
    RAISE EXCEPTION 'ORDER_INTAKE_ACCESS_DENIED' USING ERRCODE='42501';
  END IF;
  v_workspace := public.current_workspace_id(v_user);
  IF v_workspace IS NULL THEN
    RAISE EXCEPTION 'ORDER_INTAKE_WORKSPACE_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'object' OR pg_column_size(p_order) > 16384 THEN
    RAISE EXCEPTION 'ORDER_INTAKE_INVALID_INPUT' USING ERRCODE='22023';
  END IF;
  SELECT key INTO v_unknown_key FROM jsonb_object_keys(p_order) AS key
  WHERE key NOT IN ('poNumber','clientName','poDate','dateReceived','deliveryDate',
      'poAmount','vatRate','vatClassification','procurementExpenses','currency','status','company','industry',
      'accountManager','buyerInCharge','endUserInCharge','notes') LIMIT 1;
  IF v_unknown_key IS NOT NULL THEN
    RAISE EXCEPTION 'ORDER_INTAKE_UNKNOWN_FIELD' USING ERRCODE='22023';
  END IF;
  v_po_number := btrim(coalesce(p_order->>'poNumber',''));
  v_client_name := btrim(coalesce(p_order->>'clientName',''));
  v_status := btrim(coalesce(p_order->>'status',''));
  v_company := btrim(coalesce(p_order->>'company',''));
  v_industry := btrim(coalesce(p_order->>'industry',''));
  IF length(v_po_number) NOT BETWEEN 1 AND 240 OR length(v_client_name) NOT BETWEEN 1 AND 240
     OR length(v_company) NOT BETWEEN 1 AND 240 OR length(v_industry) NOT BETWEEN 1 AND 240
     OR v_status NOT IN ('Working on it','Processed','PO Issued to Supplier','PO Acknowledged',
       'Waiting for Delivery','In Transit','Customs Clearance','Delayed','Arrived',
       'Receiving Report','Delivered','Collected','Closed','Cancelled') THEN
    RAISE EXCEPTION 'ORDER_INTAKE_VALIDATION_FAILED' USING ERRCODE='22023';
  END IF;
  v_po_date := (p_order->>'poDate')::date;
  v_received := (p_order->>'dateReceived')::date;
  v_delivery := (p_order->>'deliveryDate')::date;
  v_amount := (p_order->>'poAmount')::numeric(18,2);
  v_rate := coalesce((p_order->>'vatRate')::numeric(8,4),12);
  v_expenses := coalesce((p_order->>'procurementExpenses')::numeric(18,2),0);
  IF v_po_date IS NULL OR v_received IS NULL OR v_delivery IS NULL
      OR v_delivery < v_po_date OR v_amount IS NULL OR v_amount <= 0
      OR v_rate < 0 OR v_rate IS NULL OR v_expenses < 0 OR v_expenses IS NULL
      OR coalesce(p_order->>'currency','PHP') NOT IN ('PHP','USD','EUR')
      OR length(coalesce(p_order->>'accountManager','')) > 240
      OR length(coalesce(p_order->>'buyerInCharge','')) > 1000
      OR length(coalesce(p_order->>'endUserInCharge','')) > 1000
      OR length(coalesce(p_order->>'notes','')) > 12000 THEN
    RAISE EXCEPTION 'ORDER_INTAKE_VALIDATION_FAILED' USING ERRCODE='22023';
  END IF;
  v_exclusive := round(v_amount / (1 + v_rate / 100), 2);
  v_vat := round(v_amount - v_exclusive, 2);
  v_profit := round(v_exclusive - v_expenses, 2);
  INSERT INTO public.order_intake_orders
      (workspace_id,po_number,client_name,po_date,date_received,delivery_date,currency,
       po_amount,vat_rate,vat_exclusive_amount,vat_amount,procurement_expenses,gross_profit,vat_classification,
       status,company,industry,account_manager,buyer_in_charge,end_user_in_charge,notes,fiscal_year)
  VALUES
      (v_workspace,v_po_number,v_client_name,v_po_date,v_received,v_delivery,
       coalesce(p_order->>'currency','PHP'),v_amount,v_rate,v_exclusive,v_vat,v_expenses,v_profit,nullif(btrim(p_order->>'vatClassification'),''),
       v_status,v_company,v_industry,coalesce(nullif(btrim(p_order->>'accountManager'),''),'Unassigned'),
       coalesce(btrim(p_order->>'buyerInCharge'),''),coalesce(btrim(p_order->>'endUserInCharge'),''),
       coalesce(btrim(p_order->>'notes'),''),extract(year from v_received)::integer)
  RETURNING * INTO v_created;
  INSERT INTO public.order_intake_activity
      (workspace_id,order_id,po_number,type,message,actor_id)
  VALUES (v_workspace,v_created.id,v_created.po_number,'ORDER_CREATED',
    'Created PO ' || v_created.po_number || '.',v_user);
  RETURN v_created;
END;
$function$;
CREATE OR REPLACE FUNCTION public.order_intake_update_details(p_id uuid, p_patch jsonb, p_expected_revision integer)
 RETURNS order_intake_orders
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_actor uuid:=auth.uid();v_workspace uuid;v_old public.order_intake_orders%ROWTYPE;v_updated public.order_intake_orders%ROWTYPE;v_payload jsonb;v_unknown text;v_amount numeric;v_rate numeric;v_expenses numeric;v_exclusive numeric;v_vat numeric;v_profit numeric;
BEGIN
IF v_actor IS NULL OR NOT public.is_platform_admin(v_actor) OR NOT public.has_module_access('order-intake',v_actor) THEN RAISE EXCEPTION 'ORDER_INTAKE_ACCESS_DENIED' USING ERRCODE='42501';END IF;
v_workspace:=public.current_workspace_id(v_actor);
IF v_workspace IS NULL OR NOT EXISTS(SELECT 1 FROM public.workspace_members WHERE workspace_id=v_workspace AND user_id=v_actor AND active) THEN RAISE EXCEPTION 'ORDER_INTAKE_WORKSPACE_REQUIRED' USING ERRCODE='42501';END IF;
IF p_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1 OR p_patch IS NULL OR jsonb_typeof(p_patch)<>'object' OR p_patch='{}'::jsonb OR pg_column_size(p_patch)>16384 THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_INPUT' USING ERRCODE='22023';END IF;
SELECT key INTO v_unknown FROM jsonb_object_keys(p_patch) AS key WHERE key NOT IN ('poNumber','clientName','poDate','dateReceived','deliveryDate','currency','poAmount','vatRate','vatClassification','procurementExpenses','status','company','industry','accountManager','buyerInCharge','endUserInCharge','notes') LIMIT 1;
IF v_unknown IS NOT NULL THEN RAISE EXCEPTION 'ORDER_INTAKE_UNKNOWN_FIELD' USING ERRCODE='22023';END IF;
SELECT * INTO v_old FROM public.order_intake_orders WHERE workspace_id=v_workspace AND id=p_id AND archived=false FOR UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_INTAKE_NOT_FOUND' USING ERRCODE='P0002';END IF;
IF v_old.revision<>p_expected_revision THEN RAISE EXCEPTION 'ORDER_INTAKE_REVISION_CONFLICT' USING ERRCODE='40001';END IF;
v_payload:=jsonb_build_object('poNumber',v_old.po_number,'clientName',v_old.client_name,'poDate',v_old.po_date,'dateReceived',v_old.date_received,'deliveryDate',v_old.delivery_date,'currency',v_old.currency,'poAmount',v_old.po_amount,'vatRate',v_old.vat_rate,'procurementExpenses',v_old.procurement_expenses,'status',v_old.status,'company',v_old.company,'industry',v_old.industry,'accountManager',v_old.account_manager,'buyerInCharge',v_old.buyer_in_charge,'endUserInCharge',v_old.end_user_in_charge,'notes',v_old.notes)||p_patch;
IF length(btrim(coalesce(v_payload->>'poNumber',''))) NOT BETWEEN 1 AND 240
OR length(btrim(coalesce(v_payload->>'clientName',''))) NOT BETWEEN 1 AND 240
OR length(btrim(coalesce(v_payload->>'company',''))) NOT BETWEEN 1 AND 240
OR length(btrim(coalesce(v_payload->>'industry',''))) NOT BETWEEN 1 AND 240
OR v_payload->>'status' NOT IN ('Working on it','Processed','PO Issued to Supplier','PO Acknowledged','Waiting for Delivery','In Transit','Customs Clearance','Delayed','Arrived','Receiving Report','Delivered','Collected','Closed','Cancelled')
OR v_payload->>'currency' NOT IN ('PHP','USD','EUR')
OR length(coalesce(v_payload->>'accountManager',''))>240
OR length(coalesce(v_payload->>'buyerInCharge',''))>1000
OR length(coalesce(v_payload->>'endUserInCharge',''))>1000
OR length(coalesce(v_payload->>'notes',''))>12000
OR (v_payload->>'deliveryDate')::date < (v_payload->>'poDate')::date
OR (v_payload->>'poDate') IS NULL OR (v_payload->>'dateReceived') IS NULL OR (v_payload->>'deliveryDate') IS NULL
THEN RAISE EXCEPTION 'ORDER_INTAKE_VALIDATION_FAILED' USING ERRCODE='22023';END IF;
v_amount:=(v_payload->>'poAmount')::numeric;v_rate:=(v_payload->>'vatRate')::numeric;v_expenses:=(v_payload->>'procurementExpenses')::numeric;
IF v_amount IS NULL OR v_amount<=0 OR v_amount>9999999999999999 OR v_rate IS NULL OR v_rate<0 OR v_rate>9999 OR v_expenses IS NULL OR v_expenses<0 OR v_expenses>9999999999999999 THEN RAISE EXCEPTION 'ORDER_INTAKE_VALIDATION_FAILED' USING ERRCODE='22023';END IF;
v_exclusive:=round(v_amount/(1+v_rate/100),2);v_vat:=round(v_amount-v_exclusive,2);v_profit:=round(v_exclusive-v_expenses,2);
UPDATE public.order_intake_orders SET po_number=btrim(v_payload->>'poNumber'),
client_name=btrim(v_payload->>'clientName'),
po_date=(v_payload->>'poDate')::date,
date_received=(v_payload->>'dateReceived')::date,
delivery_date=(v_payload->>'deliveryDate')::date,
currency=v_payload->>'currency',
po_amount=(v_payload->>'poAmount')::numeric,
vat_rate=(v_payload->>'vatRate')::numeric,
vat_classification=CASE WHEN p_patch ? 'vatClassification' THEN nullif(btrim(p_patch->>'vatClassification'),'') WHEN v_rate IS DISTINCT FROM v_old.vat_rate THEN NULL ELSE v_old.vat_classification END,
procurement_expenses=(v_payload->>'procurementExpenses')::numeric,
status=v_payload->>'status',
company=btrim(v_payload->>'company'),
industry=btrim(v_payload->>'industry'),
account_manager=coalesce(nullif(btrim(v_payload->>'accountManager'),''),'Unassigned'),
buyer_in_charge=btrim(v_payload->>'buyerInCharge'),
end_user_in_charge=btrim(v_payload->>'endUserInCharge'),
notes=btrim(v_payload->>'notes'),
fiscal_year=extract(year from (v_payload->>'dateReceived')::date)::integer,
vat_exclusive_amount=v_exclusive,
vat_amount=v_vat,
gross_profit=v_profit,
status_updated_at=CASE WHEN v_old.status IS DISTINCT FROM v_payload->>'status' THEN transaction_timestamp() ELSE v_old.status_updated_at END,
revision=revision+1,
updated_at=transaction_timestamp()
WHERE workspace_id=v_workspace AND id=p_id AND revision=p_expected_revision AND archived=false RETURNING * INTO v_updated;
IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_INTAKE_REVISION_CONFLICT' USING ERRCODE='40001';END IF;
INSERT INTO public.order_intake_activity(workspace_id,order_id,po_number,type,message,actor_id)
VALUES(v_workspace,p_id,v_updated.po_number,'ORDER_UPDATED','Updated PO '||v_updated.po_number||' (revision '||v_updated.revision||')',v_actor);
RETURN v_updated;
END $function$;
CREATE OR REPLACE FUNCTION public.order_intake_legacy_update_details(p_id uuid, p_expected_revision integer, p_patch jsonb)
 RETURNS order_intake_operational_registry
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE w uuid:=public.oi05a_mutation_workspace();
 r public.order_intake_operational_registry%ROWTYPE;
 k text; v jsonb; s text; patch jsonb:='{}'::jsonb; effective jsonb;
BEGIN
 IF p_patch IS NULL OR jsonb_typeof(p_patch)<>'object' OR p_patch='{}'::jsonb OR octet_length(p_patch::text)>32768
 THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_INPUT' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.order_intake_legacy_orders WHERE id=p_id AND workspace_id=w FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_INTAKE_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 SELECT * INTO r FROM public.order_intake_operational_registry WHERE id=p_id AND workspace_id=w AND record_kind='legacy';
 IF p_expected_revision IS DISTINCT FROM r.revision THEN RAISE EXCEPTION 'ORDER_INTAKE_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 IF r.archived IS TRUE THEN RAISE EXCEPTION 'ORDER_INTAKE_ARCHIVED' USING ERRCODE='22023'; END IF;
 FOR k,v IN SELECT key,value FROM jsonb_each(p_patch) LOOP
  IF k NOT IN ('client_name','po_date','date_received','delivery_date','currency','po_amount','vat_rate','vat_classification','vat_exclusive_amount','vat_amount','procurement_expenses','gross_profit','company','industry','account_manager','buyer_in_charge','end_user_in_charge','notes') OR jsonb_typeof(v) NOT IN ('string','null')
  THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_FIELD' USING ERRCODE='22023'; END IF;
  s:=v #>> '{}';
  IF v='null'::jsonb THEN s:=NULL; END IF;
  IF s IS NOT NULL THEN
   IF btrim(s)='' THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_FIELD' USING ERRCODE='22023'; END IF;
   IF k IN ('po_date','date_received','delivery_date') THEN
    IF s !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char(s::date,'YYYY-MM-DD')<>s
    THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_DATE' USING ERRCODE='22023'; END IF;
   ELSIF k='vat_classification' THEN
    IF s NOT IN ('VATable','Zero-rated','VAT-exempt') THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_VAT_CLASSIFICATION' USING ERRCODE='22023'; END IF;
   ELSIF k='currency' THEN
    IF s !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_CURRENCY' USING ERRCODE='22023'; END IF;
   ELSIF k IN ('po_amount','vat_rate','vat_exclusive_amount','vat_amount','procurement_expenses','gross_profit') THEN
    IF s !~ '^-?[0-9]{1,32}(\.[0-9]{1,30})?$' OR (k='vat_rate' AND s::numeric<0)
    THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_AMOUNT' USING ERRCODE='22023'; END IF;
   ELSIF length(s)>(CASE WHEN k='notes' THEN 12000 WHEN k IN ('buyer_in_charge','end_user_in_charge') THEN 1000 ELSE 240 END) THEN
    RAISE EXCEPTION 'ORDER_INTAKE_INVALID_FIELD' USING ERRCODE='22023';
   END IF;
  END IF;
  -- Only changed keys become overrides; missing values are explicit JSON null.
  IF (to_jsonb(r)->>k) IS DISTINCT FROM s THEN
   patch:=patch||jsonb_build_object(k,s);
  END IF;
 END LOOP;
 IF patch='{}'::jsonb THEN RETURN r; END IF;
 IF patch ? 'vat_rate' AND NOT (p_patch ? 'vat_classification') AND r.vat_classification IS NOT NULL AND (
  patch->>'vat_rate' IS NULL OR (r.vat_classification='VATable' AND (patch->>'vat_rate')::numeric<=0) OR
  (r.vat_classification IN ('Zero-rated','VAT-exempt') AND (patch->>'vat_rate')::numeric<>0)) THEN
  patch:=patch||jsonb_build_object('vat_classification',NULL);
 END IF;
 effective:=to_jsonb(r)||patch;
 IF effective->>'vat_classification' IS NOT NULL AND (
  effective->>'vat_rate' IS NULL OR
  ((effective->>'vat_classification')='VATable' AND (effective->>'vat_rate')::numeric<=0) OR
  ((effective->>'vat_classification') IN ('Zero-rated','VAT-exempt') AND (effective->>'vat_rate')::numeric<>0))
 THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_VAT_CLASSIFICATION' USING ERRCODE='22023'; END IF;
 IF (patch ? 'po_date' OR patch ? 'delivery_date')
 AND effective->>'po_date' IS NOT NULL AND effective->>'delivery_date' IS NOT NULL
 AND (effective->>'delivery_date')::date < (effective->>'po_date')::date
 THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_DELIVERY_DATE' USING ERRCODE='22023'; END IF;
 INSERT INTO public.order_intake_legacy_lifecycle(order_id,workspace_id,status,archived,revision,status_updated_at,updated_at,detail_overrides)
 VALUES(p_id,w,r.status,r.archived,r.revision+1,r.status_updated_at,transaction_timestamp(),patch)
 ON CONFLICT(order_id) DO UPDATE SET detail_overrides=order_intake_legacy_lifecycle.detail_overrides||excluded.detail_overrides,
 revision=excluded.revision,updated_at=excluded.updated_at;
 PERFORM public.oi05a_record_event(w,p_id,'legacy',r.po_number,effective->>'account_manager',r.revision+1,
 'ORDER_UPDATED','Historical order details corrected (original import retained)',r.status,false);
 SELECT * INTO r FROM public.order_intake_operational_registry WHERE id=p_id AND workspace_id=w AND record_kind='legacy';
 RETURN r;
END $function$;
COMMIT;
