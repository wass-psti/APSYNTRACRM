-- CP-BOARD-UPDATES-03A: update threads, reactions, and visible read receipts.
-- Existing update IDs, root counts, attachment lifecycle and Board roles stay intact.
CREATE TABLE private.wm_board_update_replies_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 update_id bigint NOT NULL REFERENCES public.work_board_item_updates(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 5000 AND body ~ '[^[:space:]]'),
 request_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(update_id,author_id,request_id)
);
CREATE INDEX wm_board_update_replies_order_idx ON private.wm_board_update_replies_v1(update_id,created_at,id);
CREATE TABLE private.wm_board_update_reactions_v1 (
 update_id bigint NOT NULL REFERENCES public.work_board_item_updates(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL,
 reaction text NOT NULL CHECK(reaction IN ('like','love','celebrate','support','insightful','eyes')),
 PRIMARY KEY(update_id,actor_id)
);
CREATE TABLE private.wm_board_update_seen_v1 (
 update_id bigint NOT NULL REFERENCES public.work_board_item_updates(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL,
 seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(update_id,actor_id)
);
ALTER TABLE private.wm_board_update_replies_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_update_reactions_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_update_seen_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_update_replies_v1,private.wm_board_update_reactions_v1,private.wm_board_update_seen_v1 FROM PUBLIC,anon,authenticated;

-- Shared check for every read/write under the ORIGINAL signed ordinary Board
-- access authority, including archived/hidden items and mismatched parent IDs.
CREATE FUNCTION private.wm_board_update_social_scope_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_capability text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND private.wm_r142_ordinary_board_v1(p_board_id,p_capability) IS TRUE
 AND EXISTS(SELECT 1 FROM public.work_board_items i
 WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL
 AND NOT private.wm_r143c_hidden_v1(i.group_id))
 AND (p_update_id IS NULL OR EXISTS(SELECT 1 FROM public.work_board_item_updates u
 WHERE u.id=p_update_id AND u.board_id=p_board_id AND u.item_id=p_item_id));
$$;
-- Re-evaluate scope after acquiring the same Board lock as lifecycle/updates.
CREATE FUNCTION private.wm_board_update_social_lock_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_capability text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,p_capability) THEN RAISE EXCEPTION 'Update collaboration scope denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id FOR UPDATE;
 IF p_update_id IS NOT NULL THEN PERFORM 1 FROM public.work_board_item_updates WHERE id=p_update_id AND item_id=p_item_id AND board_id=p_board_id FOR UPDATE; END IF;
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,p_capability) THEN RAISE EXCEPTION 'Update collaboration scope denied' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION private.wm_board_update_social_summary_v1(p_update_id bigint) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('replyCount',(SELECT count(*) FROM private.wm_board_update_replies_v1 WHERE update_id=p_update_id),
 'reactions',coalesce((SELECT jsonb_object_agg(r.reaction,r.n) FROM
  (SELECT reaction,count(*) AS n FROM private.wm_board_update_reactions_v1 WHERE update_id=p_update_id GROUP BY reaction) r),'{}'::jsonb),
 'myReaction',(SELECT reaction FROM private.wm_board_update_reactions_v1 WHERE update_id=p_update_id AND actor_id=auth.uid()),
 'seenCount',(SELECT count(*) FROM private.wm_board_update_seen_v1 WHERE update_id=p_update_id),
 'seenByMe',EXISTS(SELECT 1 FROM private.wm_board_update_seen_v1 WHERE update_id=p_update_id AND actor_id=auth.uid()));
