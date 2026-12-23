-- CP-CHATROOM-01C: additive management; keep sequences, sender references and existing CRM roles.
-- Original send text remains private for idempotency; visible text is projected separately.
ALTER TABLE private.chatroom_messages
  ADD COLUMN edited_body text CHECK (edited_body IS NULL OR char_length(btrim(edited_body)) BETWEEN 1 AND 10000),
  ADD COLUMN edited_at timestamptz,
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN revision integer NOT NULL DEFAULT 0 CHECK (revision>=0);
ALTER TABLE private.chatroom_participants
  ADD COLUMN active boolean NOT NULL DEFAULT true,
  ADD COLUMN joined_after_sequence bigint NOT NULL DEFAULT 0 CHECK (joined_after_sequence>=0),
  ADD COLUMN cleared_through_sequence bigint NOT NULL DEFAULT 0 CHECK (cleared_through_sequence>=0),
  ADD COLUMN hidden boolean NOT NULL DEFAULT false;

-- Snapshot the audience at send time. Removing or rejoining a member must not
-- change historical recipient counts or turn undelivered messages into reads.
CREATE TABLE private.chatroom_message_recipients (
  message_id uuid NOT NULL REFERENCES private.chatroom_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  delivered boolean NOT NULL DEFAULT false,
  read boolean NOT NULL DEFAULT false CHECK (NOT read OR delivered),
  PRIMARY KEY(message_id,user_id)
);
ALTER TABLE private.chatroom_message_recipients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_message_recipients FROM PUBLIC,anon,authenticated;
CREATE INDEX chatroom_message_recipients_user_idx ON private.chatroom_message_recipients(user_id,message_id);
INSERT INTO private.chatroom_message_recipients(message_id,user_id,delivered,read)
SELECT m.id,p.user_id,p.last_delivered_sequence>=m.sequence,p.last_read_sequence>=m.sequence
FROM private.chatroom_messages m JOIN private.chatroom_participants p
  ON p.conversation_id=m.conversation_id AND p.user_id<>m.sender_id;

CREATE FUNCTION private.chatroom_snapshot_recipients()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  INSERT INTO private.chatroom_message_recipients(message_id,user_id)
    SELECT NEW.id,p.user_id FROM private.chatroom_participants p
    WHERE p.conversation_id=NEW.conversation_id AND p.active AND p.user_id<>NEW.sender_id;
  RETURN NEW;
END $$;
CREATE TRIGGER chatroom_snapshot_recipients AFTER INSERT ON private.chatroom_messages
FOR EACH ROW EXECUTE FUNCTION private.chatroom_snapshot_recipients();

CREATE OR REPLACE FUNCTION private.chatroom_require_participant(p_workspace uuid,p_conversation uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace);
BEGIN
  IF NOT EXISTS(SELECT 1 FROM private.chatroom_participants p
    JOIN private.chatroom_conversations c ON c.id=p.conversation_id
    WHERE c.id=p_conversation AND c.workspace_id=p_workspace AND p.user_id=actor AND p.active) THEN
    RAISE EXCEPTION 'Conversation unavailable' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;

-- All writes serialize on the same conversation row before checking membership.
CREATE FUNCTION private.chatroom_lock_actor(p_workspace uuid,p_conversation uuid)
RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  PERFORM private.chatroom_actor(p_workspace);
  PERFORM 1 FROM private.chatroom_conversations
    WHERE id=p_conversation AND workspace_id=p_workspace FOR UPDATE;
  RETURN private.chatroom_require_participant(p_workspace,p_conversation);
END $$;

