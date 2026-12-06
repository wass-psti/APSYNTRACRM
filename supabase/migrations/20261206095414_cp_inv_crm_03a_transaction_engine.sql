-- CP-INV-CRM-03A: certified native transaction engine.
BEGIN;
-- CP-INV-CRM-03A: disposable candidate only. Not registered or applied to production.
CREATE TABLE inventory.stock_balances (
  workspace_id uuid NOT NULL, company_code text NOT NULL, item_id uuid NOT NULL, location_id uuid NOT NULL,
  on_hand numeric(18,3) NOT NULL DEFAULT 0 CHECK (on_hand>=0 AND on_hand<>'NaN'::numeric),
  reserved numeric(18,3) NOT NULL DEFAULT 0 CHECK (reserved>=0 AND reserved<=on_hand),
  version bigint NOT NULL DEFAULT 0 CHECK (version>=0),
  PRIMARY KEY(workspace_id,company_code,item_id,location_id),
  FOREIGN KEY(workspace_id,company_code,item_id) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code,location_id) REFERENCES inventory.locations(workspace_id,company_code,id)
);
CREATE TABLE inventory.transaction_commands (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id), command_id uuid NOT NULL,
  actor_id uuid NOT NULL, payload jsonb NOT NULL, receipt jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(workspace_id,command_id)
);
CREATE TABLE inventory.stock_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id uuid NOT NULL, company_code text NOT NULL, item_id uuid NOT NULL, location_id uuid NOT NULL,
  command_id uuid NOT NULL, unit_id uuid NOT NULL, actor_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('receive','issue','adjust')),
  delta numeric(18,3) NOT NULL CHECK(delta<>0 AND delta<>'NaN'::numeric),
  before_quantity numeric(18,3) NOT NULL CHECK(before_quantity>=0),
  after_quantity numeric(18,3) NOT NULL CHECK(after_quantity>=0),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  reference text NOT NULL DEFAULT '' CHECK(length(reference)<=200),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK(after_quantity=before_quantity+delta),
  CHECK((kind='receive' AND delta>0) OR (kind='issue' AND delta<0) OR kind='adjust'),
  FOREIGN KEY(workspace_id,company_code,item_id,location_id)
    REFERENCES inventory.stock_balances(workspace_id,company_code,item_id,location_id),
  FOREIGN KEY(workspace_id,command_id) REFERENCES inventory.transaction_commands(workspace_id,command_id),
  FOREIGN KEY(workspace_id,unit_id) REFERENCES inventory.units(workspace_id,id)
);
CREATE INDEX inventory_movement_item_history ON inventory.stock_movements(workspace_id,company_code,item_id,id DESC);
ALTER TABLE inventory.stock_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.transaction_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.stock_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inventory.stock_balances,inventory.transaction_commands,inventory.stock_movements FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE inventory.stock_movements_id_seq FROM PUBLIC,anon,authenticated,service_role;

-- Lock order: command, item, balance. The item lock serializes master-data edits.
CREATE FUNCTION public.inventory_post_movement_v1(
  p_workspace_id uuid,p_command_id uuid,p_company_code text,p_item_id uuid,
  p_location_id uuid,p_kind text,p_delta numeric,p_reason text,p_reference text DEFAULT ''
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  actor uuid; item inventory.items%ROWTYPE; balance inventory.stock_balances%ROWTYPE;
  existing inventory.transaction_commands%ROWTYPE; payload jsonb; result jsonb; movement_id bigint;
  next_quantity numeric(18,3);
BEGIN
  actor:=inventory.require_workspace(p_workspace_id);
  IF p_command_id IS NULL OR p_item_id IS NULL OR p_location_id IS NULL OR
     p_company_code IS NULL OR p_company_code NOT IN ('WASS','PSTI') OR
     p_kind IS NULL OR p_kind NOT IN ('receive','issue','adjust') OR
     p_delta IS NULL OR p_delta::text IN ('NaN','Infinity','-Infinity') OR p_delta=0 OR
     abs(p_delta)>=1000000000000000 OR p_delta<>round(p_delta,3) OR
     (p_kind='receive' AND p_delta<0) OR (p_kind='issue' AND p_delta>0) OR
     p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 500 OR
     p_reference IS NULL OR length(btrim(p_reference))>200 THEN
    RAISE EXCEPTION 'Invalid stock movement' USING ERRCODE='22023';
  END IF;
  payload:=jsonb_build_object('operation','movement','company',p_company_code,'item',p_item_id,
    'location',p_location_id,'kind',p_kind,'delta',p_delta,'reason',btrim(p_reason),'reference',btrim(p_reference));
  INSERT INTO inventory.transaction_commands(workspace_id,command_id,actor_id,payload)
    VALUES(p_workspace_id,p_command_id,actor,payload) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT existing FROM inventory.transaction_commands c
    WHERE c.workspace_id=p_workspace_id AND c.command_id=p_command_id FOR UPDATE;
  IF existing.actor_id IS DISTINCT FROM actor OR existing.payload IS DISTINCT FROM payload THEN
    RAISE EXCEPTION 'Command ID already used for a different request' USING ERRCODE='PT409';
  END IF;
  IF existing.receipt IS NOT NULL THEN RETURN existing.receipt; END IF;
  SELECT * INTO item FROM inventory.items i WHERE i.workspace_id=p_workspace_id
    AND i.company_code=p_company_code AND i.id=p_item_id FOR UPDATE;
  IF NOT FOUND OR item.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Active item unavailable' USING ERRCODE='PT409';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inventory.locations l WHERE l.workspace_id=p_workspace_id
    AND l.company_code=p_company_code AND l.id=p_location_id) THEN
    RAISE EXCEPTION 'Location unavailable for company' USING ERRCODE='22023';
  END IF;
  INSERT INTO inventory.stock_balances(workspace_id,company_code,item_id,location_id)
    VALUES(p_workspace_id,p_company_code,p_item_id,p_location_id) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT balance FROM inventory.stock_balances b WHERE b.workspace_id=p_workspace_id
    AND b.company_code=p_company_code AND b.item_id=p_item_id AND b.location_id=p_location_id FOR UPDATE;
  IF balance.on_hand+p_delta<balance.reserved THEN
    RAISE EXCEPTION 'Insufficient available stock' USING ERRCODE='PT409';
  END IF;
  next_quantity:=balance.on_hand+p_delta;
  UPDATE inventory.stock_balances b SET on_hand=next_quantity,version=b.version+1
    WHERE b.workspace_id=p_workspace_id AND b.company_code=p_company_code
      AND b.item_id=p_item_id AND b.location_id=p_location_id;
  INSERT INTO inventory.stock_movements(workspace_id,company_code,item_id,location_id,command_id,unit_id,actor_id,
    kind,delta,before_quantity,after_quantity,reason,reference)
    VALUES(p_workspace_id,p_company_code,p_item_id,p_location_id,p_command_id,item.unit_id,actor,
      p_kind,p_delta,balance.on_hand,next_quantity,btrim(p_reason),btrim(p_reference)) RETURNING id INTO movement_id;
  -- Decimal and bigint strings avoid JavaScript precision loss.
  result:=jsonb_build_object('contract','inventory-movement-v1','workspaceId',p_workspace_id,'actorId',actor,
    'commandId',p_command_id,'movementId',movement_id::text,'companyCode',p_company_code,
    'itemId',p_item_id,'locationId',p_location_id,'before',balance.on_hand::text,'delta',p_delta::numeric(18,3)::text,
    'after',next_quantity::text,'reserved',balance.reserved::text,'version',(balance.version+1)::text);
  UPDATE inventory.transaction_commands c SET receipt=result WHERE c.workspace_id=p_workspace_id AND c.command_id=p_command_id;
  RETURN result;
