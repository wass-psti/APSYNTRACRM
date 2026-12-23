-- Disposable acceptance fixture, NOT an application migration.
-- Seed only a blank local Supabase instance from the dedicated acceptance job.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('apsyntra.fixture', true) IS DISTINCT FROM 'team-board-recovery-local' OR
    to_regclass('public.work_boards') IS NOT NULL OR to_regclass('storage.objects') IS NULL THEN
  RAISE EXCEPTION 'Expected an explicitly marked blank disposable Supabase database.';
 END IF;
END $guard$;
CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, status text NOT NULL DEFAULT 'active');
CREATE TABLE public.workspace_members (workspace_id uuid,user_id uuid,active boolean NOT NULL DEFAULT true, PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.work_boards (id uuid PRIMARY KEY, workspace_id uuid NOT NULL, name text NOT NULL, status text NOT NULL DEFAULT 'active',updated_by uuid,updated_at timestamptz DEFAULT clock_timestamp());
CREATE TABLE public.work_board_members (board_id uuid REFERENCES public.work_boards,user_id uuid,role text NOT NULL,PRIMARY KEY(board_id,user_id));
CREATE TABLE public.work_board_groups (id uuid PRIMARY KEY, board_id uuid NOT NULL REFERENCES public.work_boards,title text NOT NULL,accent_color text,updated_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE public.work_board_items (id uuid PRIMARY KEY,board_id uuid NOT NULL REFERENCES public.work_boards,group_id uuid NOT NULL REFERENCES public.work_board_groups,title text NOT NULL);
CREATE TABLE public.work_board_columns (id uuid PRIMARY KEY,board_id uuid NOT NULL REFERENCES public.work_boards);
CREATE TABLE public.work_board_item_values (item_id uuid REFERENCES public.work_board_items,column_id uuid REFERENCES public.work_board_columns);
CREATE TABLE public.work_board_import_extended_refs (item_id uuid REFERENCES public.work_board_items,column_id uuid REFERENCES public.work_board_columns,board_id uuid REFERENCES public.work_boards);
CREATE TABLE public.work_board_item_updates (item_id uuid REFERENCES public.work_board_items,board_id uuid REFERENCES public.work_boards);
CREATE TABLE public.work_board_item_files (id uuid PRIMARY KEY,item_id uuid REFERENCES public.work_board_items,board_id uuid REFERENCES public.work_boards,storage_path text NOT NULL);
CREATE TABLE private.fixture_events (id bigint GENERATED ALWAYS AS IDENTITY,action text,entity_id text);

-- These access and shell helpers model the fixture's two signed members.
-- The archive's lifecycle/history functions below are unchanged.
CREATE FUNCTION public.current_workspace_id(actor uuid) RETURNS uuid
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.workspace_id FROM public.workspace_members m
 WHERE m.user_id=actor AND m.active AND actor=auth.uid() LIMIT 1
$$;
CREATE FUNCTION private.wm_r142_ordinary_board_v1(bid uuid,capability text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.work_board_members m JOIN public.work_boards b ON b.id=m.board_id
 WHERE m.board_id=bid AND m.user_id=auth.uid() AND b.status='active'
 AND b.workspace_id=public.current_workspace_id(auth.uid())
 AND (capability='view' OR (capability='edit' AND m.role IN ('owner','editor')) OR (capability='manage' AND m.role='owner')))
$$;
CREATE FUNCTION public.work_board_access(p_board_id uuid,p_required text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_r142_ordinary_board_v1(p_board_id,p_required)
$$;
CREATE FUNCTION public.wm_r143_empty_group_history_v1(wid uuid,tab text,start_at timestamptz,end_at timestamptz) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF auth.uid() IS NULL OR wid IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN
   RAISE EXCEPTION 'Fixture workspace required' USING ERRCODE='42501';
  END IF;
  IF tab NOT IN ('archive','trash') OR (tab='archive' AND (start_at IS NULL OR end_at<=start_at)) THEN
   RAISE EXCEPTION 'Invalid history range' USING ERRCODE='22023';
  END IF;
  RETURN '[]'::jsonb;
 END;
$$;
CREATE FUNCTION public.work_board_log(bid uuid,event text,label text,kind text,entity_id text,details jsonb) RETURNS void
 LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO private.fixture_events(action,entity_id) VALUES(event,entity_id)
$$;
REVOKE ALL ON FUNCTION public.current_workspace_id(uuid),public.work_board_access(uuid,text),public.wm_r143_empty_group_history_v1(uuid,text,timestamptz,timestamptz),public.work_board_log(uuid,text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.work_board_access(uuid,text) TO authenticated;

CREATE TABLE private.wm_r143_group_recovery_v2 (
 group_id uuid PRIMARY KEY REFERENCES public.work_board_groups(id) ON DELETE RESTRICT,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE RESTRICT,
 lifecycle text NOT NULL CHECK(lifecycle IN ('archive','trash')),
 occurred_at timestamptz NOT NULL,
 actor_id uuid NOT NULL,
 item_count bigint NOT NULL CHECK(item_count>=0)
);
CREATE INDEX wm_r143c_recovery_board_idx ON private.wm_r143_group_recovery_v2(board_id,lifecycle,occurred_at);
ALTER TABLE private.wm_r143_group_recovery_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_r143_group_recovery_v2 FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.wm_r143c_hidden_v1(p_group uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group);
$$;

CREATE FUNCTION public.wm_r143c_storage_writable_v1(p_bucket text,p_name text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE gid uuid; bid uuid; iid uuid;
BEGIN
 IF p_bucket IS DISTINCT FROM 'work-board-files' THEN RETURN TRUE; END IF;
 IF split_part(p_name,'/',1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR split_part(p_name,'/',2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN FALSE; END IF;
 bid:=split_part(p_name,'/',1)::uuid; iid:=split_part(p_name,'/',2)::uuid;
 IF public.work_board_access(bid,'view') IS DISTINCT FROM TRUE THEN RETURN FALSE; END IF;
 SELECT group_id INTO gid FROM public.work_board_items WHERE id=iid AND board_id=bid FOR SHARE;
 IF gid IS NULL THEN RETURN TRUE; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=gid FOR SHARE;
 RETURN NOT private.wm_r143c_hidden_v1(gid);
END $$;
REVOKE ALL ON FUNCTION public.wm_r143c_storage_writable_v1(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143c_storage_writable_v1(text,text) TO authenticated;
CREATE POLICY wm_r143c_storage_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING (public.wm_r143c_storage_writable_v1(bucket_id,name));
CREATE POLICY wm_r143c_storage_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING (public.wm_r143c_storage_writable_v1(bucket_id,name)) WITH CHECK (public.wm_r143c_storage_writable_v1(bucket_id,name));
CREATE POLICY wm_r143c_storage_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (public.wm_r143c_storage_writable_v1(bucket_id,name));
-- Reject current native/unreviewed linked records. No cross-application objects
-- are changed or copied by group lifecycle. Only single-column item FKs may be inspected.
CREATE FUNCTION private.wm_r143c_check_links_v1(p_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d record; present boolean;
BEGIN
 FOR d IN SELECT k.conkey,k.confkey,k.convalidated,n.nspname,c.relname,a.attname,(SELECT attname FROM pg_attribute WHERE attrelid=k.confrelid AND attnum=k.confkey[1]) AS target
 FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
 WHERE k.contype='f' AND k.confrelid='public.work_board_items'::regclass LOOP
  IF NOT d.convalidated OR cardinality(d.conkey)<>1 OR cardinality(d.confkey)<>1 OR d.target<>'id' THEN RAISE EXCEPTION 'Unreviewed item dependency; group unchanged' USING ERRCODE='0A000'; END IF;
  IF (d.nspname='public' AND d.relname IN ('work_board_item_values','work_board_item_updates','work_board_item_files','work_board_import_extended_refs') AND d.attname='item_id') OR (d.nspname='private' AND d.relname='wm_board_subitems_v1' AND d.attname='parent_id') OR (d.nspname='private' AND d.relname='wm_item_id_registry' AND d.attname='item_id') THEN CONTINUE; END IF;
  EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.%I d JOIN public.work_board_items i ON i.id=d.%I WHERE i.group_id=$1)',d.nspname,d.relname,d.attname) INTO present USING p_group;
  IF present THEN RAISE EXCEPTION 'Group contains native or unreviewed linked records' USING ERRCODE='0A000'; END IF;
 END LOOP;
END $$;
CREATE FUNCTION public.wm_r143_group_lifecycle_v2(p_workspace_id uuid,p_board_id uuid,p_group_id uuid,p_expected_updated_at timestamptz,p_action text,p_expected_item_count bigint DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); b public.work_boards%ROWTYPE; g public.work_board_groups%ROWTYPE; saved private.wm_r143_group_recovery_v2%ROWTYPE; n bigint; revised timestamptz;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Signed ordinary board management required' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('archive','trash','restore') OR p_expected_updated_at IS NULL OR (p_action='restore' AND p_expected_item_count IS NOT NULL) OR (p_action<>'restore' AND (p_expected_item_count IS NULL OR p_expected_item_count<0)) THEN RAISE EXCEPTION 'Invalid lifecycle request' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 IF b.id IS NULL OR b.workspace_id IS DISTINCT FROM p_workspace_id OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active') OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=p_workspace_id AND m.user_id=actor AND m.active) THEN RAISE EXCEPTION 'Board scope or permission changed' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM public.work_board_groups WHERE id=p_group_id AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Group changed; refresh' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE group_id=p_group_id ORDER BY id FOR UPDATE;
 SELECT count(*) INTO n FROM public.work_board_items WHERE group_id=p_group_id;
 SELECT * INTO saved FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group_id FOR UPDATE;
 revised:=clock_timestamp();
 IF p_action='restore' THEN
  IF saved.group_id IS NULL OR saved.board_id IS DISTINCT FROM p_board_id OR saved.occurred_at IS DISTINCT FROM p_expected_updated_at OR saved.item_count<>n THEN RAISE EXCEPTION 'Recovery record changed; refresh' USING ERRCODE='40001'; END IF;
  DELETE FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group_id;
  UPDATE public.work_board_groups SET updated_at=revised WHERE id=p_group_id;
 ELSE
  IF saved.group_id IS NOT NULL OR g.updated_at IS DISTINCT FROM p_expected_updated_at OR n<>p_expected_item_count THEN RAISE EXCEPTION 'Group or item count changed; refresh' USING ERRCODE='40001'; END IF;
  IF (SELECT count(*) FROM public.work_board_groups x WHERE x.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(x.id))<=1 THEN RAISE EXCEPTION 'Keep at least one active group' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=p_group_id AND board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items i ON i.id=f.item_id WHERE i.group_id=p_group_id AND (f.board_id<>p_board_id OR f.storage_path NOT LIKE p_board_id::text||'/'||i.id::text||'/%')) THEN RAISE EXCEPTION 'Group or file scope mismatch' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id JOIN public.work_board_columns c ON c.id=v.column_id WHERE i.group_id=p_group_id AND c.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group_id AND u.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE i.group_id=p_group_id AND (r.board_id<>p_board_id OR c.board_id<>p_board_id)) THEN RAISE EXCEPTION 'Group collaboration scope mismatch' USING ERRCODE='55000'; END IF;
  PERFORM private.wm_r143c_check_links_v1(p_group_id);
  UPDATE public.work_board_groups SET updated_at=revised WHERE id=p_group_id;
  INSERT INTO private.wm_r143_group_recovery_v2 VALUES(p_group_id,p_board_id,p_action,revised,actor,n);
 END IF;
 PERFORM public.work_board_log(p_board_id,CASE p_action WHEN 'restore' THEN 'group.restored' WHEN 'trash' THEN 'group.trashed' ELSE 'group.archived' END,'Group lifecycle updated','group',p_group_id::text,jsonb_build_object('title',g.title,'action',p_action,'item_count',n));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board_id;
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'action',p_action,'updatedAt',revised,'itemCount',n);
END $$;
CREATE FUNCTION public.wm_r143_group_history_v2(p_workspace_id uuid,p_tab text,p_from timestamptz,p_to timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE checked jsonb; result jsonb;
BEGIN
 -- Reuse the qualified signed-workspace and date-window validator. The upgrade
 -- requires the old recovery table to be empty, and disables the old writer.
 checked:=public.wm_r143_empty_group_history_v1(p_workspace_id,p_tab,p_from,p_to);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.group_id,'board_id',b.id,'workspace_id',b.workspace_id,'title',g.title,'board_name',b.name,'type','Groups','tab',r.lifecycle,'occurred_at',r.occurred_at,'updated_at',r.occurred_at,'can_restore',private.wm_r142_ordinary_board_v1(b.id,'manage') IS TRUE,'can_delete',false,'item_count',r.item_count) ORDER BY r.occurred_at DESC,r.group_id),'[]'::jsonb) INTO result
 FROM private.wm_r143_group_recovery_v2 r JOIN public.work_boards b ON b.id=r.board_id JOIN public.work_board_groups g ON g.id=r.group_id AND g.board_id=b.id
 WHERE b.workspace_id=p_workspace_id AND r.lifecycle=p_tab AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE AND (p_tab='trash' OR (r.occurred_at>=p_from AND r.occurred_at<p_to));
 RETURN checked||result;
END $$;
REVOKE ALL ON FUNCTION public.wm_r143_group_history_v2(uuid,text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143_group_history_v2(uuid,text,timestamptz,timestamptz),public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint) TO authenticated;


-- Minimal explicit shell projection for the frontend decisions in this fixture.
CREATE FUNCTION public.team_recovery_fixture_snapshot(bid uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 DECLARE b public.work_boards%ROWTYPE;
 BEGIN
  IF public.work_board_access(bid,'view') IS DISTINCT FROM TRUE THEN
   RAISE EXCEPTION 'Fixture board view required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO STRICT b FROM public.work_boards WHERE id=bid;
  RETURN jsonb_build_object('board',to_jsonb(b),
   'groups',(SELECT coalesce(jsonb_agg(to_jsonb(g)||jsonb_build_object(
    'total_item_count',(SELECT count(*) FROM public.work_board_items i WHERE i.group_id=g.id))), '[]'::jsonb)
    FROM public.work_board_groups g WHERE g.board_id=bid AND NOT private.wm_r143c_hidden_v1(g.id)),
   'items',(SELECT coalesce(jsonb_agg(to_jsonb(i) ORDER BY i.id),'[]'::jsonb)
    FROM public.work_board_items i WHERE i.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id)),
   'files',(SELECT coalesce(jsonb_agg(to_jsonb(f) ORDER BY f.id),'[]'::jsonb)
    FROM public.work_board_item_files f JOIN public.work_board_items i ON i.id=f.item_id
    WHERE f.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id)),
   'pagination',jsonb_build_object('loaded',true,
    'total_count',(SELECT count(*) FROM public.work_board_items i WHERE i.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id)),
    'group_counts',(SELECT coalesce(jsonb_agg(jsonb_build_object('group_id',g.id,'total_count',g.items)),'[]'::jsonb)
     FROM (SELECT group_id AS id,count(*) AS items FROM public.work_board_items i
      WHERE i.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id) GROUP BY group_id) g)));
 END;
