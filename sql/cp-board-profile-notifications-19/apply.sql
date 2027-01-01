-- CP-BOARD-PROFILE-NOTIFICATIONS-19
-- Opt-in event delivery; old v3 clients never receive new event kinds.
-- New preference keys default OFF, preserving existing notification behavior.
BEGIN;
ALTER TABLE private.apsyntra_board_desktop_preferences_v1
 ADD COLUMN IF NOT EXISTS owned boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS subscribed boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS assigned boolean NOT NULL DEFAULT false;
ALTER TABLE private.apsyntra_board_activity_notifications_v1
 DROP CONSTRAINT IF EXISTS apsyntra_board_activity_notifications_v1_kind_check;
ALTER TABLE private.apsyntra_board_activity_notifications_v1
 ALTER COLUMN update_id DROP NOT NULL,
 ADD CONSTRAINT apsyntra_board_activity_notifications_v1_kind_check
 CHECK (kind IN ('own_reply','thread_reply','reactions','owned','subscribed','assigned')
 AND ((kind='assigned' AND update_id IS NULL AND reply_id IS NULL)
 OR (kind<>'assigned' AND update_id IS NOT NULL)));
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_desktop_preferences_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_desktop_preferences_v1%ROWTYPE;
BEGIN
 SELECT * INTO r FROM private.apsyntra_board_desktop_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 RETURN jsonb_build_object('contract','apsyntra-own-board-desktop-preferences-v1','actorId',a,'workspaceId',p_workspace_id,'enabled',coalesce(r.enabled,false),'revision',coalesce(r.revision,0),'activity',jsonb_build_object('own_reply',coalesce(r.own_reply,true),'thread_reply',coalesce(r.thread_reply,true),'reactions',coalesce(r.reactions,true),'owned',coalesce(r.owned,false),'subscribed',coalesce(r.subscribed,false),'assigned',coalesce(r.assigned,false)));
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_enabled_v1(p_workspace uuid,p_user uuid,p_board uuid,p_kind text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes m WHERE m.workspace_id=p_workspace AND m.user_id=p_user AND m.board_id=p_board)
  AND coalesce((SELECT CASE p_kind WHEN 'own_reply' THEN d.own_reply WHEN 'thread_reply' THEN d.thread_reply WHEN 'reactions' THEN d.reactions WHEN 'owned' THEN d.owned WHEN 'subscribed' THEN d.subscribed WHEN 'assigned' THEN d.assigned ELSE false END
   FROM private.apsyntra_board_desktop_preferences_v1 d WHERE d.workspace_id=p_workspace AND d.user_id=p_user),p_kind IN ('own_reply','thread_reply','reactions'))
$$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_activity_preferences_set_v2(p_workspace_id uuid,p_expected_revision bigint,p_own_reply boolean,p_thread_reply boolean,p_reactions boolean,p_owned boolean,p_subscribed boolean,p_assigned boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id); r private.apsyntra_board_desktop_preferences_v1%ROWTYPE;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740990 OR p_own_reply IS NULL OR p_thread_reply IS NULL OR p_reactions IS NULL OR p_owned IS NULL OR p_subscribed IS NULL OR p_assigned IS NULL THEN RAISE EXCEPTION 'Invalid activity preferences' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.profiles WHERE id=a AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile scope denied' USING ERRCODE='42501'; END IF;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 SELECT * INTO r FROM private.apsyntra_board_desktop_preferences_v1 WHERE workspace_id=p_workspace_id AND user_id=a;
 IF p_expected_revision IS DISTINCT FROM coalesce(r.revision,0) THEN RAISE EXCEPTION 'Activity preferences changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
 INSERT INTO private.apsyntra_board_desktop_preferences_v1(workspace_id,user_id,enabled,revision,own_reply,thread_reply,reactions,owned,subscribed,assigned)
 VALUES(p_workspace_id,a,false,1,p_own_reply,p_thread_reply,p_reactions,p_owned,p_subscribed,p_assigned)
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET own_reply=EXCLUDED.own_reply,thread_reply=EXCLUDED.thread_reply,reactions=EXCLUDED.reactions,owned=EXCLUDED.owned,subscribed=EXCLUDED.subscribed,assigned=EXCLUDED.assigned,revision=apsyntra_board_desktop_preferences_v1.revision+1,updated_at=clock_timestamp();
 RETURN public.apsyntra_own_board_desktop_preferences_v1(p_workspace_id);
