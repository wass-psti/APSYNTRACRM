-- CP-INV-CRM-04A disposable candidate. Do not apply in production.
BEGIN;
CREATE TABLE inventory.purchase_orders (
  workspace_id uuid NOT NULL, id uuid NOT NULL,
  company_code text NOT NULL CHECK(company_code IN ('WASS','PSTI')),
  supplier_id uuid NOT NULL, supplier_name text NOT NULL,
  supplier_po_id uuid,
  order_number text NOT NULL CHECK(length(btrim(order_number)) BETWEEN 1 AND 120),
  currency text NOT NULL CHECK(currency IN ('PHP','USD','EUR','JPY','SGD','GBP','AUD','CNY')),
  order_date date NOT NULL, expected_date date NOT NULL CHECK(expected_date>=order_date),
  status text NOT NULL CHECK(status IN ('draft','submitted','confirmed','partially_received','received','cancelled')),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_by uuid NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code) REFERENCES public.frt_companies(workspace_id,code),
  FOREIGN KEY(workspace_id,supplier_id) REFERENCES inventory.suppliers(workspace_id,id),
  FOREIGN KEY(supplier_po_id) REFERENCES public.work_board_items(id)
);
CREATE UNIQUE INDEX inventory_purchase_number ON inventory.purchase_orders(workspace_id,company_code,lower(btrim(order_number)));
CREATE UNIQUE INDEX inventory_purchase_source ON inventory.purchase_orders(workspace_id,supplier_po_id) WHERE supplier_po_id IS NOT NULL;
CREATE TABLE inventory.purchase_lines (
  workspace_id uuid NOT NULL, order_id uuid NOT NULL, company_code text NOT NULL, id uuid NOT NULL,
  line_number integer NOT NULL CHECK(line_number BETWEEN 1 AND 50),
  item_id uuid NOT NULL, location_id uuid NOT NULL, unit_id uuid NOT NULL,
  quantity numeric(18,3) NOT NULL CHECK(quantity>0 AND quantity<>'NaN'::numeric),
  received numeric(18,3) NOT NULL DEFAULT 0 CHECK(received>=0 AND received<=quantity),
  unit_price numeric(18,4) NOT NULL CHECK(unit_price>=0 AND unit_price<>'NaN'::numeric),
  PRIMARY KEY(workspace_id,order_id,id), UNIQUE(workspace_id,order_id,line_number),
  FOREIGN KEY(workspace_id,company_code,order_id) REFERENCES inventory.purchase_orders(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code,item_id) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code,location_id) REFERENCES inventory.locations(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,unit_id) REFERENCES inventory.units(workspace_id,id)
);
CREATE INDEX inventory_purchase_item ON inventory.purchase_lines(workspace_id,item_id);
CREATE TABLE inventory.purchase_receipts (
  workspace_id uuid NOT NULL, order_id uuid NOT NULL, command_id uuid NOT NULL,
  delivery_reference text NOT NULL CHECK(length(btrim(delivery_reference)) BETWEEN 1 AND 120),
  actor_id uuid NOT NULL, received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,order_id,command_id),
  FOREIGN KEY(workspace_id,order_id) REFERENCES inventory.purchase_orders(workspace_id,id),
  FOREIGN KEY(workspace_id,command_id) REFERENCES inventory.transaction_commands(workspace_id,command_id)
);
CREATE UNIQUE INDEX inventory_purchase_receipt_ref ON inventory.purchase_receipts(workspace_id,order_id,lower(btrim(delivery_reference)));
CREATE TABLE inventory.purchase_receipt_lines (
  workspace_id uuid NOT NULL, order_id uuid NOT NULL, command_id uuid NOT NULL, line_id uuid NOT NULL,
  quantity numeric(18,3) NOT NULL CHECK(quantity>0 AND quantity<>'NaN'::numeric),
  PRIMARY KEY(workspace_id,order_id,command_id,line_id),
  FOREIGN KEY(workspace_id,order_id,command_id) REFERENCES inventory.purchase_receipts(workspace_id,order_id,command_id),
  FOREIGN KEY(workspace_id,order_id,line_id) REFERENCES inventory.purchase_lines(workspace_id,order_id,id)
);
ALTER TABLE inventory.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.purchase_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.purchase_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.purchase_receipt_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inventory.purchase_orders,inventory.purchase_lines,inventory.purchase_receipts,inventory.purchase_receipt_lines FROM PUBLIC,anon,authenticated,service_role;

