-- CP-INV-CRM-02A.1 candidate only. No stock balances or transaction writes.
-- Apply only in an isolated certification database until the release gate passes.
BEGIN;
CREATE SCHEMA inventory;
REVOKE ALL ON SCHEMA inventory FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE inventory.categories (
  id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  depth smallint NOT NULL CHECK (depth IN (1,2)), parent_id uuid,
  parent_depth smallint GENERATED ALWAYS AS ((depth-1)::smallint) STORED,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL, updated_by uuid NOT NULL,
  UNIQUE(workspace_id,id), UNIQUE(workspace_id,id,depth),
  CHECK ((depth=1 AND parent_id IS NULL) OR (depth=2 AND parent_id IS NOT NULL)),
  FOREIGN KEY(workspace_id,parent_id,parent_depth) REFERENCES inventory.categories(workspace_id,id,depth)
);
CREATE UNIQUE INDEX inventory_category_name ON inventory.categories(workspace_id,parent_id,lower(btrim(name))) NULLS NOT DISTINCT;

CREATE TABLE inventory.units (
  id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 80),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL, updated_by uuid NOT NULL, UNIQUE(workspace_id,id)
);
CREATE UNIQUE INDEX inventory_unit_name ON inventory.units(workspace_id,lower(btrim(name)));

CREATE TABLE inventory.suppliers (
  id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
  contact_email text CHECK(length(contact_email)<=254), contact_phone text CHECK(length(contact_phone)<=80),
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL, updated_by uuid NOT NULL, UNIQUE(workspace_id,id)
);
CREATE UNIQUE INDEX inventory_supplier_name ON inventory.suppliers(workspace_id,lower(btrim(name)));

CREATE TABLE inventory.locations (
  id uuid PRIMARY KEY, workspace_id uuid NOT NULL,
  company_code text NOT NULL CHECK(company_code IN ('WASS','PSTI')),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 160),
  depth smallint NOT NULL CHECK(depth BETWEEN 1 AND 4), parent_id uuid,
  parent_depth smallint GENERATED ALWAYS AS ((depth-1)::smallint) STORED,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL, updated_by uuid NOT NULL,
  FOREIGN KEY(workspace_id,company_code) REFERENCES public.frt_companies(workspace_id,code),
  UNIQUE(workspace_id,company_code,id), UNIQUE(workspace_id,company_code,id,depth),
  CHECK((depth=1 AND parent_id IS NULL) OR (depth>1 AND parent_id IS NOT NULL)),
  FOREIGN KEY(workspace_id,company_code,parent_id,parent_depth)
    REFERENCES inventory.locations(workspace_id,company_code,id,depth)
);
CREATE UNIQUE INDEX inventory_location_name ON inventory.locations(workspace_id,company_code,parent_id,lower(btrim(name))) NULLS NOT DISTINCT;

CREATE TABLE inventory.items (
  id uuid PRIMARY KEY, workspace_id uuid NOT NULL,
  company_code text NOT NULL CHECK(company_code IN ('WASS','PSTI')),
  sku text NOT NULL CHECK(length(btrim(sku)) BETWEEN 1 AND 100),
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
  description text NOT NULL DEFAULT '' CHECK(length(description)<=4000),
  category_id uuid NOT NULL, unit_id uuid NOT NULL, supplier_id uuid,
  default_location_id uuid,
  minimum_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK(minimum_quantity>=0 AND minimum_quantity<>'NaN'::numeric),
  unit_cost numeric(18,4) CHECK(unit_cost>=0 AND unit_cost<>'NaN'::numeric),
  selling_price numeric(18,4) CHECK(selling_price>=0 AND selling_price<>'NaN'::numeric),
  archived_at timestamptz, archived_by uuid,
  version bigint NOT NULL DEFAULT 1 CHECK(version>0),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL, updated_by uuid NOT NULL,
  CHECK((archived_at IS NULL)=(archived_by IS NULL)),
  UNIQUE(workspace_id,company_code,id),
  FOREIGN KEY(workspace_id,company_code) REFERENCES public.frt_companies(workspace_id,code),
  FOREIGN KEY(workspace_id,category_id) REFERENCES inventory.categories(workspace_id,id),
  FOREIGN KEY(workspace_id,unit_id) REFERENCES inventory.units(workspace_id,id),
  FOREIGN KEY(workspace_id,supplier_id) REFERENCES inventory.suppliers(workspace_id,id),
  FOREIGN KEY(workspace_id,company_code,default_location_id) REFERENCES inventory.locations(workspace_id,company_code,id)
);
CREATE UNIQUE INDEX inventory_item_sku ON inventory.items(workspace_id,company_code,lower(btrim(sku)));
CREATE INDEX inventory_item_list ON inventory.items(workspace_id,company_code,id);

