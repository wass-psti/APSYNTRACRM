-- CP-INV-CRM-05A reports, traceable receipt costs, physical counts and identifier tools.
-- Original purchase-currency snapshots are not functional-currency valuation.
BEGIN;
-- Additive physical counts. No alteration to certified movement functions.
CREATE TABLE inventory.stocktakes (
  workspace_id uuid NOT NULL, command_id uuid NOT NULL,
  company_code text NOT NULL CHECK(company_code IN ('WASS','PSTI')),
  item_id uuid NOT NULL, location_id uuid NOT NULL, unit_id uuid NOT NULL,
  actor_id uuid NOT NULL, observed_version bigint NOT NULL CHECK(observed_version>=0),
  observed_quantity numeric(18,3) NOT NULL CHECK(observed_quantity>=0 AND observed_quantity<>'NaN'::numeric),
  counted_quantity numeric(18,3) NOT NULL CHECK(counted_quantity>=0 AND counted_quantity<>'NaN'::numeric),
  adjustment numeric(18,3) GENERATED ALWAYS AS (counted_quantity-observed_quantity) STORED,
  movement_id bigint REFERENCES inventory.stock_movements(id),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 400),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,command_id),
  UNIQUE(movement_id),
  FOREIGN KEY(workspace_id,command_id) REFERENCES inventory.transaction_commands(workspace_id,command_id),
  FOREIGN KEY(workspace_id,company_code,item_id) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code,location_id) REFERENCES inventory.locations(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,unit_id) REFERENCES inventory.units(workspace_id,id),
  CHECK((counted_quantity=observed_quantity)=(movement_id IS NULL))
);
ALTER TABLE inventory.stocktakes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE inventory.stocktakes FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX inventory_stocktakes_item ON inventory.stocktakes(workspace_id,company_code,item_id,created_at);