$$;
CREATE FUNCTION public.wm_board_item_updates_page_v4(p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 result:=public.wm_board_item_updates_page_v3(p_board_id,p_item_id,p_before_at,p_before_id);
 RETURN result || jsonb_build_object('socialEnabled',true,'updates',
  coalesce((SELECT jsonb_agg(row.value||jsonb_build_object('social',private.wm_board_update_social_summary_v1((row.value->>'id')::bigint)) ORDER BY row.ordinality)
   FROM jsonb_array_elements(result->'updates') WITH ORDINALITY AS row(value,ordinality)),'[]'::jsonb));
END $$;
CREATE FUNCTION public.wm_board_update_thread_page_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_after_at timestamptz,p_after_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE entries jsonb; more boolean;
BEGIN
 IF p_update_id IS NULL OR NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,'view') THEN RAISE EXCEPTION 'Update thread view denied' USING ERRCODE='42501'; END IF;
 IF (p_after_at IS NULL)<>(p_after_id IS NULL) OR (p_after_at IS NOT NULL AND NOT isfinite(p_after_at)) THEN RAISE EXCEPTION 'Invalid reply cursor' USING ERRCODE='22023'; END IF;
 WITH page AS (
  SELECT id,author_id,body,created_at FROM private.wm_board_update_replies_v1 WHERE update_id=p_update_id
  AND (p_after_at IS NULL OR (created_at,id)>(p_after_at,p_after_id)) ORDER BY created_at,id LIMIT 51
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'authorId',author_id,'body',body,'createdAt',created_at) ORDER BY created_at,id),'[]'::jsonb),
  (SELECT count(*)>50 FROM page) INTO entries,more FROM (SELECT * FROM page ORDER BY created_at,id LIMIT 50) s;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updateId',p_update_id::text,'replies',entries,'hasMore',more,'social',private.wm_board_update_social_summary_v1(p_update_id));
END $$;
CREATE FUNCTION public.wm_board_update_reply_post_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_request_id uuid,p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE reply private.wm_board_update_replies_v1%ROWTYPE; cleaned text:=btrim(p_body);
BEGIN
 IF p_update_id IS NULL OR p_request_id IS NULL OR cleaned IS NULL OR cleaned !~ '[^[:space:]]' OR char_length(cleaned)>5000 THEN RAISE EXCEPTION 'Invalid reply' USING ERRCODE='22023'; END IF;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,p_update_id,'edit');
 SELECT * INTO reply FROM private.wm_board_update_replies_v1 WHERE update_id=p_update_id AND author_id=auth.uid() AND request_id=p_request_id;
 IF FOUND THEN
  IF reply.body IS DISTINCT FROM cleaned THEN RAISE EXCEPTION 'Reply request already used with different content' USING ERRCODE='40001'; END IF;
 ELSE
  INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id) VALUES(p_update_id,auth.uid(),cleaned,p_request_id) RETURNING * INTO reply;
  PERFORM public.work_board_log(p_board_id,'item.update_reply_added','Reply posted','item',p_item_id::text,jsonb_build_object('update_id',p_update_id,'reply_id',reply.id));
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updateId',p_update_id::text,
  'reply',jsonb_build_object('id',reply.id,'authorId',reply.author_id,'body',reply.body,'createdAt',reply.created_at),
  'social',private.wm_board_update_social_summary_v1(p_update_id));
END $$;
-- Desired state (not a toggle) is safe to replay and never changes other actors.
CREATE FUNCTION public.wm_board_update_reaction_set_v1(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_reaction text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_update_id IS NULL OR (p_reaction IS NOT NULL AND p_reaction NOT IN ('like','love','celebrate','support','insightful','eyes')) THEN RAISE EXCEPTION 'Invalid reaction' USING ERRCODE='22023'; END IF;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,p_update_id,'edit');
 IF p_reaction IS NULL THEN DELETE FROM private.wm_board_update_reactions_v1 WHERE update_id=p_update_id AND actor_id=auth.uid();
 ELSE INSERT INTO private.wm_board_update_reactions_v1(update_id,actor_id,reaction) VALUES(p_update_id,auth.uid(),p_reaction)
  ON CONFLICT(update_id,actor_id) DO UPDATE SET reaction=excluded.reaction WHERE wm_board_update_reactions_v1.reaction IS DISTINCT FROM excluded.reaction; END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updateId',p_update_id::text,'social',private.wm_board_update_social_summary_v1(p_update_id));
