-- CP-BOARD-STATUS-OPERATIONS-04. No existing column data changed on install.
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
CREATE TABLE private.wm_status_conversion_snapshot_v1(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 column_id uuid NOT NULL REFERENCES public.work_board_columns(id) ON DELETE CASCADE,
 converted_by uuid NOT NULL,
 source_column jsonb NOT NULL,
 source_cells jsonb NOT NULL,
 target_type text NOT NULL CHECK(target_type IN ('text','long_text','dropdown')),
 converted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX wm_status_conversion_board_v1_idx ON private.wm_status_conversion_snapshot_v1(board_id);
CREATE INDEX wm_status_conversion_column_v1_idx ON private.wm_status_conversion_snapshot_v1(column_id);
ALTER TABLE private.wm_status_conversion_snapshot_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_status_conversion_snapshot_v1 FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.wm_board_status_column_operation_v1(
 p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,
 p_action text,p_target_type text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 b public.work_boards%ROWTYPE;
 c public.work_board_columns%ROWTYPE;
 v record;
 cfg jsonb;
 converted jsonb;
 validated jsonb;
 v_name text;
 suffix text;
 n integer:=1;
 new_id uuid;
 target_type text;
 value_rows integer:=0;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true
 OR auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Board management denied' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('duplicate-only','duplicate-values','convert')
 OR (p_action='convert' AND (p_target_type IS NULL OR p_target_type NOT IN ('text','long_text','dropdown')))
 OR (p_action IN ('duplicate-only','duplicate-values') AND p_target_type IS NOT NULL) THEN
  RAISE EXCEPTION 'Unsupported Status operation' USING ERRCODE='22023';
 END IF;
 -- Same per-board legacy import/group/item-create advisory key, plus the
 -- dedicated Status policy lock. NOWAIT means concurrent work is retried,
 -- not blocked on unrelated boards or tables.
 IF NOT pg_try_advisory_xact_lock(hashtextextended(p_board_id::text,0)) THEN
  RAISE EXCEPTION 'Board is busy; refresh before retrying' USING ERRCODE='PT409'; END IF;
 PERFORM private.wm_status_policy_lock_v1(p_board_id);
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 IF b.id IS NULL OR NOT private.wm_status_policy_ordinary_v1(b.id)
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Only ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF private.wm_r143c_board_has_recovery_v1(b.id) THEN
  RAISE EXCEPTION 'Restore recovered groups before changing columns' USING ERRCODE='PT409'; END IF;
 -- Ordinary single-cell/CAS writers lock items before reading column types.
 -- Import, group and item-create writers share the legacy advisory key.
 -- Limit interactive operations to prevent excessively long transactions.
 IF (SELECT count(*) FROM public.work_board_items WHERE board_id=b.id)>5000 THEN
  RAISE EXCEPTION 'Board exceeds interactive Status operation limit (5000 items)' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE board_id=b.id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_groups WHERE board_id=b.id ORDER BY id FOR SHARE NOWAIT;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN
  RAISE EXCEPTION 'Board changed; refresh before continuing' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE NOWAIT;
 IF c.id IS NULL OR c.data_type<>'status' OR c.system_key IS NOT NULL OR c.required
 OR NOT (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_') THEN
  RAISE EXCEPTION 'Only ordinary custom Status columns are supported' USING ERRCODE='42501';
 END IF;
 -- Fail on unknown metadata or references instead of silently dropping them.
 IF jsonb_typeof(c.config->'labels') IS DISTINCT FROM 'array'
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(c.config) k WHERE k NOT IN ('labels','default_label_id','validation'))
 OR EXISTS(SELECT 1 FROM public.work_board_item_values x LEFT JOIN public.work_board_items i ON i.id=x.item_id
           WHERE x.column_id=c.id AND i.board_id IS DISTINCT FROM b.id) THEN
  RAISE EXCEPTION 'Unexpected Status metadata or foreign item reference' USING ERRCODE='22023';
 END IF;
 IF p_action<>'duplicate-only' AND EXISTS(SELECT 1 FROM public.work_board_import_extended_refs WHERE column_id=c.id) THEN
  RAISE EXCEPTION 'Imported extended references require separate qualification' USING ERRCODE='PT409'; END IF;
 IF p_action='convert' AND EXISTS(SELECT 1 FROM private.wm_status_policy_v1 x WHERE x.column_id=c.id
 AND (x.required OR x.allowed_label_ids IS NOT NULL OR x.edit_allowed_user_ids IS NOT NULL OR cardinality(x.notification_recipient_ids)>0)) THEN
  RAISE EXCEPTION 'Remove active Status settings before converting this column' USING ERRCODE='42501'; END IF;
 -- The source label IDs and their mappings have to be valid and unique.
 cfg:=public.work_board_normalize_column_config('status',c.config);
 IF cfg->'labels' IS DISTINCT FROM c.config->'labels' OR cfg->>'default_label_id' IS DISTINCT FROM c.config->>'default_label_id' THEN
  RAISE EXCEPTION 'Status configuration requires separate qualification' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_values x WHERE x.column_id=c.id
  AND x.value IS NOT NULL AND x.value<>'null'::jsonb
  AND (jsonb_typeof(x.value)<>'string' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=x.value#>>'{}'))) THEN
  RAISE EXCEPTION 'Unknown Status cell value; no changes made' USING ERRCODE='22023';
 END IF;
 IF p_action IN ('duplicate-only','duplicate-values') THEN
  IF (SELECT count(*) FROM public.work_board_columns WHERE board_id=b.id)>=30 THEN
   RAISE EXCEPTION 'Board column limit reached' USING ERRCODE='22023';
  END IF;
  LOOP
   suffix:=CASE WHEN n=1 THEN ' copy' ELSE ' copy '||n::text END;
   v_name:=left(c.name,80-char_length(suffix))||suffix;
   EXIT WHEN NOT EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id=b.id AND lower(name)=lower(v_name));
   n:=n+1;
  END LOOP;
  INSERT INTO public.work_board_columns(board_id,column_key,name,data_type,position,config,visible,created_by,updated_by)
   VALUES(b.id,'custom:'||gen_random_uuid()::text,v_name,'status',
    (SELECT coalesce(max(position),-1)+1 FROM public.work_board_columns WHERE board_id=b.id),c.config,c.visible,auth.uid(),auth.uid())
   RETURNING id INTO new_id;
  -- Copy the exact existing rows (including explicit nulls and inactive but
  -- historically valid label IDs), not just the current loaded browser page.
  IF p_action='duplicate-values' THEN
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
   SELECT x.item_id,new_id,x.value,auth.uid(),clock_timestamp()
   FROM public.work_board_item_values x WHERE x.column_id=c.id;
  GET DIAGNOSTICS value_rows=ROW_COUNT;
  END IF;
  target_type:='status';
 ELSE
  new_id:=c.id;target_type:=p_target_type;
  IF target_type='dropdown' THEN
   SELECT public.work_board_normalize_column_config('dropdown',jsonb_build_object('options',
     jsonb_agg(jsonb_build_object('id',l->>'id','label',l->>'name','color',l->>'color') ORDER BY pos),
     'validation',coalesce(c.config->'validation','{}'::jsonb)))
    INTO cfg FROM jsonb_array_elements(c.config->'labels') WITH ORDINALITY AS a(l,pos);
  ELSE
   cfg:=public.work_board_normalize_column_config(target_type,jsonb_build_object('validation',coalesce(c.config->'validation','{}'::jsonb)));
  END IF;
  -- Keep exact source metadata and cell rows (including timestamps) for
  -- authorized recovery review. No public table or read RPC is exposed.
  INSERT INTO private.wm_status_conversion_snapshot_v1(board_id,column_id,converted_by,source_column,source_cells,target_type)
  SELECT b.id,c.id,auth.uid(),to_jsonb(c),
   coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.item_id) FROM public.work_board_item_values x WHERE x.column_id=c.id),'[]'::jsonb),target_type;
  -- In addition to stored null rows, do not convert missing cells into a
  -- column whose preserved existing validation requires nonempty values.
  IF (coalesce((cfg#>>'{validation,required}')::boolean,false)
      OR EXISTS(SELECT 1 FROM jsonb_array_elements(cfg#>'{validation,rules}') z WHERE z->>'operator'='not_empty'))
     AND EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.board_id=b.id AND NOT EXISTS(
      SELECT 1 FROM public.work_board_item_values x WHERE x.item_id=i.id AND x.column_id=c.id AND x.value IS NOT NULL AND x.value<>'null'::jsonb)) THEN
   RAISE EXCEPTION 'Existing blank cells conflict with preserved validation' USING ERRCODE='22023'; END IF;
  UPDATE public.work_board_columns SET data_type=target_type,config=cfg,updated_by=auth.uid(),updated_at=clock_timestamp()
   WHERE id=c.id;
  FOR v IN SELECT item_id,value FROM public.work_board_item_values WHERE column_id=c.id LOOP
   IF v.value IS NULL OR v.value='null'::jsonb THEN
    converted:=v.value;
    PERFORM public.work_board_validate_column_value(b.id,c.id,NULL);
   ELSE
    SELECT CASE WHEN target_type='dropdown' THEN jsonb_build_array(l->>'id') ELSE to_jsonb(l->>'name') END INTO converted FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=v.value#>>'{}';
    IF converted IS NULL THEN RAISE EXCEPTION 'Status mapping missing' USING ERRCODE='22023'; END IF;
    validated:=public.work_board_validate_column_value(b.id,c.id,converted);
    IF validated IS DISTINCT FROM converted THEN
     RAISE EXCEPTION 'Conversion would alter a label value' USING ERRCODE='22023';
    END IF;
   END IF;
   UPDATE public.work_board_item_values SET value=converted,updated_by=auth.uid(),updated_at=clock_timestamp()
    WHERE item_id=v.item_id AND column_id=c.id;
   value_rows:=value_rows+1;
  END LOOP;
 END IF;
 PERFORM public.work_board_log(b.id,CASE WHEN p_action='convert' THEN 'column.updated' ELSE 'column.duplicated' END,
  CASE WHEN p_action='convert' THEN 'Status type converted' ELSE 'Status column duplicated' END,
  'column',new_id::text,jsonb_build_object('source_column_id',c.id,'from_type','status','to_type',target_type,'value_rows',value_rows,'action',p_action));
 UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=clock_timestamp()
  WHERE id=b.id RETURNING updated_at INTO b.updated_at;
 RETURN jsonb_build_object('board_id',b.id,'source_column_id',c.id,'column_id',new_id,
  'action',p_action,'data_type',target_type,'value_rows',value_rows,'updated_at',b.updated_at);
END;
$$;
REVOKE ALL ON FUNCTION public.wm_board_status_column_operation_v1(uuid,uuid,timestamptz,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_column_operation_v1(uuid,uuid,timestamptz,text,text) TO authenticated;

-- One private personal Status label template per workspace and account.
-- A template contains label definitions/default only: no values or ACLs.
CREATE TABLE private.wm_status_template_v1(
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL,
 name text NOT NULL,
 config jsonb NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,user_id)
);
ALTER TABLE private.wm_status_template_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_status_template_v1 FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.wm_board_status_template_read_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); t private.wm_status_template_v1%ROWTYPE;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Status template access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO t FROM private.wm_status_template_v1 WHERE workspace_id=p_workspace_id AND user_id=actor;
 IF t.user_id IS NULL THEN RETURN jsonb_build_object('workspace_id',p_workspace_id,'template',NULL); END IF;
 RETURN jsonb_build_object('workspace_id',p_workspace_id,'template',jsonb_build_object('name',t.name,'config',t.config,'revision',t.revision,'updated_at',t.updated_at));
END $$;

CREATE FUNCTION public.wm_board_status_template_save_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); b public.work_boards%ROWTYPE;c public.work_board_columns%ROWTYPE;cfg jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true
 OR NOT private.wm_status_policy_ordinary_v1(p_board_id) THEN
  RAISE EXCEPTION 'Status template management denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR SHARE NOWAIT;
 IF b.id IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at
 OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'Board changed; refresh' USING ERRCODE='PT409'; END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=b.id FOR SHARE NOWAIT;
 IF c.id IS NULL OR c.data_type<>'status' OR c.system_key IS NOT NULL OR c.required
 OR NOT (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
 OR public.work_board_access(b.id,'manage') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Only ordinary custom Status columns can be saved as templates' USING ERRCODE='42501'; END IF;
 cfg:=public.work_board_normalize_column_config('status',c.config-'validation')-'validation';
 INSERT INTO private.wm_status_template_v1(workspace_id,user_id,name,config,revision) VALUES(b.workspace_id,actor,c.name,cfg,1)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET name=excluded.name,config=excluded.config,
 revision=wm_status_template_v1.revision+1,updated_at=clock_timestamp();
 RETURN public.wm_board_status_template_read_v1(b.workspace_id);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_status_template_read_v1(uuid),public.wm_board_status_template_save_v1(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_template_read_v1(uuid),public.wm_board_status_template_save_v1(uuid,uuid,timestamptz) TO authenticated;
NOTIFY pgrst,'reload schema';
