-- CP-CHATROOM-MESSENGER-PARITY-01L: group identity (inactive candidate).
-- Preserve all existing titles, messages, memberships and ordinary media.
BEGIN;
CREATE TABLE private.chatroom_group_identity (
  conversation_id uuid PRIMARY KEY REFERENCES private.chatroom_conversations(id) ON DELETE CASCADE,
  version bigint NOT NULL CHECK(version BETWEEN 1 AND 9007199254740991),
  avatar_path text UNIQUE,
  avatar_owner uuid,
  avatar_content_type text,
  avatar_size bigint,
  CHECK ((avatar_path IS NULL AND avatar_owner IS NULL AND avatar_content_type IS NULL AND avatar_size IS NULL)
    OR (avatar_path IS NOT NULL AND avatar_owner IS NOT NULL AND avatar_content_type IS NOT NULL
      AND avatar_size IS NOT NULL AND avatar_size BETWEEN 1 AND 5242880
      AND avatar_content_type IN ('image/jpeg','image/png','image/webp','image/gif','image/avif')))
);
ALTER TABLE private.chatroom_group_identity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_group_identity FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.chatroom_group_avatar_json(g private.chatroom_group_identity)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT CASE WHEN g.avatar_path IS NULL THEN NULL ELSE
    jsonb_build_object('objectPath',g.avatar_path,'ownerId',g.avatar_owner,
      'contentType',g.avatar_content_type,'sizeBytes',g.avatar_size) END
$$;
REVOKE ALL ON FUNCTION private.chatroom_group_avatar_json(private.chatroom_group_identity) FROM PUBLIC,anon,authenticated;

-- Avatar object paths are separate from the existing four UUID message paths.
-- Keep the existing bucket restrictive guards and authenticated GET operation.
CREATE FUNCTION private.chatroom_group_avatar_storage_allowed(p_path text,p_operation text)
RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE parts text[]:=string_to_array(p_path,'/');
  w uuid; c uuid; owner uuid; client uuid; actor uuid;
BEGIN
  IF cardinality(parts) IS DISTINCT FROM 5 OR parts[4] IS DISTINCT FROM 'avatar'
    OR p_operation IS NULL OR p_operation NOT IN ('upload','read','discard') THEN RETURN false; END IF;
  w:=parts[1]::uuid; c:=parts[2]::uuid; owner:=parts[3]::uuid; client:=parts[5]::uuid;
  IF p_path IS DISTINCT FROM concat_ws('/',w,c,owner,'avatar',client) THEN RETURN false; END IF;
  IF p_operation='discard' THEN actor:=private.chatroom_lock_actor(w,c);
  ELSE actor:=private.chatroom_require_participant(w,c); END IF;
  IF NOT EXISTS(SELECT 1 FROM private.chatroom_conversations WHERE id=c AND kind='group')
    OR NOT EXISTS(SELECT 1 FROM private.chatroom_participants WHERE conversation_id=c AND user_id=actor AND active AND NOT hidden)
    THEN RETURN false; END IF;
  IF EXISTS(SELECT 1 FROM private.chatroom_group_identity WHERE conversation_id=c AND avatar_path=p_path)
    THEN RETURN p_operation='read'; END IF;
  RETURN actor=owner;
