-- CP-INV-CRM-03A: multi-line document candidate, applied after metrics.
BEGIN;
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
COMMIT;
