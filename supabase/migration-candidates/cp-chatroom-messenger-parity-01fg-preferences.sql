-- M6/M7: personal notification and unread preferences; no receipt reversal.
ALTER TABLE private.chatroom_participants
  ADD COLUMN mute_until timestamptz,
  ADD COLUMN manual_unread boolean NOT NULL DEFAULT false,
  ADD COLUMN preference_version bigint NOT NULL DEFAULT 0 CHECK (preference_version >= 0);

CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group','mediaSupported',true,
      'canManageMembers',c.kind='group' AND c.created_by=actor,'lastSequence',c.last_sequence,'archived',self.archived,'archiveVersion',self.archive_version,
      'muteUntil',CASE WHEN self.mute_until='infinity'::timestamptz THEN to_jsonb('forever'::text) ELSE to_jsonb(self.mute_until) END,
      'manualUnread',self.manual_unread,'preferenceVersion',self.preference_version,
      'displayName',CASE WHEN c.kind='group' THEN c.title
        ELSE private.chatroom_display_name(CASE WHEN c.direct_low=actor THEN c.direct_high ELSE c.direct_low END) END,
      'participants',(SELECT jsonb_agg(jsonb_build_object('id',p.user_id,
        'name',private.chatroom_display_name(p.user_id),'lastReadSequence',p.last_read_sequence,
        'lastDeliveredSequence',p.last_delivered_sequence) ORDER BY p.user_id)
        FROM private.chatroom_participants p WHERE p.conversation_id=c.id AND p.active),
      'lastMessage',(SELECT private.chatroom_message_json(m) FROM private.chatroom_messages m
        WHERE m.conversation_id=c.id AND m.sequence>greatest(self.joined_after_sequence,self.cleared_through_sequence) ORDER BY m.sequence DESC LIMIT 1),
      'lastMessageAt',(SELECT m.created_at FROM private.chatroom_messages m WHERE m.conversation_id=c.id AND m.sequence>greatest(self.joined_after_sequence,self.cleared_through_sequence) ORDER BY m.sequence DESC LIMIT 1),'createdAt',c.created_at,
      'unreadCount',(SELECT count(*) FROM private.chatroom_messages m WHERE m.conversation_id=c.id
        AND m.sender_id<>actor AND m.deleted_at IS NULL AND m.sequence>greatest(self.last_read_sequence,self.joined_after_sequence,self.cleared_through_sequence)))
      ORDER BY coalesce(c.last_message_at,c.created_at) DESC,c.id)
    FROM private.chatroom_conversations c JOIN private.chatroom_participants self
      ON self.conversation_id=c.id AND self.user_id=actor WHERE c.workspace_id=p_workspace_id AND self.active AND NOT self.hidden
  ),'[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION private.chatroom_archive_clear_inactive()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NEW.hidden OR NOT NEW.active THEN
    IF NEW.archived THEN
      NEW.archived := false;
      NEW.archive_version := NEW.archive_version+1;
    END IF;
    IF NEW.mute_until IS NOT NULL OR NEW.manual_unread THEN
      NEW.mute_until := NULL;
      NEW.manual_unread := false;
      NEW.preference_version := NEW.preference_version+1;
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- One signed desired-state change, serialized using the existing actor lock.
-- Mute duration is interpreted by the database clock; no expiry job needed.
CREATE FUNCTION public.chatroom_set_preference_v1(
  p_workspace_id uuid,p_conversation_id uuid,p_action text,
  p_mute_minutes integer,p_manual_unread boolean,p_expected_version bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  self private.chatroom_participants; changed boolean := false;
  target_mute timestamptz; target_unread boolean; last_seq bigint;
BEGIN
  IF p_expected_version IS NULL OR p_expected_version<0 OR p_action IS NULL OR
    (p_action='mute' AND (p_mute_minutes IS NULL OR p_mute_minutes NOT IN (-1,0,15,60,480,1440) OR p_manual_unread IS NOT NULL)) OR
    (p_action='unread' AND (p_manual_unread IS NULL OR p_mute_minutes IS NOT NULL)) OR
    p_action NOT IN ('mute','unread') THEN
    RAISE EXCEPTION 'Invalid conversation preference' USING ERRCODE='22023';
  END IF;
  SELECT * INTO STRICT self FROM private.chatroom_participants
    WHERE conversation_id=p_conversation_id AND user_id=actor AND active;
  IF self.hidden THEN RAISE EXCEPTION 'Conversation unavailable' USING ERRCODE='42501'; END IF;
  target_mute := self.mute_until;
  target_unread := self.manual_unread;
  IF p_action='mute' THEN
    target_mute := CASE p_mute_minutes WHEN 0 THEN NULL WHEN -1 THEN 'infinity'::timestamptz
      ELSE statement_timestamp()+make_interval(mins=>p_mute_minutes) END;
  ELSE
    target_unread := p_manual_unread;
  END IF;
  IF self.mute_until IS DISTINCT FROM target_mute OR self.manual_unread IS DISTINCT FROM target_unread THEN
    IF self.preference_version<>p_expected_version THEN
      RAISE EXCEPTION 'Conversation preferences changed; refresh before retrying' USING ERRCODE='PT409';
    END IF;
    UPDATE private.chatroom_participants SET mute_until=target_mute,manual_unread=target_unread,
      preference_version=preference_version+1
      WHERE conversation_id=p_conversation_id AND user_id=actor RETURNING * INTO self;
    changed := true;
    SELECT last_sequence INTO STRICT last_seq FROM private.chatroom_conversations WHERE id=p_conversation_id;
    PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,
      'kind',CASE WHEN p_action='mute' THEN 'mute' ELSE 'unread' END,'sequence',last_seq),
      'chatroom-change','chatroom:user:'||actor::text,true);
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'muteUntil',CASE WHEN self.mute_until='infinity'::timestamptz THEN to_jsonb('forever'::text) ELSE to_jsonb(self.mute_until) END,
    'manualUnread',self.manual_unread,'preferenceVersion',self.preference_version,'changed',changed);
END $$;
REVOKE ALL ON FUNCTION public.chatroom_set_preference_v1(uuid,uuid,text,integer,boolean,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_set_preference_v1(uuid,uuid,text,integer,boolean,bigint) TO authenticated;
