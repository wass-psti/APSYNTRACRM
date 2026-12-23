-- CP-BOARD-UPDATES-04: signed update management. Use existing Board access
-- and the existing author/manager deletion rule. Personal bookmarks do not
-- confer edit access. Deleting an update retains registered item attachments.
ALTER TABLE public.work_board_item_updates ADD COLUMN pinned_at timestamptz;
CREATE UNIQUE INDEX wm_board_single_pinned_update_idx ON public.work_board_item_updates(board_id,item_id) WHERE pinned_at IS NOT NULL;
CREATE TABLE private.wm_board_update_bookmarks_v1 (
 update_id bigint NOT NULL REFERENCES public.work_board_item_updates(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(update_id,actor_id)
);
CREATE INDEX wm_board_update_bookmarks_actor_idx ON private.wm_board_update_bookmarks_v1(actor_id,update_id);
-- A small deletion receipt keeps retry identity and prevents an old file or
-- mention post from recreating an intentionally deleted root. No body or file bytes.
CREATE TABLE private.wm_board_update_deleted_v1 (
 update_id bigint PRIMARY KEY,
 board_id uuid NOT NULL,
 item_id uuid NOT NULL,
 author_id uuid NOT NULL,
 deleted_by uuid NOT NULL,
 client_request_id uuid,
 deleted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX wm_board_update_deleted_request_idx ON private.wm_board_update_deleted_v1(board_id,item_id,author_id,client_request_id) WHERE client_request_id IS NOT NULL;
ALTER TABLE private.wm_board_update_bookmarks_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_update_deleted_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_update_bookmarks_v1,private.wm_board_update_deleted_v1 FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.wm_board_update_prevent_deleted_replay_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.client_request_id IS NOT NULL AND EXISTS(SELECT 1 FROM private.wm_board_update_deleted_v1 d WHERE d.board_id=NEW.board_id AND d.item_id=NEW.item_id AND d.author_id=NEW.created_by AND d.client_request_id=NEW.client_request_id) THEN
  RAISE EXCEPTION 'This update was deleted; start a new post' USING ERRCODE='40001';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wm_board_update_prevent_deleted_replay BEFORE INSERT OR UPDATE OF client_request_id ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_board_update_prevent_deleted_replay_v1();

CREATE FUNCTION private.wm_board_update_managed_row_v1(u public.work_board_item_updates,p_can_edit boolean,p_can_manage boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('boardId',u.board_id,'itemId',u.item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content,
  'attachments',private.wm_board_update_attachment_rows_v1(u.board_id,u.item_id,u.id),
  'social',private.wm_board_update_social_summary_v1(u.id),'mentions',private.wm_board_update_mentions_rows_v1(u.id,NULL),
  'management',jsonb_build_object('pinned',u.pinned_at IS NOT NULL,'bookmarked',EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 WHERE update_id=u.id AND actor_id=auth.uid()),
   'canEdit',p_can_edit AND u.created_by=auth.uid(),
   'canDelete',p_can_edit AND (u.created_by=auth.uid() OR p_can_manage),
   'canPin',p_can_edit));
$$;

-- Keyset order stays chronological even if the pinned update is older than
-- the latest page. The separate pinned projection is bounded to one row.
CREATE FUNCTION public.wm_board_item_updates_page_v6(p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint,p_saved_only boolean)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE entries jsonb; more boolean; total bigint; pin jsonb; can_edit boolean; can_manage boolean;
BEGIN
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'view') THEN RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501'; END IF;
 IF p_saved_only IS NULL OR (p_before_at IS NULL)<>(p_before_id IS NULL) OR p_before_id<=0 OR (p_before_at IS NOT NULL AND NOT isfinite(p_before_at)) THEN RAISE EXCEPTION 'Invalid update cursor' USING ERRCODE='22023'; END IF;
 can_edit:=private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE;
 can_manage:=can_edit AND public.work_board_access(p_board_id,'manage') IS TRUE;
 WITH window_rows AS (
  SELECT u.id,u.created_at FROM public.work_board_item_updates u
  WHERE u.board_id=p_board_id AND u.item_id=p_item_id
   AND (NOT p_saved_only OR EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 b WHERE b.update_id=u.id AND b.actor_id=auth.uid()))
   AND (p_before_at IS NULL OR (u.created_at,u.id)<(p_before_at,p_before_id))
  ORDER BY u.created_at DESC,u.id DESC LIMIT 51
 )
 SELECT coalesce(jsonb_agg(private.wm_board_update_managed_row_v1(u,can_edit,can_manage) ORDER BY u.created_at DESC,u.id DESC),'[]'::jsonb),(SELECT count(*)>50 FROM window_rows)
 INTO entries,more FROM (SELECT id FROM window_rows ORDER BY created_at DESC,id DESC LIMIT 50) w JOIN public.work_board_item_updates u ON u.id=w.id;
 SELECT count(*) INTO total FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id;
 IF NOT p_saved_only AND p_before_at IS NULL THEN
  SELECT private.wm_board_update_managed_row_v1(u,can_edit,can_manage) INTO pin FROM public.work_board_item_updates u WHERE u.board_id=p_board_id AND u.item_id=p_item_id AND u.pinned_at IS NOT NULL;
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'canPost',can_edit,
  'richEnabled',true,'attachmentsEnabled',true,'socialEnabled',true,'mentionsEnabled',true,'managementEnabled',true,
  'savedOnly',p_saved_only,'totalCount',total::text,'hasMore',more,'updates',entries,'pinnedUpdate',pin);
