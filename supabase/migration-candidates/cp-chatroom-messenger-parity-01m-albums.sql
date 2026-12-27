-- M13: collaborative albums are references to existing signed message attachments.
-- No existing storage policy, message projection or operational record is changed.
BEGIN;
CREATE TABLE private.chatroom_albums (
  id uuid PRIMARY KEY,
  conversation_id uuid NOT NULL REFERENCES private.chatroom_conversations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  anchor_sequence bigint NOT NULL CHECK(anchor_sequence>0),
  name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 1 AND 80),
  initial_name text NOT NULL,
  initial_ids uuid[] NOT NULL,
  version bigint NOT NULL DEFAULT 1 CHECK(version BETWEEN 1 AND 9007199254740991),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX chatroom_albums_conversation_idx ON private.chatroom_albums(conversation_id,id);
CREATE TABLE private.chatroom_album_items (
  album_id uuid NOT NULL REFERENCES private.chatroom_albums(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES private.chatroom_message_media(message_id) ON DELETE CASCADE,
  PRIMARY KEY(album_id,message_id)
);
ALTER TABLE private.chatroom_albums ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.chatroom_album_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.chatroom_albums,private.chatroom_album_items FROM PUBLIC,anon,authenticated;

-- All entry paths inherit the same group, active membership, hidden and history boundary.
CREATE FUNCTION private.chatroom_album_floor(p_workspace uuid,p_conversation uuid,p_actor uuid)
RETURNS bigint LANGUAGE plpgsql STABLE SET search_path='' AS $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM private.chatroom_conversations WHERE id=p_conversation AND workspace_id=p_workspace AND kind='group') THEN
    RAISE EXCEPTION 'Albums require a group conversation' USING ERRCODE='22023';
  END IF;
  RETURN private.chatroom_discovery_floor(p_workspace,p_conversation,p_actor);
END $$;

CREATE FUNCTION private.chatroom_album_summary(a private.chatroom_albums,p_floor bigint)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
  SELECT jsonb_build_object('id',a.id,'name',a.name,'version',a.version,'createdAt',a.created_at,
    'count',(SELECT count(*) FROM private.chatroom_album_items i
      JOIN private.chatroom_messages m ON m.id=i.message_id
      WHERE i.album_id=a.id AND m.conversation_id=a.conversation_id AND m.sequence>p_floor AND m.deleted_at IS NULL));
$$;
CREATE FUNCTION public.chatroom_list_albums_v1(p_workspace_id uuid,p_conversation_id uuid,p_after_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_album_floor(p_workspace_id,p_conversation_id,actor);
BEGIN
  RETURN (WITH candidates AS (
    SELECT a AS album,a.id FROM private.chatroom_albums a WHERE a.conversation_id=p_conversation_id
      AND a.anchor_sequence>boundary AND (p_after_id IS NULL OR a.id>p_after_id)
    ORDER BY a.id LIMIT 31
  ), page AS (SELECT * FROM candidates ORDER BY id LIMIT 30)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'hasMore',(SELECT count(*)>30 FROM candidates),
    'albums',coalesce((SELECT jsonb_agg(private.chatroom_album_summary(a.album,boundary) ORDER BY a.id) FROM page a),'[]'::jsonb)));
END $$;

CREATE FUNCTION public.chatroom_get_album_v1(p_workspace_id uuid,p_conversation_id uuid,p_album_id uuid,p_before_sequence bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_require_participant(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_album_floor(p_workspace_id,p_conversation_id,actor);
  album private.chatroom_albums;
BEGIN
  SELECT * INTO album FROM private.chatroom_albums WHERE id=p_album_id AND conversation_id=p_conversation_id AND anchor_sequence>boundary;
  IF NOT FOUND THEN RAISE EXCEPTION 'Album unavailable' USING ERRCODE='42501'; END IF;
  IF p_before_sequence IS NOT NULL AND p_before_sequence<=0 THEN RAISE EXCEPTION 'Invalid album page' USING ERRCODE='22023'; END IF;
  RETURN (WITH candidates AS (
    SELECT m.id,m.sequence,m.sender_id,m.created_at,a.kind,a.file_name,a.content_type,a.size_bytes,a.object_path
    FROM private.chatroom_album_items i JOIN private.chatroom_messages m ON m.id=i.message_id
    JOIN private.chatroom_message_media a ON a.message_id=m.id
    WHERE i.album_id=album.id AND m.conversation_id=p_conversation_id AND m.sequence>boundary
      AND m.deleted_at IS NULL AND (p_before_sequence IS NULL OR m.sequence<p_before_sequence)
    ORDER BY m.sequence DESC LIMIT 31
  ), page AS (SELECT * FROM candidates ORDER BY sequence DESC LIMIT 30)
  SELECT jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'album',private.chatroom_album_summary(album,boundary),'hasMore',(SELECT count(*)>30 FROM candidates),
    'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'sequence',sequence,'senderId',sender_id,
      'createdAt',created_at,'media',jsonb_build_object('kind',kind,'name',file_name,
      'contentType',content_type,'sizeBytes',size_bytes,'objectPath',object_path)) ORDER BY sequence DESC) FROM page),'[]'::jsonb)));
END $$;