-- Never infer a supplier identity from text alone. Reuse the existing
-- MRH source-board access and exact supplier match, including active record.
CREATE FUNCTION inventory.require_purchase_source(w uuid,source_id uuid,supplier text,approved boolean) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF source_id IS NULL THEN RETURN; END IF;
  IF NOT private.mrh_procurement_supplier_source(w,source_id,supplier) THEN
    RAISE EXCEPTION 'Supplier PO unavailable or mismatched' USING ERRCODE='42501';
  END IF;
  IF approved AND NOT EXISTS(
    SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_columns c ON c.id=v.column_id
    WHERE v.item_id=source_id AND c.board_id='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51'
      AND c.name='Approval Status' AND v.value=to_jsonb('✅ Approved'::text)) THEN
    RAISE EXCEPTION 'Supplier purchase order is not approved' USING ERRCODE='PT409';
  END IF;
END;
$$;

-- Source identities are not exposed by Inventory; use the existing source-board
-- read contract for details. Stored receipts are safe to replay after access changes.
CREATE FUNCTION inventory.purchase_record(w uuid,p uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT (to_jsonb(o)-'supplier_po_id')||jsonb_build_object('source_linked',o.supplier_po_id IS NOT NULL,'version',o.version::text,
   'lines',coalesce((SELECT jsonb_agg(to_jsonb(l)||jsonb_build_object('quantity',l.quantity::text,
     'received',l.received::text,'unit_price',l.unit_price::text) ORDER BY l.line_number)
     FROM inventory.purchase_lines l WHERE l.workspace_id=w AND l.order_id=p),'[]'::jsonb))
 FROM inventory.purchase_orders o WHERE o.workspace_id=w AND o.id=p;
$$;

CREATE FUNCTION public.inventory_purchase_command_v1(p_workspace_id uuid,p_command_id uuid,p_id uuid,
  p_action text,p_expected_version bigint,p_record jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  a uuid; o inventory.purchase_orders%ROWTYPE; l inventory.purchase_lines%ROWTYPE;
  command_receipt jsonb; line jsonb; amount numeric; price numeric; unit uuid; n integer;
  next_status text; delivery text;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','edit','submit','confirm','cancel','receive')
    OR jsonb_typeof(p_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid purchase command' USING ERRCODE='22023';
  END IF;
  command_receipt:=inventory.claim_document_command(p_workspace_id,p_command_id,a,
    jsonb_build_object('operation','purchase','id',p_id,'action',p_action,'version',p_expected_version,'record',p_record));
  IF command_receipt IS NOT NULL THEN RETURN command_receipt; END IF;

  IF p_action='create' THEN
    IF p_expected_version IS NOT NULL THEN RAISE EXCEPTION 'Invalid create version' USING ERRCODE='22023'; END IF;
    o.workspace_id:=p_workspace_id; o.id:=p_id; o.status:='draft';
    o.company_code:=p_record->>'company_code';
    o.supplier_id:=(p_record->>'supplier_id')::uuid;
    o.supplier_po_id:=(p_record->>'supplier_po_id')::uuid;
    SELECT s.name INTO o.supplier_name FROM inventory.suppliers s WHERE s.workspace_id=p_workspace_id AND s.id=o.supplier_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Supplier unavailable' USING ERRCODE='22023'; END IF;
    PERFORM inventory.require_purchase_source(p_workspace_id,o.supplier_po_id,o.supplier_name,false);
    INSERT INTO inventory.purchase_orders(workspace_id,id,company_code,supplier_id,supplier_name,supplier_po_id,
      order_number,currency,order_date,expected_date,status,created_by,updated_by)
      VALUES(p_workspace_id,p_id,o.company_code,o.supplier_id,o.supplier_name,o.supplier_po_id,
        btrim(p_record->>'order_number'),p_record->>'currency',(p_record->>'order_date')::date,
        (p_record->>'expected_date')::date,'draft',a,a) RETURNING * INTO o;
  ELSE
    SELECT * INTO o FROM inventory.purchase_orders x WHERE x.workspace_id=p_workspace_id AND x.id=p_id FOR UPDATE;
    IF NOT FOUND OR o.version IS DISTINCT FROM p_expected_version THEN
      RAISE EXCEPTION 'Purchase changed or unavailable' USING ERRCODE='PT409';
    END IF;
  END IF;

  IF p_action IN ('create','edit') THEN
    IF o.status<>'draft' OR jsonb_typeof(p_record->'lines') IS DISTINCT FROM 'array'
      OR (p_record-array['company_code','supplier_id','supplier_po_id','order_number','currency','order_date','expected_date','lines'])<>'{}'::jsonb THEN
      RAISE EXCEPTION 'Invalid draft purchase' USING ERRCODE='22023';
    END IF;
    n:=jsonb_array_length(p_record->'lines');
    IF n NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'Enter 1 to 50 purchase lines' USING ERRCODE='22023'; END IF;
    IF p_action='edit' THEN
      IF p_record->>'company_code' IS DISTINCT FROM o.company_code OR (p_record->>'supplier_id')::uuid IS DISTINCT FROM o.supplier_id
        OR (p_record ? 'supplier_po_id' AND (p_record->>'supplier_po_id')::uuid IS DISTINCT FROM o.supplier_po_id) THEN
        RAISE EXCEPTION 'Purchase company and supplier identity are immutable' USING ERRCODE='22023';
      END IF;
      PERFORM inventory.require_purchase_source(p_workspace_id,o.supplier_po_id,o.supplier_name,false);
      UPDATE inventory.purchase_orders x SET order_number=btrim(p_record->>'order_number'),currency=p_record->>'currency',
        order_date=(p_record->>'order_date')::date,expected_date=(p_record->>'expected_date')::date
        WHERE x.workspace_id=p_workspace_id AND x.id=p_id;
      DELETE FROM inventory.purchase_lines x WHERE x.workspace_id=p_workspace_id AND x.order_id=p_id;
    END IF;
    PERFORM i.id FROM inventory.items i WHERE i.workspace_id=p_workspace_id
      AND i.id IN (SELECT (x->>'item_id')::uuid FROM jsonb_array_elements(p_record->'lines') x)
      ORDER BY i.id FOR UPDATE;
    n:=0;
    FOR line IN SELECT x FROM jsonb_array_elements(p_record->'lines') x LOOP
      n:=n+1;
      IF jsonb_typeof(line) IS DISTINCT FROM 'object' OR (line-array['item_id','location_id','quantity','unit_price'])<>'{}'::jsonb THEN
        RAISE EXCEPTION 'Invalid purchase line' USING ERRCODE='22023';
      END IF;
      amount:=inventory.positive_quantity((line->>'quantity')::numeric);
      price:=(line->>'unit_price')::numeric;
      IF price IS NULL OR price::text IN ('NaN','Infinity','-Infinity') OR price<0 OR price>=100000000000000 OR price<>round(price,4) THEN
        RAISE EXCEPTION 'Invalid unit price' USING ERRCODE='22023';
      END IF;
      SELECT i.unit_id INTO unit FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.company_code=o.company_code
        AND i.id=(line->>'item_id')::uuid AND i.archived_at IS NULL;
      IF NOT FOUND THEN RAISE EXCEPTION 'Active company item required' USING ERRCODE='22023'; END IF;
      INSERT INTO inventory.purchase_lines(workspace_id,order_id,company_code,id,line_number,item_id,location_id,unit_id,quantity,unit_price)
        VALUES(p_workspace_id,p_id,o.company_code,gen_random_uuid(),n,(line->>'item_id')::uuid,(line->>'location_id')::uuid,unit,amount,price);
    END LOOP;
    next_status:='draft';
  ELSIF p_action='receive' THEN
    IF o.status NOT IN ('confirmed','partially_received') OR jsonb_typeof(p_record->'lines') IS DISTINCT FROM 'array'
      OR (p_record-array['delivery_reference','lines'])<>'{}'::jsonb THEN
      RAISE EXCEPTION 'Purchase is not available for receiving' USING ERRCODE='PT409';
    END IF;
    n:=jsonb_array_length(p_record->'lines'); delivery:=btrim(p_record->>'delivery_reference');
    IF n NOT BETWEEN 1 AND 50 OR delivery IS NULL OR length(delivery) NOT BETWEEN 1 AND 120 THEN
      RAISE EXCEPTION 'Delivery reference and receiving lines required' USING ERRCODE='22023';
    END IF;
    -- Header lock serializes concurrent receipt attempts. Lock every item in
    -- stable order before invoking the certified transaction kernel.
    PERFORM i.id FROM inventory.items i WHERE i.workspace_id=p_workspace_id
      AND i.id IN (SELECT x.item_id FROM inventory.purchase_lines x WHERE x.workspace_id=p_workspace_id AND x.order_id=p_id)
      ORDER BY i.id FOR UPDATE;
    INSERT INTO inventory.purchase_receipts(workspace_id,order_id,command_id,delivery_reference,actor_id)
      VALUES(p_workspace_id,p_id,p_command_id,delivery,a);
    FOR line IN SELECT x FROM jsonb_array_elements(p_record->'lines') x LOOP
      IF jsonb_typeof(line) IS DISTINCT FROM 'object' OR (line-array['line_id','quantity'])<>'{}'::jsonb THEN
        RAISE EXCEPTION 'Invalid receipt line' USING ERRCODE='22023';
      END IF;
      amount:=inventory.positive_quantity((line->>'quantity')::numeric);
      SELECT * INTO l FROM inventory.purchase_lines x WHERE x.workspace_id=p_workspace_id AND x.order_id=p_id
        AND x.id=(line->>'line_id')::uuid FOR UPDATE;
      IF NOT FOUND OR amount>l.quantity-l.received THEN
        RAISE EXCEPTION 'Receipt exceeds outstanding purchase quantity' USING ERRCODE='PT409';
      END IF;
      IF NOT EXISTS(SELECT 1 FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.id=l.item_id
        AND i.company_code=o.company_code AND i.archived_at IS NULL AND i.unit_id=l.unit_id) THEN
        RAISE EXCEPTION 'Purchase item or unit changed' USING ERRCODE='PT409';
      END IF;
      INSERT INTO inventory.purchase_receipt_lines(workspace_id,order_id,command_id,line_id,quantity)
        VALUES(p_workspace_id,p_id,p_command_id,l.id,amount);
      PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,o.company_code,l.item_id,l.location_id,
        amount,0,'Purchase receipt',p_id::text);
      UPDATE inventory.purchase_lines x SET received=x.received+amount
        WHERE x.workspace_id=p_workspace_id AND x.order_id=p_id AND x.id=l.id;
    END LOOP;
    SELECT CASE WHEN bool_and(x.received=x.quantity) THEN 'received' ELSE 'partially_received' END INTO next_status
      FROM inventory.purchase_lines x WHERE x.workspace_id=p_workspace_id AND x.order_id=p_id;
  ELSE
    IF p_record<>'{}'::jsonb THEN RAISE EXCEPTION 'Unexpected purchase action data' USING ERRCODE='22023'; END IF;
    CASE
      WHEN p_action='submit' AND o.status='draft' THEN next_status:='submitted';
      WHEN p_action='confirm' AND o.status='submitted' THEN
        PERFORM inventory.require_purchase_source(p_workspace_id,o.supplier_po_id,o.supplier_name,true);
        next_status:='confirmed';
      WHEN p_action='cancel' AND o.status IN ('draft','submitted','confirmed') THEN next_status:='cancelled';
      ELSE RAISE EXCEPTION 'Invalid purchase transition' USING ERRCODE='PT409';
    END CASE;
  END IF;
  IF p_action<>'create' THEN
    UPDATE inventory.purchase_orders x SET status=next_status,version=x.version+1,updated_by=a,updated_at=clock_timestamp()
      WHERE x.workspace_id=p_workspace_id AND x.id=p_id;
  END IF;
  command_receipt:=jsonb_build_object('contract','inventory-purchase-v1','workspaceId',p_workspace_id,'actorId',a,
    'commandId',p_command_id,'record',inventory.purchase_record(p_workspace_id,p_id));
  UPDATE inventory.transaction_commands x SET receipt=command_receipt WHERE x.workspace_id=p_workspace_id AND x.command_id=p_command_id;
  RETURN command_receipt;
END;
$$;

CREATE FUNCTION public.inventory_purchases_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL,
  p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; page jsonb; n integer; cursor_id uuid;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI')) OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid purchase filter' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(inventory.purchase_record(p_workspace_id,o.id) ORDER BY o.id),'[]'::jsonb),count(*) INTO page,n
    FROM (SELECT x.id FROM inventory.purchase_orders x WHERE x.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR x.company_code=p_company_code)
      AND (p_after_id IS NULL OR x.id>p_after_id) ORDER BY x.id LIMIT p_limit+1) o;
  IF n>p_limit THEN cursor_id:=(page->(p_limit-1)->>'id')::uuid;page:=page-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-purchases-v1','workspaceId',p_workspace_id,'actorId',a,'records',page,'nextCursor',cursor_id);