END $$;
-- A viewer can record ONLY their own receipt; no Board content edit.
CREATE FUNCTION public.wm_board_update_seen_batch_v1(p_board_id uuid,p_item_id uuid,p_update_ids bigint[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF p_update_ids IS NULL OR cardinality(p_update_ids) NOT BETWEEN 1 AND 50 OR array_position(p_update_ids,NULL) IS NOT NULL
 OR cardinality(p_update_ids)<>(SELECT count(DISTINCT x) FROM unnest(p_update_ids) AS t(x))
 THEN RAISE EXCEPTION 'Invalid seen batch' USING ERRCODE='22023'; END IF;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,'view');
 SELECT count(*) INTO n FROM public.work_board_item_updates WHERE id=ANY(p_update_ids) AND board_id=p_board_id AND item_id=p_item_id;
 IF n<>cardinality(p_update_ids) THEN RAISE EXCEPTION 'Seen update scope denied' USING ERRCODE='42501'; END IF;
 INSERT INTO private.wm_board_update_seen_v1(update_id,actor_id) SELECT id,auth.uid() FROM unnest(p_update_ids) AS t(id) ON CONFLICT DO NOTHING;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updates',
  (SELECT jsonb_agg(jsonb_build_object('id',id::text,'social',private.wm_board_update_social_summary_v1(id)) ORDER BY id) FROM unnest(p_update_ids) AS t(id)));
