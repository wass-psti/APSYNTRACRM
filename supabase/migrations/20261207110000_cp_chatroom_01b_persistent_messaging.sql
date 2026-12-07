-- CP-CHATROOM-01B: dedicated messaging persistence, independent of FM1.
-- Reuse the signed Work Management CRM context; introduce no CRM roles.
CREATE TABLE private.chatroom_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('direct','group')),
  title text,
  created_by uuid NOT NULL,
  direct_low uuid,
  direct_high uuid,
  last_sequence bigint NOT NULL DEFAULT 0 CHECK (last_sequence >= 0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_message_at timestamptz,
  CHECK ((kind = 'direct' AND title IS NULL AND direct_low IS NOT NULL
          AND direct_high IS NOT NULL AND direct_low < direct_high)
      OR (kind = 'group' AND title IS NOT NULL AND char_length(btrim(title)) BETWEEN 1 AND 80
          AND direct_low IS NULL AND direct_high IS NULL))
);
CREATE UNIQUE INDEX chatroom_direct_pair_unique
  ON private.chatroom_conversations(workspace_id,direct_low,direct_high)
  WHERE kind = 'direct';
CREATE TABLE private.chatroom_participants (
  conversation_id uuid NOT NULL REFERENCES private.chatroom_conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_delivered_sequence bigint NOT NULL DEFAULT 0 CHECK (last_delivered_sequence >= 0),
  last_read_sequence bigint NOT NULL DEFAULT 0 CHECK (last_read_sequence >= 0
    AND last_read_sequence <= last_delivered_sequence),
  PRIMARY KEY(conversation_id,user_id)
);
CREATE INDEX chatroom_participants_user_idx ON private.chatroom_participants(user_id,conversation_id);
CREATE TABLE private.chatroom_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  sequence bigint NOT NULL CHECK (sequence > 0),
  sender_id uuid NOT NULL,
  client_message_id uuid NOT NULL,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 10000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(conversation_id,sender_id)
    REFERENCES private.chatroom_participants(conversation_id,user_id),
  UNIQUE(conversation_id,sequence),
  UNIQUE(conversation_id,sender_id,client_message_id)
);
ALTER TABLE private.chatroom_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.chatroom_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.chatroom_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_conversations,private.chatroom_participants,private.chatroom_messages
  FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.chatroom_active_account(p_workspace uuid,p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.workspace_members m
    ON m.user_id=p.id WHERE p.id=p_user AND p.status='active'
    AND m.workspace_id=p_workspace AND m.active IS TRUE);
$$;
CREATE FUNCTION private.chatroom_actor(p_workspace uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE actor uuid;
BEGIN
  IF p_workspace IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Chatroom requires Work Management' USING ERRCODE='42501';
  END IF;
  actor := dda.require_actor(p_workspace);
  IF NOT private.chatroom_active_account(p_workspace,actor) THEN
    RAISE EXCEPTION 'Active CRM account required' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;
CREATE FUNCTION private.chatroom_require_participant(p_workspace uuid,p_conversation uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace);
BEGIN
  IF NOT EXISTS(SELECT 1 FROM private.chatroom_participants p
    JOIN private.chatroom_conversations c ON c.id=p.conversation_id
    WHERE c.id=p_conversation AND c.workspace_id=p_workspace AND p.user_id=actor) THEN
    RAISE EXCEPTION 'Conversation unavailable' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;
CREATE FUNCTION private.chatroom_display_name(p_user uuid)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT coalesce((SELECT nullif(btrim(p.display_name),'') FROM public.profiles p
    WHERE p.id=p_user),'CRM account');
$$;
CREATE FUNCTION public.chatroom_realtime_topic_access(p_topic text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid;
BEGIN
  actor := private.chatroom_actor('00000000-0000-4000-8000-000000000001');
  RETURN p_topic IS NOT DISTINCT FROM ('chatroom:user:' || actor::text);
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;
CREATE POLICY chatroom_realtime_receive ON realtime.messages
  FOR SELECT TO authenticated
  USING (extension='broadcast' AND public.chatroom_realtime_topic_access(realtime.topic()));
-- Broadcast invalidation hints only. Actual message content always comes from signed RPCs.
CREATE FUNCTION private.chatroom_notify(p_conversation uuid,p_kind text,p_sequence bigint)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE recipient uuid;
BEGIN
  FOR recipient IN SELECT user_id FROM private.chatroom_participants
    WHERE conversation_id=p_conversation
  LOOP
    PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation,
      'kind',p_kind,'sequence',p_sequence),'chatroom-change',
      'chatroom:user:' || recipient::text,true);
  END LOOP;