END;
$$;

CREATE FUNCTION inventory.guard_open_purchases() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF (NEW.unit_id IS DISTINCT FROM OLD.unit_id OR (OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL))
    AND EXISTS(SELECT 1 FROM inventory.purchase_lines l JOIN inventory.purchase_orders o ON o.workspace_id=l.workspace_id AND o.id=l.order_id
      WHERE l.workspace_id=OLD.workspace_id AND l.item_id=OLD.id AND l.received<l.quantity AND o.status NOT IN ('received','cancelled')) THEN
    RAISE EXCEPTION 'Item has outstanding purchase obligations' USING ERRCODE='PT409';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_guard_open_purchases BEFORE UPDATE OF archived_at,unit_id ON inventory.items
  FOR EACH ROW EXECUTE FUNCTION inventory.guard_open_purchases();

REVOKE ALL ON FUNCTION inventory.require_purchase_source(uuid,uuid,text,boolean),inventory.purchase_record(uuid,uuid),
  inventory.guard_open_purchases() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.inventory_purchase_command_v1(uuid,uuid,uuid,text,bigint,jsonb),
  public.inventory_purchases_v1(uuid,text,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_purchase_command_v1(uuid,uuid,uuid,text,bigint,jsonb),
  public.inventory_purchases_v1(uuid,text,uuid,integer) TO authenticated;
-- Bounded label lookup includes archived items without exposing them as
-- operational choices or forcing a full master-data scan on the dashboard.
CREATE FUNCTION public.inventory_item_labels_v1(p_workspace_id uuid,p_item_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rows jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_item_ids IS NULL OR cardinality(p_item_ids)>100 OR array_position(p_item_ids,NULL::uuid) IS NOT NULL THEN
    RAISE EXCEPTION 'Invalid item label request' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',i.id,'company_code',i.company_code,'sku',i.sku,'name',i.name) ORDER BY i.id),'[]'::jsonb)
    INTO rows FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.id=ANY(p_item_ids);
  RETURN jsonb_build_object('contract','inventory-item-labels-v1','workspaceId',p_workspace_id,'actorId',a,'records',rows);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_item_labels_v1(uuid,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_item_labels_v1(uuid,uuid[]) TO authenticated;

-- Supplier PO choices use existing source access. No customer PO is eligible.
CREATE FUNCTION public.inventory_purchase_sources_v1(p_workspace_id uuid,p_supplier_id uuid,p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; supplier text; rows jsonb; n integer; cursor_id uuid;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid source page' USING ERRCODE='22023'; END IF;
  SELECT s.name INTO supplier FROM inventory.suppliers s WHERE s.workspace_id=p_workspace_id AND s.id=p_supplier_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Supplier unavailable' USING ERRCODE='22023'; END IF;
  IF NOT coalesce(public.work_board_access('aa0d8acb-5f0e-4628-b0b4-76ef369b9f51','view'),false) THEN
    RETURN jsonb_build_object('contract','inventory-purchase-sources-v1','workspaceId',p_workspace_id,'actorId',a,
      'supplierId',p_supplier_id,'sourceAvailable',false,'records','[]'::jsonb,'nextCursor',null);
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id),'[]'::jsonb),count(*) INTO rows,n FROM (
    SELECT i.id,i.title,EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_columns c ON c.id=v.column_id
      WHERE v.item_id=i.id AND c.board_id=i.board_id AND c.name='Approval Status' AND v.value=to_jsonb('✅ Approved'::text)) AS approved,
      EXISTS(SELECT 1 FROM inventory.purchase_orders o WHERE o.workspace_id=p_workspace_id AND o.supplier_po_id=i.id) AS linked
    FROM public.work_board_items i WHERE i.board_id='aa0d8acb-5f0e-4628-b0b4-76ef369b9f51'
      AND (p_after_id IS NULL OR i.id>p_after_id) AND private.mrh_procurement_supplier_source(p_workspace_id,i.id,supplier)
      ORDER BY i.id LIMIT p_limit+1) x;
  IF n>p_limit THEN cursor_id:=(rows->(p_limit-1)->>'id')::uuid;rows:=rows-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-purchase-sources-v1','workspaceId',p_workspace_id,'actorId',a,
    'supplierId',p_supplier_id,'sourceAvailable',true,'records',rows,'nextCursor',cursor_id);