EXCEPTION WHEN invalid_text_representation OR insufficient_privilege THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION private.chatroom_group_avatar_storage_allowed(text,text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.chatroom_media_storage_allowed(p_path text, p_operation text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE parts text[] := string_to_array(p_path,'/');
  w uuid; c uuid; sender uuid; client uuid; actor uuid;
  m private.chatroom_messages;
BEGIN
  IF cardinality(parts)=5 AND parts[4]='avatar' THEN
    RETURN private.chatroom_group_avatar_storage_allowed(p_path,p_operation);
  END IF;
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
END $function$;


-- Canonical name remains in the existing conversation row; identity metadata is sparse.
-- An identical desired state is a zero-write replay, even on a stale version.
CREATE FUNCTION public.chatroom_set_group_identity_v1(
  p_workspace_id uuid,p_conversation_id uuid,p_expected_version bigint,
  p_action text,p_title text DEFAULT NULL,p_client_id uuid DEFAULT NULL,
  p_content_type text DEFAULT NULL,p_size_bytes bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  c private.chatroom_conversations; g private.chatroom_group_identity;
  title_next text; path_next text; owner_next uuid; mime_next text; size_next bigint;
  wanted_path text; wanted_title text:=btrim(coalesce(p_title,''));
  wanted_mime text:=lower(btrim(coalesce(p_content_type,'')));
  uploaded boolean:=false; changed boolean:=false; recipient uuid;
BEGIN
  IF p_expected_version IS NULL OR p_expected_version<0 OR p_action IS NULL OR p_action NOT IN ('rename','avatar','remove-avatar')
     OR (p_action='rename' AND (char_length(wanted_title) NOT BETWEEN 1 AND 80 OR wanted_title ~ '[[:cntrl:]]'))
     OR (p_action='avatar' AND (p_client_id IS NULL OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 1 AND 5242880 OR wanted_mime NOT IN ('image/jpeg','image/png','image/webp','image/gif','image/avif')))
     OR (p_action<>'avatar' AND (p_client_id IS NOT NULL OR p_content_type IS NOT NULL OR p_size_bytes IS NOT NULL))
     OR (p_action<>'rename' AND p_title IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid group identity' USING ERRCODE='22023';
  END IF;
  -- Same object-before-conversation lock order as message upload registration.
  IF p_action='avatar' THEN
    wanted_path:=concat_ws('/',p_workspace_id,p_conversation_id,actor,'avatar',p_client_id);
    PERFORM 1 FROM storage.objects o WHERE o.bucket_id='chatroom-media'
      AND o.name=wanted_path AND o.owner_id=actor::text AND o.metadata->>'size'=p_size_bytes::text
      AND lower(split_part(o.metadata->>'mimetype',';',1))=wanted_mime FOR UPDATE;
    uploaded:=FOUND;
  END IF;
  actor:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  SELECT * INTO STRICT c FROM private.chatroom_conversations WHERE id=p_conversation_id;
  IF c.kind<>'group' THEN RAISE EXCEPTION 'Group conversation required' USING ERRCODE='22023'; END IF;
  PERFORM private.chatroom_discovery_floor(p_workspace_id,p_conversation_id,actor);
  SELECT * INTO g FROM private.chatroom_group_identity WHERE conversation_id=p_conversation_id;
  title_next:=c.title; path_next:=g.avatar_path; owner_next:=g.avatar_owner;
  mime_next:=g.avatar_content_type; size_next:=g.avatar_size;
  IF p_action='rename' THEN title_next:=wanted_title;
  ELSIF p_action='avatar' THEN
    IF NOT uploaded THEN RAISE EXCEPTION 'Verified avatar upload required' USING ERRCODE='22023'; END IF;
    path_next:=wanted_path; owner_next:=actor; mime_next:=wanted_mime; size_next:=p_size_bytes;
  ELSE path_next:=NULL; owner_next:=NULL; mime_next:=NULL; size_next:=NULL;
  END IF;
  changed:=title_next IS DISTINCT FROM c.title OR path_next IS DISTINCT FROM g.avatar_path
    OR mime_next IS DISTINCT FROM g.avatar_content_type OR size_next IS DISTINCT FROM g.avatar_size;
  IF changed THEN
    IF p_expected_version<>coalesce(g.version,0) THEN
      RAISE EXCEPTION 'Group identity changed; review before retrying' USING ERRCODE='PT409';
    END IF;
    IF title_next IS DISTINCT FROM c.title THEN
      UPDATE private.chatroom_conversations SET title=title_next WHERE id=c.id;
    END IF;
    INSERT INTO private.chatroom_group_identity(conversation_id,version,avatar_path,avatar_owner,avatar_content_type,avatar_size)
      VALUES(c.id,coalesce(g.version,0)+1,path_next,owner_next,mime_next,size_next)
      ON CONFLICT(conversation_id) DO UPDATE SET version=excluded.version,avatar_path=excluded.avatar_path,
        avatar_owner=excluded.avatar_owner,avatar_content_type=excluded.avatar_content_type,avatar_size=excluded.avatar_size
      RETURNING * INTO g;
    FOR recipient IN SELECT p.user_id FROM private.chatroom_participants p WHERE p.conversation_id=c.id
      AND p.active AND NOT p.hidden AND private.chatroom_active_account(p_workspace_id,p.user_id)
    LOOP
      PERFORM realtime.send(jsonb_build_object('conversation_id',c.id,'kind','identity','sequence',c.last_sequence),
        'chatroom-change','chatroom:user:'||recipient::text,true);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',c.id,
    'title',title_next,'groupIdentityVersion',coalesce(g.version,0),
    'groupAvatar',private.chatroom_group_avatar_json(g),'changed',changed);
END $$;
REVOKE ALL ON FUNCTION public.chatroom_set_group_identity_v1(uuid,uuid,bigint,text,text,uuid,text,bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_set_group_identity_v1(uuid,uuid,bigint,text,text,uuid,text,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.chatroom_list_conversations_v1(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid := private.chatroom_actor(p_workspace_id);
BEGIN
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversations',coalesce((
    SELECT jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'title',c.title,'managementVersion',1,'batchAddSupported',c.kind='group','mediaSupported',true,'discoverySupported',true,'pollSupported',c.kind='group',
      'canManageMembers',c.kind='group' AND c.created_by=actor,'lastSequence',c.last_sequence,'archived',self.archived,'archiveVersion',self.archive_version,
      'muteUntil',CASE WHEN self.mute_until='infinity'::timestamptz THEN to_jsonb('forever'::text) ELSE to_jsonb(self.mute_until) END,
      'manualUnread',self.manual_unread,'preferenceVersion',self.preference_version,
      'groupIdentityVersion',CASE WHEN c.kind='group' THEN coalesce(g.version,0) ELSE NULL END,
      'groupAvatar',CASE WHEN c.kind='group' THEN private.chatroom_group_avatar_json(g) ELSE NULL END,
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
      ON self.conversation_id=c.id AND self.user_id=actor
    LEFT JOIN private.chatroom_group_identity g ON g.conversation_id=c.id WHERE c.workspace_id=p_workspace_id AND self.active AND NOT self.hidden
  ),'[]'::jsonb));
END $function$;

COMMIT;