CREATE OR REPLACE FUNCTION private.chatroom_notify(p_conversation uuid,p_kind text,p_sequence bigint)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE recipient uuid;
BEGIN
  FOR recipient IN SELECT user_id FROM private.chatroom_participants
    WHERE conversation_id=p_conversation AND active
  LOOP
    PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation,
      'kind',p_kind,'sequence',p_sequence),'chatroom-change',
      'chatroom:user:' || recipient::text,true);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION private.chatroom_message_json(m private.chatroom_messages)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('id',m.id,'sequence',m.sequence,'senderId',m.sender_id,
    'senderName',private.chatroom_display_name(m.sender_id),
    'body',CASE WHEN m.deleted_at IS NOT NULL THEN 'Message deleted' ELSE coalesce(m.edited_body,m.body) END,
    'createdAt',m.created_at,'editedAt',m.edited_at,'deletedAt',m.deleted_at,'revision',m.revision,
    'recipientCount',count(*),'deliveredCount',count(*) FILTER(WHERE p.delivered),
    'readCount',count(*) FILTER(WHERE p.read))
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;

CREATE OR REPLACE FUNCTION public.chatroom_open_direct_v1(p_workspace_id uuid,p_other_user_id uuid)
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
        AND direct_low=low_id AND direct_high=high_id FOR UPDATE;
    UPDATE private.chatroom_participants SET hidden=false WHERE conversation_id=conversation AND user_id=actor AND hidden;
    IF FOUND THEN PERFORM private.chatroom_notify(conversation,'receipt',0); END IF;
  END IF;
  RETURN jsonb_build_object('id',conversation,'kind','direct','created',created);
END $$;

CREATE OR REPLACE FUNCTION public.chatroom_send_message_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  message private.chatroom_messages; next_sequence bigint; replayed boolean;
  body_text text := btrim(coalesce(p_body,''));
BEGIN
  IF p_client_message_id IS NULL OR char_length(body_text) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Message identifier and nonempty text required' USING ERRCODE='22023';
  END IF;
  SELECT m.* INTO message FROM private.chatroom_messages m
    WHERE m.conversation_id=p_conversation_id AND m.sender_id=actor
      AND m.client_message_id=p_client_message_id;
  replayed := FOUND;
  IF replayed THEN
    IF EXISTS(SELECT 1 FROM private.chatroom_participants p WHERE p.conversation_id=p_conversation_id AND p.user_id=actor AND message.sequence<=greatest(p.joined_after_sequence,p.cleared_through_sequence)) THEN
      RAISE EXCEPTION 'Message identifier belongs to cleared history' USING ERRCODE='22023';
    END IF;
    IF message.body IS DISTINCT FROM body_text THEN
      RAISE EXCEPTION 'Message identifier already used for different text' USING ERRCODE='23505';
    END IF;
  ELSE
    UPDATE private.chatroom_conversations SET last_sequence=last_sequence+1,
      last_message_at=clock_timestamp() WHERE id=p_conversation_id RETURNING last_sequence INTO next_sequence;
    INSERT INTO private.chatroom_messages(conversation_id,sequence,sender_id,client_message_id,body)
      VALUES(p_conversation_id,next_sequence,actor,p_client_message_id,body_text) RETURNING * INTO message;
    UPDATE private.chatroom_participants SET hidden=false WHERE conversation_id=p_conversation_id AND active AND hidden;
    PERFORM private.chatroom_notify(p_conversation_id,'message',next_sequence);
  END IF;
  RETURN jsonb_build_object('replayed',replayed,'message',private.chatroom_message_json(message));
END $$;

CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,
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

CREATE OR REPLACE FUNCTION public.chatroom_list_messages_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_before_sequence bigint DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  floor_sequence bigint;
  page_size integer := least(greatest(coalesce(p_limit,50),1),100);
BEGIN
  SELECT greatest(joined_after_sequence,cleared_through_sequence) INTO STRICT floor_sequence
    FROM private.chatroom_participants WHERE conversation_id=p_conversation_id AND user_id=actor;
  RETURN (WITH candidates AS (
    SELECT m.* FROM private.chatroom_messages m WHERE m.conversation_id=p_conversation_id AND m.sequence>floor_sequence
      AND (p_before_sequence IS NULL OR m.sequence<p_before_sequence)
      ORDER BY m.sequence DESC LIMIT page_size+1
  ), page AS (SELECT * FROM candidates ORDER BY sequence DESC LIMIT page_size)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'hasMore',(SELECT count(*)>page_size FROM candidates),
    'messages',coalesce((SELECT jsonb_agg(private.chatroom_message_json(m) ORDER BY m.sequence)
      FROM private.chatroom_messages m JOIN page ON page.id=m.id),'[]'::jsonb)));
