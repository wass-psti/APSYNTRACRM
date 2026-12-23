-- CP-CHATROOM-02A.1: inactive candidate. Keep legacy RPCs and media lock ordering.
BEGIN;
ALTER TABLE private.chatroom_messages
  ADD COLUMN original_mentions jsonb NOT NULL DEFAULT '[]'::jsonb;

-- One relationship per recipient; repeated occurrences remain in the ranges array.
CREATE TABLE private.chatroom_message_mentions (
  message_id uuid NOT NULL,
  user_id uuid NOT NULL,
  ranges jsonb NOT NULL CHECK(jsonb_typeof(ranges)='array' AND jsonb_array_length(ranges)>0),
  introduced_revision integer NOT NULL CHECK(introduced_revision>=0),
  read_at timestamptz,
  PRIMARY KEY(message_id,user_id),
  FOREIGN KEY(message_id,user_id) REFERENCES private.chatroom_message_recipients(message_id,user_id) ON DELETE CASCADE
);
ALTER TABLE private.chatroom_message_mentions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_message_mentions FROM PUBLIC,anon,authenticated;
CREATE INDEX chatroom_mentions_unread_user_idx ON private.chatroom_message_mentions(user_id,message_id) WHERE read_at IS NULL;

-- Offsets are zero-based Unicode code points in the persisted, trimmed body.
CREATE FUNCTION private.chatroom_normalize_mentions(p_body text,p_mentions jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE item jsonb; ordered jsonb; first_pos integer; span integer;
  previous_end integer:=0; label text;
BEGIN
  IF jsonb_typeof(p_mentions) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Mention array required' USING ERRCODE='22023';
  END IF;
  IF jsonb_array_length(p_mentions)>char_length(p_body) THEN
    RAISE EXCEPTION 'Too many mention ranges' USING ERRCODE='22023';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_mentions) LOOP
    IF jsonb_typeof(item) IS DISTINCT FROM 'object'
      OR jsonb_typeof(item->'userId') IS DISTINCT FROM 'string'
      OR coalesce(item->>'userId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR jsonb_typeof(item->'displayName') IS DISTINCT FROM 'string'
      OR coalesce(item->>'displayName','')=''
      OR jsonb_typeof(item->'start') IS DISTINCT FROM 'number'
      OR coalesce(item->>'start','') !~ '^[0-9]{1,5}$'
      OR jsonb_typeof(item->'length') IS DISTINCT FROM 'number'
      OR coalesce(item->>'length','') !~ '^[0-9]{1,5}$' THEN
      RAISE EXCEPTION 'Invalid mention occurrence' USING ERRCODE='22023';
    END IF;
  END LOOP;
  SELECT coalesce(jsonb_agg(jsonb_build_object('userId',(value->>'userId')::uuid,
    'displayName',value->>'displayName','start',(value->>'start')::integer,
    'length',(value->>'length')::integer) ORDER BY (value->>'start')::integer),'[]'::jsonb)
    INTO ordered FROM jsonb_array_elements(p_mentions);
  FOR item IN SELECT value FROM jsonb_array_elements(ordered) LOOP
    first_pos:=(item->>'start')::integer;
    span:=(item->>'length')::integer;
    label:='@'||(item->>'displayName');
    IF first_pos<previous_end OR span<>char_length(label)
      OR first_pos+span>char_length(p_body)
      OR substring(p_body FROM first_pos+1 FOR span) IS DISTINCT FROM label THEN
      RAISE EXCEPTION 'Invalid or overlapping mention range' USING ERRCODE='22023';
    END IF;
    previous_end:=first_pos+span;
  END LOOP;
  RETURN ordered;
END $$;

CREATE FUNCTION private.chatroom_mention_ranges(p_message uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT coalesce(jsonb_agg(r.value ORDER BY (r.value->>'start')::integer),'[]'::jsonb)
  FROM private.chatroom_message_mentions m CROSS JOIN LATERAL jsonb_array_elements(m.ranges) r
  WHERE m.message_id=p_message;
$$;

-- Only new relationships may notify. Retained recipients keep their read state,
-- even when the occurrence position moves or the message body changes.
CREATE FUNCTION private.chatroom_replace_mentions(p_message private.chatroom_messages,p_mentions jsonb,p_previous jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE item jsonb; target uuid; old_row jsonb; grouped record; workspace uuid;
BEGIN
  SELECT workspace_id INTO STRICT workspace FROM private.chatroom_conversations WHERE id=p_message.conversation_id;
  FOR item IN SELECT value FROM jsonb_array_elements(p_mentions) LOOP
    target:=(item->>'userId')::uuid;
    SELECT value INTO old_row FROM jsonb_array_elements(p_previous) WHERE value->>'user_id'=target::text;
    IF NOT EXISTS(SELECT 1 FROM private.chatroom_message_recipients r
      WHERE r.message_id=p_message.id AND r.user_id=target) THEN
      RAISE EXCEPTION 'Mention target is not a message recipient' USING ERRCODE='22023';
    END IF;
    -- A historical name can be retained, but newly selected names must match the
    -- current participant identity. New relationships must be visible to the recipient.
    IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(old_row->'ranges','[]'::jsonb)) r
      WHERE r.value->>'displayName'=item->>'displayName') THEN
      IF NOT private.chatroom_active_account(workspace,target)
        OR NOT EXISTS(SELECT 1 FROM private.chatroom_participants p
          WHERE p.conversation_id=p_message.conversation_id AND p.user_id=target AND p.active
          AND p_message.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence))
        OR item->>'displayName' IS DISTINCT FROM private.chatroom_display_name(target) THEN
        RAISE EXCEPTION 'Mention target is unavailable or name is stale' USING ERRCODE='22023';
      END IF;
    END IF;
  END LOOP;
  DELETE FROM private.chatroom_message_mentions WHERE message_id=p_message.id;
  FOR grouped IN SELECT (value->>'userId')::uuid AS user_id,
    jsonb_agg(value ORDER BY (value->>'start')::integer) AS ranges
    FROM jsonb_array_elements(p_mentions) GROUP BY (value->>'userId')::uuid
  LOOP
    SELECT value INTO old_row FROM jsonb_array_elements(p_previous) WHERE value->>'user_id'=grouped.user_id::text;
    INSERT INTO private.chatroom_message_mentions(message_id,user_id,ranges,introduced_revision,read_at)
      VALUES(p_message.id,grouped.user_id,grouped.ranges,
        coalesce((old_row->>'introduced_revision')::integer,p_message.revision),
        (old_row->>'read_at')::timestamptz);
  END LOOP;
