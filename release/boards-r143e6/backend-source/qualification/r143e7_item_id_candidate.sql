-- R143E7 reviewed Item ID candidate. Disposable qualification only; not a production migration.
-- Logical Item ID uses the existing numeric cell wire contract; a private
-- allocation registry retains numeric identifiers and independent custom-key ordinals.
BEGIN;
CREATE TABLE private.wm_item_id_counter (
 column_id uuid PRIMARY KEY REFERENCES public.work_board_columns(id) ON DELETE CASCADE,
 last_number bigint NOT NULL DEFAULT 0 CHECK(last_number BETWEEN 0 AND 9007199254740991),
 last_sequence bigint NOT NULL DEFAULT 0 CHECK(last_sequence BETWEEN 0 AND 9007199254740991)
);
CREATE TABLE private.wm_item_id_registry (
 column_id uuid NOT NULL REFERENCES private.wm_item_id_counter(column_id) ON DELETE CASCADE,
 item_id uuid NOT NULL,
 id_number bigint NOT NULL CHECK(id_number BETWEEN 1 AND 9007199254740991),
 ordinal bigint NOT NULL CHECK(ordinal BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(column_id,item_id), UNIQUE(column_id,id_number), UNIQUE(column_id,ordinal)
);
ALTER TABLE private.wm_item_id_counter ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_item_id_registry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_item_id_counter,private.wm_item_id_registry FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.wm_item_id_allocate(p_column uuid,p_item uuid,p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n bigint; s bigint;
BEGIN
 -- Lock before looking up an existing allocation; concurrent creators serialize.
 PERFORM 1 FROM private.wm_item_id_counter WHERE column_id=p_column FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing Item ID allocator'; END IF;
 SELECT id_number INTO n FROM private.wm_item_id_registry WHERE column_id=p_column AND item_id=p_item;
 IF n IS NULL THEN
  UPDATE private.wm_item_id_counter SET last_number=last_number+1,last_sequence=last_sequence+1 WHERE column_id=p_column RETURNING last_number,last_sequence INTO n,s;
  INSERT INTO private.wm_item_id_registry VALUES(p_column,p_item,n,s);
 END IF;
 INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
 VALUES(p_item,p_column,pg_catalog.to_jsonb(n),p_actor,pg_catalog.clock_timestamp())
 ON CONFLICT(item_id,column_id) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
END; $$;
CREATE FUNCTION private.wm_item_id_new_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid;
BEGIN
 FOR c IN SELECT id FROM public.work_board_columns WHERE board_id=NEW.board_id AND config->'item_id_v1'='true'::jsonb ORDER BY id LOOP
  PERFORM private.wm_item_id_allocate(c,NEW.id,NEW.created_by);
 END LOOP;
 RETURN NEW;
END; $$;
CREATE TRIGGER wm_item_id_new_item AFTER INSERT ON public.work_board_items FOR EACH ROW EXECUTE FUNCTION private.wm_item_id_new_item();
CREATE FUNCTION private.wm_item_id_guard_value() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; iid uuid; expected bigint;
BEGIN
 IF TG_OP='DELETE' THEN
  IF EXISTS(SELECT 1 FROM private.wm_item_id_registry WHERE column_id=OLD.column_id AND item_id=OLD.item_id)
   AND EXISTS(SELECT 1 FROM public.work_board_items WHERE id=OLD.item_id)
   AND EXISTS(SELECT 1 FROM public.work_board_columns WHERE id=OLD.column_id AND config->'item_id_v1'='true'::jsonb)
  THEN RAISE EXCEPTION 'Generated Item IDs cannot be cleared' USING ERRCODE='42501'; END IF;
  RETURN OLD;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF (OLD.column_id,OLD.item_id) IS DISTINCT FROM (NEW.column_id,NEW.item_id)
    AND EXISTS(SELECT 1 FROM private.wm_item_id_registry WHERE column_id=OLD.column_id AND item_id=OLD.item_id)
  THEN RAISE EXCEPTION 'Generated Item ID cannot be reassigned' USING ERRCODE='42501'; END IF;
 END IF;
 cid:=NEW.column_id; iid:=NEW.item_id;
 IF EXISTS(SELECT 1 FROM public.work_board_columns WHERE id=cid AND config->'item_id_v1'='true'::jsonb) THEN
  SELECT r.id_number INTO expected FROM private.wm_item_id_registry r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id AND c.board_id=i.board_id WHERE r.column_id=cid AND r.item_id=iid;
  IF expected IS NULL OR NEW.value IS DISTINCT FROM pg_catalog.to_jsonb(expected) THEN RAISE EXCEPTION 'Generated Item IDs are read-only' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER wm_item_id_guard_value BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_values FOR EACH ROW EXECUTE FUNCTION private.wm_item_id_guard_value();
CREATE FUNCTION private.wm_item_id_guard_column() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  IF OLD.config->'item_id_v1'='true'::jsonb AND EXISTS(SELECT 1 FROM public.work_boards WHERE id=OLD.board_id) THEN RAISE EXCEPTION 'Item ID column removal requires a reviewed recovery operation' USING ERRCODE='42501'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.config->'item_id_v1'='true'::jsonb AND NOT EXISTS(SELECT 1 FROM private.wm_item_id_counter WHERE column_id=NEW.id) THEN RAISE EXCEPTION 'Item ID must be activated through its allocator' USING ERRCODE='42501'; END IF;
 IF TG_OP='INSERT' THEN RETURN NEW; END IF;
 IF OLD.config->'item_id_v1'='true'::jsonb AND (NEW.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb OR NEW.data_type IS DISTINCT FROM 'number' OR NEW.board_id IS DISTINCT FROM OLD.board_id OR NEW.system_key IS NOT NULL) THEN RAISE EXCEPTION 'Item ID type cannot be converted' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER wm_item_id_guard_column BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_columns FOR EACH ROW EXECUTE FUNCTION private.wm_item_id_guard_column();
CREATE FUNCTION private.wm_item_id_guard_move() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF OLD.board_id IS DISTINCT FROM NEW.board_id AND EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id IN (OLD.board_id,NEW.board_id) AND config->'item_id_v1'='true'::jsonb) THEN RAISE EXCEPTION 'Cross-board move with Item ID requires reviewed migration' USING ERRCODE='42501'; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER wm_item_id_guard_move BEFORE UPDATE OF board_id ON public.work_board_items FOR EACH ROW EXECUTE FUNCTION private.wm_item_id_guard_move();
REVOKE ALL ON FUNCTION private.wm_item_id_allocate(uuid,uuid,uuid),private.wm_item_id_new_item(),private.wm_item_id_guard_value(),private.wm_item_id_guard_column(),private.wm_item_id_guard_move() FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.wm_board_item_id_configure(p_board_id uuid,p_expected_updated_at timestamptz,p_action text,p_column_id uuid,p_name text,p_settings jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; col uuid; n bigint; s bigint:=0; item_row record; cfg jsonb; r jsonb; v_name text;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board management denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('create','adopt','settings','rename') THEN RAISE EXCEPTION 'Invalid action'; END IF;
 IF p_action IN ('create','adopt') THEN
  -- Freeze concurrent item/cell writers during the one-time backfill. No data is
  -- changed unless the complete transaction succeeds. Schedule in low traffic.
  LOCK TABLE public.work_board_items IN SHARE ROW EXCLUSIVE MODE;
  LOCK TABLE public.work_board_item_values IN SHARE ROW EXCLUSIVE MODE;
 END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF b.id IS NULL OR b.status<>'active' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.id IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4f-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99') THEN RAISE EXCEPTION 'Only ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before saving' USING ERRCODE='40001'; END IF;
 IF pg_catalog.jsonb_typeof(p_settings) IS DISTINCT FROM 'object' OR coalesce(p_settings->>'mode','') NOT IN ('number','custom') OR coalesce(p_settings->>'copy','') NOT IN ('id','url') OR coalesce(p_settings->>'prefix','') !~ '^[A-Za-z0-9$_+*()]{0,8}$' OR (p_settings->>'mode'='custom' AND coalesce(p_settings->>'prefix','')='') OR pg_catalog.jsonb_typeof(p_settings->'zeros') IS DISTINCT FROM 'number' OR coalesce(p_settings->>'zeros','') !~ '^([0-9]|1[0-2])$' THEN RAISE EXCEPTION 'Invalid Item ID settings' USING ERRCODE='22023'; END IF;
 cfg:=pg_catalog.jsonb_build_object('item_id_v1',true,'item_id_settings',pg_catalog.jsonb_build_object('mode',p_settings->>'mode','prefix',coalesce(p_settings->>'prefix',''),'zeros',(p_settings->>'zeros')::integer,'copy',p_settings->>'copy'));
 IF p_action='create' THEN
  IF p_column_id IS NOT NULL THEN RAISE EXCEPTION 'Invalid create request'; END IF;
  r:=public.wm_board_schema_mutate(p_board_id,p_expected_updated_at,'create',NULL,p_name,'number','{}'::jsonb,true,false);
  col:=(r->>'column_id')::uuid;
 ELSE col:=p_column_id; END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=col AND board_id=p_board_id FOR UPDATE;
 IF c.id IS NULL OR c.data_type<>'number' OR c.system_key IS NOT NULL OR c.required OR NOT (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_') THEN RAISE EXCEPTION 'Protected or incompatible column' USING ERRCODE='42501'; END IF;
 IF p_action IN ('create','adopt') THEN
  IF EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.board_id=p_board_id AND private.wm_r143c_hidden_v1(i.group_id)) THEN RAISE EXCEPTION 'Restore hidden groups before enabling Item ID' USING ERRCODE='55000'; END IF;
  IF c.config->'item_id_v1'='true'::jsonb OR EXISTS(SELECT 1 FROM private.wm_item_id_counter WHERE column_id=col) THEN RAISE EXCEPTION 'Item ID is already active'; END IF;
  -- Do not round, overwrite or renumber imported IDs. Reject incompatible values.
  IF EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.column_id=col AND v.value IS NOT NULL AND v.value<>'null'::jsonb AND (CASE WHEN pg_catalog.jsonb_typeof(v.value)='number' THEN (v.value#>>'{}')::numeric<1 OR (v.value#>>'{}')::numeric>9007199254740991 OR (v.value#>>'{}')::numeric<>pg_catalog.trunc((v.value#>>'{}')::numeric) ELSE true END)) THEN RAISE EXCEPTION 'Existing IDs must be positive unique safe integers'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_values WHERE column_id=col AND value IS NOT NULL AND value<>'null'::jsonb GROUP BY (value#>>'{}')::numeric HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate imported IDs; no changes made'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_values v LEFT JOIN public.work_board_items i ON i.id=v.item_id AND i.board_id=p_board_id WHERE v.column_id=col AND i.id IS NULL) THEN RAISE EXCEPTION 'Foreign cell detected'; END IF;
  SELECT coalesce(max((value#>>'{}')::numeric),0)::bigint INTO n FROM public.work_board_item_values WHERE column_id=col AND value IS NOT NULL AND value<>'null'::jsonb;
  INSERT INTO private.wm_item_id_counter VALUES(col,n,0);
  FOR item_row IN SELECT x.id,v.value FROM public.work_board_items x LEFT JOIN public.work_board_item_values v ON v.item_id=x.id AND v.column_id=col WHERE x.board_id=p_board_id ORDER BY x.created_at,x.id LOOP
   IF item_row.value IS NOT NULL AND item_row.value<>'null'::jsonb THEN
    UPDATE private.wm_item_id_counter SET last_sequence=last_sequence+1 WHERE column_id=col RETURNING last_sequence INTO s;
    INSERT INTO private.wm_item_id_registry VALUES(col,item_row.id,(item_row.value#>>'{}')::numeric::bigint,s);
   ELSE PERFORM private.wm_item_id_allocate(col,item_row.id,auth.uid()); END IF;
  END LOOP;
 ELSE
  IF c.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Item ID is not active'; END IF;
 END IF;
 v_name:=CASE WHEN p_action='rename' THEN pg_catalog.btrim(coalesce(p_name,'')) ELSE c.name END;
 IF pg_catalog.char_length(v_name) NOT BETWEEN 1 AND 80 OR EXISTS(SELECT 1 FROM public.work_board_columns x WHERE x.board_id=p_board_id AND x.id<>col AND pg_catalog.lower(x.name)=pg_catalog.lower(v_name)) THEN RAISE EXCEPTION 'Invalid or duplicate column name'; END IF;
 UPDATE public.work_board_columns SET name=v_name,config= c.config||cfg,updated_by=auth.uid(),updated_at=pg_catalog.clock_timestamp() WHERE id=col;
 PERFORM public.work_board_log(p_board_id,'column.updated','Item ID '||p_action,'column',col::text,pg_catalog.jsonb_build_object('item_id_action',p_action));
 UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=pg_catalog.clock_timestamp() WHERE id=p_board_id RETURNING updated_at INTO b.updated_at;
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id,'action',p_action,'column_id',col,'updated_at',b.updated_at);
END; $$;
CREATE FUNCTION public.wm_board_item_id_read(p_board_id uuid,p_item_ids uuid[]) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board read denied' USING ERRCODE='42501'; END IF;
 IF p_item_ids IS NULL OR pg_catalog.cardinality(p_item_ids)>200 THEN RAISE EXCEPTION 'Invalid Item ID page'; END IF;
 RETURN coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('item_id',r.item_id,'column_id',r.column_id,'ordinal',r.ordinal)) FROM private.wm_item_id_registry r JOIN public.work_board_columns c ON c.id=r.column_id AND c.board_id=p_board_id AND c.config->'item_id_v1'='true'::jsonb JOIN public.work_board_items i ON i.id=r.item_id AND i.board_id=p_board_id WHERE r.item_id=ANY(p_item_ids) AND NOT private.wm_r143c_hidden_v1(i.group_id)),'[]'::jsonb);
END; $$;
REVOKE ALL ON FUNCTION public.wm_board_item_id_configure(uuid,timestamptz,text,uuid,text,jsonb),public.wm_board_item_id_read(uuid,uuid[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_id_configure(uuid,timestamptz,text,uuid,text,jsonb),public.wm_board_item_id_read(uuid,uuid[]) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
