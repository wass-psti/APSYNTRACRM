-- CP-OI-UI-01B.1 candidate: rehearse before registering or activating a migration.
BEGIN;
SET LOCAL lock_timeout='5s';
ALTER TABLE public.order_intake_legacy_lifecycle ADD COLUMN detail_overrides jsonb NOT NULL DEFAULT '{}'::jsonb
 CHECK (jsonb_typeof(detail_overrides)='object');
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
 (b.record_kind='legacy') AS historical_details_editable
FROM public.order_intake_registry b LEFT JOIN public.order_intake_legacy_lifecycle o
 ON b.record_kind='legacy' AND o.order_id=b.id AND o.workspace_id=b.workspace_id;

-- Same mutation authority, source row lock and revision as lifecycle updates.
CREATE FUNCTION public.order_intake_legacy_update_details(p_id uuid,p_expected_revision integer,p_patch jsonb)
RETURNS public.order_intake_operational_registry
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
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
  IF k NOT IN ('client_name','po_date','date_received','delivery_date','currency','po_amount','vat_rate','vat_exclusive_amount','vat_amount','procurement_expenses','gross_profit','company','industry','account_manager','buyer_in_charge','end_user_in_charge','notes') OR jsonb_typeof(v) NOT IN ('string','null')
  THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_FIELD' USING ERRCODE='22023'; END IF;
  s:=v #>> '{}';
  IF v='null'::jsonb THEN s:=NULL; END IF;
  IF s IS NOT NULL THEN
   IF btrim(s)='' THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_FIELD' USING ERRCODE='22023'; END IF;
   IF k IN ('po_date','date_received','delivery_date') THEN
    IF s !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char(s::date,'YYYY-MM-DD')<>s
    THEN RAISE EXCEPTION 'ORDER_INTAKE_INVALID_DATE' USING ERRCODE='22023'; END IF;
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
 effective:=to_jsonb(r)||patch;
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
END $$;
REVOKE ALL ON FUNCTION public.order_intake_legacy_update_details(uuid,integer,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.order_intake_legacy_update_details(uuid,integer,jsonb) TO authenticated;
COMMIT;