$$;
REVOKE ALL ON FUNCTION public.team_recovery_fixture_snapshot(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.team_recovery_fixture_snapshot(uuid) TO authenticated;
INSERT INTO storage.buckets(id,name,public) VALUES ('work-board-files','work-board-files',false);
CREATE POLICY team_group_fixture_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK
 (bucket_id='work-board-files' AND
  public.work_board_access('cccccccc-cccc-4ccc-8ccc-cccccccccccc','manage'));
CREATE POLICY team_group_fixture_read ON storage.objects FOR SELECT TO authenticated USING
 (bucket_id='work-board-files' AND
  public.work_board_access('cccccccc-cccc-4ccc-8ccc-cccccccccccc','view'));

-- Read-only application entry contracts for the same disposable signed users.
CREATE FUNCTION public.wm_auth_access_context() RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('user_id',p.id,'workspace_id',m.workspace_id,
  'workspace_name','Disposable Boards workspace',
  'profile',jsonb_build_object('status',p.status,'display_name','Disposable Board member',
   'platform_role','employee'))
 FROM public.profiles p JOIN public.workspace_members m ON m.user_id=p.id
 WHERE p.id=auth.uid() AND p.status='active' AND m.active
 LIMIT 1
$$;
CREATE FUNCTION public.apsyntra_role_is_bootstrap() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.wm_list_boards(p_status text) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(to_jsonb(b) ORDER BY b.id),'[]'::jsonb)
 FROM public.work_boards b WHERE b.status=p_status AND public.work_board_access(b.id,'view')