CREATE TABLE inventory.item_identifiers (
  workspace_id uuid NOT NULL, company_code text NOT NULL, item_id uuid NOT NULL,
  kind text NOT NULL CHECK(kind IN ('barcode','qr')),
  value text NOT NULL CHECK(length(btrim(value)) BETWEEN 1 AND 512),
  PRIMARY KEY(item_id,kind),
  FOREIGN KEY(workspace_id,company_code,item_id) REFERENCES inventory.items(workspace_id,company_code,id)
);
CREATE UNIQUE INDEX inventory_identifier_value ON inventory.item_identifiers(workspace_id,company_code,kind,lower(btrim(value)));

-- Private data tables are reached only through the existing signed-workspace
-- authority. No new role, membership, or permissions on existing objects.
ALTER TABLE inventory.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory.item_identifiers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA inventory FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION inventory.require_workspace(p_workspace_id uuid) RETURNS uuid
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
     OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
     OR NOT coalesce(private.wm_board_config_session_active(),false) THEN
    RAISE EXCEPTION 'Signed Work Management session required' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END;
$$;
REVOKE ALL ON FUNCTION inventory.require_workspace(uuid) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.inventory_snapshot_v1(p_workspace_id uuid,p_company_code text DEFAULT NULL,
 p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 50,p_include_archived boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; page jsonb; n integer; cursor_id uuid;
BEGIN
  actor := inventory.require_workspace(p_workspace_id);
  IF (p_company_code IS NOT NULL AND p_company_code NOT IN ('WASS','PSTI'))
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_include_archived IS NULL THEN
    RAISE EXCEPTION 'Invalid inventory filter' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('identifiers',
    coalesce((SELECT jsonb_agg(jsonb_build_object('kind',x.kind,'value',x.value) ORDER BY x.kind)
      FROM inventory.item_identifiers x WHERE x.item_id=i.id),'[]'::jsonb)) ORDER BY i.id),'[]'::jsonb),count(*)
  INTO page,n FROM (
    SELECT * FROM inventory.items t WHERE t.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR t.company_code=p_company_code)
      AND (p_include_archived OR t.archived_at IS NULL)
      AND (p_after_id IS NULL OR t.id>p_after_id)
    ORDER BY t.id LIMIT p_limit+1
  ) i;
  IF n>p_limit THEN cursor_id := (page->(p_limit-1)->>'id')::uuid; page := page-p_limit; END IF;
  RETURN jsonb_build_object('contract','inventory-snapshot-v1','workspaceId',p_workspace_id,'actorId',actor,
    'companies',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'code',c.code,'name',c.name) ORDER BY c.code) FROM public.frt_companies c
      WHERE c.workspace_id=p_workspace_id AND c.code IN ('WASS','PSTI')),'[]'::jsonb),
    'categories',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.depth,c.name,c.id) FROM inventory.categories c WHERE c.workspace_id=p_workspace_id),'[]'::jsonb),
    'units',coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY u.name,u.id) FROM inventory.units u WHERE u.workspace_id=p_workspace_id),'[]'::jsonb),
    'suppliers',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.name,s.id) FROM inventory.suppliers s WHERE s.workspace_id=p_workspace_id),'[]'::jsonb),
    'locations',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.company_code,l.depth,l.name,l.id) FROM inventory.locations l WHERE l.workspace_id=p_workspace_id
      AND (p_company_code IS NULL OR l.company_code=p_company_code)),'[]'::jsonb),
    'items',page,'nextCursor',cursor_id,
    'activeItemCount',(SELECT count(*) FROM inventory.items i WHERE i.workspace_id=p_workspace_id AND i.archived_at IS NULL
      AND (p_company_code IS NULL OR i.company_code=p_company_code)),
    'transactionMetricsAvailable',false);
END;
$$;