END;
$$;

-- New versioned read contract; preserve the existing snapshot v1 response.
CREATE FUNCTION public.inventory_stock_detail_v1(
  p_workspace_id uuid,p_company_code text,p_item_id uuid,p_before_id bigint DEFAULT NULL,p_limit integer DEFAULT 50
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; movements jsonb; next_cursor text; n integer;
BEGIN
  actor:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NULL OR p_company_code NOT IN ('WASS','PSTI') OR p_item_id IS NULL OR
     p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR (p_before_id IS NOT NULL AND p_before_id<=0) THEN
    RAISE EXCEPTION 'Invalid stock detail filter' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM inventory.items i WHERE i.workspace_id=p_workspace_id
    AND i.company_code=p_company_code AND i.id=p_item_id) THEN
    RAISE EXCEPTION 'Item unavailable' USING ERRCODE='PT409';
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('id',m.id::text,'delta',m.delta::text,
    'before_quantity',m.before_quantity::text,'after_quantity',m.after_quantity::text) ORDER BY m.id DESC),'[]'::jsonb),count(*)
  INTO movements,n FROM (SELECT * FROM inventory.stock_movements x WHERE x.workspace_id=p_workspace_id
    AND x.company_code=p_company_code AND x.item_id=p_item_id AND (p_before_id IS NULL OR x.id<p_before_id)
    ORDER BY x.id DESC LIMIT p_limit+1) m;
  IF n>p_limit THEN next_cursor:=movements->(p_limit-1)->>'id'; movements:=movements-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-stock-detail-v1','workspaceId',p_workspace_id,'actorId',actor,
    'companyCode',p_company_code,'itemId',p_item_id,
    'balances',coalesce((SELECT jsonb_agg(to_jsonb(b)||jsonb_build_object('on_hand',b.on_hand::text,
      'reserved',b.reserved::text,'available',(b.on_hand-b.reserved)::text,'version',b.version::text) ORDER BY b.location_id)
      FROM inventory.stock_balances b WHERE b.workspace_id=p_workspace_id AND b.company_code=p_company_code
      AND b.item_id=p_item_id),'[]'::jsonb),
    'movements',movements,'nextCursor',next_cursor);
END;
$$;

-- Functional integrity, not a new authorization policy.
CREATE FUNCTION inventory.guard_stocked_item() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL AND EXISTS (
    SELECT 1 FROM inventory.stock_balances b WHERE b.workspace_id=OLD.workspace_id
      AND b.company_code=OLD.company_code AND b.item_id=OLD.id AND (b.on_hand<>0 OR b.reserved<>0)) THEN
    RAISE EXCEPTION 'Cannot archive item with stock' USING ERRCODE='PT409';
  END IF;
  IF NEW.unit_id IS DISTINCT FROM OLD.unit_id AND EXISTS (
    SELECT 1 FROM inventory.stock_movements m WHERE m.workspace_id=OLD.workspace_id
      AND m.company_code=OLD.company_code AND m.item_id=OLD.id) THEN
    RAISE EXCEPTION 'Cannot change unit after stock movements' USING ERRCODE='PT409';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_guard_stocked_item BEFORE UPDATE OF archived_at,unit_id ON inventory.items
  FOR EACH ROW EXECUTE FUNCTION inventory.guard_stocked_item();
REVOKE ALL ON FUNCTION inventory.guard_stocked_item() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.inventory_post_movement_v1(uuid,uuid,text,uuid,uuid,text,numeric,text,text),
  public.inventory_stock_detail_v1(uuid,text,uuid,bigint,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_post_movement_v1(uuid,uuid,text,uuid,uuid,text,numeric,text,text),
  public.inventory_stock_detail_v1(uuid,text,uuid,bigint,integer) TO authenticated;

-- CP-INV-CRM-03A disposable candidate, applied after stock-movements candidate.
-- One item per transfer/requisition, matching the existing operational interface.
CREATE TABLE inventory.transfers (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id), id uuid NOT NULL,
  source_company text NOT NULL, source_item uuid NOT NULL, source_location uuid NOT NULL,
  destination_company text NOT NULL, destination_item uuid NOT NULL, destination_location uuid NOT NULL,
  quantity numeric(18,3) NOT NULL CHECK(quantity>0 AND quantity<>'NaN'::numeric),
  received numeric(18,3) NOT NULL DEFAULT 0 CHECK(received>=0 AND received<=quantity),
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','requested','approved','in_transit','partially_received','received','cancelled')),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_by uuid NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,id),
  CHECK(source_location<>destination_location),
  CHECK(source_company<>destination_company OR source_item=destination_item),
  CHECK((status='received' AND received=quantity) OR (status='partially_received' AND received>0 AND received<quantity)
    OR (status NOT IN ('received','partially_received') AND received=0)),
  FOREIGN KEY(workspace_id,source_company,source_item) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,destination_company,destination_item) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,source_company,source_location) REFERENCES inventory.locations(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,destination_company,destination_location) REFERENCES inventory.locations(workspace_id,company_code,id)
);
CREATE TABLE inventory.requisitions (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id), id uuid NOT NULL,
  company_code text NOT NULL, item_id uuid NOT NULL, location_id uuid NOT NULL,
  department text NOT NULL CHECK(length(btrim(department)) BETWEEN 1 AND 200),
  purpose text NOT NULL CHECK(length(btrim(purpose)) BETWEEN 1 AND 500),
  quantity numeric(18,3) NOT NULL CHECK(quantity>0 AND quantity<>'NaN'::numeric),
  issued numeric(18,3) NOT NULL DEFAULT 0 CHECK(issued>=0 AND issued<=quantity),
  returned numeric(18,3) NOT NULL DEFAULT 0 CHECK(returned>=0 AND returned<=issued),
  status text NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','approved','partially_issued','issued','returned','cancelled')),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_by uuid NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,id),
  CHECK((status IN ('requested','approved','cancelled') AND issued=0 AND returned=0)
    OR (status='partially_issued' AND issued>0 AND issued<quantity)
    OR (status='issued' AND issued=quantity AND returned<issued)
    OR (status='returned' AND issued=quantity AND returned=issued)),
  FOREIGN KEY(workspace_id,company_code,item_id) REFERENCES inventory.items(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code,location_id) REFERENCES inventory.locations(workspace_id,company_code,id)
);
CREATE INDEX inventory_transfer_source ON inventory.transfers(workspace_id,source_item,status);
CREATE INDEX inventory_transfer_destination ON inventory.transfers(workspace_id,destination_item,status);
CREATE INDEX inventory_requisition_item ON inventory.requisitions(workspace_id,item_id,status);
ALTER TABLE inventory.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.requisitions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inventory.transfers,inventory.requisitions FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION inventory.positive_quantity(value numeric) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
BEGIN
  IF value IS NULL OR value::text IN ('NaN','Infinity','-Infinity') OR value<=0
    OR value>=1000000000000000 OR value<>round(value,3) THEN
    RAISE EXCEPTION 'Invalid quantity' USING ERRCODE='22023';
  END IF;
  RETURN value;