END $$;

CREATE FUNCTION public.wm_board_update_target_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE;
BEGIN
 IF p_update_id IS NULL OR NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,'view') THEN RAISE EXCEPTION 'Update target unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO STRICT u FROM public.work_board_item_updates WHERE id=p_update_id AND board_id=p_board_id AND item_id=p_item_id;
 RETURN private.wm_board_update_managed_row_v1(u,private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,public.work_board_access(p_board_id,'manage') IS TRUE);
END $$;

-- A single scoped mutation contract. Identical desired state is a no-op;
-- edits/deletions compare the exact timestamp to avoid overwriting a newer edit.
CREATE FUNCTION public.wm_board_update_manage_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_action text,p_expected_updated_at timestamptz,p_body text,p_rich_content jsonb,p_desired boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE; cleaned text; updated boolean:=false; capability text;
BEGIN
 IF p_update_id IS NULL OR p_update_id<=0 OR p_action IS NULL OR p_action NOT IN ('edit','delete','pin','bookmark') THEN RAISE EXCEPTION 'Invalid update action' USING ERRCODE='22023'; END IF;
 capability:=CASE WHEN p_action='bookmark' THEN 'view' ELSE 'edit' END;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,capability);
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=p_update_id AND board_id=p_board_id AND item_id=p_item_id FOR UPDATE;
 IF NOT FOUND THEN
  IF p_action='delete' AND EXISTS(SELECT 1 FROM private.wm_board_update_deleted_v1 WHERE update_id=p_update_id AND board_id=p_board_id AND item_id=p_item_id AND deleted_by=auth.uid()) THEN
   RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',p_update_id::text,'deleted',true);
  END IF;
  RAISE EXCEPTION 'Update unavailable' USING ERRCODE='42501';
 END IF;
 IF p_action='edit' THEN
  IF u.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Only the update author can edit text' USING ERRCODE='42501'; END IF;
  cleaned:=btrim(coalesce(p_body,''));
  IF p_rich_content IS NOT NULL THEN
   IF private.wm_board_update_rich_body_v1(p_rich_content) IS DISTINCT FROM p_body THEN RAISE EXCEPTION 'Formatted update and body differ' USING ERRCODE='22023'; END IF;
   cleaned:=p_body;
  END IF;
  IF cleaned !~ '[^[:space:]]' OR char_length(cleaned)>5000 THEN RAISE EXCEPTION 'Update must contain 1-5000 characters' USING ERRCODE='22023'; END IF;
  IF u.body IS DISTINCT FROM cleaned OR u.rich_content IS DISTINCT FROM p_rich_content THEN
   IF u.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Update changed; reopen before retrying' USING ERRCODE='40001'; END IF;
   UPDATE public.work_board_item_updates SET body=cleaned,rich_content=p_rich_content,updated_at=clock_timestamp() WHERE id=u.id RETURNING * INTO u;
   updated:=true;
  END IF;
 ELSIF p_action='delete' THEN
  IF u.created_by IS DISTINCT FROM auth.uid() AND public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Only the update author or board owner can delete this update' USING ERRCODE='42501'; END IF;
  IF u.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Update changed; reopen before retrying' USING ERRCODE='40001'; END IF;
  INSERT INTO private.wm_board_update_deleted_v1(update_id,board_id,item_id,author_id,deleted_by,client_request_id) VALUES(u.id,p_board_id,p_item_id,u.created_by,auth.uid(),u.client_request_id);
  -- The established delete logs once and enforces author/manager ownership.
  -- Its SET NULL file FK retains the registered item file and Storage bytes.
  PERFORM public.wm_delete_board_item_update(u.id);
  RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'deleted',true);
 ELSIF p_action='pin' THEN
  IF p_desired IS NULL THEN RAISE EXCEPTION 'Invalid pin state' USING ERRCODE='22023'; END IF;
  IF p_desired IS DISTINCT FROM (u.pinned_at IS NOT NULL) THEN
   IF p_desired THEN UPDATE public.work_board_item_updates SET pinned_at=NULL WHERE board_id=p_board_id AND item_id=p_item_id AND pinned_at IS NOT NULL; END IF;
   UPDATE public.work_board_item_updates SET pinned_at=CASE WHEN p_desired THEN clock_timestamp() ELSE NULL END WHERE id=u.id RETURNING * INTO u;
   updated:=true;
  END IF;
 ELSE
  IF p_desired IS NULL THEN RAISE EXCEPTION 'Invalid bookmark state' USING ERRCODE='22023'; END IF;
  IF p_desired THEN INSERT INTO private.wm_board_update_bookmarks_v1(update_id,actor_id) VALUES(u.id,auth.uid()) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM private.wm_board_update_bookmarks_v1 WHERE update_id=u.id AND actor_id=auth.uid(); END IF;
 END IF;
 IF updated THEN
  UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
  PERFORM public.work_board_log(p_board_id,CASE WHEN p_action='edit' THEN 'item.update_edited' ELSE 'item.update_pin_changed' END,CASE WHEN p_action='edit' THEN 'Update edited' ELSE 'Update pin changed' END,'item',p_item_id::text,jsonb_build_object('update_id',u.id,'pinned',u.pinned_at IS NOT NULL));
 END IF;
 RETURN private.wm_board_update_managed_row_v1(u,private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,public.work_board_access(p_board_id,'manage') IS TRUE);
