-- CP-BOARD-UPDATES-08: interactive Update Feed, private preferences and batch
-- read receipts. Existing view/edit authority and all M1–M7 RPCs remain intact.
CREATE TABLE private.wm_board_feed_preferences_v1 (
 actor_id uuid NOT NULL,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 subscribed boolean NOT NULL,
 PRIMARY KEY(actor_id,board_id)
);
ALTER TABLE private.wm_board_feed_preferences_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_feed_preferences_v1 FROM PUBLIC,anon,authenticated;

-- Membership is the default subscription, not an access grant. An explicit
-- preference only affects the owner's feed and never modifies Board membership.
CREATE FUNCTION private.wm_board_feed_boards_v2(p_workspace_id uuid)
RETURNS TABLE(board_id uuid,board_name text,can_post boolean,subscribed boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT b.id,b.name,private.wm_r142_ordinary_board_v1(b.id,'edit') IS TRUE,
 coalesce(f.subscribed,EXISTS(SELECT 1 FROM public.work_board_members m WHERE m.board_id=b.id AND m.user_id=auth.uid()))
 FROM public.work_boards b LEFT JOIN private.wm_board_feed_preferences_v1 f
 ON f.board_id=b.id AND f.actor_id=auth.uid()
 WHERE auth.uid() IS NOT NULL AND p_workspace_id=public.current_workspace_id(auth.uid())
 AND b.workspace_id=p_workspace_id AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE
$$;
CREATE FUNCTION private.wm_board_feed_visible_v2(p_workspace_id uuid)
RETURNS TABLE(update_id bigint,board_id uuid,item_id uuid,created_at timestamptz,item_title text,board_name text,
 can_post boolean,subscribed boolean,is_read boolean,mentioned boolean,bookmarked boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH boards AS MATERIALIZED (SELECT * FROM private.wm_board_feed_boards_v2(p_workspace_id))
 SELECT u.id,u.board_id,u.item_id,u.created_at,i.title,b.board_name,b.can_post,b.subscribed,
 EXISTS(SELECT 1 FROM private.wm_board_update_feed_reads_v1 r WHERE r.actor_id=auth.uid() AND r.update_id=u.id),
 EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m WHERE m.recipient_id=auth.uid() AND m.update_id=u.id AND m.notified),
 EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 m WHERE m.actor_id=auth.uid() AND m.update_id=u.id)
 FROM boards b JOIN public.work_board_item_updates u ON u.board_id=b.board_id
 JOIN public.work_board_items i ON i.id=u.item_id AND i.board_id=b.board_id
 WHERE i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
$$;
CREATE FUNCTION private.wm_board_feed_filter_v2(p_filter text,p_subscribed boolean,p_read boolean,p_mentioned boolean,p_bookmarked boolean)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE p_filter WHEN 'all' THEN true WHEN 'subscribed' THEN p_subscribed
 WHEN 'unread' THEN NOT p_read WHEN 'mentioned' THEN p_mentioned WHEN 'bookmarked' THEN p_bookmarked ELSE false END
$$;

-- Project the page, its signed social/file receipts and the exact counts in
-- one request. Enrich only the 50 requested rows, not the entire workspace.
CREATE FUNCTION public.wm_board_update_feed_v2(p_workspace_id uuid,p_filter text,p_board_id uuid,p_before_at timestamptz,p_before_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Update Feed denied' USING ERRCODE='42501'; END IF;
 IF p_filter IS NULL OR p_filter NOT IN ('all','subscribed','unread','mentioned','bookmarked')
 OR (p_before_at IS NULL)<>(p_before_id IS NULL) OR p_before_id<=0 OR (p_before_at IS NOT NULL AND NOT isfinite(p_before_at))
 THEN RAISE EXCEPTION 'Invalid Feed filter' USING ERRCODE='22023'; END IF;
 IF p_board_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM private.wm_board_feed_boards_v2(p_workspace_id) WHERE board_id=p_board_id)
 THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 WITH visible AS MATERIALIZED (SELECT * FROM private.wm_board_feed_visible_v2(p_workspace_id)),
 filtered AS MATERIALIZED (SELECT * FROM visible WHERE (p_board_id IS NULL OR board_id=p_board_id)
 AND private.wm_board_feed_filter_v2(p_filter,subscribed,is_read,mentioned,bookmarked)),
 page AS MATERIALIZED (SELECT * FROM filtered WHERE p_before_id IS NULL OR (created_at,update_id)<(p_before_at,p_before_id)
 ORDER BY created_at DESC,update_id DESC LIMIT 51),
 boards AS (SELECT * FROM private.wm_board_feed_boards_v2(p_workspace_id))
 SELECT jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'filter',p_filter,'boardId',p_board_id,
 'items',coalesce((SELECT jsonb_agg(private.wm_board_update_managed_row_v1(u,q.can_post,false)||
 jsonb_build_object('boardName',q.board_name,'itemTitle',q.item_title,'authorName',coalesce(nullif(btrim(p.display_name),''),'Board member'),
 'read',q.is_read,'mentioned',q.mentioned,'bookmarked',q.bookmarked,'canPost',q.can_post)
 ORDER BY q.created_at DESC,q.update_id DESC)
 FROM (SELECT * FROM page ORDER BY created_at DESC,update_id DESC LIMIT 50) q
 JOIN public.work_board_item_updates u ON u.id=q.update_id LEFT JOIN public.profiles p ON p.id=u.created_by),'[]'::jsonb),
 'hasMore',(SELECT count(*)>50 FROM page),
 'unreadCount',(SELECT count(*)::text FROM visible WHERE NOT is_read),
 'filterUnreadCount',(SELECT count(*)::text FROM filtered WHERE NOT is_read),
 'cutoffAt',statement_timestamp(),
 'cutoffId',coalesce((SELECT max(update_id)::text FROM visible),'0'),
 'boardAuthors',coalesce((SELECT jsonb_object_agg(scope.board_id::text,coalesce((
  SELECT jsonb_object_agg(m.user_id::text,coalesce(nullif(btrim(p.display_name),''),'Board member'))
  FROM public.work_board_members m LEFT JOIN public.profiles p ON p.id=m.user_id WHERE m.board_id=scope.board_id
 ),'{}'::jsonb)) FROM (SELECT DISTINCT board_id FROM (SELECT * FROM page ORDER BY created_at DESC,update_id DESC LIMIT 50) shown) scope),'{}'::jsonb),
 'boards',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.board_id,'name',b.board_name,'subscribed',b.subscribed,'unreadCount',
 (SELECT count(*)::text FROM visible v WHERE v.board_id=b.board_id AND NOT v.is_read)) ORDER BY b.board_name,b.board_id) FROM boards b),'[]'::jsonb))
 INTO result;
 RETURN result;
