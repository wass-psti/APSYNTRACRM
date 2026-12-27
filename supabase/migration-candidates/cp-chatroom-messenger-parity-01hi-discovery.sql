-- Existing private message storage; only additive discovery metadata.
ALTER TABLE private.chatroom_messages ADD COLUMN pinned_at timestamptz;
CREATE INDEX chatroom_message_pins_idx ON private.chatroom_messages(conversation_id,pinned_at DESC,id) WHERE pinned_at IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX chatroom_message_body_search_idx ON private.chatroom_messages USING gin(lower(coalesce(edited_body,body)) extensions.gin_trgm_ops) WHERE deleted_at IS NULL;
CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group','mediaSupported',true,'discoverySupported',true,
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


-- Preserve each actor's existing history floor, including clear-history and join semantics.
CREATE FUNCTION private.chatroom_discovery_floor(p_workspace uuid,p_conversation uuid,p_actor uuid)
RETURNS bigint LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE boundary bigint;
BEGIN
  SELECT greatest(joined_after_sequence,cleared_through_sequence) INTO STRICT boundary
    FROM private.chatroom_participants WHERE conversation_id=p_conversation AND user_id=p_actor AND active AND NOT hidden;
  RETURN boundary;
EXCEPTION WHEN no_data_found THEN RAISE EXCEPTION 'Conversation unavailable' USING ERRCODE='42501';
END $$;
REVOKE ALL ON FUNCTION private.chatroom_discovery_floor(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.chatroom_list_pins_v1(p_workspace_id uuid,p_conversation_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'messages',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',m.id,'sequence',m.sequence,'senderName',private.chatroom_display_name(m.sender_id),'body',left(coalesce(m.edited_body,m.body),300),'createdAt',m.created_at) ORDER BY m.pinned_at DESC,m.id)
    FROM (SELECT * FROM private.chatroom_messages WHERE conversation_id=p_conversation_id AND sequence>boundary AND pinned_at IS NOT NULL AND deleted_at IS NULL ORDER BY pinned_at DESC,id LIMIT 50) m
  ),'[]'::jsonb));
END $$;

CREATE FUNCTION public.chatroom_set_pin_v1(p_workspace_id uuid,p_conversation_id uuid,p_message_id uuid,p_pinned boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  msg private.chatroom_messages; changed boolean:=false;
BEGIN
  IF p_pinned IS NULL THEN RAISE EXCEPTION 'Invalid pin' USING ERRCODE='22023'; END IF;
  SELECT * INTO msg FROM private.chatroom_messages WHERE id=p_message_id AND conversation_id=p_conversation_id AND sequence>boundary AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
  IF (msg.pinned_at IS NOT NULL) IS DISTINCT FROM p_pinned THEN
    IF p_pinned AND (SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=p_conversation_id AND pinned_at IS NOT NULL AND deleted_at IS NULL)>=50 THEN
      RAISE EXCEPTION 'Unpin a message before pinning another' USING ERRCODE='PT409';
    END IF;
    UPDATE private.chatroom_messages SET pinned_at=CASE WHEN p_pinned THEN clock_timestamp() ELSE NULL END WHERE id=msg.id;
    PERFORM private.chatroom_notify(p_conversation_id,'pin',msg.sequence);
    changed:=true;
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'messageId',msg.id,'pinned',p_pinned,'changed',changed);
END $$;

CREATE FUNCTION public.chatroom_search_messages_v1(p_workspace_id uuid,p_conversation_id uuid,p_query text,p_before_sequence bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  term text:=lower(btrim(p_query)); pattern text;
BEGIN
  IF term IS NULL OR char_length(term)<3 OR char_length(term)>120 OR (p_before_sequence IS NOT NULL AND p_before_sequence<=0) THEN
    RAISE EXCEPTION 'Enter 3–120 characters' USING ERRCODE='22023';
  END IF;
  -- Treat percent, underscore and backslash literally, rather than as wildcard syntax.
  pattern:='%'||replace(replace(replace(term,chr(92),chr(92)||chr(92)),'%',chr(92)||'%'),'_',chr(92)||'_')||'%';
  RETURN (WITH candidates AS (
    SELECT id,sequence,sender_id,coalesce(edited_body,body) AS body,created_at FROM private.chatroom_messages
      WHERE conversation_id=p_conversation_id AND sequence>boundary AND deleted_at IS NULL
        AND (p_before_sequence IS NULL OR sequence<p_before_sequence) AND lower(coalesce(edited_body,body)) LIKE pattern
      ORDER BY sequence DESC LIMIT 31
  ), page AS (SELECT * FROM candidates ORDER BY sequence DESC LIMIT 30)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'hasMore',(SELECT count(*)>30 FROM candidates),
    'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'sequence',sequence,'senderName',private.chatroom_display_name(sender_id),'body',substring(body from greatest(1,strpos(lower(body),term)-60) for 300),'createdAt',created_at) ORDER BY sequence DESC) FROM page),'[]'::jsonb)));
END $$;

REVOKE ALL ON FUNCTION public.chatroom_list_pins_v1(uuid,uuid),public.chatroom_set_pin_v1(uuid,uuid,uuid,boolean),public.chatroom_search_messages_v1(uuid,uuid,text,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_list_pins_v1(uuid,uuid),public.chatroom_set_pin_v1(uuid,uuid,uuid,boolean),public.chatroom_search_messages_v1(uuid,uuid,text,bigint) TO authenticated;
