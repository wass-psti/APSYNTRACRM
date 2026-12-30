-- CP-CRM-PROFILE-SETTINGS-01D: personal Board mention alert preferences.
-- Candidate only. Existing mentions, reminders, feed, membership and approval data are untouched.
BEGIN;

CREATE TABLE private.apsyntra_board_mention_preferences (
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL,
 mentions_enabled boolean NOT NULL DEFAULT true,
 revision bigint NOT NULL CHECK (revision BETWEEN 1 AND 9007199254740991),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,user_id),
 FOREIGN KEY(workspace_id,user_id) REFERENCES public.workspace_members(workspace_id,user_id) ON DELETE CASCADE
);
CREATE TABLE private.apsyntra_board_mention_mutes (
 workspace_id uuid NOT NULL,
 user_id uuid NOT NULL,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 PRIMARY KEY(workspace_id,user_id,board_id),
 FOREIGN KEY(workspace_id,user_id) REFERENCES private.apsyntra_board_mention_preferences(workspace_id,user_id) ON DELETE CASCADE
);
ALTER TABLE private.apsyntra_board_mention_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_board_mention_mutes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.apsyntra_board_mention_preferences,private.apsyntra_board_mention_mutes FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.apsyntra_board_mention_preference_board_v1(p_workspace_id uuid,p_board_id uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF p_board_id IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
  AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE
 ) THEN RAISE EXCEPTION 'Board mention preferences unavailable' USING ERRCODE='42501'; END IF;
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_mention_preference_board_v1(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- A board-local read returns just the current board. Profile reads page only
-- muted boards already accessible to the actor; no Board membership is created.
CREATE FUNCTION private.apsyntra_board_mention_preferences_snapshot_v1(
 p_workspace_id uuid,p_actor uuid,p_board_id uuid,p_after_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE enabled boolean:=true; rev bigint:=0; muted boolean:=NULL;
 entries jsonb:='[]'::jsonb; more boolean:=false;
BEGIN
 SELECT p.mentions_enabled,p.revision INTO enabled,rev
 FROM private.apsyntra_board_mention_preferences p
 WHERE p.workspace_id=p_workspace_id AND p.user_id=p_actor;
 IF p_board_id IS NOT NULL THEN
  muted:=EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes m
    WHERE m.workspace_id=p_workspace_id AND m.user_id=p_actor AND m.board_id=p_board_id);
 ELSE
  WITH bounded AS (
   SELECT b.id,b.name,row_number() OVER (ORDER BY b.id) AS n
   FROM private.apsyntra_board_mention_mutes m JOIN public.work_boards b ON b.id=m.board_id
   WHERE m.workspace_id=p_workspace_id AND m.user_id=p_actor AND b.workspace_id=p_workspace_id
    AND (p_after_board_id IS NULL OR b.id>p_after_board_id)
    AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE
   ORDER BY b.id LIMIT 51
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY id)
    FILTER(WHERE n<=50),'[]'::jsonb),count(*)>50 INTO entries,more FROM bounded;
 END IF;
 RETURN jsonb_build_object('contract','apsyntra-own-board-mention-preferences-v1',
  'workspaceId',p_workspace_id,'actorId',p_actor,'boardId',p_board_id,
  'mentionsEnabled',coalesce(enabled,true),'revision',coalesce(rev,0),
  'boardMuted',muted,'mutedBoards',entries,'hasMore',more);
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_mention_preferences_snapshot_v1(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.apsyntra_own_board_mention_preferences_v1(
 p_workspace_id uuid,p_board_id uuid DEFAULT NULL,p_after_board_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
BEGIN
 IF p_board_id IS NOT NULL AND p_after_board_id IS NOT NULL THEN
  RAISE EXCEPTION 'Invalid board preference cursor' USING ERRCODE='22023'; END IF;
 PERFORM private.apsyntra_board_mention_preference_board_v1(p_workspace_id,p_board_id);
 RETURN private.apsyntra_board_mention_preferences_snapshot_v1(p_workspace_id,actor,p_board_id,p_after_board_id);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_mention_preferences_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_mention_preferences_v1(uuid,uuid,uuid) TO authenticated;

-- p_enabled controls global mentions when board=null; otherwise it controls
-- only this board's explicit mute. One account/workspace CAS revision, no-op
-- for equal value and lost-response replay. No delivery/read-state mutation.
CREATE FUNCTION public.apsyntra_own_board_mention_preferences_set_v1(
 p_workspace_id uuid,p_expected_revision bigint,p_enabled boolean,p_board_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 previous private.apsyntra_board_mention_preferences%ROWTYPE; old_enabled boolean;
BEGIN
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 9007199254740991 OR p_enabled IS NULL
 THEN RAISE EXCEPTION 'Invalid Board mention preference' USING ERRCODE='22023'; END IF;
 PERFORM private.apsyntra_board_mention_preference_board_v1(p_workspace_id,p_board_id);
 PERFORM 1 FROM public.profiles p WHERE p.id=actor AND p.status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Signed personal profile scope required' USING ERRCODE='42501'; END IF;
 PERFORM private.apsyntra_own_profile_details_actor_v1(p_workspace_id);
 PERFORM private.apsyntra_board_mention_preference_board_v1(p_workspace_id,p_board_id);
 SELECT * INTO previous FROM private.apsyntra_board_mention_preferences
 WHERE workspace_id=p_workspace_id AND user_id=actor;
 old_enabled:=CASE WHEN p_board_id IS NULL THEN coalesce(previous.mentions_enabled,true)
 ELSE NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes
  WHERE workspace_id=p_workspace_id AND user_id=actor AND board_id=p_board_id) END;
 IF old_enabled IS NOT DISTINCT FROM p_enabled THEN
  RETURN private.apsyntra_board_mention_preferences_snapshot_v1(p_workspace_id,actor,p_board_id,NULL);
 END IF;
 IF p_expected_revision IS DISTINCT FROM coalesce(previous.revision,0) THEN
  RAISE EXCEPTION 'Board mention preferences changed; refresh before retrying' USING ERRCODE='PT409';
 END IF;
 INSERT INTO private.apsyntra_board_mention_preferences(workspace_id,user_id,mentions_enabled,revision,updated_at)
 VALUES(p_workspace_id,actor,CASE WHEN p_board_id IS NULL THEN p_enabled ELSE true END,1,clock_timestamp())
 ON CONFLICT(workspace_id,user_id) DO UPDATE SET
  mentions_enabled=CASE WHEN p_board_id IS NULL THEN EXCLUDED.mentions_enabled ELSE apsyntra_board_mention_preferences.mentions_enabled END,
  revision=apsyntra_board_mention_preferences.revision+1,updated_at=clock_timestamp();
 IF p_board_id IS NOT NULL THEN
  IF p_enabled THEN DELETE FROM private.apsyntra_board_mention_mutes WHERE workspace_id=p_workspace_id AND user_id=actor AND board_id=p_board_id;
  ELSE INSERT INTO private.apsyntra_board_mention_mutes(workspace_id,user_id,board_id) VALUES(p_workspace_id,actor,p_board_id); END IF;
 END IF;
 RETURN private.apsyntra_board_mention_preferences_snapshot_v1(p_workspace_id,actor,p_board_id,NULL);
END $$;
REVOKE ALL ON FUNCTION public.apsyntra_own_board_mention_preferences_set_v1(uuid,bigint,boolean,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_own_board_mention_preferences_set_v1(uuid,bigint,boolean,uuid) TO authenticated;

-- Exact eligible-mention projection from the v1 inbox, with a personal
-- discretionary visibility predicate before both page limit and unread count.
-- v1/v2 remain untouched. Explicit reminders and Feed badge are reused intact.
CREATE FUNCTION public.wm_board_update_inbox_v3(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
 entries jsonb:='[]'::jsonb; unread bigint:=0; enabled boolean;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Mention inbox scope denied' USING ERRCODE='42501'; END IF;
 SELECT p.mentions_enabled INTO enabled FROM private.apsyntra_board_mention_preferences p
 WHERE p.workspace_id=p_workspace_id AND p.user_id=actor;
 IF coalesce(enabled,true) THEN
  WITH eligible AS (
   SELECT m.id,m.created_at,m.read_at,u.id::text AS update_id,u.board_id,u.item_id,m.reply_id,b.name,i.title
   FROM private.wm_board_update_mentions_v1 m JOIN public.work_board_item_updates u ON u.id=m.update_id
   JOIN public.work_boards b ON b.id=u.board_id JOIN public.work_board_items i ON i.id=u.item_id
   WHERE m.recipient_id=actor AND m.notified AND b.workspace_id=p_workspace_id
    AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view')
    AND NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes muted
       WHERE muted.workspace_id=p_workspace_id AND muted.user_id=actor AND muted.board_id=u.board_id)
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'createdAt',created_at,'readAt',read_at,'updateId',update_id,
    'boardId',board_id,'itemId',item_id,'replyId',reply_id,'boardName',name,'itemTitle',title) ORDER BY created_at DESC,id),'[]'::jsonb),
   (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread
  FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) s;
 END IF;
 RETURN jsonb_build_object('mentions',jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',entries,'unread',unread),
  'reminders',public.wm_board_update_reminders_inbox_v1(p_workspace_id),'feedBadge',private.wm_board_feed_badge_v1(p_workspace_id));
END $$;
REVOKE ALL ON FUNCTION public.wm_board_update_inbox_v3(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.wm_board_update_inbox_v3(uuid) TO authenticated;

COMMIT;
