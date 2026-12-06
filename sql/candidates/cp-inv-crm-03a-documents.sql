-- CP-INV-CRM-03A disposable candidate, applied after stock-movements candidate.
-- One item per transfer/requisition, matching the existing operational interface.
BEGIN;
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
COMMIT;
