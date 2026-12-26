-- CP-CHATROOM-MESSENGER-PARITY-01E: personal, reversible archive.
-- No history floor, shared message, membership or Storage changes.
ALTER TABLE private.chatroom_participants
  ADD COLUMN archived boolean NOT NULL DEFAULT false,
  ADD COLUMN archive_version bigint NOT NULL DEFAULT 0 CHECK (archive_version >= 0);

-- Existing message insertion hook runs under the same conversation lock as
-- ordinary sends, media, replies and forwards. Replayed sends never insert.
CREATE OR REPLACE FUNCTION private.chatroom_snapshot_recipients()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  INSERT INTO private.chatroom_message_recipients(message_id,user_id)
    SELECT NEW.id,p.user_id FROM private.chatroom_participants p
    WHERE p.conversation_id=NEW.conversation_id AND p.active AND p.user_id<>NEW.sender_id;
  UPDATE private.chatroom_participants SET archived=false,archive_version=archive_version+1
    WHERE conversation_id=NEW.conversation_id AND active AND archived;
  RETURN NEW;
END $$;

-- A deleted or removed membership must not retain stale archive state.
CREATE FUNCTION private.chatroom_archive_clear_inactive()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NEW.archived AND (NEW.hidden OR NOT NEW.active) THEN
    NEW.archived := false;
    NEW.archive_version := NEW.archive_version+1;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.chatroom_archive_clear_inactive() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chatroom_archive_clear_inactive BEFORE UPDATE OF hidden,active
  ON private.chatroom_participants FOR EACH ROW EXECUTE FUNCTION private.chatroom_archive_clear_inactive();

CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group','mediaSupported',true,
      'canManageMembers',c.kind='group' AND c.created_by=actor,'lastSequence',c.last_sequence,'archived',self.archived,'archiveVersion',self.archive_version,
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

CREATE FUNCTION public.chatroom_set_archived_v1(p_workspace_id uuid,p_conversation_id uuid,
 p_archived boolean,p_expected_version bigint,p_expected_sequence bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  self private.chatroom_participants; last_seq bigint; changed boolean := false;
BEGIN
  IF p_archived IS NULL OR p_expected_version IS NULL OR p_expected_version<0 OR
    p_expected_sequence IS NULL OR p_expected_sequence<0 THEN
    RAISE EXCEPTION 'Archive state and revision required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO STRICT self FROM private.chatroom_participants
    WHERE conversation_id=p_conversation_id AND user_id=actor AND active;
  IF self.hidden THEN RAISE EXCEPTION 'Conversation unavailable' USING ERRCODE='42501'; END IF;
  SELECT last_sequence INTO STRICT last_seq FROM private.chatroom_conversations WHERE id=p_conversation_id;
  -- Same desired state is harmless; opposite stale changes must be refreshed.
  IF self.archived IS DISTINCT FROM p_archived THEN
    IF self.archive_version<>p_expected_version OR (p_archived AND last_seq<>p_expected_sequence) THEN
      RAISE EXCEPTION 'Conversation changed; refresh before archiving' USING ERRCODE='PT409';
    END IF;
    UPDATE private.chatroom_participants SET archived=p_archived,archive_version=archive_version+1
      WHERE conversation_id=p_conversation_id AND user_id=actor RETURNING * INTO self;
    changed := true;
    PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,
      'kind','archive','sequence',last_seq),'chatroom-change','chatroom:user:'||actor::text,true);
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'archived',self.archived,'archiveVersion',self.archive_version,'changed',changed);
END $$;
REVOKE ALL ON FUNCTION public.chatroom_set_archived_v1(uuid,uuid,boolean,bigint,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_set_archived_v1(uuid,uuid,boolean,bigint,bigint) TO authenticated;