END;
$$;

-- Claim a command before locking documents or items. Retries return the original receipt.
CREATE FUNCTION inventory.claim_document_command(w uuid,c uuid,a uuid,p jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE existing inventory.transaction_commands%ROWTYPE;
BEGIN
  IF c IS NULL THEN RAISE EXCEPTION 'Command ID required' USING ERRCODE='22023'; END IF;
  INSERT INTO inventory.transaction_commands(workspace_id,command_id,actor_id,payload)
    VALUES(w,c,a,p) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT existing FROM inventory.transaction_commands x
    WHERE x.workspace_id=w AND x.command_id=c FOR UPDATE;
  IF existing.actor_id IS DISTINCT FROM a OR existing.payload IS DISTINCT FROM p THEN
    RAISE EXCEPTION 'Command ID already used for a different request' USING ERRCODE='PT409';
  END IF;
  RETURN existing.receipt;
END;
$$;

-- All document actions lock participating item rows in deterministic UUID order.
-- This helper only runs inside a signed document transaction; no public grants.
CREATE FUNCTION inventory.change_document_stock(w uuid,c uuid,a uuid,company text,item uuid,loc uuid,
  delta numeric,reservation_delta numeric,reason text,ref text) RETURNS void
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE b inventory.stock_balances%ROWTYPE; unit uuid; next_on numeric(18,3); next_reserved numeric(18,3);
BEGIN
  SELECT i.unit_id INTO STRICT unit FROM inventory.items i
    WHERE i.workspace_id=w AND i.company_code=company AND i.id=item AND i.archived_at IS NULL;
  INSERT INTO inventory.stock_balances(workspace_id,company_code,item_id,location_id)
    VALUES(w,company,item,loc) ON CONFLICT DO NOTHING;
  SELECT * INTO STRICT b FROM inventory.stock_balances x
    WHERE x.workspace_id=w AND x.company_code=company AND x.item_id=item AND x.location_id=loc FOR UPDATE;
  next_on:=b.on_hand+delta; next_reserved:=b.reserved+reservation_delta;
  IF next_reserved<0 OR next_on<next_reserved THEN
    RAISE EXCEPTION 'Insufficient available or reserved stock' USING ERRCODE='PT409';
  END IF;
  UPDATE inventory.stock_balances x SET on_hand=next_on,reserved=next_reserved,version=x.version+1
    WHERE x.workspace_id=w AND x.company_code=company AND x.item_id=item AND x.location_id=loc;
  IF delta<>0 THEN
    INSERT INTO inventory.stock_movements(workspace_id,company_code,item_id,location_id,command_id,unit_id,actor_id,
      kind,delta,before_quantity,after_quantity,reason,reference)
      VALUES(w,company,item,loc,c,unit,a,CASE WHEN delta>0 THEN 'receive' ELSE 'issue' END,
        delta,b.on_hand,next_on,reason,ref);
  END IF;
END;
$$;

CREATE FUNCTION public.inventory_transfer_command_v1(p_workspace_id uuid,p_command_id uuid,p_id uuid,
  p_action text,p_expected_version bigint,p_record jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; t inventory.transfers%ROWTYPE; command_receipt jsonb; amount numeric; src_unit uuid; dst_unit uuid;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','submit','approve','dispatch','receive','cancel')
    OR jsonb_typeof(p_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid transfer command' USING ERRCODE='22023';
  END IF;
  command_receipt:=inventory.claim_document_command(p_workspace_id,p_command_id,a,
    jsonb_build_object('operation','transfer','id',p_id,'action',p_action,'version',p_expected_version,'record',p_record));
  IF command_receipt IS NOT NULL THEN RETURN command_receipt; END IF;
  IF p_action='create' THEN
    IF p_expected_version IS NOT NULL THEN RAISE EXCEPTION 'Invalid create version' USING ERRCODE='22023'; END IF;
    t.workspace_id:=p_workspace_id; t.id:=p_id;
    t.source_company:=p_record->>'source_company'; t.source_item:=(p_record->>'source_item')::uuid;
    t.source_location:=(p_record->>'source_location')::uuid; t.destination_company:=p_record->>'destination_company';
    t.destination_item:=(p_record->>'destination_item')::uuid; t.destination_location:=(p_record->>'destination_location')::uuid;
    t.quantity:=inventory.positive_quantity((p_record->>'quantity')::numeric);
  ELSE
    SELECT * INTO t FROM inventory.transfers x WHERE x.workspace_id=p_workspace_id AND x.id=p_id FOR UPDATE;
    IF NOT FOUND OR t.version IS DISTINCT FROM p_expected_version THEN
      RAISE EXCEPTION 'Transfer changed or unavailable' USING ERRCODE='PT409';
    END IF;
  END IF;
  PERFORM i.id FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.id IN(t.source_item,t.destination_item)
    ORDER BY i.id FOR UPDATE;
  SELECT i.unit_id INTO src_unit FROM inventory.items i WHERE i.workspace_id=p_workspace_id
    AND i.company_code=t.source_company AND i.id=t.source_item AND i.archived_at IS NULL;
  SELECT i.unit_id INTO dst_unit FROM inventory.items i WHERE i.workspace_id=p_workspace_id
    AND i.company_code=t.destination_company AND i.id=t.destination_item AND i.archived_at IS NULL;
  IF src_unit IS NULL OR dst_unit IS NULL OR src_unit<>dst_unit THEN
    RAISE EXCEPTION 'Active source and destination items with matching units required' USING ERRCODE='22023';
  END IF;
  IF p_action='create' THEN
    INSERT INTO inventory.transfers(workspace_id,id,source_company,source_item,source_location,
      destination_company,destination_item,destination_location,quantity,created_by,updated_by)
      VALUES(p_workspace_id,p_id,t.source_company,t.source_item,t.source_location,t.destination_company,
        t.destination_item,t.destination_location,t.quantity,a,a) RETURNING * INTO t;
  ELSE
    CASE
      WHEN p_action='submit' AND t.status='draft' THEN t.status:='requested';
      WHEN p_action='approve' AND t.status='requested' THEN
        PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,t.source_company,t.source_item,t.source_location,
          0,t.quantity,'Transfer approval',p_id::text);
        t.status:='approved';
      WHEN p_action='dispatch' AND t.status='approved' THEN
        PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,t.source_company,t.source_item,t.source_location,
          -t.quantity,-t.quantity,'Transfer dispatch',p_id::text);
        t.status:='in_transit';
      WHEN p_action='receive' AND t.status IN ('in_transit','partially_received') THEN
        amount:=inventory.positive_quantity((p_record->>'quantity')::numeric);
        IF amount>t.quantity-t.received THEN RAISE EXCEPTION 'Receipt exceeds outstanding quantity' USING ERRCODE='PT409'; END IF;
        PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,t.destination_company,t.destination_item,t.destination_location,
          amount,0,'Transfer receipt',p_id::text);
        t.received:=t.received+amount;
        t.status:=CASE WHEN t.received=t.quantity THEN 'received' ELSE 'partially_received' END;
      WHEN p_action='cancel' AND t.status IN ('draft','requested','approved') THEN
        IF t.status='approved' THEN
          PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,t.source_company,t.source_item,t.source_location,
            0,-t.quantity,'Transfer cancellation',p_id::text);
        END IF;
        t.status:='cancelled';
      ELSE RAISE EXCEPTION 'Invalid transfer transition' USING ERRCODE='PT409';
    END CASE;
    UPDATE inventory.transfers x SET status=t.status,received=t.received,version=x.version+1,updated_by=a,updated_at=clock_timestamp()
      WHERE x.workspace_id=p_workspace_id AND x.id=p_id RETURNING * INTO t;
  END IF;
  command_receipt:=jsonb_build_object('contract','inventory-transfer-v1','workspaceId',p_workspace_id,'actorId',a,
    'commandId',p_command_id,'record',to_jsonb(t)||jsonb_build_object('quantity',t.quantity::text,'received',t.received::text,'version',t.version::text));
  UPDATE inventory.transaction_commands x SET receipt=command_receipt
    WHERE x.workspace_id=p_workspace_id AND x.command_id=p_command_id;
  RETURN command_receipt;
