-- CP-BOARD-UPDATES-09: personal item subscriptions and signed Feed badge.
-- No membership, permission, notification-rule, or operational record changes.
-- As with M5's private read receipts, item identities are deliberately not a
-- new lifecycle FK: moves preserve the identity, duplicates get fresh IDs,
-- and deleted/hidden/inaccessible items can never appear in a signed feed.
CREATE TABLE private.wm_board_item_feed_preferences_v1 (
 actor_id uuid NOT NULL,
 item_id uuid NOT NULL,
 subscribed boolean NOT NULL,
 PRIMARY KEY(actor_id,item_id)
);
ALTER TABLE private.wm_board_item_feed_preferences_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_item_feed_preferences_v1 FROM PUBLIC,anon,authenticated;

-- Explicit per-item preference wins. Otherwise follow the Board preference
-- or the item's creator/current direct assignee. The Board still must be visible.
CREATE FUNCTION private.wm_board_item_feed_followed_v1(p_board_id uuid,p_item_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(f.subscribed,b.subscribed OR coalesce(i.created_by=auth.uid(),false) OR coalesce(i.assignee_id=auth.uid(),false))
 FROM private.wm_board_feed_boards_v2(public.current_workspace_id(auth.uid())) b
 JOIN public.work_board_items i ON i.board_id=b.board_id
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f ON f.item_id=i.id AND f.actor_id=auth.uid()
 WHERE b.board_id=p_board_id AND i.id=p_item_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
$$;

CREATE OR REPLACE FUNCTION private.wm_board_feed_visible_v2(p_workspace_id uuid)
RETURNS TABLE(update_id bigint,board_id uuid,item_id uuid,created_at timestamptz,item_title text,board_name text,
 can_post boolean,subscribed boolean,is_read boolean,mentioned boolean,bookmarked boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 WITH boards AS MATERIALIZED (SELECT * FROM private.wm_board_feed_boards_v2(p_workspace_id))
 SELECT u.id,u.board_id,u.item_id,u.created_at,i.title,b.board_name,b.can_post,coalesce(f.subscribed,b.subscribed OR coalesce(i.created_by=auth.uid(),false) OR coalesce(i.assignee_id=auth.uid(),false)),
 EXISTS(SELECT 1 FROM private.wm_board_update_feed_reads_v1 r WHERE r.actor_id=auth.uid() AND r.update_id=u.id),
 EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m WHERE m.recipient_id=auth.uid() AND m.update_id=u.id AND m.notified),
 EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 m WHERE m.actor_id=auth.uid() AND m.update_id=u.id)
 FROM boards b JOIN public.work_board_item_updates u ON u.board_id=b.board_id
 JOIN public.work_board_items i ON i.id=u.item_id AND i.board_id=b.board_id
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f ON f.item_id=i.id AND f.actor_id=auth.uid()
 WHERE i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
$$;

CREATE OR REPLACE FUNCTION public.wm_board_update_feed_v2(p_workspace_id uuid,p_filter text,p_board_id uuid,p_before_at timestamptz,p_before_id bigint)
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
 'read',q.is_read,'mentioned',q.mentioned,'bookmarked',q.bookmarked,'canPost',q.can_post,'itemSubscription',q.subscribed)
 ORDER BY q.created_at DESC,q.update_id DESC)
 FROM (SELECT * FROM page ORDER BY created_at DESC,update_id DESC LIMIT 50) q
 JOIN public.work_board_item_updates u ON u.id=q.update_id LEFT JOIN public.profiles p ON p.id=u.created_by),'[]'::jsonb),
 'hasMore',(SELECT count(*)>50 FROM page),
 'unreadCount',(SELECT count(*)::text FROM visible WHERE NOT is_read),
 'feedBadge',jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'unreadCount',(SELECT count(*)::text FROM visible WHERE NOT is_read AND (subscribed OR mentioned)),'asOf',statement_timestamp()),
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

CREATE OR REPLACE FUNCTION public.wm_board_item_updates_page_v6(p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint,p_saved_only boolean)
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
  'itemSubscription',private.wm_board_item_feed_followed_v1(p_board_id,p_item_id),'savedOnly',p_saved_only,'totalCount',total::text,'hasMore',more,'updates',entries,'pinnedUpdate',pin);
END $$;

-- Reuse the existing combined Board inbox read and its existing refresh
-- cadence; the Feed badge is separate from bell mention/reminder counts.
CREATE FUNCTION private.wm_board_feed_badge_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('workspaceId',p_workspace_id,'userId',auth.uid(),
 'unreadCount',count(*)::text,'asOf',statement_timestamp())
 FROM private.wm_board_feed_visible_v2(p_workspace_id)
 WHERE NOT is_read AND (subscribed OR mentioned)
$$;
CREATE OR REPLACE FUNCTION public.wm_board_update_inbox_v2(p_workspace_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('mentions',public.wm_board_update_mentions_inbox_v1(p_workspace_id),
 'reminders',public.wm_board_update_reminders_inbox_v1(p_workspace_id),
 'feedBadge',private.wm_board_feed_badge_v1(p_workspace_id));
$$;

CREATE FUNCTION public.wm_board_item_feed_subscription_v1(p_workspace_id uuid,p_board_id uuid,p_item_id uuid,p_subscribed boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR p_subscribed IS NULL
 OR NOT EXISTS(SELECT 1 FROM private.wm_board_feed_boards_v2(p_workspace_id) WHERE board_id=p_board_id)
 THEN RAISE EXCEPTION 'Item subscription denied' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,'view');
 INSERT INTO private.wm_board_item_feed_preferences_v1(actor_id,item_id,subscribed) VALUES(actor,p_item_id,p_subscribed)
 ON CONFLICT(actor_id,item_id) DO UPDATE SET subscribed=excluded.subscribed
 WHERE wm_board_item_feed_preferences_v1.subscribed IS DISTINCT FROM excluded.subscribed;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'boardId',p_board_id,'itemId',p_item_id,
 'subscribed',p_subscribed,'feedBadge',private.wm_board_feed_badge_v1(p_workspace_id));
END $$;
REVOKE ALL ON FUNCTION private.wm_board_item_feed_followed_v1(uuid,uuid),private.wm_board_feed_badge_v1(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_item_feed_subscription_v1(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_feed_subscription_v1(uuid,uuid,uuid,boolean) TO authenticated;