END $$;
CREATE OR REPLACE FUNCTION public.apsyntra_own_board_notification_bulk_v2(p_workspace_id uuid,p_mention_revision bigint,p_activity_revision bigint,p_enabled boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m jsonb; d jsonb;
BEGIN
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 m:=public.apsyntra_own_board_mention_preferences_set_v1(p_workspace_id,p_mention_revision,p_enabled,NULL);
 d:=public.apsyntra_own_board_activity_preferences_set_v2(p_workspace_id,p_activity_revision,p_enabled,p_enabled,p_enabled,p_enabled,p_enabled,p_enabled);
 RETURN jsonb_build_object('mention',m,'desktop',d);
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_inbox_v1(p_workspace_id uuid,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE entries jsonb; unread bigint;
BEGIN
 WITH eligible AS (
  SELECT n.id,n.kind,n.created_at,n.read_at,n.board_id,n.item_id,n.update_id::text AS update_id,n.reply_id,b.name,i.title
  FROM private.apsyntra_board_activity_notifications_v1 n
  JOIN public.work_boards b ON b.id=n.board_id AND b.workspace_id=p_workspace_id
  JOIN public.work_board_items i ON i.id=n.item_id AND i.board_id=n.board_id
  WHERE n.recipient_id=p_actor AND n.workspace_id=p_workspace_id AND n.kind IN ('own_reply','thread_reply','reactions')
   AND private.apsyntra_board_activity_enabled_v1(p_workspace_id,p_actor,n.board_id,n.kind)
   AND private.wm_board_update_social_scope_v1(n.board_id,n.item_id,n.update_id,'view')
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'createdAt',created_at,'readAt',read_at,'boardId',board_id,'itemId',item_id,'updateId',update_id,'replyId',reply_id,'boardName',name,'itemTitle',title) ORDER BY created_at DESC,id),'[]'::jsonb),
 (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) r;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',p_actor,'items',entries,'unread',unread);
END $$;
CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_inbox_v2(p_workspace_id uuid,p_actor uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE entries jsonb; unread bigint;
BEGIN
 WITH eligible AS (
  SELECT n.id,n.kind,n.created_at,n.read_at,n.board_id,n.item_id,n.update_id::text AS update_id,n.reply_id,b.name,i.title
  FROM private.apsyntra_board_activity_notifications_v1 n
  JOIN public.work_boards b ON b.id=n.board_id AND b.workspace_id=p_workspace_id
  JOIN public.work_board_items i ON i.id=n.item_id AND i.board_id=n.board_id
  WHERE n.recipient_id=p_actor AND n.workspace_id=p_workspace_id AND auth.uid()=p_actor
   AND private.apsyntra_board_activity_enabled_v1(p_workspace_id,p_actor,n.board_id,n.kind)
   AND private.wm_board_update_social_scope_v1(n.board_id,n.item_id,n.update_id,'view')
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'kind',kind,'createdAt',created_at,'readAt',read_at,'boardId',board_id,'itemId',item_id,'updateId',update_id,'replyId',reply_id,'boardName',name,'itemTitle',title) ORDER BY created_at DESC,id),'[]'::jsonb),
 (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) r;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',p_actor,'items',entries,'unread',unread);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_activity_preferences_set_v2(uuid,bigint,boolean,boolean,boolean,boolean,boolean,boolean),public.apsyntra_own_board_notification_bulk_v2(uuid,bigint,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_activity_preferences_set_v2(uuid,bigint,boolean,boolean,boolean,boolean,boolean,boolean),public.apsyntra_own_board_notification_bulk_v2(uuid,bigint,bigint,boolean) TO authenticated;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_inbox_v2(uuid,uuid) FROM PUBLIC,anon,authenticated;