END $$;

CREATE FUNCTION public.chatroom_directory_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.chatroom_actor(p_workspace_id);
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'contacts',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',p.id,
      'name',coalesce(nullif(btrim(person.name),''),private.chatroom_display_name(p.id)),
      'departmentName',d.name,'position',person.position,'company',person.company,
      'employeeId',person.employee_id,'isHead',coalesce(person.is_head,false),
      'hasPersonnel',person.id IS NOT NULL)
      ORDER BY lower(coalesce(person.name,private.chatroom_display_name(p.id))),p.id)
    FROM public.profiles p JOIN public.workspace_members m ON m.user_id=p.id
    LEFT JOIN dda.person person ON person.id=p.id AND person.workspace_id=m.workspace_id
    LEFT JOIN dda.department d ON d.id=person.department_id AND d.workspace_id=m.workspace_id
    WHERE m.workspace_id=p_workspace_id AND m.active IS TRUE AND p.status='active'
  ),'[]'::jsonb));
END $$;

CREATE FUNCTION public.chatroom_open_direct_v1(p_workspace_id uuid,p_other_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
  low_id uuid; high_id uuid; conversation uuid; created boolean;
BEGIN
  IF p_other_user_id IS NULL OR p_other_user_id=actor
    OR NOT private.chatroom_active_account(p_workspace_id,p_other_user_id) THEN
    RAISE EXCEPTION 'Select another active CRM account' USING ERRCODE='22023';
  END IF;
  low_id := least(actor,p_other_user_id); high_id := greatest(actor,p_other_user_id);
  INSERT INTO private.chatroom_conversations(workspace_id,kind,created_by,direct_low,direct_high)
    VALUES(p_workspace_id,'direct',actor,low_id,high_id)
    ON CONFLICT(workspace_id,direct_low,direct_high) WHERE kind='direct' DO NOTHING
    RETURNING id INTO conversation;
  created := FOUND;
  IF created THEN
    INSERT INTO private.chatroom_participants(conversation_id,user_id)
      VALUES(conversation,low_id),(conversation,high_id);
    PERFORM private.chatroom_notify(conversation,'receipt',0);
  ELSE
    SELECT id INTO STRICT conversation FROM private.chatroom_conversations
      WHERE workspace_id=p_workspace_id AND kind='direct'
        AND direct_low=low_id AND direct_high=high_id;
  END IF;
  RETURN jsonb_build_object('id',conversation,'kind','direct','created',created);
END $$;

CREATE FUNCTION public.chatroom_create_group_v1(p_workspace_id uuid,p_title text,p_participant_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
  conversation uuid; members uuid[]; title text := btrim(coalesce(p_title,''));
BEGIN
  SELECT array_agg(DISTINCT member) INTO members
    FROM unnest(coalesce(p_participant_ids,ARRAY[]::uuid[]) || ARRAY[actor]) member;
  IF char_length(title) NOT BETWEEN 1 AND 80 OR coalesce(cardinality(members),0)<3
    OR EXISTS(SELECT 1 FROM unnest(members) member
      WHERE NOT private.chatroom_active_account(p_workspace_id,member)) THEN
    RAISE EXCEPTION 'Group requires a name and at least two other active accounts'
      USING ERRCODE='22023';
  END IF;
  INSERT INTO private.chatroom_conversations(workspace_id,kind,title,created_by)
    VALUES(p_workspace_id,'group',title,actor) RETURNING id INTO conversation;
  INSERT INTO private.chatroom_participants(conversation_id,user_id)
    SELECT conversation,member FROM unnest(members) member;
  PERFORM private.chatroom_notify(conversation,'receipt',0);
  RETURN jsonb_build_object('id',conversation,'kind','group','title',title);
END $$;

CREATE FUNCTION private.chatroom_message_json(m private.chatroom_messages)
RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object('id',m.id,'sequence',m.sequence,'senderId',m.sender_id,
    'senderName',private.chatroom_display_name(m.sender_id),'body',m.body,'createdAt',m.created_at,
    'recipientCount',count(*),'deliveredCount',count(*) FILTER(WHERE p.last_delivered_sequence>=m.sequence),
    'readCount',count(*) FILTER(WHERE p.last_read_sequence>=m.sequence))
  FROM private.chatroom_participants p WHERE p.conversation_id=m.conversation_id AND p.user_id<>m.sender_id;
$$;

CREATE FUNCTION public.chatroom_send_message_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  message private.chatroom_messages; next_sequence bigint; replayed boolean;
  body_text text := btrim(coalesce(p_body,''));
BEGIN
  IF p_client_message_id IS NULL OR char_length(body_text) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Message identifier and nonempty text required' USING ERRCODE='22023';
  END IF;
  -- Row lock serializes sequence allocation and idempotency checks for this thread.
  PERFORM 1 FROM private.chatroom_conversations WHERE id=p_conversation_id FOR UPDATE;
  SELECT m.* INTO message FROM private.chatroom_messages m
    WHERE m.conversation_id=p_conversation_id AND m.sender_id=actor
      AND m.client_message_id=p_client_message_id;
  replayed := FOUND;
  IF replayed THEN
    IF message.body IS DISTINCT FROM body_text THEN
      RAISE EXCEPTION 'Message identifier already used for different text' USING ERRCODE='23505';
    END IF;
  ELSE
    UPDATE private.chatroom_conversations SET last_sequence=last_sequence+1,
      last_message_at=clock_timestamp() WHERE id=p_conversation_id RETURNING last_sequence INTO next_sequence;
    INSERT INTO private.chatroom_messages(conversation_id,sequence,sender_id,client_message_id,body)
      VALUES(p_conversation_id,next_sequence,actor,p_client_message_id,body_text) RETURNING * INTO message;
    PERFORM private.chatroom_notify(p_conversation_id,'message',next_sequence);
  END IF;
  RETURN jsonb_build_object('replayed',replayed,'message',private.chatroom_message_json(message));
END $$;

CREATE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,
      'displayName',CASE WHEN c.kind='group' THEN c.title
        ELSE private.chatroom_display_name(CASE WHEN c.direct_low=actor THEN c.direct_high ELSE c.direct_low END) END,
      'participants',(SELECT jsonb_agg(jsonb_build_object('id',p.user_id,
        'name',private.chatroom_display_name(p.user_id),'lastReadSequence',p.last_read_sequence,
        'lastDeliveredSequence',p.last_delivered_sequence) ORDER BY p.user_id)
        FROM private.chatroom_participants p WHERE p.conversation_id=c.id),
      'lastMessage',(SELECT private.chatroom_message_json(m) FROM private.chatroom_messages m
        WHERE m.conversation_id=c.id ORDER BY m.sequence DESC LIMIT 1),
      'lastMessageAt',c.last_message_at,'createdAt',c.created_at,
      'unreadCount',(SELECT count(*) FROM private.chatroom_messages m WHERE m.conversation_id=c.id
        AND m.sender_id<>actor AND m.sequence>self.last_read_sequence))
      ORDER BY coalesce(c.last_message_at,c.created_at) DESC,c.id)
    FROM private.chatroom_conversations c JOIN private.chatroom_participants self
      ON self.conversation_id=c.id AND self.user_id=actor WHERE c.workspace_id=p_workspace_id
  ),'[]'::jsonb));
