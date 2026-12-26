-- CP-CHATROOM-MESSENGER-PARITY-01C: inactive message reactions candidate.
-- Existing conversation membership, history floor and private broadcast topic.
BEGIN;
ALTER TABLE private.chatroom_messages ADD COLUMN reaction_version bigint NOT NULL DEFAULT 0
  CHECK (reaction_version BETWEEN 0 AND 9007199254740991);
CREATE TABLE private.chatroom_message_reactions (
  message_id uuid NOT NULL REFERENCES private.chatroom_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  reaction text NOT NULL CHECK (reaction IN ('love','laugh','wow','sad','angry','like')),
  PRIMARY KEY(message_id,user_id)
);
ALTER TABLE private.chatroom_message_reactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_message_reactions FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.chatroom_reaction_projection(m private.chatroom_messages)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('version',m.reaction_version,'entries',
    CASE WHEN m.deleted_at IS NOT NULL THEN '[]'::jsonb ELSE coalesce((
      SELECT jsonb_agg(jsonb_build_object('userId',r.user_id,
        'name',private.chatroom_display_name(r.user_id),'reaction',r.reaction)
        ORDER BY r.user_id)
      FROM private.chatroom_message_reactions r WHERE r.message_id=m.id
    ),'[]'::jsonb) END);
$$;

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
    'reactionState',private.chatroom_reaction_projection(m))
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;


-- This is a desired-state operation, not a toggle. Identical retries are
-- no-ops and a stale actor choice cannot silently replace another session's choice.
CREATE FUNCTION public.chatroom_set_reaction_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_reaction text,p_expected_reaction text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  msg private.chatroom_messages; old_reaction text; recipient uuid;
  changed boolean:=false;
BEGIN
  IF p_reaction IS NOT NULL AND p_reaction NOT IN ('love','laugh','wow','sad','angry','like') THEN
    RAISE EXCEPTION 'Invalid reaction' USING ERRCODE='22023';
  END IF;
  SELECT m.* INTO msg FROM private.chatroom_messages m
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id AND p.user_id=actor AND p.active
    WHERE m.id=p_message_id AND m.conversation_id=p_conversation_id AND m.deleted_at IS NULL
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF NOT FOUND THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
  SELECT reaction INTO old_reaction FROM private.chatroom_message_reactions
    WHERE message_id=msg.id AND user_id=actor;
  IF old_reaction IS DISTINCT FROM p_reaction THEN
    IF old_reaction IS DISTINCT FROM p_expected_reaction THEN
      RAISE EXCEPTION 'Reaction changed; refresh before retrying' USING ERRCODE='PT409';
    END IF;
    IF p_reaction IS NULL THEN
      DELETE FROM private.chatroom_message_reactions WHERE message_id=msg.id AND user_id=actor;
    ELSE
      INSERT INTO private.chatroom_message_reactions(message_id,user_id,reaction)
        VALUES(msg.id,actor,p_reaction)
        ON CONFLICT(message_id,user_id) DO UPDATE SET reaction=excluded.reaction;
    END IF;
    UPDATE private.chatroom_messages SET reaction_version=reaction_version+1
      WHERE id=msg.id RETURNING * INTO msg;
    changed:=true;
    -- Only authorized visible participants receive the hint. No message
    -- contents, names or reaction data travels through the realtime hint.
    FOR recipient IN SELECT p.user_id FROM private.chatroom_participants p
      WHERE p.conversation_id=p_conversation_id AND p.active
        AND msg.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence)
        AND private.chatroom_active_account(p_workspace_id,p.user_id)
    LOOP
      PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,
        'kind','reaction','sequence',msg.sequence),'chatroom-change',
        'chatroom:user:'||recipient::text,true);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'messageId',msg.id,'sequence',msg.sequence,'changed',changed,
    'reactionState',private.chatroom_reaction_projection(msg));
END $$;

-- One signed batch for coalesced hints in the loaded window; no receipt or
-- list/mention refresh. Initial history already contains the same projection.
CREATE FUNCTION public.chatroom_read_reactions_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_sequences bigint[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  result jsonb;
BEGIN
  IF p_sequences IS NULL OR cardinality(p_sequences)>200 THEN
    RAISE EXCEPTION 'Invalid reaction batch' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('messageId',m.id,'sequence',m.sequence,
    'reactionState',private.chatroom_reaction_projection(m)) ORDER BY m.sequence),'[]'::jsonb)
    INTO result FROM private.chatroom_messages m
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id AND p.user_id=actor AND p.active
    WHERE m.conversation_id=p_conversation_id AND m.sequence=ANY(p_sequences)
      AND m.deleted_at IS NULL AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'items',result);
END $$;
REVOKE ALL ON FUNCTION private.chatroom_reaction_projection(private.chatroom_messages) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_set_reaction_v1(uuid,uuid,uuid,text,text),
  public.chatroom_read_reactions_v1(uuid,uuid,bigint[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_set_reaction_v1(uuid,uuid,uuid,text,text),
  public.chatroom_read_reactions_v1(uuid,uuid,bigint[]) TO authenticated;
COMMIT;
