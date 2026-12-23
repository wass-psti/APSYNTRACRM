-- CP-CHATROOM-01E: one immutable media object per message, additive to text messaging.
CREATE TABLE private.chatroom_message_media (
  message_id uuid PRIMARY KEY REFERENCES private.chatroom_messages(id) ON DELETE CASCADE,
  object_path text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('file','image','voice')),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 250),
  content_type text NOT NULL CHECK (char_length(content_type) BETWEEN 1 AND 200),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 20971520)
);
ALTER TABLE private.chatroom_message_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_message_media FROM PUBLIC,anon,authenticated;

-- Separate bucket: no existing bucket, role, or conversation policy is changed.
INSERT INTO storage.buckets(id,name,public,file_size_limit)
VALUES ('chatroom-media','chatroom-media',false,20971520);

CREATE FUNCTION public.chatroom_media_storage_allowed(p_path text,p_operation text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE parts text[] := string_to_array(p_path,'/');
  w uuid; c uuid; sender uuid; client uuid; actor uuid;
  m private.chatroom_messages;
BEGIN
  IF cardinality(parts) IS DISTINCT FROM 4 OR p_operation IS NULL OR p_operation NOT IN ('upload','read','discard') THEN
    RETURN false;
  END IF;
  w:=parts[1]::uuid; c:=parts[2]::uuid; sender:=parts[3]::uuid; client:=parts[4]::uuid;
  IF p_path IS DISTINCT FROM concat_ws('/',w,c,sender,client) THEN RETURN false; END IF;
  IF p_operation='discard' THEN
    actor:=private.chatroom_lock_actor(w,c);
  ELSE
    actor:=private.chatroom_require_participant(w,c);
  END IF;
  SELECT msg.* INTO m FROM private.chatroom_message_media a
    JOIN private.chatroom_messages msg ON msg.id=a.message_id
    WHERE a.object_path=p_path AND msg.conversation_id=c AND msg.sender_id=sender
      AND msg.client_message_id=client;
  IF FOUND THEN
    IF p_operation<>'read' OR m.deleted_at IS NOT NULL THEN RETURN false; END IF;
    RETURN EXISTS(SELECT 1 FROM private.chatroom_participants p
      WHERE p.conversation_id=c AND p.user_id=actor AND p.active
      AND m.sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence));
  END IF;
  -- Pending objects may only be accessed or discarded by their own sender.
  RETURN actor=sender AND NOT EXISTS(SELECT 1 FROM private.chatroom_messages msg
    WHERE msg.conversation_id=c AND msg.sender_id=sender AND msg.client_message_id=client);
EXCEPTION WHEN invalid_text_representation OR insufficient_privilege THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.chatroom_media_storage_allowed(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_media_storage_allowed(text,text) TO authenticated;

-- Some existing permissive policies apply to other buckets. Restrictive guards
-- intersect them only for this new bucket; all other storage rules are unchanged.
CREATE POLICY chatroom_media_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='chatroom-media' AND public.chatroom_media_storage_allowed(name,'upload'));
CREATE POLICY chatroom_media_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (bucket_id IS DISTINCT FROM 'chatroom-media' OR
    (owner_id=auth.uid()::text AND public.chatroom_media_storage_allowed(name,'upload')));
CREATE POLICY chatroom_media_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='chatroom-media' AND public.chatroom_media_storage_allowed(name,'read'));
CREATE POLICY chatroom_media_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
  USING (bucket_id IS DISTINCT FROM 'chatroom-media' OR
    (storage.allow_any_operation(ARRAY['object.get_authenticated','object.get_authenticated_info','object.delete','object.delete_many'])
      AND public.chatroom_media_storage_allowed(name,'read')));
CREATE POLICY chatroom_media_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (bucket_id IS DISTINCT FROM 'chatroom-media')
  WITH CHECK (bucket_id IS DISTINCT FROM 'chatroom-media');
CREATE POLICY chatroom_media_discard ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='chatroom-media' AND public.chatroom_media_storage_allowed(name,'discard'));
CREATE POLICY chatroom_media_discard_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id IS DISTINCT FROM 'chatroom-media' OR
    (owner_id=auth.uid()::text AND public.chatroom_media_storage_allowed(name,'discard')));
-- No anonymous access, including if any pre-existing permissive policy applies.
CREATE POLICY chatroom_media_anonymous_guard ON storage.objects AS RESTRICTIVE FOR ALL TO anon
  USING (bucket_id IS DISTINCT FROM 'chatroom-media')
  WITH CHECK (bucket_id IS DISTINCT FROM 'chatroom-media');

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
      'objectPath',a.object_path) FROM private.chatroom_message_media a WHERE a.message_id=m.id) ELSE NULL END)
  FROM private.chatroom_message_recipients p WHERE p.message_id=m.id;
