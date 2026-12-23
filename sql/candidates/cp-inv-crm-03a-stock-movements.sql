-- CP-INV-CRM-03A: disposable candidate only. Not registered or applied to production.
BEGIN;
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
COMMIT;