END $$;
REVOKE ALL ON FUNCTION private.wm_board_update_social_scope_v1(uuid,uuid,bigint,text),private.wm_board_update_social_lock_v1(uuid,uuid,bigint,text),private.wm_board_update_social_summary_v1(bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_item_updates_page_v4(uuid,uuid,timestamptz,bigint),public.wm_board_update_thread_page_v1(uuid,uuid,bigint,timestamptz,uuid),public.wm_board_update_reply_post_v1(uuid,uuid,bigint,uuid,text),public.wm_board_update_reaction_set_v1(uuid,uuid,bigint,text),public.wm_board_update_seen_batch_v1(uuid,uuid,bigint[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_updates_page_v4(uuid,uuid,timestamptz,bigint),public.wm_board_update_thread_page_v1(uuid,uuid,bigint,timestamptz,uuid),public.wm_board_update_reply_post_v1(uuid,uuid,bigint,uuid,text),public.wm_board_update_reaction_set_v1(uuid,uuid,bigint,text),public.wm_board_update_seen_batch_v1(uuid,uuid,bigint[]) TO authenticated;

-- M2B introduced a reviewed update->file FK; the legacy guard interpreted
-- ANY child-of-update dependency as unsupported, blocking even file-free
-- groups. Accept precisely the reviewed simple FKs, preserving the file
-- presence block and all unknown dependency checks.
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='private.wm_group_ops_dependencies_v1(uuid,boolean)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'b0ae5d50708cd4aa0b0cf9a09ca26b03' THEN RAISE EXCEPTION 'Unexpected group dependency body'; END IF;
 next_source:=replace(source,
 $$IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid IN ('public.work_board_item_updates'::regclass,'public.work_board_import_extended_refs'::regclass,to_regclass('private.wm_board_subitems_v1')))$$,
 $$IF EXISTS(SELECT 1 FROM pg_constraint k WHERE k.contype='f' AND k.confrelid IN ('public.work_board_item_updates'::regclass,'public.work_board_import_extended_refs'::regclass,to_regclass('private.wm_board_subitems_v1'))
 AND NOT (k.confrelid='public.work_board_item_updates'::regclass AND k.convalidated AND cardinality(k.conkey)=1 AND cardinality(k.confkey)=1
  AND (SELECT attname FROM pg_attribute WHERE attrelid=k.confrelid AND attnum=k.confkey[1])='id'
  AND (SELECT attname FROM pg_attribute WHERE attrelid=k.conrelid AND attnum=k.conkey[1])='update_id'
  AND ((k.conrelid='public.work_board_item_files'::regclass AND k.confdeltype='n')
  OR (k.conrelid IN ('private.wm_board_update_replies_v1'::regclass,'private.wm_board_update_reactions_v1'::regclass,'private.wm_board_update_seen_v1'::regclass) AND k.confdeltype='c'))))$$);
 IF next_source=source THEN RAISE EXCEPTION 'Group dependency replacement missing'; END IF;
 EXECUTE replace(pg_get_functiondef(signature), (SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
-- Copy reply text with duplicated updates (new reply identities). Reactions
-- and read receipts are personal actions, not facts about a duplicate.
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'e4be54e150d13a8eda8e9246bff85cb3' THEN RAISE EXCEPTION 'Unexpected group copy body'; END IF;
 next_source:=replace(source,'target uuid; new_group uuid; pos integer; mapping jsonb; reason text; v_move boolean:=p_action=''move''; bid uuid;',
 'target uuid; new_group uuid; pos integer; mapping jsonb; reason text; v_move boolean:=p_action=''move''; bid uuid; source_update record; new_update bigint;');
 next_source:=replace(next_source,
 $$INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at,rich_content)
    SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at,u.rich_content FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_updates u ON u.item_id=m.old_id WHERE u.board_id=p_board_id ORDER BY u.created_at,u.id;$$,
 $$FOR source_update IN SELECT m.new_id,u.* FROM jsonb_to_recordset(mapping) AS m(old_id uuid,new_id uuid) JOIN public.work_board_item_updates u ON u.item_id=m.old_id WHERE u.board_id=p_board_id ORDER BY u.created_at,u.id LOOP
    INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at,rich_content)
    VALUES(p_board_id,source_update.new_id,source_update.body,source_update.created_by,source_update.created_at,source_update.updated_at,source_update.rich_content) RETURNING id INTO new_update;
    INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,created_at)
    SELECT new_update,author_id,body,gen_random_uuid(),created_at FROM private.wm_board_update_replies_v1 WHERE update_id=source_update.id ORDER BY created_at,id;
   END LOOP;$$);
 IF next_source=source OR next_source NOT LIKE '%RETURNING id INTO new_update%' THEN RAISE EXCEPTION 'Group copy replacement missing'; END IF;
 EXECUTE replace(pg_get_functiondef(signature),(SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
-- Preserve the existing 2,000-text-update/8 MiB group transfer budget by
-- including reply text in the same budget, rather than adding a new limit.
DO $guard$
DECLARE source text; next_source text; signature regprocedure:='private.wm_r142_group_limit_reason_v1(uuid)'::regprocedure;
BEGIN
 SELECT replace(prosrc,E'\r\n',E'\n') INTO source FROM pg_proc WHERE oid=signature;
 IF md5(source)<>'e14dd3db8ee017c144d97acb10aeaff6' THEN RAISE EXCEPTION 'Unexpected group limit body'; END IF;
 next_source:=replace(source,
 $$SELECT count(*),coalesce(sum(octet_length(u.body)),0) INTO n,b FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group;$$,
 $$SELECT count(*),coalesce(sum(octet_length(t.body)),0) INTO n,b FROM (
  SELECT u.body FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group
  UNION ALL SELECT r.body FROM private.wm_board_update_replies_v1 r JOIN public.work_board_item_updates u ON u.id=r.update_id JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group
 ) t;$$);
 IF next_source=source THEN RAISE EXCEPTION 'Group text budget replacement missing'; END IF;
 EXECUTE replace(pg_get_functiondef(signature),(SELECT prosrc FROM pg_proc WHERE oid=signature),next_source);
END $guard$;