CREATE FUNCTION public.inventory_stocktake_command_v1(p_workspace_id uuid,p_command_id uuid,p_company_code text,
  p_item_id uuid,p_location_id uuid,p_unit_id uuid,p_expected_version bigint,p_counted numeric,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; result jsonb; i inventory.items%ROWTYPE; b inventory.stock_balances%ROWTYPE;
  observed numeric(18,3):=0; reserved numeric(18,3):=0; v bigint:=0;
  delta numeric(18,3); movement jsonb; movement_id bigint; next_version bigint;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NULL OR p_company_code NOT IN ('WASS','PSTI') OR p_item_id IS NULL OR p_location_id IS NULL
    OR p_unit_id IS NULL OR p_expected_version IS NULL OR p_expected_version<0
    OR p_counted IS NULL OR p_counted::text IN ('NaN','Infinity','-Infinity')
    OR p_counted<0 OR p_counted>=1000000000000000 OR p_counted<>round(p_counted,3)
    OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 400 THEN
    RAISE EXCEPTION 'Invalid physical count' USING ERRCODE='22023';
  END IF;
  result:=inventory.claim_document_command(p_workspace_id,p_command_id,a,
    jsonb_build_object('operation','stocktake','company',p_company_code,'item',p_item_id,'location',p_location_id,
      'unit',p_unit_id,'version',p_expected_version,'counted',p_counted,'reason',btrim(p_reason)));
  IF result IS NOT NULL THEN RETURN result; END IF;
  SELECT * INTO i FROM inventory.items x WHERE x.workspace_id=p_workspace_id AND x.company_code=p_company_code
    AND x.id=p_item_id FOR UPDATE;
  IF NOT FOUND OR i.archived_at IS NOT NULL OR i.unit_id IS DISTINCT FROM p_unit_id THEN
    RAISE EXCEPTION 'Item or unit changed since count observation' USING ERRCODE='PT409';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM inventory.locations l WHERE l.workspace_id=p_workspace_id AND l.company_code=p_company_code AND l.id=p_location_id) THEN
    RAISE EXCEPTION 'Location unavailable for company' USING ERRCODE='22023';
  END IF;
  SELECT * INTO b FROM inventory.stock_balances x WHERE x.workspace_id=p_workspace_id AND x.company_code=p_company_code
    AND x.item_id=p_item_id AND x.location_id=p_location_id FOR UPDATE;
  IF FOUND THEN observed:=b.on_hand;reserved:=b.reserved;v:=b.version; END IF;
  IF v<>p_expected_version THEN RAISE EXCEPTION 'Stock balance changed since count observation' USING ERRCODE='PT409'; END IF;
  IF p_counted<reserved THEN RAISE EXCEPTION 'Physical count is below reserved stock' USING ERRCODE='PT409'; END IF;
  delta:=p_counted-observed;next_version:=v;
  IF delta<>0 THEN
    -- Fresh child identity avoids overloading the parent stocktake receipt.
    movement:=public.inventory_post_movement_v1(p_workspace_id,gen_random_uuid(),p_company_code,p_item_id,p_location_id,
      'adjust',delta,'Physical count: '||btrim(p_reason),p_command_id::text);
    movement_id:=(movement->>'movementId')::bigint;
    next_version:=(movement->>'version')::bigint;
  END IF;
  INSERT INTO inventory.stocktakes(workspace_id,command_id,company_code,item_id,location_id,unit_id,actor_id,
    observed_version,observed_quantity,counted_quantity,movement_id,reason)
    VALUES(p_workspace_id,p_command_id,p_company_code,p_item_id,p_location_id,p_unit_id,a,v,observed,p_counted,movement_id,btrim(p_reason));
  result:=jsonb_build_object('contract','inventory-stocktake-v1','workspaceId',p_workspace_id,'actorId',a,
    'commandId',p_command_id,'companyCode',p_company_code,'itemId',p_item_id,'locationId',p_location_id,'unitId',p_unit_id,
    'observed',observed::text,'counted',p_counted::numeric(18,3)::text,'adjustment',delta::text,
    'observedVersion',v::text,'version',next_version::text,'movementId',movement_id::text);
  UPDATE inventory.transaction_commands x SET receipt=result WHERE x.workspace_id=p_workspace_id AND x.command_id=p_command_id;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_stocktake_command_v1(uuid,uuid,text,uuid,uuid,uuid,bigint,numeric,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_stocktake_command_v1(uuid,uuid,text,uuid,uuid,uuid,bigint,numeric,text) TO authenticated;

-- Optional item policies supplement, never overwrite, existing minimum stock.
CREATE TABLE inventory.replenishment_policies (
  workspace_id uuid NOT NULL, company_code text NOT NULL, item_id uuid NOT NULL, unit_id uuid NOT NULL,
  reorder_quantity numeric(18,3), maximum_quantity numeric(18,3),
  version bigint NOT NULL CHECK(version>0), updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,company_code,item_id),
  FOREIGN KEY(workspace_id,company_code,item_id) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,unit_id) REFERENCES inventory.units(workspace_id,id),
  CHECK((reorder_quantity IS NULL)=(maximum_quantity IS NULL)),
  CHECK(reorder_quantity>=0 AND maximum_quantity>=reorder_quantity AND reorder_quantity<>'NaN'::numeric AND maximum_quantity<>'NaN'::numeric)
);
ALTER TABLE inventory.replenishment_policies ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE inventory.replenishment_policies FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.inventory_replenishment_policy_v1(p_workspace_id uuid,p_company_code text,p_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; i inventory.items%ROWTYPE; p inventory.replenishment_policies%ROWTYPE;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  SELECT * INTO i FROM inventory.items x WHERE x.workspace_id=p_workspace_id AND x.company_code=p_company_code AND x.id=p_item_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item unavailable' USING ERRCODE='PT409'; END IF;
  SELECT * INTO p FROM inventory.replenishment_policies x WHERE x.workspace_id=p_workspace_id AND x.company_code=p_company_code AND x.item_id=p_item_id;
  RETURN jsonb_build_object('contract','inventory-replenishment-policy-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',i.company_code,'itemId',i.id,'itemVersion',i.version::text,'unitId',i.unit_id,'minimum',i.minimum_quantity::text,
    'version',coalesce(p.version,0)::text,'reorder',p.reorder_quantity::text,'maximum',p.maximum_quantity::text,
    'valid',coalesce(p.unit_id=i.unit_id AND p.reorder_quantity>=i.minimum_quantity,false),'archived',i.archived_at IS NOT NULL);
END;
$$;

CREATE FUNCTION public.inventory_set_replenishment_policy_v1(p_workspace_id uuid,p_command_id uuid,p_company_code text,
  p_item_id uuid,p_expected_item_version bigint,p_expected_policy_version bigint,p_reorder numeric,p_maximum numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; i inventory.items%ROWTYPE; p inventory.replenishment_policies%ROWTYPE; result jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NULL OR p_company_code NOT IN ('WASS','PSTI') OR p_item_id IS NULL
    OR p_expected_item_version IS NULL OR p_expected_item_version<=0 OR p_expected_policy_version IS NULL OR p_expected_policy_version<0
    OR (p_reorder IS NULL)<>(p_maximum IS NULL) OR (p_reorder IS NOT NULL AND (
      p_reorder::text IN ('NaN','Infinity','-Infinity') OR p_maximum::text IN ('NaN','Infinity','-Infinity')
      OR p_reorder<0 OR p_maximum<p_reorder OR p_maximum>=1000000000000000 OR p_reorder<>round(p_reorder,3) OR p_maximum<>round(p_maximum,3))) THEN
    RAISE EXCEPTION 'Invalid replenishment policy' USING ERRCODE='22023';
  END IF;
  result:=inventory.claim_document_command(p_workspace_id,p_command_id,a,jsonb_build_object('operation','replenishment-policy',
    'company',p_company_code,'item',p_item_id,'itemVersion',p_expected_item_version,'policyVersion',p_expected_policy_version,'reorder',p_reorder,'maximum',p_maximum));
  IF result IS NOT NULL THEN RETURN result; END IF;
  SELECT * INTO i FROM inventory.items x WHERE x.workspace_id=p_workspace_id AND x.company_code=p_company_code AND x.id=p_item_id FOR UPDATE;
  IF NOT FOUND OR i.archived_at IS NOT NULL OR i.version<>p_expected_item_version THEN
    RAISE EXCEPTION 'Item changed before policy save' USING ERRCODE='PT409';
  END IF;
  IF p_reorder IS NOT NULL AND p_reorder<i.minimum_quantity THEN
    RAISE EXCEPTION 'Reorder point must not be below minimum stock' USING ERRCODE='22023';
  END IF;
  SELECT * INTO p FROM inventory.replenishment_policies x WHERE x.workspace_id=p_workspace_id AND x.company_code=p_company_code AND x.item_id=p_item_id FOR UPDATE;
  IF coalesce(p.version,0)<>p_expected_policy_version THEN RAISE EXCEPTION 'Replenishment policy changed' USING ERRCODE='PT409'; END IF;
  INSERT INTO inventory.replenishment_policies(workspace_id,company_code,item_id,unit_id,reorder_quantity,maximum_quantity,version,updated_by)
    VALUES(p_workspace_id,p_company_code,p_item_id,i.unit_id,p_reorder,p_maximum,p_expected_policy_version+1,a)
    ON CONFLICT(workspace_id,company_code,item_id) DO UPDATE SET unit_id=excluded.unit_id,reorder_quantity=excluded.reorder_quantity,
      maximum_quantity=excluded.maximum_quantity,version=excluded.version,updated_by=excluded.updated_by,updated_at=clock_timestamp();
  result:=public.inventory_replenishment_policy_v1(p_workspace_id,p_company_code,p_item_id)||jsonb_build_object('commandId',p_command_id);
  UPDATE inventory.transaction_commands x SET receipt=result WHERE x.workspace_id=p_workspace_id AND x.command_id=p_command_id;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_replenishment_policy_v1(uuid,text,uuid),
  public.inventory_set_replenishment_policy_v1(uuid,uuid,text,uuid,bigint,bigint,numeric,numeric) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_replenishment_policy_v1(uuid,text,uuid),
  public.inventory_set_replenishment_policy_v1(uuid,uuid,text,uuid,bigint,bigint,numeric,numeric) TO authenticated;

-- Preserve the exact purchase unit price and currency at each posted receipt.
-- This is an original-currency snapshot, not an FX conversion or weighted-average cost.
CREATE TABLE inventory.purchase_receipt_cost_snapshots (
  workspace_id uuid NOT NULL, order_id uuid NOT NULL, command_id uuid NOT NULL, line_id uuid NOT NULL,
  unit_price numeric(18,4) NOT NULL CHECK(unit_price>=0 AND unit_price<100000000000000 AND unit_price<>'NaN'::numeric),
  currency text NOT NULL CHECK(currency IN ('PHP','USD','EUR','JPY','SGD','GBP','AUD','CNY')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,order_id,command_id,line_id),
  FOREIGN KEY(workspace_id,order_id,command_id,line_id)
    REFERENCES inventory.purchase_receipt_lines(workspace_id,order_id,command_id,line_id)
);
ALTER TABLE inventory.purchase_receipt_cost_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE inventory.purchase_receipt_cost_snapshots FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION inventory.capture_purchase_receipt_cost_snapshot() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE price numeric(18,4); currency_code text;
BEGIN
  SELECT l.unit_price,o.currency INTO price,currency_code
  FROM inventory.purchase_lines l
  JOIN inventory.purchase_orders o ON o.workspace_id=l.workspace_id AND o.id=l.order_id
  WHERE l.workspace_id=NEW.workspace_id AND l.order_id=NEW.order_id AND l.id=NEW.line_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase receipt line cost unavailable' USING ERRCODE='PT409'; END IF;
  INSERT INTO inventory.purchase_receipt_cost_snapshots(workspace_id,order_id,command_id,line_id,unit_price,currency)
    VALUES(NEW.workspace_id,NEW.order_id,NEW.command_id,NEW.line_id,price,currency_code);
  RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_capture_purchase_receipt_cost
AFTER INSERT ON inventory.purchase_receipt_lines
FOR EACH ROW EXECUTE FUNCTION inventory.capture_purchase_receipt_cost_snapshot();

CREATE FUNCTION public.inventory_identifier_lookup_v1(p_workspace_id uuid,p_company_code text,p_value text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; matches jsonb; n integer;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI'))
    OR p_value IS NULL OR length(btrim(p_value)) NOT BETWEEN 1 AND 512 THEN
    RAISE EXCEPTION 'Invalid identifier lookup' USING ERRCODE='22023';
  END IF;
  WITH found AS (
    SELECT i.* FROM inventory.items i
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND (p_company_code IS NULL OR i.company_code=p_company_code)
      AND (lower(btrim(i.sku))=lower(btrim(p_value)) OR EXISTS(
        SELECT 1 FROM inventory.item_identifiers x WHERE x.workspace_id=i.workspace_id
          AND x.company_code=i.company_code AND x.item_id=i.id AND lower(btrim(x.value))=lower(btrim(p_value))))
    ORDER BY i.company_code,i.sku,i.id LIMIT 11
  )
  SELECT coalesce(jsonb_agg(to_jsonb(i)||jsonb_build_object('identifiers',
    coalesce((SELECT jsonb_agg(jsonb_build_object('kind',x.kind,'value',x.value) ORDER BY x.kind)
      FROM inventory.item_identifiers x WHERE x.workspace_id=i.workspace_id AND x.company_code=i.company_code AND x.item_id=i.id),'[]'::jsonb))
    ORDER BY i.company_code,i.sku,i.id),'[]'::jsonb),count(*) INTO matches,n FROM found i;
  RETURN jsonb_build_object('contract','inventory-identifier-lookup-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'records',matches,'truncated',n>10);
END;
$$;
REVOKE ALL ON FUNCTION inventory.capture_purchase_receipt_cost_snapshot() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.inventory_identifier_lookup_v1(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_identifier_lookup_v1(uuid,text,text) TO authenticated;

CREATE FUNCTION public.inventory_report_v1(
  p_workspace_id uuid,p_kind text,p_company_code text DEFAULT NULL,
  p_from date DEFAULT NULL,p_through date DEFAULT NULL,p_after text DEFAULT NULL,p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rows jsonb; n integer; cursor_key text; start_at timestamptz; end_at timestamptz;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_kind IS NULL OR p_kind NOT IN ('stock','movements','purchases','receipts','transfers','requisitions','historical','activity','categories','replenishment','stocktakes')
    OR (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI'))
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR length(coalesce(p_after,''))>160
    OR (p_from IS NOT NULL AND (p_through IS NULL OR p_from>p_through))
    OR (p_kind='historical' AND (p_through IS NULL OR p_from IS NOT NULL))
    OR (p_kind IN ('movements','activity') AND (p_from IS NULL OR p_through IS NULL))
    OR (p_kind NOT IN ('historical','movements','activity') AND (p_from IS NOT NULL OR p_through IS NOT NULL))
    OR (p_from IS NOT NULL AND (p_from<'1900-01-01' OR p_from>'9999-12-30'))
    OR (p_through IS NOT NULL AND (p_through<'1900-01-01' OR p_through>'9999-12-30')) THEN
    RAISE EXCEPTION 'Invalid Inventory report parameters' USING ERRCODE='22023';
  END IF;
  start_at:=p_from::timestamp AT TIME ZONE 'Asia/Manila';
  end_at:=(p_through+1)::timestamp AT TIME ZONE 'Asia/Manila';

  -- Report grain is explicit. Exact decimals remain strings; never sum unlike units.
  WITH report_rows AS (
    SELECT i.id::text||':'||coalesce(b.location_id::text,'none') AS key,i.company_code AS company,NULL::text AS counterparty,
      jsonb_build_array(i.sku,i.name,i.company_code,coalesce(loc.name,'No balance location'),u.name,
        coalesce(b.on_hand,0)::numeric(18,3)::text,coalesce(b.reserved,0)::numeric(18,3)::text,
        (coalesce(b.on_hand,0)-coalesce(b.reserved,0))::numeric(18,3)::text) AS cells
    FROM inventory.items i JOIN inventory.units u ON u.workspace_id=i.workspace_id AND u.id=i.unit_id
    LEFT JOIN inventory.stock_balances b ON b.workspace_id=i.workspace_id AND b.company_code=i.company_code AND b.item_id=i.id
    LEFT JOIN inventory.locations loc ON loc.workspace_id=b.workspace_id AND loc.company_code=b.company_code AND loc.id=b.location_id
    WHERE p_kind='stock' AND i.workspace_id=p_workspace_id AND i.archived_at IS NULL

    UNION ALL
    SELECT lpad(m.id::text,20,'0'),m.company_code,NULL::text,
      jsonb_build_array(m.id::text,to_char(m.created_at AT TIME ZONE 'Asia/Manila','YYYY-MM-DD HH24:MI:SS.US'),m.company_code,i.sku,i.name,loc.name,u.name,
        m.kind,m.delta::text,m.before_quantity::text,m.after_quantity::text,m.reason,m.reference)
    FROM inventory.stock_movements m JOIN inventory.items i ON i.workspace_id=m.workspace_id AND i.id=m.item_id AND i.company_code=m.company_code
    JOIN inventory.locations loc ON loc.workspace_id=m.workspace_id AND loc.id=m.location_id AND loc.company_code=m.company_code
    JOIN inventory.units u ON u.workspace_id=m.workspace_id AND u.id=m.unit_id
    WHERE p_kind='movements' AND m.workspace_id=p_workspace_id AND m.created_at>=start_at AND m.created_at<end_at

    UNION ALL
    SELECT o.id::text||':'||lpad(l.line_number::text,2,'0'),o.company_code,NULL::text,
      jsonb_build_array(o.order_number,o.company_code,o.supplier_name,o.status,o.order_date::text,o.expected_date::text,
        i.sku,i.name,loc.name,u.name,l.quantity::text,l.received::text,
        (CASE WHEN o.status IN ('received','closed_partial','cancelled') THEN 0 ELSE l.quantity-l.received END)::numeric(18,3)::text,
        (CASE WHEN o.status IN ('closed_partial','cancelled') THEN l.quantity-l.received ELSE 0 END)::numeric(18,3)::text,
        l.unit_price::text,o.currency)
    FROM inventory.purchase_orders o JOIN inventory.purchase_lines l ON l.workspace_id=o.workspace_id AND l.order_id=o.id
    JOIN inventory.items i ON i.workspace_id=l.workspace_id AND i.company_code=l.company_code AND i.id=l.item_id
    JOIN inventory.locations loc ON loc.workspace_id=l.workspace_id AND loc.company_code=l.company_code AND loc.id=l.location_id
    JOIN inventory.units u ON u.workspace_id=l.workspace_id AND u.id=l.unit_id
    WHERE p_kind='purchases' AND o.workspace_id=p_workspace_id

    UNION ALL
    SELECT r.command_id::text||':'||lpad(l.line_number::text,2,'0'),o.company_code,NULL::text,
      jsonb_build_array(o.order_number,r.delivery_reference,to_char(r.received_at AT TIME ZONE 'Asia/Manila','YYYY-MM-DD HH24:MI:SS.US'),
        o.company_code,o.supplier_name,i.sku,i.name,loc.name,u.name,rl.quantity::text,coalesce(cost.unit_price::text,'Not captured'),coalesce(cost.currency,'Not captured'))
    FROM inventory.purchase_receipts r JOIN inventory.purchase_orders o ON o.workspace_id=r.workspace_id AND o.id=r.order_id
    JOIN inventory.purchase_receipt_lines rl ON rl.workspace_id=r.workspace_id AND rl.order_id=r.order_id AND rl.command_id=r.command_id
    JOIN inventory.purchase_lines l ON l.workspace_id=rl.workspace_id AND l.order_id=rl.order_id AND l.id=rl.line_id
    LEFT JOIN inventory.purchase_receipt_cost_snapshots cost ON cost.workspace_id=rl.workspace_id AND cost.order_id=rl.order_id AND cost.command_id=rl.command_id AND cost.line_id=rl.line_id
    JOIN inventory.items i ON i.workspace_id=l.workspace_id AND i.id=l.item_id AND i.company_code=l.company_code
    JOIN inventory.locations loc ON loc.workspace_id=l.workspace_id AND loc.id=l.location_id AND loc.company_code=l.company_code
    JOIN inventory.units u ON u.workspace_id=l.workspace_id AND u.id=l.unit_id
    WHERE p_kind='receipts' AND r.workspace_id=p_workspace_id

    UNION ALL
    SELECT t.id::text,t.source_company,t.destination_company,
      jsonb_build_array(coalesce(bl.batch_id,t.id)::text,t.id::text,t.source_company,t.destination_company,si.sku,di.sku,sl.name,dl.name,t.status,u.name,
        t.quantity::text,t.received::text,(CASE WHEN t.status IN ('in_transit','partially_received') THEN t.quantity-t.received ELSE 0 END)::numeric(18,3)::text)
    FROM inventory.transfers t JOIN inventory.items si ON si.workspace_id=t.workspace_id AND si.id=t.source_item AND si.company_code=t.source_company
    JOIN inventory.items di ON di.workspace_id=t.workspace_id AND di.id=t.destination_item AND di.company_code=t.destination_company
    JOIN inventory.locations sl ON sl.workspace_id=t.workspace_id AND sl.id=t.source_location AND sl.company_code=t.source_company
    JOIN inventory.locations dl ON dl.workspace_id=t.workspace_id AND dl.id=t.destination_location AND dl.company_code=t.destination_company
    JOIN inventory.units u ON u.workspace_id=si.workspace_id AND u.id=si.unit_id
    LEFT JOIN inventory.document_batch_lines bl ON bl.workspace_id=t.workspace_id AND bl.transfer_id=t.id
    WHERE p_kind='transfers' AND t.workspace_id=p_workspace_id

    UNION ALL
    SELECT r.id::text,r.company_code,NULL::text,
      jsonb_build_array(coalesce(bl.batch_id,r.id)::text,r.id::text,r.company_code,i.sku,loc.name,r.department,r.status,u.name,
        r.quantity::text,r.issued::text,r.returned::text,(r.issued-r.returned)::text)
    FROM inventory.requisitions r JOIN inventory.items i ON i.workspace_id=r.workspace_id AND i.id=r.item_id AND i.company_code=r.company_code
    JOIN inventory.locations loc ON loc.workspace_id=r.workspace_id AND loc.id=r.location_id AND loc.company_code=r.company_code
    JOIN inventory.units u ON u.workspace_id=i.workspace_id AND u.id=i.unit_id
    LEFT JOIN inventory.document_batch_lines bl ON bl.workspace_id=r.workspace_id AND bl.requisition_id=r.id
    WHERE p_kind='requisitions' AND r.workspace_id=p_workspace_id

    UNION ALL
    SELECT m.item_id::text||':'||m.location_id::text||':'||m.unit_id::text,m.company_code,NULL::text,
      jsonb_build_array(m.company_code,i.sku,i.name,loc.name,u.name,sum(m.delta)::text,
        to_char(max(m.created_at) AT TIME ZONE 'Asia/Manila','YYYY-MM-DD HH24:MI:SS.US'))
    FROM inventory.stock_movements m JOIN inventory.items i ON i.workspace_id=m.workspace_id AND i.id=m.item_id AND i.company_code=m.company_code
    JOIN inventory.locations loc ON loc.workspace_id=m.workspace_id AND loc.id=m.location_id AND loc.company_code=m.company_code
    JOIN inventory.units u ON u.workspace_id=m.workspace_id AND u.id=m.unit_id
    WHERE p_kind='historical' AND m.workspace_id=p_workspace_id AND m.created_at<end_at
    GROUP BY m.item_id,m.location_id,m.unit_id,m.company_code,i.sku,i.name,loc.name,u.name

    UNION ALL
    SELECT to_char(m.created_at AT TIME ZONE 'Asia/Manila','YYYY-MM')||':'||m.company_code,m.company_code,NULL::text,
      jsonb_build_array(to_char(m.created_at AT TIME ZONE 'Asia/Manila','YYYY-MM'),m.company_code,
        count(*) FILTER(WHERE m.kind='receive')::text,count(*) FILTER(WHERE m.kind='issue')::text,
        count(*) FILTER(WHERE m.kind='adjust')::text)
    FROM inventory.stock_movements m WHERE p_kind='activity' AND m.workspace_id=p_workspace_id AND m.created_at>=start_at AND m.created_at<end_at
    GROUP BY to_char(m.created_at AT TIME ZONE 'Asia/Manila','YYYY-MM'),m.company_code

    UNION ALL
    SELECT c.id::text||':'||i.company_code,i.company_code,NULL::text,
      jsonb_build_array(i.company_code,coalesce(parent.name||' / ','')||c.name,count(*)::text)
    FROM inventory.items i JOIN inventory.categories c ON c.workspace_id=i.workspace_id AND c.id=i.category_id
    LEFT JOIN inventory.categories parent ON parent.workspace_id=c.workspace_id AND parent.id=c.parent_id
    WHERE p_kind='categories' AND i.workspace_id=p_workspace_id AND i.archived_at IS NULL
    GROUP BY c.id,i.company_code,c.name,parent.name

    UNION ALL
    SELECT t.command_id::text,t.company_code,NULL::text,
      jsonb_build_array(to_char(t.created_at AT TIME ZONE 'Asia/Manila','YYYY-MM-DD HH24:MI:SS.US'),t.company_code,i.sku,i.name,loc.name,u.name,
        t.observed_quantity::text,t.counted_quantity::text,t.adjustment::text,t.reason,coalesce(t.movement_id::text,'No adjustment'))
    FROM inventory.stocktakes t JOIN inventory.items i ON i.workspace_id=t.workspace_id AND i.id=t.item_id AND i.company_code=t.company_code
    JOIN inventory.locations loc ON loc.workspace_id=t.workspace_id AND loc.id=t.location_id AND loc.company_code=t.company_code
    JOIN inventory.units u ON u.workspace_id=t.workspace_id AND u.id=t.unit_id
    WHERE p_kind='stocktakes' AND t.workspace_id=p_workspace_id

    UNION ALL
    SELECT i.id::text,i.company_code,NULL::text,
      jsonb_build_array(i.company_code,i.sku,i.name,u.name,i.minimum_quantity::text,
        b.available::text,p.incoming::text,t.incoming::text,(b.available+p.incoming+t.incoming)::text,
        coalesce(policy.reorder_quantity::text,'Not set'),coalesce(policy.maximum_quantity::text,'Not set'),
        CASE WHEN policy.reorder_quantity IS NOT NULL AND policy.unit_id=i.unit_id AND policy.reorder_quantity>=i.minimum_quantity THEN
          CASE WHEN b.available+p.incoming+t.incoming<=policy.reorder_quantity THEN greatest(policy.maximum_quantity-b.available-p.incoming-t.incoming,0)::text ELSE '0.000' END
          ELSE 'Not calculated' END,
        greatest(i.minimum_quantity-b.available-p.incoming-t.incoming,0)::text,
        CASE WHEN policy.reorder_quantity IS NULL THEN 'Minimum only'
          WHEN policy.unit_id<>i.unit_id OR policy.reorder_quantity<i.minimum_quantity THEN 'Policy needs review'
          WHEN b.available+p.incoming+t.incoming<=policy.reorder_quantity THEN 'Reorder point reached'
          ELSE 'Above reorder point' END)
    FROM inventory.items i JOIN inventory.units u ON u.workspace_id=i.workspace_id AND u.id=i.unit_id
    CROSS JOIN LATERAL (SELECT coalesce(sum(s.on_hand-s.reserved),0)::numeric AS available
      FROM inventory.stock_balances s WHERE s.workspace_id=i.workspace_id AND s.company_code=i.company_code AND s.item_id=i.id) b
    CROSS JOIN LATERAL (SELECT coalesce(sum(l.quantity-l.received),0)::numeric AS incoming
      FROM inventory.purchase_lines l JOIN inventory.purchase_orders o ON o.workspace_id=l.workspace_id AND o.id=l.order_id
      WHERE l.workspace_id=i.workspace_id AND l.company_code=i.company_code AND l.item_id=i.id AND o.status IN ('confirmed','partially_received')) p
    CROSS JOIN LATERAL (SELECT coalesce(sum(x.quantity-x.received),0)::numeric AS incoming
      FROM inventory.transfers x WHERE x.workspace_id=i.workspace_id AND x.destination_company=i.company_code AND x.destination_item=i.id
      AND x.status IN ('in_transit','partially_received')) t
    LEFT JOIN inventory.replenishment_policies policy ON policy.workspace_id=i.workspace_id AND policy.company_code=i.company_code AND policy.item_id=i.id
    WHERE p_kind='replenishment' AND i.workspace_id=p_workspace_id AND i.archived_at IS NULL
  ), page AS (
    SELECT key,company,counterparty,cells FROM report_rows
    WHERE (p_company_code IS NULL OR company=p_company_code OR counterparty=p_company_code)
      AND (p_after IS NULL OR key COLLATE "C">p_after COLLATE "C")
    ORDER BY key COLLATE "C" LIMIT p_limit+1
  )
  SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY key COLLATE "C"),'[]'::jsonb),count(*) INTO rows,n FROM page;
  IF n>p_limit THEN cursor_key:=rows->(p_limit-1)->>'key';rows:=rows-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-report-v1','workspaceId',p_workspace_id,'actorId',a,
    'kind',p_kind,'companyCode',p_company_code,'from',p_from,'through',p_through,'records',rows,'nextCursor',cursor_key);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_report_v1(uuid,text,text,date,date,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_report_v1(uuid,text,text,date,date,text,integer) TO authenticated;
-- All dashboard counts are server-authoritative, company-scoped, and bounded.
-- Issue frequency excludes intercompany dispatch; it is not demand forecasting.
CREATE FUNCTION public.inventory_operational_summary_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; months jsonb; categories jsonb; frequency jsonb; active_count bigint;
  as_of date:=(now() AT TIME ZONE 'Asia/Manila')::date; start_month date;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI') THEN
    RAISE EXCEPTION 'Invalid report company' USING ERRCODE='22023';
  END IF;
  start_month:=(date_trunc('month',as_of::timestamp)-interval '5 months')::date;
  WITH events AS (
    SELECT date_trunc('month',m.created_at AT TIME ZONE 'Asia/Manila')::date AS month,
      count(*) FILTER(WHERE m.kind='receive') AS received,
      count(*) FILTER(WHERE m.kind='issue') AS issued,
      count(*) FILTER(WHERE m.kind='adjust') AS adjusted
    FROM inventory.stock_movements m
    WHERE m.workspace_id=p_workspace_id AND (p_company_code IS NULL OR m.company_code=p_company_code)
      AND m.created_at>=start_month::timestamp AT TIME ZONE 'Asia/Manila'
      AND m.created_at<(as_of+1)::timestamp AT TIME ZONE 'Asia/Manila'
    GROUP BY 1
  )
  SELECT jsonb_agg(jsonb_build_object('month',to_char(s.month,'YYYY-MM'),
    'received',coalesce(e.received,0),'issued',coalesce(e.issued,0),'adjusted',coalesce(e.adjusted,0)) ORDER BY s.month)
    INTO months FROM generate_series(start_month::timestamp,date_trunc('month',as_of::timestamp),interval '1 month') s(month)
    LEFT JOIN events e ON e.month=s.month::date;
  WITH counts AS (
    SELECT c.id,coalesce(parent.name||' / ','')||c.name AS label,count(*) AS count
    FROM inventory.items i JOIN inventory.categories c ON c.workspace_id=i.workspace_id AND c.id=i.category_id
    LEFT JOIN inventory.categories parent ON parent.workspace_id=c.workspace_id AND parent.id=c.parent_id
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL AND (p_company_code IS NULL OR i.company_code=p_company_code)
    GROUP BY c.id,c.name,parent.name
  ), ranked AS (
    SELECT *,row_number() OVER(ORDER BY count DESC,id) AS rn FROM counts
  ), display AS (
    SELECT id::text,label,count,rn FROM ranked WHERE rn<=8
    UNION ALL SELECT 'other','Other categories',sum(count)::bigint,9 FROM ranked WHERE rn>8 HAVING count(*)>0
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'label',label,'count',count) ORDER BY rn),'[]'::jsonb) INTO categories FROM display;
  WITH item_frequency AS (
    SELECT i.id,count(m.id) AS issues
    FROM inventory.items i LEFT JOIN inventory.stock_movements m ON m.workspace_id=i.workspace_id AND m.item_id=i.id
      AND m.company_code=i.company_code AND m.kind='issue' AND m.reason<>'Transfer dispatch'
      AND m.created_at>=(as_of-89)::timestamp AT TIME ZONE 'Asia/Manila'
      AND m.created_at<(as_of+1)::timestamp AT TIME ZONE 'Asia/Manila'
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL AND (p_company_code IS NULL OR i.company_code=p_company_code)
    GROUP BY i.id
  )
  SELECT jsonb_build_object('none',count(*) FILTER(WHERE issues=0),'occasional',count(*) FILTER(WHERE issues BETWEEN 1 AND 4),
    'frequent',count(*) FILTER(WHERE issues>=5)),count(*) INTO frequency,active_count FROM item_frequency;
  RETURN jsonb_build_object('contract','inventory-operational-summary-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'asOf',as_of,'months',months,'categories',categories,'frequency',frequency,'activeCount',active_count);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_operational_summary_v1(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_operational_summary_v1(uuid,text) TO authenticated;

COMMIT;