END $$;

-- Old clients edit plain text without offsets. Clear stale ranges only when
-- visible text changes or the message is deleted; never infer new mentions.
CREATE FUNCTION private.chatroom_clear_stale_mentions()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL OR coalesce(NEW.edited_body,NEW.body) IS DISTINCT FROM coalesce(OLD.edited_body,OLD.body) THEN
    DELETE FROM private.chatroom_message_mentions WHERE message_id=NEW.id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chatroom_clear_stale_mentions AFTER UPDATE OF edited_body,deleted_at ON private.chatroom_messages
FOR EACH ROW EXECUTE FUNCTION private.chatroom_clear_stale_mentions();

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
    'mentions',CASE WHEN m.deleted_at IS NULL THEN private.chatroom_mention_ranges(m.id) ELSE '[]'::jsonb END)
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;

-- Delegate the existing send and media transaction; validate before commit.
-- The original normalized payload survives later edits/deletions for safe retries.
CREATE FUNCTION private.chatroom_finish_mention_send(p_result jsonb,p_mentions jsonb,p_media boolean,p_body text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE msg private.chatroom_messages; normalized jsonb;
BEGIN
  SELECT * INTO STRICT msg FROM private.chatroom_messages WHERE id=(p_result->'message'->>'id')::uuid;
  IF p_media IS DISTINCT FROM EXISTS(SELECT 1 FROM private.chatroom_message_media WHERE message_id=msg.id) THEN
    RAISE EXCEPTION 'Message identifier already used for different message type' USING ERRCODE='23505';
  END IF;
  normalized:=private.chatroom_normalize_mentions(msg.body,p_mentions);
  IF p_media AND btrim(coalesce(p_body,''))='' AND normalized<>'[]'::jsonb THEN
    RAISE EXCEPTION 'Mentions require an explicit caption' USING ERRCODE='22023';
  END IF;
  IF (p_result->>'replayed')::boolean THEN
    IF msg.original_mentions IS DISTINCT FROM normalized THEN
      RAISE EXCEPTION 'Message identifier already used for different mentions' USING ERRCODE='23505';
    END IF;
  ELSE
    PERFORM private.chatroom_replace_mentions(msg,normalized,'[]'::jsonb);
    UPDATE private.chatroom_messages SET original_mentions=normalized WHERE id=msg.id RETURNING * INTO msg;
  END IF;
  RETURN jsonb_set(p_result,'{message}',private.chatroom_message_json(msg));
END $$;

CREATE FUNCTION public.chatroom_send_message_v2(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_body text,p_mentions jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  result:=public.chatroom_send_message_v1(p_workspace_id,p_conversation_id,p_client_message_id,p_body);
  RETURN private.chatroom_finish_mention_send(result,p_mentions,false,p_body);
END $$;

CREATE FUNCTION public.chatroom_send_media_v2(p_workspace_id uuid,p_conversation_id uuid,
  p_client_message_id uuid,p_body text,p_kind text,p_file_name text,p_content_type text,p_size_bytes bigint,p_mentions jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  -- Preserve the existing storage-object-before-conversation lock ordering.
  result:=public.chatroom_send_media_v1(p_workspace_id,p_conversation_id,p_client_message_id,p_body,p_kind,p_file_name,p_content_type,p_size_bytes);
  RETURN private.chatroom_finish_mention_send(result,p_mentions,true,p_body);
END $$;

CREATE FUNCTION public.chatroom_edit_message_v2(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_expected_revision integer,p_body text,p_mentions jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  msg private.chatroom_messages; previous jsonb; old_ranges jsonb; normalized jsonb; result jsonb;
BEGIN
  SELECT coalesce(jsonb_agg(to_jsonb(m)),'[]'::jsonb) INTO previous
    FROM private.chatroom_message_mentions m JOIN private.chatroom_messages x ON x.id=m.message_id
    WHERE x.id=p_message_id AND x.conversation_id=p_conversation_id AND x.sender_id=actor;
  old_ranges:=private.chatroom_mention_ranges(p_message_id);
  -- v1 enforces ownership, history floor, expected revision and deleted state.
  result:=public.chatroom_edit_message_v1(p_workspace_id,p_conversation_id,p_message_id,p_expected_revision,p_body);
  SELECT * INTO STRICT msg FROM private.chatroom_messages WHERE id=p_message_id;
  normalized:=private.chatroom_normalize_mentions(coalesce(msg.edited_body,msg.body),p_mentions);
  IF msg.revision=p_expected_revision AND old_ranges=normalized THEN RETURN result; END IF;
  IF msg.revision=p_expected_revision THEN
    UPDATE private.chatroom_messages SET revision=revision+1,edited_at=clock_timestamp()
      WHERE id=msg.id RETURNING * INTO msg;
    PERFORM private.chatroom_notify(p_conversation_id,'message',msg.sequence);
  END IF;
  PERFORM private.chatroom_replace_mentions(msg,normalized,previous);
  RETURN jsonb_set(result,'{message}',private.chatroom_message_json(msg));
END $$;

CREATE FUNCTION public.chatroom_list_mentions_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_before_sequence bigint DEFAULT NULL,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  page_size integer:=least(greatest(coalesce(p_limit,50),1),100);
BEGIN
  RETURN (WITH candidates AS (
    SELECT m.id,m.sequence,r.introduced_revision FROM private.chatroom_message_mentions r
    JOIN private.chatroom_messages m ON m.id=r.message_id
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id AND p.user_id=actor
    WHERE m.conversation_id=p_conversation_id AND r.user_id=actor AND r.read_at IS NULL
      AND m.deleted_at IS NULL AND p.active
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence)
      AND (p_before_sequence IS NULL OR m.sequence<p_before_sequence)
    ORDER BY m.sequence DESC LIMIT page_size+1
  ), page AS (SELECT * FROM candidates ORDER BY sequence DESC LIMIT page_size)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'hasMore',(SELECT count(*)>page_size FROM candidates),'mentions',
    coalesce((SELECT jsonb_agg(jsonb_build_object('messageId',id,'sequence',sequence,
      'introducedRevision',introduced_revision) ORDER BY sequence DESC) FROM page),'[]'::jsonb)));
END $$;

CREATE FUNCTION public.chatroom_mark_mention_read_v1(p_workspace_id uuid,p_conversation_id uuid,
  p_message_id uuid,p_introduced_revision integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  seq bigint; changed boolean;
BEGIN
  SELECT m.sequence INTO seq FROM private.chatroom_messages m
    JOIN private.chatroom_participants p ON p.conversation_id=m.conversation_id AND p.user_id=actor
    WHERE m.id=p_message_id AND m.conversation_id=p_conversation_id AND m.deleted_at IS NULL
      AND p.active AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence);
  IF NOT FOUND THEN RAISE EXCEPTION 'Message unavailable' USING ERRCODE='42501'; END IF;
  UPDATE private.chatroom_message_mentions SET read_at=clock_timestamp()
    WHERE message_id=p_message_id AND user_id=actor AND introduced_revision=p_introduced_revision AND read_at IS NULL;
  changed:=FOUND;
  IF changed THEN PERFORM private.chatroom_notify(p_conversation_id,'receipt',seq); END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'messageId',p_message_id,'introducedRevision',p_introduced_revision,'changed',changed);
END $$;

REVOKE ALL ON FUNCTION private.chatroom_normalize_mentions(text,jsonb),
  private.chatroom_mention_ranges(uuid),private.chatroom_replace_mentions(private.chatroom_messages,jsonb,jsonb),
  private.chatroom_clear_stale_mentions(),private.chatroom_finish_mention_send(jsonb,jsonb,boolean,text)
  FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_send_message_v2(uuid,uuid,uuid,text,jsonb),
  public.chatroom_send_media_v2(uuid,uuid,uuid,text,text,text,text,bigint,jsonb),
  public.chatroom_edit_message_v2(uuid,uuid,uuid,integer,text,jsonb),
  public.chatroom_list_mentions_v1(uuid,uuid,bigint,integer),
  public.chatroom_mark_mention_read_v1(uuid,uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chatroom_send_message_v2(uuid,uuid,uuid,text,jsonb),
  public.chatroom_send_media_v2(uuid,uuid,uuid,text,text,text,text,bigint,jsonb),
  public.chatroom_edit_message_v2(uuid,uuid,uuid,integer,text,jsonb),
  public.chatroom_list_mentions_v1(uuid,uuid,bigint,integer),
  public.chatroom_mark_mention_read_v1(uuid,uuid,uuid,integer) TO authenticated;
COMMIT;