END;
$$;

CREATE FUNCTION public.inventory_requisition_command_v1(p_workspace_id uuid,p_command_id uuid,p_id uuid,
  p_action text,p_expected_version bigint,p_record jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; r inventory.requisitions%ROWTYPE; command_receipt jsonb; amount numeric;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','approve','issue','return','cancel')
    OR jsonb_typeof(p_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid requisition command' USING ERRCODE='22023';
  END IF;
  command_receipt:=inventory.claim_document_command(p_workspace_id,p_command_id,a,
    jsonb_build_object('operation','requisition','id',p_id,'action',p_action,'version',p_expected_version,'record',p_record));
  IF command_receipt IS NOT NULL THEN RETURN command_receipt; END IF;
  IF p_action='create' THEN
    IF p_expected_version IS NOT NULL THEN RAISE EXCEPTION 'Invalid create version' USING ERRCODE='22023'; END IF;
    r.company_code:=p_record->>'company_code'; r.item_id:=(p_record->>'item_id')::uuid;
    r.location_id:=(p_record->>'location_id')::uuid; r.quantity:=inventory.positive_quantity((p_record->>'quantity')::numeric);
    r.department:=btrim(p_record->>'department'); r.purpose:=btrim(p_record->>'purpose');
  ELSE
    SELECT * INTO r FROM inventory.requisitions x WHERE x.workspace_id=p_workspace_id AND x.id=p_id FOR UPDATE;
    IF NOT FOUND OR r.version IS DISTINCT FROM p_expected_version THEN
      RAISE EXCEPTION 'Requisition changed or unavailable' USING ERRCODE='PT409';
    END IF;
  END IF;
  PERFORM i.id FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.company_code=r.company_code
    AND i.id=r.item_id AND i.archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active item unavailable' USING ERRCODE='PT409'; END IF;
  IF p_action='create' THEN
    INSERT INTO inventory.requisitions(workspace_id,id,company_code,item_id,location_id,department,purpose,quantity,created_by,updated_by)
      VALUES(p_workspace_id,p_id,r.company_code,r.item_id,r.location_id,r.department,r.purpose,r.quantity,a,a) RETURNING * INTO r;
  ELSE
    CASE
      WHEN p_action='approve' AND r.status='requested' THEN
        PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,r.company_code,r.item_id,r.location_id,
          0,r.quantity,'Requisition approval',p_id::text);
        r.status:='approved';
      WHEN p_action='issue' AND r.status IN ('approved','partially_issued') THEN
        amount:=inventory.positive_quantity((p_record->>'quantity')::numeric);
        IF amount>r.quantity-r.issued THEN RAISE EXCEPTION 'Issue exceeds outstanding quantity' USING ERRCODE='PT409'; END IF;
        PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,r.company_code,r.item_id,r.location_id,
          -amount,-amount,'Department issue',p_id::text);
        r.issued:=r.issued+amount; r.status:=CASE WHEN r.issued=r.quantity THEN 'issued' ELSE 'partially_issued' END;
      WHEN p_action='return' AND r.status IN ('partially_issued','issued') THEN
        amount:=inventory.positive_quantity((p_record->>'quantity')::numeric);
        IF amount>r.issued-r.returned THEN RAISE EXCEPTION 'Return exceeds net issued quantity' USING ERRCODE='PT409'; END IF;
        PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,r.company_code,r.item_id,r.location_id,
          amount,0,'Department return',p_id::text);
        r.returned:=r.returned+amount;
        IF r.issued=r.quantity AND r.returned=r.issued THEN r.status:='returned'; END IF;
      WHEN p_action='cancel' AND r.status IN ('requested','approved') THEN
        IF r.status='approved' THEN
          PERFORM inventory.change_document_stock(p_workspace_id,p_command_id,a,r.company_code,r.item_id,r.location_id,
            0,-r.quantity,'Requisition cancellation',p_id::text);
        END IF;
        r.status:='cancelled';
      ELSE RAISE EXCEPTION 'Invalid requisition transition' USING ERRCODE='PT409';
    END CASE;
    UPDATE inventory.requisitions x SET status=r.status,issued=r.issued,returned=r.returned,
      version=x.version+1,updated_by=a,updated_at=clock_timestamp()
      WHERE x.workspace_id=p_workspace_id AND x.id=p_id RETURNING * INTO r;
  END IF;
  command_receipt:=jsonb_build_object('contract','inventory-requisition-v1','workspaceId',p_workspace_id,'actorId',a,
    'commandId',p_command_id,'record',to_jsonb(r)||jsonb_build_object('quantity',r.quantity::text,'issued',r.issued::text,
      'returned',r.returned::text,'version',r.version::text));
  UPDATE inventory.transaction_commands x SET receipt=command_receipt
    WHERE x.workspace_id=p_workspace_id AND x.command_id=p_command_id;
  RETURN command_receipt;
END;
$$;

CREATE FUNCTION public.inventory_documents_v1(p_workspace_id uuid,p_kind text,p_company_code text DEFAULT NULL,
  p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; page jsonb; cursor_id uuid; n integer;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_kind IS NULL OR p_kind NOT IN ('transfer','requisition') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI')) THEN
    RAISE EXCEPTION 'Invalid document filter' USING ERRCODE='22023';
  END IF;
  IF p_kind='transfer' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('quantity',t.quantity::text,'received',t.received::text,
      'version',t.version::text) ORDER BY t.id),'[]'::jsonb),count(*) INTO page,n
    FROM (SELECT * FROM inventory.transfers x WHERE x.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR p_company_code IN(x.source_company,x.destination_company))
      AND (p_after_id IS NULL OR x.id>p_after_id) ORDER BY x.id LIMIT p_limit+1) t;
  ELSE
    SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('quantity',r.quantity::text,'issued',r.issued::text,
      'returned',r.returned::text,'version',r.version::text) ORDER BY r.id),'[]'::jsonb),count(*) INTO page,n
    FROM (SELECT * FROM inventory.requisitions x WHERE x.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR x.company_code=p_company_code)
      AND (p_after_id IS NULL OR x.id>p_after_id) ORDER BY x.id LIMIT p_limit+1) r;
  END IF;
  IF n>p_limit THEN cursor_id:=(page->(p_limit-1)->>'id')::uuid; page:=page-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-documents-v1','workspaceId',p_workspace_id,'actorId',a,
    'kind',p_kind,'records',page,'nextCursor',cursor_id);