END;
$$;

CREATE FUNCTION public.inventory_purchase_history_v1(p_workspace_id uuid,p_id uuid,p_before_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rows jsonb; n integer; cursor_id uuid;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR NOT EXISTS(SELECT 1 FROM inventory.purchase_orders o
    WHERE o.workspace_id=p_workspace_id AND o.id=p_id) THEN RAISE EXCEPTION 'Invalid purchase history request' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('lines',
    (SELECT jsonb_agg(jsonb_build_object('line_id',l.line_id,'quantity',l.quantity::text) ORDER BY l.line_id)
      FROM inventory.purchase_receipt_lines l WHERE l.workspace_id=r.workspace_id AND l.order_id=r.order_id AND l.command_id=r.command_id))
    ORDER BY r.command_id DESC),'[]'::jsonb),count(*) INTO rows,n FROM (
    SELECT * FROM inventory.purchase_receipts x WHERE x.workspace_id=p_workspace_id AND x.order_id=p_id
      AND (p_before_id IS NULL OR x.command_id<p_before_id) ORDER BY x.command_id DESC LIMIT p_limit+1) r;
  IF n>p_limit THEN cursor_id:=(rows->(p_limit-1)->>'command_id')::uuid;rows:=rows-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-purchase-history-v1','workspaceId',p_workspace_id,'actorId',a,
    'orderId',p_id,'records',rows,'nextCursor',cursor_id);
