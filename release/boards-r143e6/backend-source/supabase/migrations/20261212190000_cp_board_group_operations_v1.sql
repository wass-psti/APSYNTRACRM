-- Revision 141: final core group operations, reconciled from deployed definitions.
-- Replayable source; no pilot fixtures or production-specific test sessions required.
-- Production already activated manually: register as applied, do not re-run there.

CREATE OR REPLACE FUNCTION private.wm_group_ops_board_v1(p_id uuid,p_required text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_board_config_session_active() IS TRUE
 AND to_regclass('private.wm_board_subitems_v1') IS NULL
 AND NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_id AND c.config->'item_id_v1'='true'::jsonb)
 AND public.work_board_access(p_id,p_required) IS TRUE
 AND NOT private.wm_board_is_protected(p_id)
 AND EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_id AND b.status='active'
  AND b.archived_at IS NULL AND b.trashed_at IS NULL
  AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
  AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99')
  AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs'));
$$;

CREATE OR REPLACE FUNCTION private.wm_group_ops_compatible_v1(p_source uuid,p_target uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_source<>p_target AND EXISTS(SELECT 1 FROM public.work_boards s JOIN public.work_boards d ON d.workspace_id=s.workspace_id WHERE s.id=p_source AND d.id=p_target)
 AND NOT EXISTS((SELECT user_id,role FROM public.work_board_members WHERE board_id=p_source EXCEPT SELECT user_id,role FROM public.work_board_members WHERE board_id=p_target)
 UNION ALL (SELECT user_id,role FROM public.work_board_members WHERE board_id=p_target EXCEPT SELECT user_id,role FROM public.work_board_members WHERE board_id=p_source))
 -- Name-based column mapping must be one-to-one on both boards at operation time.
 AND NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id IN (p_source,p_target) GROUP BY c.board_id,lower(c.name) HAVING count(*)>1)
 AND NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id IN (p_source,p_target)
   AND (c.config->'item_id_v1'='true'::jsonb OR c.data_type NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage')))
 AND (SELECT coalesce(jsonb_agg(jsonb_build_array(lower(name),data_type,system_key,required,config) ORDER BY lower(name)),'[]'::jsonb) FROM public.work_board_columns WHERE board_id=p_source)
 = (SELECT coalesce(jsonb_agg(jsonb_build_array(lower(name),data_type,system_key,required,config) ORDER BY lower(name)),'[]'::jsonb) FROM public.work_board_columns WHERE board_id=p_target);
$$;

CREATE OR REPLACE FUNCTION private.wm_group_ops_dependencies_v1(p_group uuid,p_move boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE dep record; present boolean; relation_name text;
BEGIN
 -- Core release: do not mutate groups with untested collaboration or historical data.
 IF EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.group_id=p_group AND i.archived_at IS NOT NULL)
 OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id WHERE i.group_id=p_group)
 OR EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group) THEN
  RAISE EXCEPTION 'Group contains archived items, extended references or updates; operation not enabled in core release' USING ERRCODE='0A000';
 END IF;
 FOR dep IN SELECT k.conrelid,k.confrelid,k.conkey,k.confkey,n.nspname,c.relname,a.attname
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 WHERE k.contype='f' AND k.confrelid IN ('public.work_board_items'::regclass,'public.work_board_groups'::regclass)
 LOOP
  relation_name:=dep.nspname||'.'||dep.relname;
  IF relation_name IN ('public.work_board_items','public.work_board_item_values','public.work_board_item_updates','public.work_board_import_extended_refs','public.wm_board_group_view_state','private.wm_board_subitems_v1') OR
     (NOT p_move AND relation_name='private.wm_item_id_registry') THEN CONTINUE; END IF;
  IF cardinality(dep.conkey)<>1 OR cardinality(dep.confkey)<>1 OR
     (SELECT attname FROM pg_attribute WHERE attrelid=dep.confrelid AND attnum=dep.confkey[1])<>'id' THEN
   RAISE EXCEPTION 'Unreviewed composite group dependency' USING ERRCODE='0A000'; END IF;
  IF dep.confrelid='public.work_board_items'::regclass THEN
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d JOIN public.work_board_items i ON d.%I=i.id WHERE i.group_id=$1)',dep.nspname,dep.relname,dep.attname) INTO present USING p_group;
  ELSE
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d WHERE d.%I=$1)',dep.nspname,dep.relname,dep.attname) INTO present USING p_group;
  END IF;
  IF present THEN RAISE EXCEPTION 'Group contains attachments or unsupported linked records' USING ERRCODE='0A000'; END IF;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.wm_group_destinations_v1(p_board_id uuid,p_group_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE ids jsonb;
BEGIN
 IF private.wm_group_ops_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE board_id=p_board_id AND id=p_group_id) THEN RAISE EXCEPTION 'Group transfer denied' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<=1
 OR (SELECT count(*) FROM public.work_board_items WHERE group_id=p_group_id)>200
 OR EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.group_id=p_group_id AND i.archived_at IS NOT NULL)
 OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id WHERE i.group_id=p_group_id)
 OR EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group_id)
 OR EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items i ON i.id=f.item_id WHERE i.group_id=p_group_id) THEN
  RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'destinations','[]'::jsonb);
 END IF;
 SELECT coalesce(jsonb_agg(b.id ORDER BY b.name),'[]'::jsonb) INTO ids FROM public.work_boards b
 JOIN public.work_boards s ON s.id=p_board_id AND s.workspace_id=b.workspace_id
 WHERE b.id<>s.id AND b.status='active' AND private.wm_group_ops_board_v1(b.id,'manage') AND private.wm_group_ops_compatible_v1(s.id,b.id);
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'destinations',ids);
END $$;