END;
$$;

-- Keep zero-stock items usable for open transfers/returns; preserve historical UOM.
CREATE FUNCTION inventory.guard_open_documents() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF (NEW.unit_id IS DISTINCT FROM OLD.unit_id OR (OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL)) AND (
    EXISTS(SELECT 1 FROM inventory.transfers t WHERE t.workspace_id=OLD.workspace_id
      AND OLD.id IN(t.source_item,t.destination_item) AND t.status NOT IN ('received','cancelled'))
    OR EXISTS(SELECT 1 FROM inventory.requisitions r WHERE r.workspace_id=OLD.workspace_id AND r.item_id=OLD.id
      AND r.status NOT IN ('returned','cancelled'))) THEN
    RAISE EXCEPTION 'Item has open transfer or requisition obligations' USING ERRCODE='PT409';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_guard_open_documents BEFORE UPDATE OF archived_at,unit_id ON inventory.items
  FOR EACH ROW EXECUTE FUNCTION inventory.guard_open_documents();
REVOKE ALL ON FUNCTION inventory.positive_quantity(numeric),inventory.claim_document_command(uuid,uuid,uuid,jsonb),
  inventory.change_document_stock(uuid,uuid,uuid,text,uuid,uuid,numeric,numeric,text,text),inventory.guard_open_documents()
  FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.inventory_transfer_command_v1(uuid,uuid,uuid,text,bigint,jsonb),
  public.inventory_requisition_command_v1(uuid,uuid,uuid,text,bigint,jsonb),public.inventory_documents_v1(uuid,text,text,uuid,integer)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_transfer_command_v1(uuid,uuid,uuid,text,bigint,jsonb),
  public.inventory_requisition_command_v1(uuid,uuid,uuid,text,bigint,jsonb),public.inventory_documents_v1(uuid,text,text,uuid,integer)
  TO authenticated;

-- CP-INV-CRM-03A disposable candidate; apply after movement and document candidates.
CREATE FUNCTION public.inventory_metrics_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; summary jsonb; recent jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI') THEN
    RAISE EXCEPTION 'Invalid metrics company' USING ERRCODE='22023';
  END IF;
  -- Count SKUs rather than adding quantities of incompatible units.
  WITH quantities AS (
    SELECT i.id,i.company_code,i.minimum_quantity,
      coalesce(sum(b.on_hand),0) AS on_hand,coalesce(sum(b.reserved),0) AS reserved
    FROM inventory.items i LEFT JOIN inventory.stock_balances b
      ON b.workspace_id=i.workspace_id AND b.company_code=i.company_code AND b.item_id=i.id
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND (p_company_code IS NULL OR i.company_code=p_company_code)
    GROUP BY i.id,i.company_code,i.minimum_quantity
  )
  SELECT jsonb_build_object('activeItems',count(*),'inStock',count(*) FILTER(WHERE on_hand>0),
    'outOfStock',count(*) FILTER(WHERE on_hand=0),
    'lowStock',count(*) FILTER(WHERE on_hand>0 AND on_hand-reserved<=minimum_quantity),
    'reservedItems',count(*) FILTER(WHERE reserved>0)) INTO summary FROM quantities;
  SELECT coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('id',m.id::text,'delta',m.delta::text,
    'before_quantity',m.before_quantity::text,'after_quantity',m.after_quantity::text) ORDER BY m.id DESC),'[]'::jsonb)
    INTO recent FROM (SELECT * FROM inventory.stock_movements x WHERE x.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR x.company_code=p_company_code) ORDER BY x.id DESC LIMIT 10) m;
  RETURN jsonb_build_object('contract','inventory-metrics-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'summary',summary,'recent',recent,
    'openTransfers',(SELECT count(*) FROM inventory.transfers t WHERE t.workspace_id=p_workspace_id
      AND t.status NOT IN ('received','cancelled') AND (p_company_code IS NULL OR p_company_code IN(t.source_company,t.destination_company))),
    'openRequisitions',(SELECT count(*) FROM inventory.requisitions r WHERE r.workspace_id=p_workspace_id
      AND r.status NOT IN ('returned','cancelled') AND (p_company_code IS NULL OR r.company_code=p_company_code)));
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_metrics_v1(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_metrics_v1(uuid,text) TO authenticated;

-- CP-INV-CRM-03A: multi-line document candidate, applied after metrics.
CREATE TABLE inventory.document_batches (
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id), id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('transfer','requisition')),
  source_company text NOT NULL CHECK(source_company IN ('WASS','PSTI')),
  destination_company text CHECK(destination_company IN ('WASS','PSTI')),
  department text, purpose text,
  status text NOT NULL, version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_by uuid NOT NULL, updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,id,kind),
  CHECK((kind='transfer' AND destination_company IS NOT NULL AND department IS NULL AND purpose IS NULL
    AND status IN ('draft','requested','approved','in_transit','partially_received','received','cancelled'))
    OR (kind='requisition' AND destination_company IS NULL AND department IS NOT NULL AND purpose IS NOT NULL
    AND status IN ('requested','approved','partially_issued','issued','returned','cancelled')))
);
CREATE TABLE inventory.document_batch_lines (
  workspace_id uuid NOT NULL, batch_id uuid NOT NULL, kind text NOT NULL, line_number integer NOT NULL CHECK(line_number BETWEEN 1 AND 50),
  transfer_id uuid, requisition_id uuid,
  PRIMARY KEY(workspace_id,batch_id,line_number),
  UNIQUE(workspace_id,transfer_id), UNIQUE(workspace_id,requisition_id),
  FOREIGN KEY(workspace_id,batch_id,kind) REFERENCES inventory.document_batches(workspace_id,id,kind),
  FOREIGN KEY(workspace_id,transfer_id) REFERENCES inventory.transfers(workspace_id,id),
  FOREIGN KEY(workspace_id,requisition_id) REFERENCES inventory.requisitions(workspace_id,id),
  CHECK((kind='transfer' AND transfer_id IS NOT NULL AND requisition_id IS NULL)
    OR (kind='requisition' AND requisition_id IS NOT NULL AND transfer_id IS NULL))
);
ALTER TABLE inventory.document_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.document_batch_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inventory.document_batches,inventory.document_batch_lines FROM PUBLIC,anon,authenticated,service_role;