END $$;

CREATE FUNCTION public.chatroom_list_messages_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_before_sequence bigint DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE page_size integer := least(greatest(coalesce(p_limit,50),1),100);
BEGIN
  PERFORM private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  RETURN (WITH candidates AS (
    SELECT m.* FROM private.chatroom_messages m WHERE m.conversation_id=p_conversation_id
      AND (p_before_sequence IS NULL OR m.sequence<p_before_sequence)
      ORDER BY m.sequence DESC LIMIT page_size+1
  ), page AS (SELECT * FROM candidates ORDER BY sequence DESC LIMIT page_size)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'hasMore',(SELECT count(*)>page_size FROM candidates),
    'messages',coalesce((SELECT jsonb_agg(private.chatroom_message_json(m) ORDER BY m.sequence)
      FROM private.chatroom_messages m JOIN page ON page.id=m.id),'[]'::jsonb)));
END $$;

CREATE FUNCTION private.chatroom_advance_receipt(p_workspace uuid,p_conversation uuid,p_sequence bigint,p_read boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_require_participant(p_workspace,p_conversation);
  last_sequence bigint; delivered bigint; read_sequence bigint;
BEGIN
  SELECT c.last_sequence INTO last_sequence FROM private.chatroom_conversations c WHERE c.id=p_conversation;
  IF p_sequence IS NULL OR p_sequence<0 OR p_sequence>last_sequence THEN
    RAISE EXCEPTION 'Receipt sequence does not exist' USING ERRCODE='22023';
  END IF;
  UPDATE private.chatroom_participants SET last_delivered_sequence=greatest(last_delivered_sequence,p_sequence),
    last_read_sequence=CASE WHEN p_read THEN greatest(last_read_sequence,p_sequence) ELSE last_read_sequence END
    WHERE conversation_id=p_conversation AND user_id=actor
      AND (last_delivered_sequence<p_sequence OR (p_read AND last_read_sequence<p_sequence))
    RETURNING last_delivered_sequence,last_read_sequence INTO delivered,read_sequence;
  IF FOUND THEN
    PERFORM private.chatroom_notify(p_conversation,'receipt',p_sequence);
  ELSE
    SELECT p.last_delivered_sequence,p.last_read_sequence INTO delivered,read_sequence
      FROM private.chatroom_participants p WHERE p.conversation_id=p_conversation AND p.user_id=actor;
  END IF;
  RETURN jsonb_build_object('conversationId',p_conversation,
    'lastDeliveredSequence',delivered,'lastReadSequence',read_sequence);
END $$;
CREATE FUNCTION public.chatroom_mark_delivered_v1(p_workspace_id uuid,p_conversation_id uuid,p_sequence bigint)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT private.chatroom_advance_receipt(p_workspace_id,p_conversation_id,p_sequence,false);
$$;
CREATE FUNCTION public.chatroom_mark_read_v1(p_workspace_id uuid,p_conversation_id uuid,p_sequence bigint)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT private.chatroom_advance_receipt(p_workspace_id,p_conversation_id,p_sequence,true);
$$;

REVOKE ALL ON FUNCTION
  private.chatroom_active_account(uuid,uuid),
  private.chatroom_actor(uuid),
  private.chatroom_require_participant(uuid,uuid),
  private.chatroom_display_name(uuid),
  private.chatroom_notify(uuid,text,bigint),
  private.chatroom_message_json(private.chatroom_messages),
  private.chatroom_advance_receipt(uuid,uuid,bigint,boolean)
FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION
  public.chatroom_realtime_topic_access(text),
  public.chatroom_directory_v1(uuid),
  public.chatroom_open_direct_v1(uuid,uuid),
  public.chatroom_create_group_v1(uuid,text,uuid[]),
  public.chatroom_send_message_v1(uuid,uuid,uuid,text),
  public.chatroom_list_conversations_v1(uuid),
  public.chatroom_list_messages_v1(uuid,uuid,bigint,integer),
  public.chatroom_mark_delivered_v1(uuid,uuid,bigint),
  public.chatroom_mark_read_v1(uuid,uuid,bigint)
FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION
  public.chatroom_realtime_topic_access(text),
  public.chatroom_directory_v1(uuid),
  public.chatroom_open_direct_v1(uuid,uuid),
  public.chatroom_create_group_v1(uuid,text,uuid[]),
  public.chatroom_send_message_v1(uuid,uuid,uuid,text),
  public.chatroom_list_conversations_v1(uuid),
  public.chatroom_list_messages_v1(uuid,uuid,bigint,integer),
  public.chatroom_mark_delivered_v1(uuid,uuid,bigint),
  public.chatroom_mark_read_v1(uuid,uuid,bigint)
TO authenticated;