CREATE OR REPLACE FUNCTION public.wm_group_operation_v1(p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text,p_destination_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); g public.work_board_groups%ROWTYPE; i public.work_board_items%ROWTYPE;
 target uuid; new_group uuid; new_item uuid; pos integer; n integer; v_move boolean:=p_action='move'; bid uuid;
BEGIN
 IF actor IS NULL OR p_action IS NULL OR p_action NOT IN ('items','updates','move') OR p_expected_updated_at IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR
 (v_move AND (p_destination_id IS NULL OR p_destination_id=p_board_id)) OR (NOT v_move AND p_destination_id IS NOT NULL) THEN RAISE EXCEPTION 'Invalid group operation' USING ERRCODE='22023'; END IF;
 target:=CASE WHEN v_move THEN p_destination_id ELSE p_board_id END;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied' USING ERRCODE='42501'; END IF;
 -- Same advisory lock as existing group writers; deterministic order for two boards.
 FOR bid IN SELECT DISTINCT x FROM unnest(ARRAY[p_board_id,target]) AS t(x) ORDER BY x LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(bid::text,0));
  PERFORM 1 FROM public.work_boards WHERE id=bid FOR UPDATE;
 END LOOP;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied after locking' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM public.work_board_groups WHERE board_id=p_board_id AND id=p_group_id FOR UPDATE;
 IF NOT FOUND OR g.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Group changed; refresh before retrying' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE board_id IN (p_board_id,target) ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id IN (p_board_id,target) ORDER BY board_id,user_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_items WHERE group_id=g.id ORDER BY id FOR UPDATE;
 PERFORM 1 FROM public.work_board_columns WHERE board_id IN (p_board_id,target) ORDER BY id FOR UPDATE;
 IF private.wm_group_ops_board_v1(p_board_id,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE OR private.wm_group_ops_board_v1(target,CASE WHEN v_move THEN 'manage' ELSE 'edit' END) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Group operation denied after membership and schema locks' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id WHERE x.group_id=g.id FOR UPDATE OF v;
 PERFORM 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id FOR UPDATE OF u;
 PERFORM 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items x ON x.id=r.item_id WHERE x.group_id=g.id FOR UPDATE OF r;
 IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN EXECUTE 'SELECT 1 FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.group_id=$1 FOR UPDATE OF s' USING g.id; END IF;
 SELECT count(*) INTO n FROM public.work_board_items WHERE group_id=g.id;
 IF n>200 THEN RAISE EXCEPTION 'Group operation limited to 200 items in this release' USING ERRCODE='54000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=g.id AND board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id JOIN public.work_board_columns c ON c.id=v.column_id WHERE x.group_id=g.id AND c.board_id<>p_board_id) THEN RAISE EXCEPTION 'Inconsistent group records' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id AND u.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items x ON x.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE x.group_id=g.id AND (r.board_id<>p_board_id OR c.board_id<>p_board_id)) THEN RAISE EXCEPTION 'Inconsistent group collaboration records' USING ERRCODE='55000'; END IF;
 IF p_action='updates' AND EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id) AND (to_regprocedure('public.wm_get_board_item_workspace(uuid)') IS NULL OR NOT coalesce(has_function_privilege('authenticated',to_regprocedure('public.wm_get_board_item_workspace(uuid)'),'EXECUTE'),false)) THEN RAISE EXCEPTION 'Item update access contract unavailable' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id)>2000 THEN RAISE EXCEPTION 'Group operation limited to 2,000 text updates in this release' USING ERRCODE='54000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items x ON x.id=f.item_id WHERE x.group_id=g.id) THEN RAISE EXCEPTION 'Groups with files require a separate reviewed transfer or copy' USING ERRCODE='0A000'; END IF;
 -- Update copying/preservation is outside the initial pilot scope.
 IF p_action='updates' OR (v_move AND EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id)) THEN
  RAISE EXCEPTION 'Item update operations are disabled during the initial pilot' USING ERRCODE='0A000';
 END IF;
 PERFORM private.wm_group_ops_dependencies_v1(g.id,v_move);
 IF v_move THEN
  IF private.wm_group_ops_compatible_v1(p_board_id,target) IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Destination columns or membership are incompatible' USING ERRCODE='22023'; END IF;
  IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<=1 THEN RAISE EXCEPTION 'Source board must retain at least one group' USING ERRCODE='22023'; END IF;
  -- Preserve assignment semantics only with identical membership audiences; no silent owner loss.
  IF EXISTS((SELECT user_id,role FROM public.work_board_members WHERE board_id=p_board_id EXCEPT SELECT user_id,role FROM public.work_board_members WHERE board_id=target)
    UNION ALL (SELECT user_id,role FROM public.work_board_members WHERE board_id=target EXCEPT SELECT user_id,role FROM public.work_board_members WHERE board_id=p_board_id)) THEN RAISE EXCEPTION 'Destination membership differs; transfer requires reviewed access mapping' USING ERRCODE='42501'; END IF;
  SELECT coalesce(max(position),-1)+1 INTO pos FROM public.work_board_groups WHERE board_id=target;
  UPDATE public.work_board_groups SET board_id=target,position=pos,updated_at=clock_timestamp() WHERE id=g.id;
  UPDATE public.work_board_groups SET position=position-1,updated_at=clock_timestamp() WHERE board_id=p_board_id AND position>g.position;
  UPDATE public.work_board_items SET board_id=target,updated_by=actor,updated_at=clock_timestamp() WHERE group_id=g.id;
  UPDATE public.work_board_item_values v SET column_id=d.id,updated_by=actor,updated_at=clock_timestamp()
   FROM public.work_board_columns c JOIN public.work_board_columns d ON d.board_id=target AND lower(d.name)=lower(c.name)
   WHERE c.board_id=p_board_id AND v.column_id=c.id AND EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=v.item_id AND x.group_id=g.id);
  UPDATE public.work_board_import_extended_refs r SET board_id=target,column_id=d.id,updated_by=actor,updated_at=clock_timestamp()
   FROM public.work_board_columns c JOIN public.work_board_columns d ON d.board_id=target AND lower(d.name)=lower(c.name)
   WHERE c.board_id=p_board_id AND r.column_id=c.id AND EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=r.item_id AND x.group_id=g.id);
  UPDATE public.work_board_item_updates u SET board_id=target WHERE EXISTS(SELECT 1 FROM public.work_board_items x WHERE x.id=u.item_id AND x.group_id=g.id);
  DELETE FROM public.wm_board_group_view_state WHERE board_id=p_board_id AND group_id=g.id;
  new_group:=g.id;
  PERFORM public.work_board_log(p_board_id,'group.transferred_out','Group moved to another board','group',g.id::text,jsonb_build_object('destination_id',target));
  PERFORM public.work_board_log(target,'group.transferred_in','Group received','group',g.id::text,jsonb_build_object('source_id',p_board_id));
 ELSE
  IF EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id=p_board_id AND config->'item_id_v1'='true'::jsonb) AND NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.work_board_items'::regclass AND tgname='wm_item_id_new_item' AND tgenabled IN ('O','A')) THEN RAISE EXCEPTION 'Generated Item ID allocator unavailable' USING ERRCODE='55000'; END IF;
  -- Advance source revision as well so a repeated stale request cannot duplicate twice.
  UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g.id;
  UPDATE public.work_board_groups SET position=position+1,updated_at=clock_timestamp() WHERE board_id=p_board_id AND position>g.position;
  INSERT INTO public.work_board_groups(board_id,title,position,accent_color) VALUES(p_board_id,left('Duplicate of '||g.title,120),g.position+1,g.accent_color) RETURNING id INTO new_group;
  FOR i IN SELECT * FROM public.work_board_items WHERE group_id=g.id AND archived_at IS NULL ORDER BY position,id LOOP
   INSERT INTO public.work_board_items(board_id,group_id,title,status,assignee_id,due_date,notes,position,created_by,updated_by)
    VALUES(p_board_id,new_group,i.title,i.status,i.assignee_id,i.due_date,i.notes,i.position,actor,actor) RETURNING id INTO new_item;
   INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
    SELECT new_item,v.column_id,v.value,actor,clock_timestamp() FROM public.work_board_item_values v JOIN public.work_board_columns c ON c.id=v.column_id AND c.board_id=p_board_id WHERE v.item_id=i.id AND c.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb;
   INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by,updated_at)
    SELECT p_board_id,new_item,r.column_id,r.content,actor,clock_timestamp() FROM public.work_board_import_extended_refs r WHERE r.item_id=i.id AND r.board_id=p_board_id;
   IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN
    EXECUTE 'INSERT INTO private.wm_board_subitems_v1(parent_id,title,owner_id,status,due_date,due_time,created_by) SELECT $1,title,owner_id,status,due_date,due_time,$2 FROM private.wm_board_subitems_v1 WHERE parent_id=$3 AND archived_at IS NULL ORDER BY created_at,id' USING new_item,actor,i.id;
   END IF;
   IF p_action='updates' THEN
    INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at)
     SELECT p_board_id,new_item,body,created_by,created_at,updated_at FROM public.work_board_item_updates WHERE item_id=i.id AND board_id=p_board_id ORDER BY created_at,id;
   END IF;
  END LOOP;
  PERFORM public.work_board_log(p_board_id,'group.duplicated','Group duplicated','group',new_group::text,jsonb_build_object('source_group_id',g.id,'include_updates',p_action='updates'));
 END IF;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id IN (p_board_id,target);
 RETURN jsonb_build_object('boardId',p_board_id,'sourceGroupId',g.id,'groupId',new_group,'destinationId',target,'action',p_action);