-- Preserve the certified lifecycle kernel. Only the public wrappers may act on
-- standalone documents; batch children are controlled by their atomic header.
ALTER FUNCTION public.inventory_transfer_command_v1(uuid,uuid,uuid,text,bigint,jsonb) SET SCHEMA inventory;
ALTER FUNCTION inventory.inventory_transfer_command_v1(uuid,uuid,uuid,text,bigint,jsonb) RENAME TO transfer_line_command;
ALTER FUNCTION public.inventory_requisition_command_v1(uuid,uuid,uuid,text,bigint,jsonb) SET SCHEMA inventory;
ALTER FUNCTION inventory.inventory_requisition_command_v1(uuid,uuid,uuid,text,bigint,jsonb) RENAME TO requisition_line_command;
REVOKE ALL ON FUNCTION inventory.transfer_line_command(uuid,uuid,uuid,text,bigint,jsonb),
  inventory.requisition_line_command(uuid,uuid,uuid,text,bigint,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.inventory_transfer_command_v1(p_workspace_id uuid,p_command_id uuid,p_id uuid,
  p_action text,p_expected_version bigint,p_record jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM inventory.require_workspace(p_workspace_id);
  IF EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=p_workspace_id AND l.transfer_id=p_id) THEN
    RAISE EXCEPTION 'Use the transfer document header' USING ERRCODE='PT409';
  END IF;
  RETURN inventory.transfer_line_command(p_workspace_id,p_command_id,p_id,p_action,p_expected_version,p_record);
END;
$$;
CREATE FUNCTION public.inventory_requisition_command_v1(p_workspace_id uuid,p_command_id uuid,p_id uuid,
  p_action text,p_expected_version bigint,p_record jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM inventory.require_workspace(p_workspace_id);
  IF EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=p_workspace_id AND l.requisition_id=p_id) THEN
    RAISE EXCEPTION 'Use the requisition document header' USING ERRCODE='PT409';
  END IF;
  RETURN inventory.requisition_line_command(p_workspace_id,p_command_id,p_id,p_action,p_expected_version,p_record);
END;
$$;

CREATE FUNCTION inventory.batch_record(w uuid,b uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT to_jsonb(h)||jsonb_build_object('version',h.version::text,'lines',
   coalesce((SELECT jsonb_agg(CASE WHEN l.kind='transfer' THEN
      to_jsonb(t)||jsonb_build_object('quantity',t.quantity::text,'received',t.received::text,'version',t.version::text)
    ELSE to_jsonb(r)||jsonb_build_object('quantity',r.quantity::text,'issued',r.issued::text,'returned',r.returned::text,'version',r.version::text)
    END ORDER BY l.line_number)
    FROM inventory.document_batch_lines l
    LEFT JOIN inventory.transfers t ON t.workspace_id=l.workspace_id AND t.id=l.transfer_id
    LEFT JOIN inventory.requisitions r ON r.workspace_id=l.workspace_id AND r.id=l.requisition_id
    WHERE l.workspace_id=h.workspace_id AND l.batch_id=h.id),'[]'::jsonb))
 FROM inventory.document_batches h WHERE h.workspace_id=w AND h.id=b;
$$;

CREATE FUNCTION public.inventory_batch_command_v1(p_workspace_id uuid,p_command_id uuid,p_id uuid,
  p_kind text,p_action text,p_expected_version bigint,p_record jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; h inventory.document_batches%ROWTYPE; command_receipt jsonb;
  line jsonb; line_id uuid; idx integer:=0; child record; target uuid; amount numeric;
  line_count integer; next_status text; first_line jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('transfer','requisition') OR p_action IS NULL
    OR jsonb_typeof(p_record) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid batch command' USING ERRCODE='22023';
  END IF;
  command_receipt:=inventory.claim_document_command(p_workspace_id,p_command_id,a,
    jsonb_build_object('operation','batch','id',p_id,'kind',p_kind,'action',p_action,'version',p_expected_version,'record',p_record));
  IF command_receipt IS NOT NULL THEN RETURN command_receipt; END IF;
  IF p_action='create' THEN
    IF p_expected_version IS NOT NULL OR jsonb_typeof(p_record->'lines') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Invalid document lines' USING ERRCODE='22023';
    END IF;
    line_count:=jsonb_array_length(p_record->'lines');
    IF line_count NOT BETWEEN 2 AND 50 THEN RAISE EXCEPTION 'Enter 2 to 50 document lines' USING ERRCODE='22023'; END IF;
    first_line:=p_record->'lines'->0;
    -- Lock every participating item once in deterministic order before line writes.
    PERFORM i.id FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.id IN(
      SELECT (CASE WHEN p_kind='transfer' THEN x->>'source_item' ELSE x->>'item_id' END)::uuid FROM jsonb_array_elements(p_record->'lines') x
      UNION SELECT (x->>'destination_item')::uuid FROM jsonb_array_elements(p_record->'lines') x WHERE p_kind='transfer')
      ORDER BY i.id FOR UPDATE;
    INSERT INTO inventory.document_batches(workspace_id,id,kind,source_company,destination_company,department,purpose,status,created_by,updated_by)
      VALUES(p_workspace_id,p_id,p_kind,
        CASE WHEN p_kind='transfer' THEN first_line->>'source_company' ELSE first_line->>'company_code' END,
        CASE WHEN p_kind='transfer' THEN first_line->>'destination_company' END,
        CASE WHEN p_kind='requisition' THEN btrim(first_line->>'department') END,
        CASE WHEN p_kind='requisition' THEN btrim(first_line->>'purpose') END,
        CASE WHEN p_kind='transfer' THEN 'draft' ELSE 'requested' END,a,a) RETURNING * INTO h;
    FOR line IN SELECT x FROM jsonb_array_elements(p_record->'lines') x LOOP
      idx:=idx+1;line_id:=gen_random_uuid();
      IF jsonb_typeof(line) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid document line' USING ERRCODE='22023'; END IF;
      IF p_kind='transfer' THEN
        IF line->>'source_company' IS DISTINCT FROM h.source_company OR line->>'destination_company' IS DISTINCT FROM h.destination_company THEN
          RAISE EXCEPTION 'Transfer lines must share the same company direction' USING ERRCODE='22023'; END IF;
        PERFORM inventory.transfer_line_command(p_workspace_id,gen_random_uuid(),line_id,'create',NULL,line);
        INSERT INTO inventory.document_batch_lines(workspace_id,batch_id,kind,line_number,transfer_id)
          VALUES(p_workspace_id,p_id,p_kind,idx,line_id);
      ELSE
        IF line->>'company_code' IS DISTINCT FROM h.source_company OR btrim(line->>'department') IS DISTINCT FROM h.department
          OR btrim(line->>'purpose') IS DISTINCT FROM h.purpose THEN
          RAISE EXCEPTION 'Requisition lines must share company, department and purpose' USING ERRCODE='22023'; END IF;
        PERFORM inventory.requisition_line_command(p_workspace_id,gen_random_uuid(),line_id,'create',NULL,line);
        INSERT INTO inventory.document_batch_lines(workspace_id,batch_id,kind,line_number,requisition_id)
          VALUES(p_workspace_id,p_id,p_kind,idx,line_id);
      END IF;
    END LOOP;
  ELSE
    SELECT * INTO h FROM inventory.document_batches x WHERE x.workspace_id=p_workspace_id AND x.id=p_id AND x.kind=p_kind FOR UPDATE;
    IF NOT FOUND OR h.version IS DISTINCT FROM p_expected_version THEN
      RAISE EXCEPTION 'Document changed or unavailable' USING ERRCODE='PT409'; END IF;
    IF p_action IN ('receive','issue','return') THEN
      target:=(p_record->>'line_id')::uuid; amount:=inventory.positive_quantity((p_record->>'quantity')::numeric);
      IF target IS NULL OR NOT EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=p_workspace_id
        AND l.batch_id=p_id AND target IN(l.transfer_id,l.requisition_id)) THEN
        RAISE EXCEPTION 'Select a line in this document' USING ERRCODE='22023'; END IF;
    ELSIF NOT ((p_kind='transfer' AND p_action IN ('submit','approve','dispatch','cancel'))
      OR (p_kind='requisition' AND p_action IN ('approve','cancel'))) THEN
      RAISE EXCEPTION 'Invalid document action' USING ERRCODE='22023';
    END IF;
    -- All whole-document operations are one transaction, including reservations.
    PERFORM i.id FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.id IN(
      SELECT t.source_item FROM inventory.document_batch_lines l JOIN inventory.transfers t
        ON t.workspace_id=l.workspace_id AND t.id=l.transfer_id WHERE l.workspace_id=p_workspace_id AND l.batch_id=p_id
      UNION SELECT t.destination_item FROM inventory.document_batch_lines l JOIN inventory.transfers t
        ON t.workspace_id=l.workspace_id AND t.id=l.transfer_id WHERE l.workspace_id=p_workspace_id AND l.batch_id=p_id
      UNION SELECT r.item_id FROM inventory.document_batch_lines l JOIN inventory.requisitions r
        ON r.workspace_id=l.workspace_id AND r.id=l.requisition_id WHERE l.workspace_id=p_workspace_id AND l.batch_id=p_id)
      ORDER BY i.id FOR UPDATE;
    FOR child IN SELECT coalesce(l.transfer_id,l.requisition_id) AS id,coalesce(t.version,r.version) AS version
      FROM inventory.document_batch_lines l LEFT JOIN inventory.transfers t ON t.workspace_id=l.workspace_id AND t.id=l.transfer_id
      LEFT JOIN inventory.requisitions r ON r.workspace_id=l.workspace_id AND r.id=l.requisition_id
      WHERE l.workspace_id=p_workspace_id AND l.batch_id=p_id AND (target IS NULL OR target IN(l.transfer_id,l.requisition_id))
      ORDER BY l.line_number LOOP
      IF p_kind='transfer' THEN
        PERFORM inventory.transfer_line_command(p_workspace_id,gen_random_uuid(),child.id,p_action,child.version,
          CASE WHEN target IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('quantity',amount) END);
      ELSE
        PERFORM inventory.requisition_line_command(p_workspace_id,gen_random_uuid(),child.id,p_action,child.version,
          CASE WHEN target IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('quantity',amount) END);
      END IF;
    END LOOP;
    IF p_kind='transfer' THEN
      SELECT CASE WHEN bool_and(t.status='received') THEN 'received'
        WHEN bool_or(t.received>0) THEN 'partially_received'
        WHEN bool_and(t.status='in_transit') THEN 'in_transit'
        WHEN bool_and(t.status='approved') THEN 'approved'
        WHEN bool_and(t.status='requested') THEN 'requested'
        WHEN bool_and(t.status='cancelled') THEN 'cancelled' ELSE 'draft' END INTO next_status
      FROM inventory.document_batch_lines l JOIN inventory.transfers t ON t.workspace_id=l.workspace_id AND t.id=l.transfer_id
      WHERE l.workspace_id=p_workspace_id AND l.batch_id=p_id;
    ELSE
      SELECT CASE WHEN bool_and(r.status='returned') THEN 'returned'
        WHEN bool_and(r.issued=r.quantity) THEN 'issued'
        WHEN bool_or(r.issued>0) THEN 'partially_issued'
        WHEN bool_and(r.status='approved') THEN 'approved'
        WHEN bool_and(r.status='cancelled') THEN 'cancelled' ELSE 'requested' END INTO next_status
      FROM inventory.document_batch_lines l JOIN inventory.requisitions r ON r.workspace_id=l.workspace_id AND r.id=l.requisition_id
      WHERE l.workspace_id=p_workspace_id AND l.batch_id=p_id;
    END IF;
    UPDATE inventory.document_batches x SET status=next_status,version=x.version+1,updated_by=a,updated_at=clock_timestamp()
      WHERE x.workspace_id=p_workspace_id AND x.id=p_id;
  END IF;
  command_receipt:=jsonb_build_object('contract','inventory-batch-v1','workspaceId',p_workspace_id,'actorId',a,
    'commandId',p_command_id,'record',inventory.batch_record(p_workspace_id,p_id));
  UPDATE inventory.transaction_commands x SET receipt=command_receipt WHERE x.workspace_id=p_workspace_id AND x.command_id=p_command_id;
  RETURN command_receipt;
END;
$$;

CREATE FUNCTION public.inventory_batches_v1(p_workspace_id uuid,p_kind text,p_company_code text DEFAULT NULL,
  p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; page jsonb; n integer; cursor_id uuid;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_kind IS NULL OR p_kind NOT IN ('transfer','requisition') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI')) THEN
    RAISE EXCEPTION 'Invalid batch filter' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg(inventory.batch_record(p_workspace_id,h.id) ORDER BY h.id),'[]'::jsonb),count(*) INTO page,n
    FROM (SELECT x.id FROM inventory.document_batches x WHERE x.workspace_id=p_workspace_id AND x.kind=p_kind
      AND (p_company_code IS NULL OR p_company_code IN(x.source_company,x.destination_company))
      AND (p_after_id IS NULL OR x.id>p_after_id) ORDER BY x.id LIMIT p_limit+1) h;
  IF n>p_limit THEN cursor_id:=(page->(p_limit-1)->>'id')::uuid;page:=page-p_limit;END IF;
  RETURN jsonb_build_object('contract','inventory-batches-v1','workspaceId',p_workspace_id,'actorId',a,
    'kind',p_kind,'records',page,'nextCursor',cursor_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.inventory_documents_v1(p_workspace_id uuid,p_kind text,p_company_code text DEFAULT NULL,
  p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; page jsonb; cursor_id uuid; n integer;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_kind IS NULL OR p_kind NOT IN ('transfer','requisition') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI')) THEN
    RAISE EXCEPTION 'Invalid document filter' USING ERRCODE='22023';
  END IF;
  IF p_kind='transfer' THEN
    SELECT coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('quantity',t.quantity::text,'received',t.received::text,
      'version',t.version::text) ORDER BY t.id),'[]'::jsonb),count(*) INTO page,n
    FROM (SELECT * FROM inventory.transfers x WHERE x.workspace_id=p_workspace_id
      AND NOT EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=x.workspace_id AND l.transfer_id=x.id)
      AND (p_company_code IS NULL OR p_company_code IN(x.source_company,x.destination_company))
      AND (p_after_id IS NULL OR x.id>p_after_id) ORDER BY x.id LIMIT p_limit+1) t;
  ELSE
    SELECT coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('quantity',r.quantity::text,'issued',r.issued::text,
      'returned',r.returned::text,'version',r.version::text) ORDER BY r.id),'[]'::jsonb),count(*) INTO page,n
    FROM (SELECT * FROM inventory.requisitions x WHERE x.workspace_id=p_workspace_id
      AND NOT EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=x.workspace_id AND l.requisition_id=x.id)
      AND (p_company_code IS NULL OR x.company_code=p_company_code)
      AND (p_after_id IS NULL OR x.id>p_after_id) ORDER BY x.id LIMIT p_limit+1) r;
  END IF;
  IF n>p_limit THEN cursor_id:=(page->(p_limit-1)->>'id')::uuid; page:=page-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-documents-v1','workspaceId',p_workspace_id,'actorId',a,
    'kind',p_kind,'records',page,'nextCursor',cursor_id);
