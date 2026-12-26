-- CP-CHATROOM-MESSENGER-PARITY-01B: inactive quoted-reply candidate.
-- Apply only after the exact 02A mentions foundation. No production activation here.
BEGIN;

ALTER TABLE private.chatroom_messages
  ADD COLUMN reply_to_message_id uuid REFERENCES private.chatroom_messages(id),
  ADD CONSTRAINT chatroom_reply_not_self CHECK(reply_to_message_id IS DISTINCT FROM id);

-- A quote does not expand the viewer's existing history boundary. Deleted
-- source text is never copied into the reply or exposed in its projection.
CREATE FUNCTION private.chatroom_reply_projection(p_message private.chatroom_messages)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE source private.chatroom_messages; visible_body text;
BEGIN
  IF p_message.deleted_at IS NOT NULL OR p_message.reply_to_message_id IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT m.* INTO source FROM private.chatroom_messages m
    JOIN private.chatroom_participants self ON self.conversation_id=m.conversation_id
      AND self.user_id=auth.uid() AND self.active
    WHERE m.id=p_message.reply_to_message_id AND m.conversation_id=p_message.conversation_id
      AND m.sequence<p_message.sequence
      AND m.sequence>greatest(self.joined_after_sequence,self.cleared_through_sequence);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status','unavailable');
  END IF;
  IF source.deleted_at IS NOT NULL THEN
    RETURN jsonb_build_object('status','deleted','messageId',source.id,'sequence',source.sequence);
  END IF;
  visible_body:=coalesce(source.edited_body,source.body);
  RETURN jsonb_build_object('status','available','messageId',source.id,'sequence',source.sequence,
    'senderName',private.chatroom_display_name(source.sender_id),'body',left(visible_body,240),
    'truncated',char_length(visible_body)>240);
END $$;

-- Preserve the exact existing mentions/media/receipt projection, adding only
-- the optional quote. The ordinary history RPC remains unchanged.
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
    'reply',private.chatroom_reply_projection(m))
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;

-- The v2 send path has already acquired the conversation lock; media v2 also
-- keeps its existing object-before-conversation order. Invalid references
-- roll the complete send transaction back, including any Realtime hint.
CREATE FUNCTION private.chatroom_finish_reply_send(p_result jsonb,p_workspace uuid,
  p_conversation uuid,p_source uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace,p_conversation);
  msg private.chatroom_messages;
BEGIN
  SELECT m.* INTO STRICT msg FROM private.chatroom_messages m
    WHERE m.id=(p_result->'message'->>'id')::uuid AND m.conversation_id=p_conversation
      AND m.sender_id=actor;
  IF (p_result->>'replayed')::boolean THEN
    IF msg.reply_to_message_id IS DISTINCT FROM p_source THEN
      RAISE EXCEPTION 'Message identifier already used for a different reply' USING ERRCODE='23505';
    END IF;
  ELSE
    IF NOT EXISTS(SELECT 1 FROM private.chatroom_messages source
      JOIN private.chatroom_participants self ON self.conversation_id=source.conversation_id
        AND self.user_id=actor AND self.active
      WHERE source.id=p_source AND source.conversation_id=p_conversation
        AND source.sequence<msg.sequence AND source.deleted_at IS NULL
        AND source.sequence>greatest(self.joined_after_sequence,self.cleared_through_sequence)) THEN
      RAISE EXCEPTION 'Reply source is no longer available' USING ERRCODE='22023';
    END IF;
    UPDATE private.chatroom_messages SET reply_to_message_id=p_source WHERE id=msg.id RETURNING * INTO msg;
  END IF;
  RETURN jsonb_set(p_result,'{message}',private.chatroom_message_json(msg)) ||
    jsonb_build_object('replyToMessageId',p_source);
END $$;

CREATE FUNCTION public.chatroom_send_message_v3(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_body text,p_mentions jsonb,p_reply_to_message_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  IF p_reply_to_message_id IS NULL THEN
    RAISE EXCEPTION 'Reply source required' USING ERRCODE='22023';
  END IF;
  result:=public.chatroom_send_message_v2(p_workspace_id,p_conversation_id,p_client_message_id,p_body,p_mentions);
  RETURN private.chatroom_finish_reply_send(result,p_workspace_id,p_conversation_id,p_reply_to_message_id);
END $$;

CREATE FUNCTION public.chatroom_send_media_v3(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_body text,p_kind text,p_file_name text,p_content_type text,p_size_bytes bigint,
  p_mentions jsonb,p_reply_to_message_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  IF p_reply_to_message_id IS NULL THEN
    RAISE EXCEPTION 'Reply source required' USING ERRCODE='22023';
  END IF;
  result:=public.chatroom_send_media_v2(p_workspace_id,p_conversation_id,p_client_message_id,
    p_body,p_kind,p_file_name,p_content_type,p_size_bytes,p_mentions);
  RETURN private.chatroom_finish_reply_send(result,p_workspace_id,p_conversation_id,p_reply_to_message_id);
END $$;

REVOKE ALL ON FUNCTION private.chatroom_reply_projection(private.chatroom_messages),
  private.chatroom_finish_reply_send(jsonb,uuid,uuid,uuid)
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_send_message_v3(uuid,uuid,uuid,text,jsonb,uuid),
  public.chatroom_send_media_v3(uuid,uuid,uuid,text,text,text,text,bigint,jsonb,uuid)
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_send_message_v3(uuid,uuid,uuid,text,jsonb,uuid),
  public.chatroom_send_media_v3(uuid,uuid,uuid,text,text,text,text,bigint,jsonb,uuid)
  TO authenticated;

COMMIT;