-- All edits provide the complete directory record. Parent/owner are immutable;
-- stable physical and category identities must not be silently reparented.
CREATE FUNCTION public.inventory_save_reference_v1(p_workspace_id uuid,p_kind text,p_id uuid,
 p_expected_version bigint,p_record jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; result jsonb; nm text; parent uuid; lvl smallint; company text;
BEGIN
  actor := inventory.require_workspace(p_workspace_id);
  IF p_id IS NULL OR jsonb_typeof(p_record) IS DISTINCT FROM 'object'
     OR (p_expected_version IS NOT NULL AND p_expected_version<1) THEN
    RAISE EXCEPTION 'Invalid reference command' USING ERRCODE='22023';
  END IF;
  nm := btrim(p_record->>'name');
  CASE p_kind
    WHEN 'category' THEN
      parent := (p_record->>'parent_id')::uuid; lvl := CASE WHEN parent IS NULL THEN 1 ELSE 2 END;
      IF p_expected_version IS NULL THEN
        INSERT INTO inventory.categories AS c(id,workspace_id,name,depth,parent_id,created_by,updated_by)
          VALUES(p_id,p_workspace_id,nm,lvl,parent,actor,actor) RETURNING to_jsonb(c) INTO result;
      ELSE
        UPDATE inventory.categories c SET name=nm,version=c.version+1,updated_at=now(),updated_by=actor
          WHERE c.workspace_id=p_workspace_id AND c.id=p_id AND c.version=p_expected_version
            AND c.parent_id IS NOT DISTINCT FROM parent RETURNING to_jsonb(c) INTO result;
      END IF;
    WHEN 'unit' THEN
      IF p_expected_version IS NULL THEN
        INSERT INTO inventory.units AS u(id,workspace_id,name,created_by,updated_by)
          VALUES(p_id,p_workspace_id,nm,actor,actor) RETURNING to_jsonb(u) INTO result;
      ELSE
        UPDATE inventory.units u SET name=nm,version=u.version+1,updated_at=now(),updated_by=actor
          WHERE u.workspace_id=p_workspace_id AND u.id=p_id AND u.version=p_expected_version RETURNING to_jsonb(u) INTO result;
      END IF;
    WHEN 'supplier' THEN
      IF p_expected_version IS NULL THEN
        INSERT INTO inventory.suppliers AS s(id,workspace_id,name,contact_email,contact_phone,created_by,updated_by)
          VALUES(p_id,p_workspace_id,nm,nullif(btrim(p_record->>'contact_email'),''),nullif(btrim(p_record->>'contact_phone'),''),actor,actor)
          RETURNING to_jsonb(s) INTO result;
      ELSE
        UPDATE inventory.suppliers s SET name=nm,contact_email=nullif(btrim(p_record->>'contact_email'),''),
          contact_phone=nullif(btrim(p_record->>'contact_phone'),''),version=s.version+1,updated_at=now(),updated_by=actor
          WHERE s.workspace_id=p_workspace_id AND s.id=p_id AND s.version=p_expected_version RETURNING to_jsonb(s) INTO result;
      END IF;
    WHEN 'location' THEN
      parent := (p_record->>'parent_id')::uuid; lvl := (p_record->>'depth')::smallint; company := p_record->>'company_code';
      IF p_expected_version IS NULL THEN
        INSERT INTO inventory.locations AS l(id,workspace_id,company_code,name,depth,parent_id,created_by,updated_by)
          VALUES(p_id,p_workspace_id,company,nm,lvl,parent,actor,actor) RETURNING to_jsonb(l) INTO result;
      ELSE
        UPDATE inventory.locations l SET name=nm,version=l.version+1,updated_at=now(),updated_by=actor
          WHERE l.workspace_id=p_workspace_id AND l.id=p_id AND l.version=p_expected_version
            AND l.company_code=company AND l.depth=lvl AND l.parent_id IS NOT DISTINCT FROM parent RETURNING to_jsonb(l) INTO result;
      END IF;
    ELSE RAISE EXCEPTION 'Unknown inventory reference kind' USING ERRCODE='22023';
  END CASE;
  IF result IS NULL THEN RAISE EXCEPTION 'Reference changed or unavailable; reload' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('contract','inventory-reference-v1','workspaceId',p_workspace_id,'actorId',actor,'kind',p_kind,'record',result);
END;
$$;

CREATE FUNCTION public.inventory_save_item_v1(p_workspace_id uuid,p_id uuid,p_expected_version bigint,p_record jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; saved inventory.items%ROWTYPE; company text; k text; identifier text;
BEGIN
  actor := inventory.require_workspace(p_workspace_id);
  IF p_id IS NULL OR jsonb_typeof(p_record) IS DISTINCT FROM 'object'
    OR (p_expected_version IS NOT NULL AND p_expected_version<1)
    OR p_record ?| ARRAY['quantity','on_hand','reserved','archived_at','archived_by','version'] THEN
    RAISE EXCEPTION 'Invalid item master command' USING ERRCODE='22023';
  END IF;
  company := p_record->>'company_code';
  IF p_expected_version IS NULL THEN
    INSERT INTO inventory.items(id,workspace_id,company_code,sku,name,description,category_id,unit_id,supplier_id,default_location_id,
      minimum_quantity,unit_cost,selling_price,created_by,updated_by)
    VALUES(p_id,p_workspace_id,company,btrim(p_record->>'sku'),btrim(p_record->>'name'),coalesce(p_record->>'description',''),
      (p_record->>'category_id')::uuid,(p_record->>'unit_id')::uuid,(p_record->>'supplier_id')::uuid,(p_record->>'default_location_id')::uuid,
      coalesce((p_record->>'minimum_quantity')::numeric,0),(p_record->>'unit_cost')::numeric,(p_record->>'selling_price')::numeric,actor,actor)
    RETURNING * INTO saved;
  ELSE
    UPDATE inventory.items i SET sku=btrim(p_record->>'sku'),name=btrim(p_record->>'name'),description=coalesce(p_record->>'description',''),
      category_id=(p_record->>'category_id')::uuid,unit_id=(p_record->>'unit_id')::uuid,supplier_id=(p_record->>'supplier_id')::uuid,
      default_location_id=(p_record->>'default_location_id')::uuid,minimum_quantity=coalesce((p_record->>'minimum_quantity')::numeric,0),
      unit_cost=(p_record->>'unit_cost')::numeric,selling_price=(p_record->>'selling_price')::numeric,
      version=i.version+1,updated_at=now(),updated_by=actor
    WHERE i.workspace_id=p_workspace_id AND i.company_code=company AND i.id=p_id AND i.version=p_expected_version AND i.archived_at IS NULL
    RETURNING * INTO saved;
    IF NOT FOUND THEN RAISE EXCEPTION 'Item changed or unavailable; reload' USING ERRCODE='PT409'; END IF;
  END IF;
  FOREACH k IN ARRAY ARRAY['barcode','qr'] LOOP
    IF p_record ? k THEN
      IF jsonb_typeof(p_record->k) NOT IN ('string','null') THEN RAISE EXCEPTION 'Invalid identifier' USING ERRCODE='22023'; END IF;
      identifier := nullif(btrim(p_record->>k),'');
      IF identifier IS NULL THEN DELETE FROM inventory.item_identifiers x WHERE x.item_id=p_id AND x.kind=k;
      ELSE INSERT INTO inventory.item_identifiers(workspace_id,company_code,item_id,kind,value)
        VALUES(p_workspace_id,company,p_id,k,identifier)
        ON CONFLICT(item_id,kind) DO UPDATE SET value=excluded.value;
      END IF;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('contract','inventory-item-v1','workspaceId',p_workspace_id,'actorId',actor,'record',
    to_jsonb(saved) || jsonb_build_object('identifiers',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',x.kind,'value',x.value) ORDER BY x.kind)
      FROM inventory.item_identifiers x WHERE x.item_id=p_id),'[]'::jsonb)));