END $$;
REVOKE ALL ON FUNCTION private.wm_board_update_prevent_deleted_replay_v1(),private.wm_board_update_managed_row_v1(public.work_board_item_updates,boolean,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_item_updates_page_v6(uuid,uuid,timestamptz,bigint,boolean),public.wm_board_update_target_v1(uuid,uuid,bigint),public.wm_board_update_manage_v1(uuid,uuid,bigint,text,timestamptz,text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_updates_page_v6(uuid,uuid,timestamptz,bigint,boolean),public.wm_board_update_target_v1(uuid,uuid,bigint),public.wm_board_update_manage_v1(uuid,uuid,bigint,text,timestamptz,text,jsonb,boolean) TO authenticated;

-- Personal bookmark rows follow moves and cascade on ordinary deletion. They
-- are not copied to duplicate updates. Admit only the reviewed FK.
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='private.wm_group_ops_dependencies_v1(uuid,boolean)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'2ee9118655d29bf9ae0da6d65e774bd8' THEN RAISE EXCEPTION 'Unexpected M3B dependency body'; END IF;
 next_source:=replace(source,'''private.wm_board_update_mentions_v1''::regclass) AND k.confdeltype=''c''','''private.wm_board_update_mentions_v1''::regclass,''private.wm_board_update_bookmarks_v1''::regclass) AND k.confdeltype=''c''');
 IF next_source=source THEN RAISE EXCEPTION 'Bookmark dependency mapping missing'; END IF;
 EXECUTE replace(pg_get_functiondef(signature),(SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
