-- CP-BOARD-PROFILE-NOTIFICATIONS-18
-- Preserve existing mention preferences and inbox suppression; add opt-in desktop delivery.
BEGIN;
CREATE TABLE IF NOT EXISTS private.apsyntra_board_desktop_preferences_v1 (
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL,
 enabled boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,user_id)
);
ALTER TABLE private.apsyntra_board_desktop_preferences_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_desktop_preferences_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_desktop_preferences_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_desktop_preferences_v1%ROWTYPE;
BEGIN
 SELECT * INTO r FROM private.apsyntra_board_desktop_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 RETURN jsonb_build_object('contract','apsyntra-own-board-desktop-preferences-v1','actorId',a,'workspaceId',p_workspace_id,'enabled',coalesce(r.enabled,false),'revision',coalesce(r.revision,0));
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_desktop_preferences_set_v1(p_workspace_id uuid,p_expected_revision bigint,p_enabled boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_desktop_preferences_v1%ROWTYPE;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740990 OR p_enabled IS NULL THEN RAISE EXCEPTION 'Invalid desktop preference' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile scope denied' USING ERRCODE='42501'; END IF;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO r FROM private.apsyntra_board_desktop_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 IF p_expected_revision IS DISTINCT FROM coalesce(r.revision,0) THEN RAISE EXCEPTION 'Desktop preferences changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
 IF coalesce(r.enabled,false) IS DISTINCT FROM p_enabled THEN
  INSERT INTO private.apsyntra_board_desktop_preferences_v1(workspace_id,user_id,enabled,revision)
  VALUES(p_workspace_id,a,p_enabled,1) ON CONFLICT(workspace_id,user_id) DO UPDATE SET enabled=EXCLUDED.enabled,revision=apsyntra_board_desktop_preferences_v1.revision+1,updated_at=clock_timestamp();
 END IF;
 RETURN public.apsyntra_own_board_desktop_preferences_v1(p_workspace_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_desktop_preferences_v1(uuid),public.apsyntra_own_board_desktop_preferences_set_v1(uuid,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_desktop_preferences_v1(uuid),public.apsyntra_own_board_desktop_preferences_set_v1(uuid,bigint,boolean) TO authenticated;
-- The v3 receipt is backward-compatible: ONLY two desktop metadata fields are added;
-- existing inbox filters, counts, feed badges and authorization are untouched.
CREATE OR REPLACE FUNCTION public.wm_board_update_inbox_v3(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid();
 entries jsonb:='[]'::jsonb; unread bigint:=0; enabled boolean;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Mention inbox scope denied' USING ERRCODE='42501'; END IF;
 SELECT p.mentions_enabled INTO enabled FROM private.apsyntra_board_mention_preferences p
 WHERE p.workspace_id=p_workspace_id AND p.user_id=actor;
 IF coalesce(enabled,true) THEN
  WITH eligible AS (
   SELECT m.id,m.created_at,m.read_at,u.id::text AS update_id,u.board_id,u.item_id,m.reply_id,b.name,i.title,NULL::text AS body,NULL::uuid AS author_id,NULL::text AS author_name
   FROM private.wm_board_update_mentions_v1 m JOIN public.work_board_item_updates u ON u.id=m.update_id
   JOIN public.work_boards b ON b.id=u.board_id JOIN public.work_board_items i ON i.id=u.item_id
   WHERE m.recipient_id=actor AND m.notified AND b.workspace_id=p_workspace_id
    AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view')
    AND NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes muted
       WHERE muted.workspace_id=p_workspace_id AND muted.user_id=actor AND muted.board_id=u.board_id)
   UNION ALL
   SELECT m.id,m.created_at,m.read_at,d.id::text,d.board_id,d.board_id,m.reply_id,b.name,'Board Discussion',left(coalesce(r.body,d.body),500),coalesce(r.author_id,d.author_id),p.display_name
   FROM private.wm_board_discussion_mentions_v1 m JOIN private.wm_board_discussion_posts_v1 d ON d.id=m.post_id
   LEFT JOIN private.wm_board_discussion_replies_v1 r ON r.id=m.reply_id
   LEFT JOIN public.profiles p ON p.id=coalesce(r.author_id,d.author_id)
   JOIN public.work_boards b ON b.id=d.board_id
   WHERE m.recipient_id=actor AND b.workspace_id=p_workspace_id
    AND private.wm_r142_ordinary_board_v1(d.board_id,'view') IS TRUE
    AND NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes muted
       WHERE muted.workspace_id=p_workspace_id AND muted.user_id=actor AND muted.board_id=d.board_id)
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'createdAt',created_at,'readAt',read_at,'updateId',update_id,
    'boardId',board_id,'itemId',item_id,'replyId',reply_id,'boardName',name,'itemTitle',title)||CASE WHEN body IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('body',body,'authorId',author_id,'authorName',author_name) END ORDER BY created_at DESC,id),'[]'::jsonb),
   (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread
  FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) s;
 END IF;
 RETURN jsonb_build_object('mentions',jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',entries,'unread',unread),
  'reminders',public.wm_board_update_reminders_inbox_v1(p_workspace_id),'feedBadge',private.wm_board_feed_badge_v1(p_workspace_id),
  'desktopEnabled',coalesce((SELECT d.enabled FROM private.apsyntra_board_desktop_preferences_v1 d WHERE d.workspace_id=p_workspace_id AND d.user_id=actor),false),
  'desktopObservedAt',statement_timestamp());
END $function$
;
REVOKE ALL ON FUNCTION public.wm_board_update_inbox_v3(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_update_inbox_v3(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