$$;

CREATE FUNCTION public.chatroom_send_media_v1(
  p_workspace_id uuid,p_conversation_id uuid,p_client_message_id uuid,
  p_body text,p_kind text,p_file_name text,p_content_type text,p_size_bytes bigint
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid := private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  upload_exists boolean;
  body_text text := btrim(coalesce(p_body,''));
  mime text := lower(btrim(coalesce(p_content_type,'')));
  object_path text;
  msg private.chatroom_messages;
  saved private.chatroom_message_media;
  result jsonb;
BEGIN
  IF p_client_message_id IS NULL OR p_kind IS NULL OR p_kind NOT IN ('file','image','voice')
    OR p_file_name IS NULL OR char_length(p_file_name) NOT BETWEEN 1 AND 250 OR btrim(p_file_name)=''
    OR p_file_name IN ('.','..') OR p_file_name ~ '[[:cntrl:]/]' OR strpos(p_file_name,chr(92))>0
    OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 1 AND 20971520
    OR char_length(mime) NOT BETWEEN 1 AND 200 OR mime !~ '^[a-z0-9.+_-]+/[a-z0-9.+_-]+$'
    OR (p_kind='image' AND mime NOT IN ('image/jpeg','image/png','image/webp','image/gif','image/avif'))
    OR (p_kind='voice' AND mime NOT IN ('audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav','audio/aac'))
    OR char_length(body_text)>10000 THEN
    RAISE EXCEPTION 'Invalid Chatroom media' USING ERRCODE='22023';
  END IF;
  IF body_text='' THEN
    body_text:=CASE p_kind WHEN 'voice' THEN 'Voice message'
      WHEN 'image' THEN 'Image: '||p_file_name ELSE 'Attachment: '||p_file_name END;
  END IF;
  object_path:=concat_ws('/',p_workspace_id,p_conversation_id,actor,p_client_message_id);
  -- Match Storage deletion lock order: object first, conversation second.
  -- Storage rolls back its RLS permission probe before privileged deletion.
  -- Hold the object row lock until message registration commits.
  PERFORM 1 FROM storage.objects o WHERE o.bucket_id='chatroom-media'
    AND o.name=object_path AND o.owner_id=actor::text
    AND o.metadata->>'size'=p_size_bytes::text
    AND lower(split_part(o.metadata->>'mimetype',';',1))=mime FOR UPDATE;
  upload_exists:=FOUND;
  actor:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  SELECT m.* INTO msg FROM private.chatroom_messages m WHERE m.conversation_id=p_conversation_id
    AND m.sender_id=actor AND m.client_message_id=p_client_message_id;
  IF FOUND THEN
    SELECT * INTO saved FROM private.chatroom_message_media a WHERE a.message_id=msg.id;
    IF NOT FOUND OR saved.object_path IS DISTINCT FROM object_path OR saved.kind IS DISTINCT FROM p_kind
      OR saved.file_name IS DISTINCT FROM p_file_name OR saved.content_type IS DISTINCT FROM mime
      OR saved.size_bytes IS DISTINCT FROM p_size_bytes THEN
      RAISE EXCEPTION 'Message identifier already used for different media' USING ERRCODE='23505';
    END IF;
    RETURN public.chatroom_send_message_v1(p_workspace_id,p_conversation_id,p_client_message_id,body_text);
  END IF;
  -- Storage metadata is produced by Storage, not trusted from user_metadata.
  IF NOT upload_exists THEN
    RAISE EXCEPTION 'Verified media upload required' USING ERRCODE='22023';
  END IF;
  -- Existing send allocates the sequence, snapshots the audience and broadcasts
  -- inside this transaction. Failure to register media rolls everything back.
  result:=public.chatroom_send_message_v1(p_workspace_id,p_conversation_id,p_client_message_id,body_text);
  SELECT * INTO STRICT msg FROM private.chatroom_messages m WHERE m.id=(result->'message'->>'id')::uuid;
  INSERT INTO private.chatroom_message_media(message_id,object_path,kind,file_name,content_type,size_bytes)
    VALUES(msg.id,object_path,p_kind,p_file_name,mime,p_size_bytes);
  RETURN jsonb_build_object('replayed',false,'message',private.chatroom_message_json(msg));
END $$;
REVOKE ALL ON FUNCTION public.chatroom_send_media_v1(uuid,uuid,uuid,text,text,text,text,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_send_media_v1(uuid,uuid,uuid,text,text,text,text,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group','mediaSupported',true,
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
