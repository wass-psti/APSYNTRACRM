-- CP-CHATROOM-01D: atomic batch membership using existing group rules.
CREATE FUNCTION public.chatroom_add_group_members_v1(
  p_workspace_id uuid,p_conversation_id uuid,p_user_ids uuid[]
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  c private.chatroom_conversations;
  requested uuid[];
  added uuid[];
  already_present uuid[];
BEGIN
  SELECT * INTO STRICT c FROM private.chatroom_conversations WHERE id=p_conversation_id;
  IF c.kind<>'group' OR c.created_by<>actor THEN
    RAISE EXCEPTION 'Group creator required' USING ERRCODE='42501';
  END IF;
  IF coalesce(cardinality(p_user_ids),0)=0 OR EXISTS(
    SELECT 1 FROM unnest(p_user_ids) AS u(id) WHERE u.id IS NULL OR u.id=actor
  ) THEN
    RAISE EXCEPTION 'Select one or more other group members' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(DISTINCT u.id ORDER BY u.id) INTO requested FROM unnest(p_user_ids) AS u(id);
  IF EXISTS(SELECT 1 FROM unnest(requested) AS u(id)
    WHERE NOT private.chatroom_active_account(p_workspace_id,u.id)) THEN
    RAISE EXCEPTION 'Select active CRM accounts only' USING ERRCODE='22023';
  END IF;
  WITH changed AS (
    INSERT INTO private.chatroom_participants(conversation_id,user_id,joined_after_sequence,last_delivered_sequence,last_read_sequence)
      SELECT c.id,u.id,c.last_sequence,c.last_sequence,c.last_sequence FROM unnest(requested) AS u(id)
      ON CONFLICT(conversation_id,user_id) DO UPDATE SET active=true,hidden=false,
        joined_at=clock_timestamp(),joined_after_sequence=c.last_sequence,
        last_delivered_sequence=c.last_sequence,last_read_sequence=c.last_sequence
        WHERE NOT private.chatroom_participants.active
      RETURNING user_id
  ) SELECT coalesce(array_agg(user_id ORDER BY user_id),ARRAY[]::uuid[]) INTO added FROM changed;
  SELECT coalesce(array_agg(u.id ORDER BY u.id),ARRAY[]::uuid[]) INTO already_present
    FROM unnest(requested) AS u(id) WHERE NOT u.id=ANY(added);
  IF cardinality(added)>0 THEN PERFORM private.chatroom_notify(c.id,'receipt',c.last_sequence); END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',c.id,
    'addedParticipantIds',added,'alreadyMemberIds',already_present);
END $$;
REVOKE ALL ON FUNCTION public.chatroom_add_group_members_v1(uuid,uuid,uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_add_group_members_v1(uuid,uuid,uuid[]) TO authenticated;

-- Older clients ignore the additive capability flag.
CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group',
      'canManageMembers',c.kind='group' AND c.created_by=actor,'lastSequence',c.last_sequence,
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