$$;
CREATE FUNCTION public.wm_get_board_shell(p_board_id uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('board',s->'board','groups',s->'groups', 'columns',jsonb_build_array(jsonb_build_object(
 'id','33333333-3333-4333-8333-333333333333','board_id',p_board_id,
 'name','Fixture Status','data_type','status','position',1,'visible',true,
 'config',jsonb_build_object('labels',jsonb_build_array(jsonb_build_object('id','done','name','Done','color','#00c875'))))),
 'members','[]'::jsonb)
 FROM (SELECT public.team_recovery_fixture_snapshot(p_board_id) AS s) snapshot
$$;
CREATE FUNCTION public.wm_get_board_items_page(p_board_id uuid,p_after_position integer,p_after_id uuid,p_limit integer) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 DECLARE snapshot jsonb; rows jsonb; groups jsonb; count_rows integer;
 BEGIN
  IF p_after_position IS NOT NULL OR p_after_id IS NOT NULL OR p_limit IS DISTINCT FROM 200 THEN
   RAISE EXCEPTION 'Only the fixture first page is available' USING ERRCODE='22023';
  END IF;
  snapshot:=public.team_recovery_fixture_snapshot(p_board_id);
  SELECT coalesce(jsonb_agg(entry||jsonb_build_object('position',n,'status','Planned') ORDER BY n),'[]'::jsonb)
   INTO rows FROM jsonb_array_elements(snapshot->'items') WITH ORDINALITY AS items(entry,n);
  count_rows:=jsonb_array_length(rows);
  SELECT coalesce(jsonb_agg(entry||jsonb_build_object('active_count',entry->'total_count','archived_count',0)),'[]'::jsonb)
   INTO groups FROM jsonb_array_elements(snapshot#>'{pagination,group_counts}') AS per_group(entry);
  RETURN jsonb_build_object( 'items',rows,'values',(SELECT coalesce(jsonb_agg(jsonb_build_object(
 'item_id',entry->>'id','column_id','33333333-3333-4333-8333-333333333333','value','done')),'[]'::jsonb)
 FROM jsonb_array_elements(rows) AS page_rows(entry)),'has_more',false,'next_cursor',NULL,
   'counts',jsonb_build_object('total_count',count_rows,'active_count',count_rows,'archived_count',0,'groups',groups));
 END
$$;
CREATE FUNCTION public.wm_board_ui_read(p_board_id uuid) RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('board_id',p_board_id,'revision',1,'primary_label','Item','column_labels','{}'::jsonb,
  'tabs',jsonb_build_array(jsonb_build_object('key','items','label','Main table','visible',true)))
 WHERE public.work_board_access(p_board_id,'view')
$$;
REVOKE ALL ON FUNCTION public.wm_auth_access_context(),public.apsyntra_role_is_bootstrap(),public.apsyntra_role_is_admin(),public.wm_list_boards(text),public.wm_get_board_shell(uuid),public.wm_get_board_items_page(uuid,integer,uuid,integer),public.wm_board_ui_read(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context(),public.apsyntra_role_is_bootstrap(),public.apsyntra_role_is_admin(),public.wm_list_boards(text),public.wm_get_board_shell(uuid),public.wm_get_board_items_page(uuid,integer,uuid,integer),public.wm_board_ui_read(uuid) TO authenticated;
COMMIT;