END;
$$;
CREATE OR REPLACE FUNCTION public.inventory_metrics_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; summary jsonb; recent jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI') THEN
    RAISE EXCEPTION 'Invalid metrics company' USING ERRCODE='22023';
  END IF;
  -- Count SKUs rather than adding quantities of incompatible units.
  WITH quantities AS (
    SELECT i.id,i.company_code,i.minimum_quantity,
      coalesce(sum(b.on_hand),0) AS on_hand,coalesce(sum(b.reserved),0) AS reserved
    FROM inventory.items i LEFT JOIN inventory.stock_balances b
      ON b.workspace_id=i.workspace_id AND b.company_code=i.company_code AND b.item_id=i.id
    WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND (p_company_code IS NULL OR i.company_code=p_company_code)
    GROUP BY i.id,i.company_code,i.minimum_quantity
  )
  SELECT jsonb_build_object('activeItems',count(*),'inStock',count(*) FILTER(WHERE on_hand>0),
    'outOfStock',count(*) FILTER(WHERE on_hand=0),
    'lowStock',count(*) FILTER(WHERE on_hand>0 AND on_hand-reserved<=minimum_quantity),
    'reservedItems',count(*) FILTER(WHERE reserved>0)) INTO summary FROM quantities;
  SELECT coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('id',m.id::text,'delta',m.delta::text,
    'before_quantity',m.before_quantity::text,'after_quantity',m.after_quantity::text) ORDER BY m.id DESC),'[]'::jsonb)
    INTO recent FROM (SELECT * FROM inventory.stock_movements x WHERE x.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR x.company_code=p_company_code) ORDER BY x.id DESC LIMIT 10) m;
  RETURN jsonb_build_object('contract','inventory-metrics-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'summary',summary,'recent',recent,
    'openTransfers',((SELECT count(*) FROM inventory.transfers t WHERE t.workspace_id=p_workspace_id
      AND t.status NOT IN ('received','cancelled') AND (p_company_code IS NULL OR p_company_code IN(t.source_company,t.destination_company))
      AND NOT EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=t.workspace_id AND l.transfer_id=t.id))
      +(SELECT count(*) FROM inventory.document_batches h WHERE h.workspace_id=p_workspace_id AND h.kind='transfer'
        AND h.status NOT IN ('received','cancelled') AND (p_company_code IS NULL OR p_company_code IN(h.source_company,h.destination_company)))),
    'openRequisitions',((SELECT count(*) FROM inventory.requisitions r WHERE r.workspace_id=p_workspace_id
      AND r.status NOT IN ('returned','cancelled') AND (p_company_code IS NULL OR r.company_code=p_company_code)
      AND NOT EXISTS(SELECT 1 FROM inventory.document_batch_lines l WHERE l.workspace_id=r.workspace_id AND l.requisition_id=r.id))
      +(SELECT count(*) FROM inventory.document_batches h WHERE h.workspace_id=p_workspace_id AND h.kind='requisition'
        AND h.status NOT IN ('returned','cancelled') AND (p_company_code IS NULL OR h.source_company=p_company_code))));
