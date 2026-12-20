-- R142-B CANDIDATE ONLY. Requires R142-A; optional R135 table may be installed ONLY in disposable test environment.
-- Do not execute in production until signed positive/negative, concurrency and load tests pass.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $r141_guard$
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
END $r141_guard$;

DO $$ BEGIN
 IF to_regprocedure('private.wm_r142_ordinary_board_v1(uuid,text)') IS NULL OR to_regprocedure('public.wm_r142_item_updates_read_v1(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'R142-A must be installed first'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.board_id<>u.board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE i.board_id<>r.board_id OR c.board_id<>r.board_id) THEN RAISE EXCEPTION 'Existing collaboration board mismatch; investigate before continuing'; END IF;
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_subitems_contract_v1() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE t regclass:=to_regclass('private.wm_board_subitems_v1');
BEGIN
 IF t IS NULL THEN RETURN TRUE; END IF;
 RETURN EXISTS(SELECT 1 FROM pg_class WHERE oid=t AND relkind='r' AND relrowsecurity)
 AND NOT has_table_privilege('authenticated',t,'SELECT,INSERT,UPDATE,DELETE') AND NOT has_table_privilege('anon',t,'SELECT,INSERT,UPDATE,DELETE')
 AND (SELECT array_agg(attname::text||':'||format_type(atttypid,atttypmod) ORDER BY attname) FROM pg_attribute WHERE attrelid=t AND attnum>0 AND NOT attisdropped)=ARRAY['archived_at:timestamp with time zone','created_at:timestamp with time zone','created_by:uuid','due_date:date','due_time:time(0) without time zone','id:uuid','owner_id:uuid','parent_id:uuid','status:text','title:text','updated_at:timestamp with time zone']::text[]
 AND EXISTS(SELECT 1 FROM pg_constraint k JOIN pg_attribute p ON p.attrelid=k.conrelid AND p.attnum=k.conkey[1] JOIN pg_attribute i ON i.attrelid=k.confrelid AND i.attnum=k.confkey[1] WHERE k.conrelid=t AND k.contype='f' AND k.confrelid='public.work_board_items'::regclass AND cardinality(k.conkey)=1 AND cardinality(k.confkey)=1 AND p.attname='parent_id' AND i.attname='id' AND k.confdeltype='c')
 AND to_regprocedure('public.wm_board_subitems_mutate_v1(uuid,uuid,text,uuid,timestamptz,jsonb)') IS NOT NULL;
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_group_limit_reason_v1(p_group uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE n bigint; b bigint;
BEGIN
 IF (SELECT count(*) FROM public.work_board_items WHERE group_id=p_group)>500 THEN RETURN 'Group exceeds the candidate limit of 500 items'; END IF;
 SELECT count(*),coalesce(sum(octet_length(u.body)),0) INTO n,b FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group;
 IF n>2000 OR b>8388608 THEN RETURN 'Group exceeds the text update budget (2,000 updates or 8 MiB)'; END IF;
 SELECT count(*),coalesce(sum(octet_length(v.value::text)),0) INTO n,b FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id WHERE i.group_id=p_group;
 IF n>25000 OR b>16777216 THEN RETURN 'Group exceeds the custom cell budget (25,000 values or 16 MiB)'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_item_values v ON v.item_id=r.item_id AND v.column_id=r.column_id WHERE i.group_id=p_group) THEN RETURN 'Group contains ambiguous ordinary and extended cell values'; END IF;
 SELECT coalesce(sum(octet_length(r.content)),0) INTO b FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id WHERE i.group_id=p_group;
 IF b>8388608 THEN RETURN 'Group exceeds the extended reference budget (8 MiB)'; END IF;
 IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN
  EXECUTE 'SELECT count(*) FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.group_id=$1' INTO n USING p_group;
  IF n>2000 THEN RETURN 'Group exceeds the candidate limit of 2,000 subitems'; END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE OR REPLACE FUNCTION private.wm_group_ops_board_v1(p_id uuid,p_required text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_r142_ordinary_board_v1(p_id,p_required) IS TRUE
 AND private.wm_r142_subitems_contract_v1() IS TRUE
 AND NOT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_id AND c.config->'item_id_v1'='true'::jsonb);
$$;
CREATE OR REPLACE FUNCTION private.wm_group_ops_dependencies_v1(p_group uuid,p_move boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE dep record; present boolean; relation_name text;
BEGIN
 -- Archived parents and attachment records remain outside this candidate.
 IF EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.group_id=p_group AND i.archived_at IS NOT NULL) THEN RAISE EXCEPTION 'Group contains archived items' USING ERRCODE='0A000'; END IF;
 -- No reviewed mapping exists for child-of-update or child-of-subitem dependencies.
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.work_board_item_updates'::regclass,'public.work_board_import_extended_refs'::regclass,to_regclass('private.wm_board_subitems_v1'))) THEN RAISE EXCEPTION 'Unreviewed collaboration dependency' USING ERRCODE='0A000'; END IF;
 FOR dep IN SELECT k.conrelid,k.confrelid,k.conkey,k.confkey,n.nspname,c.relname,a.attname
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 WHERE k.contype='f' AND k.confrelid IN ('public.work_board_items'::regclass,'public.work_board_groups'::regclass)
 LOOP
  relation_name:=dep.nspname||'.'||dep.relname;
  IF (cardinality(dep.conkey)=1 AND cardinality(dep.confkey)=1 AND (SELECT attname FROM pg_attribute WHERE attrelid=dep.confrelid AND attnum=dep.confkey[1])='id') AND (
   (dep.confrelid='public.work_board_groups'::regclass AND dep.attname='group_id' AND relation_name IN ('public.work_board_items','public.wm_board_group_view_state')) OR
   (dep.confrelid='public.work_board_items'::regclass AND dep.attname='item_id' AND relation_name IN ('public.work_board_item_values','public.work_board_item_updates','public.work_board_import_extended_refs')) OR
   (dep.confrelid='public.work_board_items'::regclass AND dep.attname='parent_id' AND relation_name='private.wm_board_subitems_v1') OR
   (NOT p_move AND dep.confrelid='public.work_board_items'::regclass AND dep.attname='item_id' AND relation_name='private.wm_item_id_registry')) THEN CONTINUE; END IF;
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
DECLARE ids jsonb; reason text;
BEGIN
 IF private.wm_group_ops_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE board_id=p_board_id AND id=p_group_id) THEN RAISE EXCEPTION 'Group transfer denied' USING ERRCODE='42501'; END IF;
 IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=p_board_id)<=1 THEN reason:='Source board must retain at least one group';
 ELSE
  reason:=private.wm_r142_group_limit_reason_v1(p_group_id);
  IF reason IS NULL THEN
   BEGIN PERFORM private.wm_group_ops_dependencies_v1(p_group_id,TRUE);
   EXCEPTION WHEN feature_not_supported THEN reason:='Group contains archived items, files or an unsupported linked record'; END;
  END IF;
 END IF;
 IF reason IS NOT NULL THEN RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'destinations','[]'::jsonb,'reason',reason); END IF;
 SELECT coalesce(jsonb_agg(b.id ORDER BY b.name),'[]'::jsonb) INTO ids FROM public.work_boards b
 JOIN public.work_boards s ON s.id=p_board_id AND s.workspace_id=b.workspace_id
 WHERE b.id<>s.id AND b.status='active' AND private.wm_group_ops_board_v1(b.id,'manage') AND private.wm_group_ops_compatible_v1(s.id,b.id);
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'destinations',ids,'reason',CASE WHEN jsonb_array_length(ids)=0 THEN 'No authorized board has the same workspace, members and supported column configuration' ELSE NULL END);
END $$;
CREATE OR REPLACE FUNCTION public.wm_group_operation_v1(p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text,p_destination_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); g public.work_board_groups%ROWTYPE;
 target uuid; new_group uuid; pos integer; mapping jsonb; reason text; v_move boolean:=p_action='move'; bid uuid;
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
 reason:=private.wm_r142_group_limit_reason_v1(g.id);
 IF reason IS NOT NULL THEN RAISE EXCEPTION '%',reason USING ERRCODE='54000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=g.id AND board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items x ON x.id=v.item_id JOIN public.work_board_columns c ON c.id=v.column_id WHERE x.group_id=g.id AND c.board_id<>p_board_id) THEN RAISE EXCEPTION 'Inconsistent group records' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items x ON x.id=u.item_id WHERE x.group_id=g.id AND u.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items x ON x.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE x.group_id=g.id AND (r.board_id<>p_board_id OR c.board_id<>p_board_id)) THEN RAISE EXCEPTION 'Inconsistent group collaboration records' USING ERRCODE='55000'; END IF;
 IF EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items x ON x.id=f.item_id WHERE x.group_id=g.id) THEN RAISE EXCEPTION 'Groups with files require a separate reviewed transfer or copy' USING ERRCODE='0A000'; END IF;
 IF to_regprocedure('public.wm_r142_item_updates_read_v1(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'Signed update contract unavailable' USING ERRCODE='55000'; END IF;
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
  -- One bounded mapping, reused for set-based writes. Insert parents before dependents.
  SELECT coalesce(jsonb_agg(jsonb_build_object('old_id',id,'new_id',gen_random_uuid()) ORDER BY position,id),'[]'::jsonb) INTO mapping FROM public.work_board_items WHERE group_id=g.id AND archived_at IS NULL;
  INSERT INTO public.work_board_items(id,board_id,group_id,title,status,assignee_id,due_date,notes,position,created_by,updated_by)
   SELECT m.new_id,p_board_id,new_group,i.title,i.status,i.assignee_id,i.due_date,i.notes,i.position,actor,actor FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_items i ON i.id=m.old_id;
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
   SELECT m.new_id,v.column_id,v.value,actor,clock_timestamp() FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_values v ON v.item_id=m.old_id JOIN public.work_board_columns c ON c.id=v.column_id AND c.board_id=p_board_id WHERE c.config->'item_id_v1' IS DISTINCT FROM 'true'::jsonb;
  -- Extended references follow normal values so the cell-write override trigger cannot erase the new reference.
  INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by,updated_at)
   SELECT p_board_id,m.new_id,r.column_id,r.content,actor,clock_timestamp() FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_import_extended_refs r ON r.item_id=m.old_id WHERE r.board_id=p_board_id;
  IF to_regclass('private.wm_board_subitems_v1') IS NOT NULL THEN
   EXECUTE 'INSERT INTO private.wm_board_subitems_v1(parent_id,title,owner_id,status,due_date,due_time,created_by) SELECT m.new_id,s.title,s.owner_id,s.status,s.due_date,s.due_time,$2 FROM jsonb_to_recordset($1) AS m(old_id uuid,new_id uuid) JOIN private.wm_board_subitems_v1 s ON s.parent_id=m.old_id WHERE s.archived_at IS NULL ORDER BY s.created_at,s.id' USING mapping,actor;
  END IF;
  IF p_action='updates' THEN
   INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at)
    SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_updates u ON u.item_id=m.old_id WHERE u.board_id=p_board_id ORDER BY u.created_at,u.id;
  END IF;
  PERFORM public.work_board_log(p_board_id,'group.duplicated','Group duplicated','group',new_group::text,jsonb_build_object('source_group_id',g.id,'include_updates',p_action='updates'));
 END IF;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id IN (p_board_id,target);
 RETURN jsonb_build_object('boardId',p_board_id,'sourceGroupId',g.id,'groupId',new_group,'destinationId',target,'action',p_action);
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_update_scope_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item update board mismatch' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION private.wm_r142_reference_scope_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Extended reference item board mismatch' USING ERRCODE='23503'; END IF;
 PERFORM 1 FROM public.work_board_columns WHERE id=NEW.column_id AND board_id=NEW.board_id FOR KEY SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Extended reference column board mismatch' USING ERRCODE='23503'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.wm_r142_update_scope_guard_v1(),private.wm_r142_reference_scope_guard_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER wm_r142_update_scope_guard BEFORE INSERT OR UPDATE OF board_id,item_id ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_r142_update_scope_guard_v1();
CREATE TRIGGER wm_r142_reference_scope_guard BEFORE INSERT OR UPDATE OF board_id,item_id,column_id ON public.work_board_import_extended_refs FOR EACH ROW EXECUTE FUNCTION private.wm_r142_reference_scope_guard_v1();

REVOKE ALL ON FUNCTION private.wm_r142_subitems_contract_v1(),private.wm_r142_group_limit_reason_v1(uuid),private.wm_group_ops_board_v1(uuid,text),private.wm_group_ops_dependencies_v1(uuid,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_group_destinations_v1(uuid,uuid),public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_group_destinations_v1(uuid,uuid),public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid) TO authenticated;
DO $$ BEGIN IF private.wm_r142_subitems_contract_v1() IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Unreviewed subitem schema'; END IF; END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