END $$;

CREATE OR REPLACE FUNCTION private.chatroom_advance_receipt(p_workspace uuid,p_conversation uuid,p_sequence bigint,p_read boolean)
RETURNS jsonb LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace,p_conversation);
  last_sequence bigint; delivered bigint; read_sequence bigint;
BEGIN
  SELECT c.last_sequence INTO last_sequence FROM private.chatroom_conversations c WHERE c.id=p_conversation;
  IF p_sequence IS NULL OR p_sequence<0 OR p_sequence>last_sequence THEN
    RAISE EXCEPTION 'Receipt sequence does not exist' USING ERRCODE='22023';
  END IF;
  UPDATE private.chatroom_message_recipients r SET delivered=true,read=r.read OR p_read
    FROM private.chatroom_messages m,private.chatroom_participants self
    WHERE r.message_id=m.id AND r.user_id=actor AND m.conversation_id=p_conversation
      AND self.conversation_id=p_conversation AND self.user_id=actor
      AND m.sequence>greatest(self.joined_after_sequence,self.cleared_through_sequence)
      AND m.sequence<=p_sequence AND (NOT r.delivered OR (p_read AND NOT r.read));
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

CREATE FUNCTION public.chatroom_edit_message_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_expected_revision integer,p_body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  msg private.chatroom_messages; body_text text := btrim(coalesce(p_body,''));
BEGIN
  IF char_length(body_text) NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Nonempty message text required' USING ERRCODE='22023';
  END IF;
  SELECT m.* INTO msg FROM private.chatroom_messages m JOIN private.chatroom_participants p
    ON p.conversation_id=m.conversation_id AND p.user_id=actor
    WHERE m.id=p_message_id AND m.conversation_id=p_conversation_id AND m.sender_id=actor
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF NOT FOUND THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
  IF msg.deleted_at IS NOT NULL OR msg.revision IS DISTINCT FROM p_expected_revision THEN
    RAISE EXCEPTION 'Message changed; refresh before editing' USING ERRCODE='PT409';
  END IF;
  IF coalesce(msg.edited_body,msg.body) IS DISTINCT FROM body_text THEN
    UPDATE private.chatroom_messages SET edited_body=body_text,edited_at=clock_timestamp(),revision=revision+1
      WHERE id=msg.id RETURNING * INTO msg;
    PERFORM private.chatroom_notify(p_conversation_id,'message',msg.sequence);
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'message',private.chatroom_message_json(msg));
END $$;

CREATE FUNCTION public.chatroom_delete_message_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_expected_revision integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  msg private.chatroom_messages;
BEGIN
  SELECT m.* INTO msg FROM private.chatroom_messages m JOIN private.chatroom_participants p
    ON p.conversation_id=m.conversation_id AND p.user_id=actor
    WHERE m.id=p_message_id AND m.conversation_id=p_conversation_id AND m.sender_id=actor
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF NOT FOUND THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
  IF msg.deleted_at IS NULL THEN
    IF msg.revision IS DISTINCT FROM p_expected_revision THEN
      RAISE EXCEPTION 'Message changed; refresh before deleting' USING ERRCODE='PT409';
    END IF;
    UPDATE private.chatroom_messages SET deleted_at=clock_timestamp(),edited_body=NULL,revision=revision+1
      WHERE id=msg.id RETURNING * INTO msg;
    PERFORM private.chatroom_notify(p_conversation_id,'message',msg.sequence);
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'message',private.chatroom_message_json(msg));
END $$;