END $$;

CREATE FUNCTION public.wm_board_feed_subscription_v1(p_workspace_id uuid,p_board_id uuid,p_subscribed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR p_subscribed IS NULL
 OR NOT EXISTS(SELECT 1 FROM private.wm_board_feed_boards_v2(p_workspace_id) WHERE board_id=p_board_id)
 THEN RAISE EXCEPTION 'Feed preference denied' USING ERRCODE='42501'; END IF;
 INSERT INTO private.wm_board_feed_preferences_v1(actor_id,board_id,subscribed) VALUES(actor,p_board_id,p_subscribed)
 ON CONFLICT(actor_id,board_id) DO UPDATE SET subscribed=excluded.subscribed
 WHERE wm_board_feed_preferences_v1.subscribed IS DISTINCT FROM excluded.subscribed;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'boardId',p_board_id,'subscribed',p_subscribed);
END $$;

-- A cutoff from the last signed feed snapshot avoids clearing newer posts.
-- Explicit desired-state INSERT is idempotent and personal; never touch others.
CREATE FUNCTION public.wm_board_feed_mark_all_v1(p_workspace_id uuid,p_filter text,p_board_id uuid,p_cutoff_at timestamptz,p_cutoff_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); changed bigint;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Update Feed denied' USING ERRCODE='42501'; END IF;
 IF p_filter IS NULL OR p_filter NOT IN ('all','subscribed','unread','mentioned','bookmarked') OR p_cutoff_at IS NULL
 OR NOT isfinite(p_cutoff_at) OR p_cutoff_at>clock_timestamp() OR p_cutoff_id IS NULL OR p_cutoff_id<0
 THEN RAISE EXCEPTION 'Invalid mark-all scope' USING ERRCODE='22023'; END IF;
 IF p_board_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM private.wm_board_feed_boards_v2(p_workspace_id) WHERE board_id=p_board_id)
 THEN RAISE EXCEPTION 'Board unavailable' USING ERRCODE='42501'; END IF;
 INSERT INTO private.wm_board_update_feed_reads_v1(actor_id,update_id)
 SELECT actor,update_id FROM private.wm_board_feed_visible_v2(p_workspace_id) v
 WHERE NOT is_read AND v.created_at<=p_cutoff_at AND v.update_id<=p_cutoff_id
 AND (p_board_id IS NULL OR v.board_id=p_board_id)
 AND private.wm_board_feed_filter_v2(p_filter,subscribed,is_read,mentioned,bookmarked)
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS changed=ROW_COUNT;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'filter',p_filter,'boardId',p_board_id,'markedCount',changed::text);
END $$;
REVOKE ALL ON FUNCTION private.wm_board_feed_boards_v2(uuid),private.wm_board_feed_visible_v2(uuid),private.wm_board_feed_filter_v2(text,boolean,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_update_feed_v2(uuid,text,uuid,timestamptz,bigint),public.wm_board_feed_subscription_v1(uuid,uuid,boolean),public.wm_board_feed_mark_all_v1(uuid,text,uuid,timestamptz,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_feed_v2(uuid,text,uuid,timestamptz,bigint),public.wm_board_feed_subscription_v1(uuid,uuid,boolean),public.wm_board_feed_mark_all_v1(uuid,text,uuid,timestamptz,bigint) TO authenticated;
