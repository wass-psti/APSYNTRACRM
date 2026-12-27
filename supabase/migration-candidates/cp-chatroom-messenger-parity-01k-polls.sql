-- CP-CHATROOM-MESSENGER-PARITY-01K: inactive group poll candidate.
-- Preserve the existing message, recipient, membership and realtime contracts.
BEGIN;
CREATE TABLE private.chatroom_message_polls (
  message_id uuid PRIMARY KEY REFERENCES private.chatroom_messages(id) ON DELETE CASCADE,
  options text[] NOT NULL CHECK (cardinality(options) BETWEEN 2 AND 10),
  version bigint NOT NULL DEFAULT 0 CHECK (version BETWEEN 0 AND 9007199254740991)
);
CREATE TABLE private.chatroom_poll_votes (
  message_id uuid NOT NULL REFERENCES private.chatroom_message_polls(message_id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  choice integer NOT NULL CHECK (choice BETWEEN 1 AND 10),
  PRIMARY KEY(message_id,user_id)
);
ALTER TABLE private.chatroom_message_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.chatroom_poll_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_message_polls,private.chatroom_poll_votes FROM PUBLIC,anon,authenticated;

-- Only invoked for already-visible messages (or after a signed membership check).
-- Ordinary messages do not have a poll row; their projection is unchanged.
CREATE FUNCTION private.chatroom_poll_projection(p_message_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('options',to_jsonb(p.options),'version',p.version,
    'votes',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',v.user_id,
      'name',private.chatroom_display_name(v.user_id),'choice',v.choice) ORDER BY v.user_id)
      FROM private.chatroom_poll_votes v WHERE v.message_id=p.message_id),'[]'::jsonb))
  FROM private.chatroom_message_polls p WHERE p.message_id=p_message_id;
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
    'reactionState',private.chatroom_reaction_projection(m),
    'forwarded',m.deleted_at IS NULL AND m.forward_source_id IS NOT NULL)
    || CASE WHEN m.deleted_at IS NOT NULL THEN '{}'::jsonb
         ELSE coalesce((SELECT jsonb_build_object('poll',private.chatroom_poll_projection(p.message_id))
           FROM private.chatroom_message_polls p WHERE p.message_id=m.id),'{}'::jsonb) END
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;

CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group','mediaSupported',true,'discoverySupported',true,'pollSupported',c.kind='group',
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

-- Polls preserve their original question/options. Existing message deletion remains
-- available; deleted polls are tombstones and cannot be voted on or projected.
CREATE FUNCTION private.chatroom_guard_poll_text()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NEW.deleted_at IS NULL AND NEW.edited_at IS DISTINCT FROM OLD.edited_at AND
    EXISTS(SELECT 1 FROM private.chatroom_message_polls p WHERE p.message_id=OLD.id) THEN
    RAISE EXCEPTION 'Poll question cannot be edited' USING ERRCODE='22023';
  END IF;
  IF NEW.forward_source_id IS DISTINCT FROM OLD.forward_source_id AND
    EXISTS(SELECT 1 FROM private.chatroom_message_polls p WHERE p.message_id=NEW.forward_source_id) THEN
    RAISE EXCEPTION 'Poll cannot be forwarded to a different conversation' USING ERRCODE='22023';
  END IF;
  IF NEW.pinned_at IS NOT NULL AND NEW.pinned_at IS DISTINCT FROM OLD.pinned_at AND
    EXISTS(SELECT 1 FROM private.chatroom_message_polls p WHERE p.message_id=OLD.id) THEN
    RAISE EXCEPTION 'Poll cannot be pinned' USING ERRCODE='22023';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chatroom_guard_poll_text
  BEFORE UPDATE OF edited_at,forward_source_id,pinned_at ON private.chatroom_messages
  FOR EACH ROW
  WHEN (OLD.edited_at IS DISTINCT FROM NEW.edited_at OR OLD.forward_source_id IS DISTINCT FROM NEW.forward_source_id OR OLD.pinned_at IS DISTINCT FROM NEW.pinned_at)
  EXECUTE FUNCTION private.chatroom_guard_poll_text();