-- Delete for me: retain shared history; new messages or explicit reopen restore the list entry,
-- but the requesting account's cleared message range never reappears.
CREATE FUNCTION public.chatroom_delete_conversation_v1(p_workspace_id uuid,p_conversation_id uuid,p_expected_sequence bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  last_seq bigint;
BEGIN
  SELECT last_sequence INTO STRICT last_seq FROM private.chatroom_conversations WHERE id=p_conversation_id;
  IF last_seq IS DISTINCT FROM p_expected_sequence THEN
    RAISE EXCEPTION 'Conversation changed; refresh before deleting' USING ERRCODE='PT409';
  END IF;
  UPDATE private.chatroom_participants SET hidden=true,
    cleared_through_sequence=greatest(cleared_through_sequence,last_seq)
    WHERE conversation_id=p_conversation_id AND user_id=actor;
  PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,
    'kind','receipt','sequence',last_seq),'chatroom-change','chatroom:user:'||actor::text,true);
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'deleted',true);
END $$;

-- Existing group creator manages membership; no new CRM role or global privilege.
-- New/rejoining members only see messages after their join sequence.
CREATE FUNCTION public.chatroom_change_group_member_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_user_id uuid,p_add boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  c private.chatroom_conversations; changed boolean := false;
BEGIN
  SELECT * INTO STRICT c FROM private.chatroom_conversations WHERE id=p_conversation_id;
  IF c.kind<>'group' OR c.created_by<>actor THEN
    RAISE EXCEPTION 'Group creator required' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR p_add IS NULL OR p_user_id=actor THEN
    RAISE EXCEPTION 'Select another group member' USING ERRCODE='22023';
  END IF;
  IF p_add THEN
    IF NOT private.chatroom_active_account(p_workspace_id,p_user_id) THEN
      RAISE EXCEPTION 'Select an active CRM account' USING ERRCODE='22023';
    END IF;
    INSERT INTO private.chatroom_participants(conversation_id,user_id,joined_after_sequence,last_delivered_sequence,last_read_sequence)
      VALUES(c.id,p_user_id,c.last_sequence,c.last_sequence,c.last_sequence)
      ON CONFLICT(conversation_id,user_id) DO UPDATE SET active=true,hidden=false,
        joined_at=clock_timestamp(),joined_after_sequence=c.last_sequence,
        last_delivered_sequence=c.last_sequence,last_read_sequence=c.last_sequence
        WHERE NOT private.chatroom_participants.active;
    changed := FOUND;
  ELSE
    IF EXISTS(SELECT 1 FROM private.chatroom_participants WHERE conversation_id=c.id AND user_id=p_user_id AND active) THEN
      IF (SELECT count(*) FROM private.chatroom_participants WHERE conversation_id=c.id AND active)<=2 THEN
        RAISE EXCEPTION 'A group requires at least two members' USING ERRCODE='22023';
      END IF;
      UPDATE private.chatroom_participants SET active=false WHERE conversation_id=c.id AND user_id=p_user_id;
      changed := FOUND;
      -- Invalidate the removed account's cached thread once; future events exclude it.
      PERFORM realtime.send(jsonb_build_object('conversation_id',c.id,'kind','receipt','sequence',c.last_sequence),
        'chatroom-change','chatroom:user:'||p_user_id::text,true);
    END IF;
  END IF;
  IF changed THEN PERFORM private.chatroom_notify(c.id,'receipt',c.last_sequence); END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',c.id,'participantId',p_user_id,'changed',changed);
END $$;

REVOKE ALL ON FUNCTION private.chatroom_lock_actor(uuid,uuid),private.chatroom_snapshot_recipients()
FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_edit_message_v1(uuid,uuid,uuid,integer,text),
  public.chatroom_delete_message_v1(uuid,uuid,uuid,integer),
  public.chatroom_delete_conversation_v1(uuid,uuid,bigint),
  public.chatroom_change_group_member_v1(uuid,uuid,uuid,boolean)
FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_edit_message_v1(uuid,uuid,uuid,integer,text),
  public.chatroom_delete_message_v1(uuid,uuid,uuid,integer),
  public.chatroom_delete_conversation_v1(uuid,uuid,bigint),
  public.chatroom_change_group_member_v1(uuid,uuid,uuid,boolean)
TO authenticated;
