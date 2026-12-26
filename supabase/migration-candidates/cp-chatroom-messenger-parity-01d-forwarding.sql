-- CP-CHATROOM-MESSENGER-PARITY-01D: inactive signed forwarding candidate.
-- Only the new destination message, not source identity/history, is projected.
BEGIN;
ALTER TABLE private.chatroom_messages ADD COLUMN forward_source_id uuid,
  ADD COLUMN forward_source_revision integer,
  ADD CONSTRAINT chatroom_forward_source_pair CHECK (
    (forward_source_id IS NULL AND forward_source_revision IS NULL) OR
    (forward_source_id IS NOT NULL AND forward_source_revision IS NOT NULL
      AND forward_source_revision>=0 AND forward_source_id<>id)
  );

CREATE OR REPLACE FUNCTION private.chatroom_message_json(m private.chatroom_messages)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('id',m.id,'sequence',m.sequence,'senderId',m.sender_id,
    'senderName',private.chatroom_display_name(m.sender_id),
    'body',CASE WHEN m.deleted_at IS NOT NULL THEN 'Message deleted' ELSE coalesce(m.edited_body,m.body) END,
    'createdAt',m.created_at,'editedAt',m.edited_at,'deletedAt',m.deleted_at,'revision',m.revision,
    'recipientCount',count(*),'deliveredCount',count(*) FILTER(WHERE p.delivered),
    'readCount',count(*) FILTER(WHERE p.read),
    'media',CASE WHEN m.deleted_at IS NULL THEN (SELECT jsonb_build_object(
      'kind',a.kind,'name',a.file_name,'contentType',a.content_type,'sizeBytes',a.size_bytes,
      'objectPath',a.object_path) FROM private.chatroom_message_media a WHERE a.message_id=m.id) ELSE NULL END,
    'mentions',CASE WHEN m.deleted_at IS NULL THEN private.chatroom_mention_ranges(m.id) ELSE '[]'::jsonb END,
    'reply',private.chatroom_reply_projection(m),
    'reactionState',private.chatroom_reaction_projection(m),
    'forwarded',m.deleted_at IS NULL AND m.forward_source_id IS NOT NULL)
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;



-- Existing media registration keeps its storage-object-before-conversation
-- lock order. Do not take an additional source-conversation lock.
CREATE FUNCTION public.chatroom_forward_message_v1(p_workspace_id uuid,
  p_source_conversation_id uuid,p_source_message_id uuid,p_source_revision integer,
  p_conversation_id uuid,p_client_message_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_source_conversation_id);
  original private.chatroom_messages; msg private.chatroom_messages;
  media private.chatroom_message_media; result jsonb;
  body_text text;
BEGIN
  PERFORM private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  IF p_client_message_id IS NULL OR p_source_revision IS NULL OR p_source_revision<0 THEN
    RAISE EXCEPTION 'Forward source and client identifier required' USING ERRCODE='22023';
  END IF;
  SELECT m.* INTO original FROM private.chatroom_messages m
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id
      AND p.user_id=actor AND p.active
    WHERE m.id=p_source_message_id AND m.conversation_id=p_source_conversation_id
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF NOT FOUND THEN RAISE EXCEPTION 'Forward source unavailable' USING ERRCODE='42501'; END IF;

  -- Lost confirmations may be replayed even after source edit/deletion,
  -- but only if the same actor still sees both original and destination.
  SELECT m.* INTO msg FROM private.chatroom_messages m
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id
      AND p.user_id=actor AND p.active
    WHERE m.conversation_id=p_conversation_id AND m.sender_id=actor
      AND m.client_message_id=p_client_message_id
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF FOUND THEN
    IF msg.forward_source_id IS DISTINCT FROM p_source_message_id
      OR msg.forward_source_revision IS DISTINCT FROM p_source_revision THEN
      RAISE EXCEPTION 'Message identifier already used for a different forward' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('replayed',true,'message',private.chatroom_message_json(msg));
  END IF;
  IF original.deleted_at IS NOT NULL OR original.revision<>p_source_revision THEN
    RAISE EXCEPTION 'Forward source changed; refresh before forwarding' USING ERRCODE='PT409';
  END IF;
  body_text:=coalesce(original.edited_body,original.body);
  SELECT * INTO media FROM private.chatroom_message_media a WHERE a.message_id=original.id;
  IF FOUND THEN
    -- Bytes are downloaded with signed source access and uploaded through the
    -- existing immutable destination object path. Metadata comes from source.
    result:=public.chatroom_send_media_v1(p_workspace_id,p_conversation_id,p_client_message_id,
      body_text,media.kind,media.file_name,media.content_type,media.size_bytes);
  ELSE
    result:=public.chatroom_send_message_v1(p_workspace_id,p_conversation_id,p_client_message_id,body_text);
  END IF;
  SELECT * INTO STRICT msg FROM private.chatroom_messages m
    WHERE m.id=(result->'message'->>'id')::uuid;
  IF (result->>'replayed')::boolean THEN
    IF msg.forward_source_id IS DISTINCT FROM original.id
      OR msg.forward_source_revision IS DISTINCT FROM p_source_revision THEN
      RAISE EXCEPTION 'Message identifier already used for a different forward' USING ERRCODE='23505';
    END IF;
  ELSE
    -- Confirm the source is still visible and unchanged before publishing.
    IF NOT EXISTS(SELECT 1 FROM private.chatroom_messages m
        JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id
          AND p.user_id=actor AND p.active
        WHERE m.id=original.id AND m.conversation_id=p_source_conversation_id
          AND m.deleted_at IS NULL AND m.revision=p_source_revision
          AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence)) THEN
      RAISE EXCEPTION 'Forward source changed; refresh before forwarding' USING ERRCODE='PT409';
    END IF;
    UPDATE private.chatroom_messages SET forward_source_id=original.id,
      forward_source_revision=p_source_revision WHERE id=msg.id RETURNING * INTO msg;
  END IF;
  RETURN jsonb_build_object('replayed',(result->>'replayed')::boolean,
    'message',private.chatroom_message_json(msg));
END $$;
REVOKE ALL ON FUNCTION public.chatroom_forward_message_v1(uuid,uuid,uuid,integer,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_forward_message_v1(uuid,uuid,uuid,integer,uuid,uuid) TO authenticated;
COMMIT;
