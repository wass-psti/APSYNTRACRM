-- CP-BOARD-IMPORT-PARITY-01D.2 candidate: atomic native Formula setup.
-- Not registered for deployment until disposable signed acceptance passes.
BEGIN;
CREATE FUNCTION public.wm_spreadsheet_formula_board_create_once(
 p_request_id uuid,p_workspace_id uuid,p_folder_id uuid,p_name text,
 p_description text,p_primary_label text,p_columns jsonb,p_source_digest text,p_formulas jsonb
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid(); bid uuid; replay boolean; digest text; col jsonb;
 spec jsonb; part jsonb; target public.work_board_columns%ROWTYPE;
 ref public.work_board_columns%ROWTYPE; pos integer; configured integer[]:='{}';
 expression text; refs jsonb; suffix text; version timestamptz; receipt jsonb; v_name text; v_position integer;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
   OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
 THEN RAISE EXCEPTION 'Signed workspace required' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_source_digest IS NULL OR p_source_digest !~ '^[0-9a-f]{64}$'
   OR jsonb_typeof(p_columns) IS DISTINCT FROM 'array' OR jsonb_typeof(p_formulas) IS DISTINCT FROM 'array'
 THEN RAISE EXCEPTION 'Invalid Formula creation review' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_columns) NOT BETWEEN 1 AND 30 OR jsonb_array_length(p_formulas) NOT BETWEEN 1 AND 30
   OR octet_length(p_formulas::text)>262144
   OR (SELECT count(*) FROM jsonb_array_elements(p_columns) c WHERE c->>'data_type'='formula')<>jsonb_array_length(p_formulas)
 THEN RAISE EXCEPTION 'Invalid Formula column coverage' USING ERRCODE='22023'; END IF;
 -- Same advisory lock and existing creation receipt. Bind the entire typed
 -- schema and Formula manifest, including literal segments, to this intent.
 digest:=encode(sha256(convert_to(jsonb_build_array('formula-v1',p_source_digest,p_columns,p_formulas)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0));
 SELECT EXISTS(SELECT 1 FROM private.wm_spreadsheet_board_intents i WHERE i.actor_id=actor AND i.workspace_id=p_workspace_id AND i.request_id=p_request_id) INTO replay;
 bid:=public.wm_spreadsheet_board_create_once(p_request_id,p_workspace_id,p_folder_id,p_name,p_description,p_primary_label,'[]'::jsonb,digest);
 IF replay THEN RETURN bid; END IF;
 -- Reuse the existing signed schema mutation for ordinary columns.
 -- Its legacy config normalizer rejects Formula; create Formula only within
 -- this authenticated, already-owned, atomic import transaction using the
 -- registered native Formula shape normalizer and equivalent audit checks.
 -- Do not modify schema mutation permissions or the global normalizer.
 FOR col IN SELECT value FROM jsonb_array_elements(p_columns) LOOP
  IF coalesce(col->>'data_type','') NOT IN ('text','long_text','number','status','email','date','checkbox','url','timeline','dropdown','people','formula')
   OR jsonb_typeof(col->'config') IS DISTINCT FROM 'object'
   OR (col->>'data_type'='formula' AND col->'config'<>'{}'::jsonb)
  THEN RAISE EXCEPTION 'Invalid reviewed starting column' USING ERRCODE='22023'; END IF;
  IF col->>'data_type'='formula' THEN
   v_name:=btrim(coalesce(col->>'name',''));
   IF char_length(v_name) NOT BETWEEN 1 AND 80
    OR EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=bid AND lower(c.name)=lower(v_name))
    OR public.work_board_access(bid,'manage') IS DISTINCT FROM TRUE
   THEN RAISE EXCEPTION 'Formula column management denied or duplicate name' USING ERRCODE='42501'; END IF;
   SELECT coalesce(max(position),-1)+1 INTO v_position FROM public.work_board_columns WHERE board_id=bid;
   INSERT INTO public.work_board_columns
    (board_id,column_key,name,data_type,position,config,visible,required,created_by,updated_by)
   VALUES(bid,'custom:'||gen_random_uuid()::text,v_name,'formula',v_position,
    public.work_board_normalize_column_shape('formula','{}'::jsonb),true,false,actor,actor);
   PERFORM public.work_board_log(bid,'column.created','Custom column created','column',
    (SELECT id::text FROM public.work_board_columns WHERE board_id=bid AND position=v_position),
    jsonb_build_object('name',v_name,'data_type','formula'));
   UPDATE public.work_boards SET updated_by=actor,updated_at=clock_timestamp() WHERE id=bid;
  ELSE
   SELECT updated_at INTO version FROM public.work_boards WHERE id=bid;
   receipt:=public.wm_board_schema_mutate(bid,version,'create',NULL,col->>'name',col->>'data_type',col->'config',true,false);
  END IF;
 END LOOP;
 FOR spec IN SELECT value FROM jsonb_array_elements(p_formulas) LOOP
  IF jsonb_typeof(spec) IS DISTINCT FROM 'object' OR coalesce(spec->>'position','') !~ '^[0-9]{1,2}$'
   OR jsonb_typeof(spec->'parts') IS DISTINCT FROM 'array'
  THEN RAISE EXCEPTION 'Invalid reviewed Formula' USING ERRCODE='22023'; END IF;
  pos:=(spec->>'position')::integer;
  SELECT * INTO target FROM public.work_board_columns c WHERE c.board_id=bid AND c.position=pos AND c.data_type='formula';
  IF target.id IS NULL OR pos=ANY(configured) OR jsonb_array_length(spec->'parts') NOT BETWEEN 1 AND 4000
  THEN RAISE EXCEPTION 'Formula target coverage differs' USING ERRCODE='22023'; END IF;
  expression:='';refs:='{}';
  FOR part IN SELECT value FROM jsonb_array_elements(spec->'parts') LOOP
   IF jsonb_typeof(part)='string' THEN
    expression:=expression||(part #>> '{}');
   ELSIF part='{"record":true}'::jsonb THEN expression:=expression||'{record}';
   ELSIF jsonb_typeof(part)='object' AND coalesce(part->>'position','') ~ '^[0-9]{1,2}$'
    AND (part - 'position' - 'suffix')='{}'::jsonb THEN
    SELECT * INTO ref FROM public.work_board_columns c WHERE c.board_id=bid AND c.position=(part->>'position')::integer;
    suffix:=coalesce(part->>'suffix','');
    IF ref.id IS NULL OR (ref.data_type='formula' AND NOT ref.position=ANY(configured))
     OR (suffix<>'' AND (suffix NOT IN ('start','end') OR ref.data_type<>'timeline'))
    THEN RAISE EXCEPTION 'Invalid or unresolved Formula reference' USING ERRCODE='22023'; END IF;
    expression:=expression||'{'||ref.id::text||CASE WHEN suffix='' THEN '' ELSE '#'||suffix END||'}';
    refs:=refs||jsonb_build_object(ref.id::text,ref.name);
   ELSE RAISE EXCEPTION 'Invalid Formula segment' USING ERRCODE='22023'; END IF;
  END LOOP;
  IF char_length(expression) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Formula length is invalid' USING ERRCODE='22023'; END IF;
  UPDATE public.work_board_columns SET
   config=public.work_board_normalize_column_shape('formula',jsonb_build_object('formula',expression,'refs',refs)),
   updated_by=actor,updated_at=clock_timestamp()
  WHERE id=target.id AND board_id=bid AND data_type='formula'
    AND system_key IS NULL AND column_key LIKE 'custom:%'
    AND NOT EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.column_id=target.id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Formula configuration no longer editable' USING ERRCODE='42501'; END IF;
  PERFORM public.work_board_log(bid,'column.updated','Custom column updated','column',target.id::text,
   jsonb_build_object('name',target.name,'data_type','formula'));
  UPDATE public.work_boards SET updated_by=actor,updated_at=clock_timestamp() WHERE id=bid;
  configured:=array_append(configured,pos);
 END LOOP;
 RETURN bid;
END $$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_formula_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text,jsonb) TO authenticated;
COMMIT;