-- Item updates: prefer the owner rule; when it is off, the independent
-- subscription rule may still deliver. Use explicit item override, then
-- assignee/creator and genuine board subscriptions (matching the Feed).
CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_on_update_v2()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.work_board_items%ROWTYPE; ws uuid;
BEGIN
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM NEW.created_by THEN RETURN NEW; END IF;
 IF private.wm_board_update_social_scope_v1(NEW.board_id,NEW.item_id,NEW.id,'view') IS NOT TRUE THEN RETURN NEW; END IF;
 SELECT * INTO i FROM public.work_board_items WHERE id=NEW.item_id AND board_id=NEW.board_id;
 IF NOT FOUND THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=NEW.board_id;
 IF ws IS NULL THEN RETURN NEW; END IF;
 INSERT INTO private.apsyntra_board_activity_notifications_v1(workspace_id,recipient_id,actor_id,board_id,item_id,update_id,kind,event_key)
 SELECT ws,r.user_id,NEW.created_by,NEW.board_id,NEW.item_id,NEW.id,r.kind,'update:'||NEW.id
 FROM (
  SELECT d.user_id,CASE
   WHEN d.user_id=i.created_by AND d.owned THEN 'owned'
   WHEN d.subscribed AND coalesce(f.subscribed,
    coalesce(i.created_by=d.user_id,false) OR coalesce(i.assignee_id=d.user_id,false) OR coalesce(bf.subscribed,
     EXISTS(SELECT 1 FROM public.work_board_members bm
      WHERE bm.board_id=NEW.board_id AND bm.user_id=d.user_id AND NOT EXISTS
       (SELECT 1 FROM private.wm_board_main_grants mg WHERE mg.board_id=bm.board_id AND mg.user_id=bm.user_id))))
    THEN 'subscribed' END AS kind
  FROM private.apsyntra_board_desktop_preferences_v1 d
  JOIN public.workspace_members wm ON wm.workspace_id=ws AND wm.user_id=d.user_id AND wm.active IS TRUE
  JOIN public.profiles p ON p.id=d.user_id AND p.status='active'
  LEFT JOIN private.wm_board_item_feed_preferences_v1 f ON f.item_id=i.id AND f.actor_id=d.user_id
  LEFT JOIN private.wm_board_feed_preferences_v1 bf ON bf.board_id=NEW.board_id AND bf.actor_id=d.user_id
  WHERE d.workspace_id=ws AND d.user_id<>NEW.created_by AND (d.owned OR d.subscribed)
 ) r
 WHERE r.kind IS NOT NULL AND private.apsyntra_board_activity_enabled_v1(ws,r.user_id,NEW.board_id,r.kind)
 ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_on_update_v2() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS apsyntra_board_activity_on_update_v2 ON public.work_board_item_updates;
CREATE TRIGGER apsyntra_board_activity_on_update_v2 AFTER INSERT ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_activity_on_update_v2();

-- The native item assignee is the canonical work_board_items.assignee_id.
-- Do not interpret arbitrary People-column values as role assignments.
CREATE OR REPLACE FUNCTION private.apsyntra_board_activity_on_assignment_v2()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE ws uuid; actor uuid:=auth.uid();
BEGIN
 IF NEW.assignee_id IS NULL OR actor IS NULL OR actor=NEW.assignee_id THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.assignee_id IS NOT DISTINCT FROM OLD.assignee_id THEN RETURN NEW; END IF;
 END IF;
 IF private.wm_board_update_social_scope_v1(NEW.board_id,NEW.id,NULL,'view') IS NOT TRUE THEN RETURN NEW; END IF;
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=NEW.board_id;
 IF ws IS NULL OR NOT private.apsyntra_board_activity_enabled_v1(ws,NEW.assignee_id,NEW.board_id,'assigned') THEN RETURN NEW; END IF;
 INSERT INTO private.apsyntra_board_activity_notifications_v1(workspace_id,recipient_id,actor_id,board_id,item_id,kind,event_key)
 SELECT ws,NEW.assignee_id,actor,NEW.board_id,NEW.id,'assigned','assignment:'||NEW.id||':'||gen_random_uuid()
 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
 WHERE wm.workspace_id=ws AND wm.user_id=NEW.assignee_id AND wm.active IS TRUE;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_activity_on_assignment_v2() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS apsyntra_board_activity_on_assignment_v2 ON public.work_board_items;
CREATE TRIGGER apsyntra_board_activity_on_assignment_v2 AFTER INSERT OR UPDATE OF assignee_id ON public.work_board_items FOR EACH ROW EXECUTE FUNCTION private.apsyntra_board_activity_on_assignment_v2();

-- Keep the old inbox contract readable by existing deployed clients.
CREATE OR REPLACE FUNCTION public.wm_board_update_inbox_v4(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
BEGIN
 RETURN public.wm_board_update_inbox_v3(p_workspace_id)||jsonb_build_object('activities',private.apsyntra_board_activity_inbox_v2(p_workspace_id,actor));
END $$;
REVOKE ALL ON FUNCTION public.wm_board_update_inbox_v4(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_inbox_v4(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