END;
$$;

CREATE FUNCTION public.inventory_purchase_metrics_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; summary jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI') THEN RAISE EXCEPTION 'Invalid purchase company' USING ERRCODE='22023'; END IF;
  SELECT jsonb_build_object('openOrders',count(*) FILTER(WHERE o.status IN ('submitted','confirmed','partially_received')),
    'awaitingConfirmation',count(*) FILTER(WHERE o.status='submitted'),'receivingOrders',count(*) FILTER(WHERE o.status IN ('confirmed','partially_received')),
    'overdueOrders',count(*) FILTER(WHERE o.status IN ('confirmed','partially_received') AND o.expected_date<(now() AT TIME ZONE 'Asia/Manila')::date))
    INTO summary FROM inventory.purchase_orders o WHERE o.workspace_id=p_workspace_id AND (p_company_code IS NULL OR o.company_code=p_company_code);
  RETURN jsonb_build_object('contract','inventory-purchase-metrics-v1','workspaceId',p_workspace_id,'actorId',a,'companyCode',p_company_code,
    'summary',summary,'incomingItems',(SELECT count(DISTINCT l.item_id) FROM inventory.purchase_lines l
      JOIN inventory.purchase_orders o ON o.workspace_id=l.workspace_id AND o.id=l.order_id
      WHERE o.workspace_id=p_workspace_id AND o.status IN ('confirmed','partially_received') AND l.received<l.quantity
      AND (p_company_code IS NULL OR o.company_code=p_company_code)));
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_purchase_sources_v1(uuid,uuid,uuid,integer),public.inventory_purchase_history_v1(uuid,uuid,uuid,integer),
  public.inventory_purchase_metrics_v1(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_purchase_sources_v1(uuid,uuid,uuid,integer),public.inventory_purchase_history_v1(uuid,uuid,uuid,integer),
  public.inventory_purchase_metrics_v1(uuid,text) TO authenticated;

COMMIT;
