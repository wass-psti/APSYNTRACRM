-- CP-BOARD-PROFILE-NOTIFICATIONS-18
-- Preserve existing mention preferences and inbox suppression; add opt-in desktop delivery.
BEGIN;
CREATE TABLE IF NOT EXISTS private.apsyntra_board_desktop_preferences_v1 (
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,user_id)
);
ALTER TABLE private.apsyntra_board_desktop_preferences_v1
 ADD COLUMN IF NOT EXISTS own_reply boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS thread_reply boolean NOT NULL DEFAULT true,
 ADD COLUMN IF NOT EXISTS reactions boolean NOT NULL DEFAULT true;
ALTER TABLE private.apsyntra_board_desktop_preferences_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_desktop_preferences_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_desktop_preferences_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_desktop_preferences_v1%ROWTYPE;
BEGIN
 SELECT * INTO r FROM private.apsyntra_board_desktop_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 RETURN jsonb_build_object('contract','apsyntra-own-board-desktop-preferences-v1','actorId',a,'workspaceId',p_workspace_id,'enabled',coalesce(r.enabled,false),'revision',coalesce(r.revision,0),'activity',jsonb_build_object('own_reply',coalesce(r.own_reply,true),'thread_reply',coalesce(r.thread_reply,true),'reactions',coalesce(r.reactions,true)));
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
-- Native reply/reaction delivery and activity preferences.
CREATE TABLE IF NOT EXISTS private.apsyntra_board_activity_notifications_v1(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL,
 board_id uuid NOT NULL,
 item_id uuid NOT NULL,
 update_id bigint NOT NULL REFERENCES public.work_board_item_updates(id) ON DELETE CASCADE,
 reply_id uuid REFERENCES private.wm_board_update_replies_v1(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('own_reply','thread_reply','reactions')),
 event_key text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 read_at timestamptz,
 UNIQUE(workspace_id,recipient_id,event_key)
);
CREATE INDEX IF NOT EXISTS apsyntra_board_activity_recipient_idx ON private.apsyntra_board_activity_notifications_v1(workspace_id,recipient_id,created_at DESC);
ALTER TABLE private.apsyntra_board_activity_notifications_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_board_activity_notifications_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_enabled_v1(p_workspace uuid,p_user uuid,p_board uuid,p_kind text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes m WHERE m.workspace_id=p_workspace AND m.user_id=p_user AND m.board_id=p_board)
  AND coalesce((SELECT CASE p_kind WHEN 'own_reply' THEN d.own_reply WHEN 'thread_reply' THEN d.thread_reply WHEN 'reactions' THEN d.reactions ELSE false END
   FROM private.apsyntra_board_desktop_preferences_v1 d WHERE d.workspace_id=p_workspace AND d.user_id=p_user),p_kind IN ('own_reply','thread_reply','reactions'))
$$;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_enabled_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_on_reply_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE; ws uuid;
BEGIN
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=NEW.update_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=u.board_id;
 IF ws IS NULL THEN RETURN NEW; END IF;
 INSERT INTO private.apsyntra_board_activity_notifications_v1(workspace_id,recipient_id,actor_id,board_id,item_id,update_id,reply_id,kind,event_key)
 SELECT ws,r.recipient,NEW.author_id,u.board_id,u.item_id,u.id,NEW.id,r.kind,'reply:'||NEW.id
 FROM (
  SELECT u.created_by AS recipient,'own_reply'::text AS kind
  UNION ALL
  SELECT f.recipient,'thread_reply' FROM (
   SELECT author_id AS recipient FROM private.wm_board_update_replies_v1 WHERE update_id=u.id AND id<>NEW.id
   UNION SELECT actor_id FROM private.wm_board_update_reactions_v1 WHERE update_id=u.id
  ) f WHERE f.recipient IS DISTINCT FROM u.created_by
 ) r
 JOIN public.workspace_members wm ON wm.workspace_id=ws AND wm.user_id=r.recipient AND wm.active IS TRUE
 JOIN public.profiles p ON p.id=r.recipient AND p.status='active'
 WHERE r.recipient IS NOT NULL AND r.recipient<>NEW.author_id AND private.apsyntra_board_activity_enabled_v1(ws,r.recipient,u.board_id,r.kind)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_on_reply_v1() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS apsyntra_board_activity_on_reply_v1 ON private.wm_board_update_replies_v1;
CREATE TRIGGER apsyntra_board_activity_on_reply_v1 AFTER INSERT ON private.wm_board_update_replies_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_activity_on_reply_v1();

CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_on_reaction_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE; ws uuid;
BEGIN
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=NEW.update_id;
 IF NOT FOUND OR u.created_by IS NULL OR u.created_by=NEW.actor_id THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=u.board_id;
 IF ws IS NULL OR NOT private.apsyntra_board_activity_enabled_v1(ws,u.created_by,u.board_id,'reactions') THEN RETURN NEW; END IF;
 INSERT INTO private.apsyntra_board_activity_notifications_v1(workspace_id,recipient_id,actor_id,board_id,item_id,update_id,kind,event_key)
 SELECT ws,u.created_by,NEW.actor_id,u.board_id,u.item_id,u.id,'reactions','reaction:'||u.id||':'||NEW.actor_id
 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
 WHERE wm.workspace_id=ws AND wm.user_id=u.created_by AND wm.active IS TRUE
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_on_reaction_v1() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS apsyntra_board_activity_on_reaction_v1 ON private.wm_board_update_reactions_v1;
CREATE TRIGGER apsyntra_board_activity_on_reaction_v1 AFTER INSERT ON private.wm_board_update_reactions_v1 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_activity_on_reaction_v1();

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_activity_preferences_set_v1(p_workspace_id uuid,p_expected_revision bigint,p_own_reply boolean,p_thread_reply boolean,p_reactions boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_desktop_preferences_v1%ROWTYPE;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740990 OR p_own_reply IS NULL OR p_thread_reply IS NULL OR p_reactions IS NULL THEN RAISE EXCEPTION 'Invalid activity preferences' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile scope denied' USING ERRCODE='42501'; END IF;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO r FROM private.apsyntra_board_desktop_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 IF p_expected_revision IS DISTINCT FROM coalesce(r.revision,0) THEN RAISE EXCEPTION 'Activity preferences changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
 INSERT INTO private.apsyntra_board_desktop_preferences_v1(workspace_id,user_id,enabled,revision,own_reply,thread_reply,reactions)
 VALUES(p_workspace_id,a,false,1,p_own_reply,p_thread_reply,p_reactions)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET own_reply=EXCLUDED.own_reply,thread_reply=EXCLUDED.thread_reply,reactions=EXCLUDED.reactions,revision=apsyntra_board_desktop_preferences_v1.revision+1,updated_at=clock_timestamp();
 RETURN public.apsyntra_own_board_desktop_preferences_v1(p_workspace_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_activity_preferences_set_v1(uuid,bigint,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_activity_preferences_set_v1(uuid,bigint,boolean,boolean,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_own_board_notification_bulk_v1(p_workspace_id uuid,p_mention_revision bigint,p_activity_revision bigint,p_enabled boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m jsonb; d jsonb;
BEGIN
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 m:=public.apsyntra_own_board_mention_preferences_set_v1(p_workspace_id,p_mention_revision,p_enabled,NULL);
 d:=public.apsyntra_own_board_activity_preferences_set_v1(p_workspace_id,p_activity_revision,p_enabled,p_enabled,p_enabled);
 RETURN jsonb_build_object('mention',m,'desktop',d);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_notification_bulk_v1(uuid,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_notification_bulk_v1(uuid,bigint,bigint,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_inbox_v1(p_workspace_id uuid,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE entries jsonb; unread bigint;
BEGIN
 WITH eligible AS (
  SELECT n.id,n.kind,n.created_at,n.read_at,n.board_id,n.item_id,n.update_id::text AS update_id,n.reply_id,b.name,i.title
  FROM private.apsyntra_board_activity_notifications_v1 n
  JOIN public.work_boards b ON b.id=n.board_id AND b.workspace_id=p_workspace_id
  JOIN public.work_board_items i ON i.id=n.item_id AND i.board_id=n.board_id
  WHERE n.recipient_id=p_actor AND n.workspace_id=p_workspace_id
   AND private.apsyntra_board_activity_enabled_v1(p_workspace_id,p_actor,n.board_id,n.kind)
   AND private.wm_board_update_social_scope_v1(n.board_id,n.item_id,n.update_id,'view')
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'createdAt',created_at,'readAt',read_at,'boardId',board_id,'itemId',item_id,'updateId',update_id,'replyId',reply_id,'boardName',name,'itemTitle',title) ORDER BY created_at DESC,id),'[]'::jsonb),
 (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) r;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',p_actor,'items',entries,'unread',unread);
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_inbox_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_activity_notification_read_v1(p_workspace_id uuid,p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); out_id uuid;
BEGIN
 UPDATE private.apsyntra_board_activity_notifications_v1 n SET read_at=coalesce(n.read_at,clock_timestamp())
 WHERE n.id=p_id AND n.workspace_id=p_workspace_id AND n.recipient_id=a
 AND private.wm_board_update_social_scope_v1(n.board_id,n.item_id,n.update_id,'view') RETURNING n.id INTO out_id;
 IF out_id IS NULL THEN RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 RETURN out_id;
END $$;
REVOKE ALL ON FUNCTION public.wm_board_activity_notification_read_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_activity_notification_read_v1(uuid,uuid) TO authenticated;

-- The v3 receipt is backward-compatible: additive desktop and activity metadata;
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
  'desktopObservedAt',statement_timestamp(),'activities',private.apsyntra_board_activity_inbox_v1(p_workspace_id,actor));
END $function$
;
REVOKE ALL ON FUNCTION public.wm_board_update_inbox_v3(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_update_inbox_v3(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