END;
$$;

CREATE FUNCTION public.inventory_archive_item_v1(p_workspace_id uuid,p_id uuid,p_expected_version bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; saved inventory.items%ROWTYPE;
BEGIN
  actor := inventory.require_workspace(p_workspace_id);
  UPDATE inventory.items i SET archived_at=now(),archived_by=actor,updated_at=now(),updated_by=actor,version=i.version+1
    WHERE i.workspace_id=p_workspace_id AND i.id=p_id AND i.version=p_expected_version AND i.archived_at IS NULL RETURNING * INTO saved;
  IF NOT FOUND THEN RAISE EXCEPTION 'Item changed or unavailable; reload' USING ERRCODE='PT409'; END IF;
  RETURN jsonb_build_object('contract','inventory-item-v1','workspaceId',p_workspace_id,'actorId',actor,'record',
    to_jsonb(saved) || jsonb_build_object('identifiers',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',x.kind,'value',x.value) ORDER BY x.kind)
      FROM inventory.item_identifiers x WHERE x.item_id=p_id),'[]'::jsonb)));
END;
$$;
REVOKE ALL ON FUNCTION public.inventory_snapshot_v1(uuid,text,uuid,integer,boolean),
  public.inventory_save_reference_v1(uuid,text,uuid,bigint,jsonb),
  public.inventory_save_item_v1(uuid,uuid,bigint,jsonb),
  public.inventory_archive_item_v1(uuid,uuid,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.inventory_snapshot_v1(uuid,text,uuid,integer,boolean),
  public.inventory_save_reference_v1(uuid,text,uuid,bigint,jsonb),
  public.inventory_save_item_v1(uuid,uuid,bigint,jsonb),
  public.inventory_archive_item_v1(uuid,uuid,bigint) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