-- One desired-state mutation, with a canonical client UUID for creation retries.
-- Version conflicts use PT409, never retry-triggering serialization codes.
CREATE FUNCTION public.chatroom_change_album_v1(p_workspace_id uuid,p_conversation_id uuid,p_album_id uuid,
  p_action text,p_name text DEFAULT NULL,p_message_ids uuid[] DEFAULT NULL,p_expected_version bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=private.chatroom_lock_actor(p_workspace_id,p_conversation_id);
  boundary bigint:=private.chatroom_album_floor(p_workspace_id,p_conversation_id,actor);
  album private.chatroom_albums;
  ids uuid[]; album_name text:=btrim(coalesce(p_name,'')); anchor bigint; matched bigint;
  changed boolean:=false; recipient uuid;
BEGIN
  IF p_album_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','rename','add','remove') THEN
    RAISE EXCEPTION 'Invalid album change' USING ERRCODE='22023';
  END IF;
  IF p_action IN ('create','rename') AND (char_length(album_name) NOT BETWEEN 1 AND 80 OR album_name ~ '[[:cntrl:]]') THEN
    RAISE EXCEPTION 'Enter an album name' USING ERRCODE='22023';
  END IF;
  IF p_action IN ('create','add','remove') THEN
    IF p_message_ids IS NULL OR array_ndims(p_message_ids) IS DISTINCT FROM 1 OR cardinality(p_message_ids) NOT BETWEEN 1 AND 30 OR array_position(p_message_ids,NULL) IS NOT NULL THEN
      RAISE EXCEPTION 'Select 1–30 photos or videos' USING ERRCODE='22023';
    END IF;
    SELECT array_agg(DISTINCT i ORDER BY i) INTO ids FROM unnest(p_message_ids) i;
    SELECT count(*),min(m.sequence) INTO matched,anchor
      FROM private.chatroom_messages m JOIN private.chatroom_message_media a ON a.message_id=m.id
      WHERE m.id=ANY(ids) AND m.conversation_id=p_conversation_id AND m.sequence>boundary
        AND m.deleted_at IS NULL AND a.kind<>'voice'
        AND (a.kind='image' OR a.content_type IN ('image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime','video/ogg','video/mpeg'));
    IF matched<>cardinality(ids) THEN RAISE EXCEPTION 'Photo or video unavailable' USING ERRCODE='42501'; END IF;
  END IF;
  SELECT * INTO album FROM private.chatroom_albums WHERE id=p_album_id AND conversation_id=p_conversation_id AND anchor_sequence>boundary;
  IF p_action='create' THEN
    IF FOUND THEN
      IF album.created_by IS DISTINCT FROM actor OR album.initial_name IS DISTINCT FROM album_name OR album.initial_ids IS DISTINCT FROM ids THEN
        RAISE EXCEPTION 'Album identifier already used for different content' USING ERRCODE='23505';
      END IF;
    ELSE
      INSERT INTO private.chatroom_albums(id,conversation_id,created_by,anchor_sequence,name,initial_name,initial_ids)
        VALUES(p_album_id,p_conversation_id,actor,anchor,album_name,album_name,ids)
        RETURNING * INTO album;
      INSERT INTO private.chatroom_album_items(album_id,message_id) SELECT album.id,i FROM unnest(ids) i;
      changed:=true;
    END IF;
  ELSE
    IF NOT FOUND THEN RAISE EXCEPTION 'Album unavailable' USING ERRCODE='42501'; END IF;
    IF p_expected_version IS NULL OR p_expected_version<1 THEN RAISE EXCEPTION 'Album version required' USING ERRCODE='22023'; END IF;
    IF p_action='rename' THEN
      changed:=album.name IS DISTINCT FROM album_name;
    ELSIF p_action='add' THEN
      changed:=EXISTS(SELECT 1 FROM unnest(ids) i WHERE NOT EXISTS(SELECT 1 FROM private.chatroom_album_items WHERE album_id=album.id AND message_id=i));
    ELSE
      changed:=EXISTS(SELECT 1 FROM private.chatroom_album_items WHERE album_id=album.id AND message_id=ANY(ids));
    END IF;
    IF changed THEN
      IF p_expected_version<>album.version THEN RAISE EXCEPTION 'Album changed; refresh before retrying' USING ERRCODE='PT409'; END IF;
      IF p_action='add' THEN
        INSERT INTO private.chatroom_album_items(album_id,message_id) SELECT album.id,i FROM unnest(ids) i ON CONFLICT DO NOTHING;
      ELSIF p_action='remove' THEN
        DELETE FROM private.chatroom_album_items WHERE album_id=album.id AND message_id=ANY(ids);
      END IF;
      UPDATE private.chatroom_albums SET version=version+1,
        name=CASE WHEN p_action='rename' THEN album_name ELSE name END WHERE id=album.id RETURNING * INTO album;
    END IF;
  END IF;
  IF changed THEN
    FOR recipient IN SELECT p.user_id FROM private.chatroom_participants p WHERE p.conversation_id=p_conversation_id
      AND p.active AND NOT p.hidden AND album.anchor_sequence>greatest(p.joined_after_sequence,p.cleared_through_sequence)
      AND private.chatroom_active_account(p_workspace_id,p.user_id)
    LOOP
      PERFORM realtime.send(jsonb_build_object('conversation_id',p_conversation_id,'kind','album','sequence',album.anchor_sequence),
        'chatroom-change','chatroom:user:'||recipient::text,true);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('workspaceId',p_workspace_id,'conversationId',p_conversation_id,
    'album',private.chatroom_album_summary(album,boundary),'changed',changed);
END $$;
REVOKE ALL ON FUNCTION private.chatroom_album_floor(uuid,uuid,uuid),private.chatroom_album_summary(private.chatroom_albums,bigint) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.chatroom_list_albums_v1(uuid,uuid,uuid),public.chatroom_get_album_v1(uuid,uuid,uuid,bigint),public.chatroom_change_album_v1(uuid,uuid,uuid,text,text,uuid[],bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.chatroom_list_albums_v1(uuid,uuid,uuid),public.chatroom_get_album_v1(uuid,uuid,uuid,bigint),public.chatroom_change_album_v1(uuid,uuid,uuid,text,text,uuid[],bigint) TO authenticated;
COMMIT;