END;
$$;
REVOKE ALL ON FUNCTION inventory.batch_record(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.inventory_transfer_command_v1(uuid,uuid,uuid,text,bigint,jsonb),
  public.inventory_requisition_command_v1(uuid,uuid,uuid,text,bigint,jsonb),public.inventory_batch_command_v1(uuid,uuid,uuid,text,text,bigint,jsonb),
  public.inventory_batches_v1(uuid,text,text,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_transfer_command_v1(uuid,uuid,uuid,text,bigint,jsonb),
  public.inventory_requisition_command_v1(uuid,uuid,uuid,text,bigint,jsonb),public.inventory_batch_command_v1(uuid,uuid,uuid,text,text,bigint,jsonb),
  public.inventory_batches_v1(uuid,text,text,uuid,integer) TO authenticated;

-- CP-INV-CRM-03A: exact per-item stock totals for a bounded master-data page.
CREATE FUNCTION public.inventory_stock_overview_v1(p_workspace_id uuid,p_item_ids uuid[],p_company_code text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rows jsonb;
BEGIN
  a:=inventory.require_workspace(p_workspace_id);
  IF p_item_ids IS NULL OR cardinality(p_item_ids)>100 OR array_position(p_item_ids,NULL::uuid) IS NOT NULL
    OR (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI')) THEN
    RAISE EXCEPTION 'Invalid stock overview scope' USING ERRCODE='22023';
  END IF;
  WITH scoped AS (
    SELECT i.id,i.company_code FROM inventory.items i WHERE i.workspace_id=p_workspace_id
      AND i.id=ANY(p_item_ids) AND (p_company_code IS NULL OR i.company_code=p_company_code)
  ), balances AS (
    SELECT b.item_id,sum(b.on_hand) AS on_hand,sum(b.reserved) AS reserved
      FROM inventory.stock_balances b JOIN scoped s ON s.id=b.item_id AND s.company_code=b.company_code
      WHERE b.workspace_id=p_workspace_id GROUP BY b.item_id
  ), outbound AS (
    SELECT t.source_item AS item_id,sum(t.quantity-t.received) AS pending
      FROM inventory.transfers t JOIN scoped s ON s.id=t.source_item AND s.company_code=t.source_company
      WHERE t.workspace_id=p_workspace_id AND t.status IN ('in_transit','partially_received') GROUP BY t.source_item
  ), inbound AS (
    SELECT t.destination_item AS item_id,sum(t.quantity-t.received) AS pending
      FROM inventory.transfers t JOIN scoped s ON s.id=t.destination_item AND s.company_code=t.destination_company
      WHERE t.workspace_id=p_workspace_id AND t.status IN ('in_transit','partially_received') GROUP BY t.destination_item
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('item_id',s.id,'company_code',s.company_code,
    'on_hand',round(coalesce(b.on_hand,0),3)::text,'reserved',round(coalesce(b.reserved,0),3)::text,
    'available',round(coalesce(b.on_hand,0)-coalesce(b.reserved,0),3)::text,
    'outbound_in_transit',round(coalesce(o.pending,0),3)::text,'inbound_in_transit',round(coalesce(n.pending,0),3)::text)
    ORDER BY s.id),'[]'::jsonb) INTO rows
    FROM scoped s LEFT JOIN balances b ON b.item_id=s.id LEFT JOIN outbound o ON o.item_id=s.id LEFT JOIN inbound n ON n.item_id=s.id;
  RETURN jsonb_build_object('contract','inventory-stock-overview-v1','workspaceId',p_workspace_id,'actorId',a,
    'companyCode',p_company_code,'records',rows);
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_stock_overview_v1(uuid,uuid[],text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.inventory_stock_overview_v1(uuid,uuid[],text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