-- Central message insertion gives polls a genuine sequence, sender, recipients,
-- unread semantics and idempotent client identifier. Both writes are atomic.
CREATE FUNCTION public.chatroom_create_poll_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_question text,p_options text[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  question text:=btrim(coalesce(p_question,''),U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'); choices text[]; answer jsonb;
  msg private.chatroom_messages; existing_options text[];
BEGIN
  IF NOT EXISTS(SELECT 1 FROM private.chatroom_conversations c
      WHERE c.id=p_conversation_id AND c.kind='group') THEN
    RAISE EXCEPTION 'Polls require a group conversation' USING ERRCODE='22023';
  END IF;
  IF p_client_message_id IS NULL OR char_length(question) NOT BETWEEN 1 AND 500
    OR p_options IS NULL OR array_ndims(p_options) IS DISTINCT FROM 1
    OR cardinality(p_options) NOT BETWEEN 2 AND 10 THEN
    RAISE EXCEPTION 'Poll question and 2–10 options required' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(btrim(choice,U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') ORDER BY n) INTO choices FROM unnest(p_options) WITH ORDINALITY AS option_row(choice,n);
  IF EXISTS(SELECT 1 FROM unnest(choices) opt WHERE opt IS NULL OR char_length(opt) NOT BETWEEN 1 AND 120)
    OR (SELECT count(DISTINCT lower(opt)) FROM unnest(choices) opt)<>cardinality(choices) THEN
    RAISE EXCEPTION 'Poll options must be distinct nonempty text' USING ERRCODE='22023';
  END IF;
  answer:=public.chatroom_send_message_v1(p_workspace_id,p_conversation_id,p_client_message_id,'Poll: '||question);
  SELECT * INTO STRICT msg FROM private.chatroom_messages m WHERE m.id=(answer->'message'->>'id')::uuid;
  IF (answer->>'replayed')::boolean THEN
    SELECT p.options INTO existing_options FROM private.chatroom_message_polls p WHERE p.message_id=msg.id;
    IF NOT FOUND OR existing_options IS DISTINCT FROM choices THEN
      RAISE EXCEPTION 'Message identifier already used for different content' USING ERRCODE='23505';
    END IF;
  ELSE
    INSERT INTO private.chatroom_message_polls(message_id,options) VALUES(msg.id,choices);
  END IF;
  RETURN jsonb_build_object('replayed',(answer->>'replayed')::boolean,'message',private.chatroom_message_json(msg));
END $$;

-- Desired-state change, not a toggle. Same-choice retries are zero writes.
-- Stale concurrent sessions never silently replace another choice.
CREATE FUNCTION public.chatroom_vote_poll_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_choice integer,p_expected_choice integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  msg private.chatroom_messages; choices text[]; old_choice integer; recipient uuid;
  changed boolean:=false;
BEGIN
  SELECT m.* INTO msg FROM private.chatroom_messages m
    JOIN private.chatroom_message_polls poll ON poll.message_id=m.id
    WHERE m.id=p_message_id AND m.conversation_id=p_conversation_id AND m.deleted_at IS NULL
      AND m.sequence>boundary;
  IF NOT FOUND THEN RAISE EXCEPTION 'Poll unavailable' USING ERRCODE='42501'; END IF;
  SELECT p.options INTO STRICT choices FROM private.chatroom_message_polls p WHERE p.message_id=msg.id;
  IF p_choice IS NULL OR p_choice NOT BETWEEN 1 AND cardinality(choices)
     OR (p_expected_choice IS NOT NULL AND p_expected_choice NOT BETWEEN 1 AND cardinality(choices)) THEN
    RAISE EXCEPTION 'Invalid poll option' USING ERRCODE='22023';
  END IF;
  SELECT choice INTO old_choice FROM private.chatroom_poll_votes v WHERE v.message_id=msg.id AND v.user_id=actor;
  IF old_choice IS DISTINCT FROM p_choice THEN
    IF old_choice IS DISTINCT FROM p_expected_choice THEN
      RAISE EXCEPTION 'Vote changed; refresh before retrying' USING ERRCODE='PT409';
    END IF;
    INSERT INTO private.chatroom_poll_votes(message_id,user_id,choice) VALUES(msg.id,actor,p_choice)
      ON CONFLICT(message_id,user_id) DO UPDATE SET choice=excluded.choice;
    UPDATE private.chatroom_message_polls SET version=version+1 WHERE message_id=msg.id;
    changed:=true;
    FOR recipient IN SELECT p.user_id FROM private.chatroom_participants p
      WHERE p.conversation_id=p_conversation_id AND p.active AND NOT p.hidden
        AND msg.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence)
        AND private.chatroom_active_account(p_workspace_id,p.user_id)
    LOOP
      PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,
        'kind','poll','sequence',msg.sequence),'chatroom-change','chatroom:user:'||recipient::text,true);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'messageId',msg.id,'sequence',msg.sequence,'changed',changed,
    'poll',private.chatroom_poll_projection(msg.id));
END $$;

-- One signed batch for visible loaded poll hints, no new polling or history reads.
CREATE FUNCTION public.chatroom_read_polls_v1(p_workspace_id uuid,p_conversation_id uuid,p_sequences bigint[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  result jsonb;
BEGIN
  IF p_sequences IS NULL OR cardinality(p_sequences)>200 OR EXISTS(SELECT 1 FROM unnest(p_sequences) s WHERE s IS NULL OR s<=0) THEN
    RAISE EXCEPTION 'Invalid poll batch' USING ERRCODE='22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('messageId',m.id,'sequence',m.sequence,
    'poll',private.chatroom_poll_projection(m.id)) ORDER BY m.sequence),'[]'::jsonb)
    INTO result FROM private.chatroom_messages m
    JOIN private.chatroom_message_polls p ON p.message_id=m.id
    WHERE m.conversation_id=p_conversation_id AND m.sequence=ANY(p_sequences)
      AND m.deleted_at IS NULL AND m.sequence>boundary;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,'items',result);
END $$;
-- Preserve the M9 indexed query and cursor; only poll rows gain a label marker.
CREATE OR REPLACE FUNCTION public.chatroom_search_messages_v1(p_workspace_id uuid,p_conversation_id uuid,p_query text,p_before_sequence bigint DEFAULT NULL)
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
    'messages',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'sequence',sequence,'senderName',private.chatroom_display_name(sender_id),'body',substring(body from greatest(1,strpos(lower(body),term)-60) for 300),'createdAt',created_at)||CASE WHEN EXISTS(SELECT 1 FROM private.chatroom_message_polls poll WHERE poll.message_id=page.id) THEN jsonb_build_object('isPoll',true) ELSE '{}'::jsonb END ORDER BY sequence DESC) FROM page),'[]'::jsonb)));
END $$;
REVOKE ALL ON FUNCTION private.chatroom_poll_projection(uuid),private.chatroom_guard_poll_text() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_create_poll_v1(uuid,uuid,uuid,text,text[]),
  public.chatroom_vote_poll_v1(uuid,uuid,uuid,integer,integer),
  public.chatroom_read_polls_v1(uuid,uuid,bigint[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_create_poll_v1(uuid,uuid,uuid,text,text[]),
  public.chatroom_vote_poll_v1(uuid,uuid,uuid,integer,integer),
  public.chatroom_read_polls_v1(uuid,uuid,bigint[]) TO authenticated;
COMMIT;