END $$;

REVOKE ALL ON FUNCTION private.wm_group_ops_board_v1(uuid,text),private.wm_group_ops_compatible_v1(uuid,uuid),private.wm_group_ops_dependencies_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_group_destinations_v1(uuid,uuid),public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_group_destinations_v1(uuid,uuid),public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) TO authenticated;

DO $after$
DECLARE f record;
BEGIN
 FOR f IN SELECT * FROM (VALUES
 ('private.wm_group_ops_board_v1(uuid,text)', 'f0c994647569c103a417c0cc99cc6ae5', false),
 ('private.wm_group_ops_compatible_v1(uuid,uuid)', '24d89fbc4daefa11a519923a0b22b1dd', false),
 ('private.wm_group_ops_dependencies_v1(uuid,boolean)', '6328f83a2bf59d48822bacca9f815355', false),
 ('public.wm_group_destinations_v1(uuid,uuid)', '29599282a9357b658294a4825242df1e', true),
 ('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)', '1c1221b9f5955887a3f3762e42ff9576', true)
 ) v(signature, expected_md5, allow_authenticated) LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure(f.signature)
    AND md5(replace(p.prosrc,E'\r\n',E'\n'))=f.expected_md5 AND p.prosecdef
    AND EXISTS(SELECT 1 FROM unnest(p.proconfig) c(setting) WHERE c.setting IN ('search_path=""','search_path='))
    AND has_function_privilege('authenticated',p.oid,'EXECUTE')=f.allow_authenticated
    AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
    AND NOT EXISTS(SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a WHERE a.grantee=0 AND a.privilege_type='EXECUTE')) THEN
    RAISE EXCEPTION 'Unexpected function definition or privileges: %',f.signature;
  END IF;
 END LOOP;
END $after$;

NOTIFY pgrst,'reload schema';
