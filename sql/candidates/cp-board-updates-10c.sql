-- M10C: file-specific comments and image annotations. Existing Storage and Board
-- authorization remain authoritative; neither file bytes nor existing rows change.
CREATE TABLE private.wm_board_file_comments_v1 (
 id uuid PRIMARY KEY,
 file_id uuid NOT NULL REFERENCES public.work_board_item_files(id) ON DELETE CASCADE,
 parent_id uuid REFERENCES private.wm_board_file_comments_v1(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
 x numeric(9,8), y numeric(9,8), pin_no integer,
 resolved boolean NOT NULL DEFAULT false,
 revision integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 deleted_at timestamptz,
 CHECK ((x IS NULL AND y IS NULL AND pin_no IS NULL) OR (parent_id IS NULL AND x IS NOT NULL AND y IS NOT NULL AND pin_no IS NOT NULL AND x BETWEEN 0 AND 1 AND y BETWEEN 0 AND 1 AND pin_no>0)),
 CHECK (parent_id IS NULL OR NOT resolved)
);
CREATE INDEX wm_board_file_comments_file_v1 ON private.wm_board_file_comments_v1(file_id,created_at,id);
CREATE UNIQUE INDEX wm_board_file_comment_pin_v1 ON private.wm_board_file_comments_v1(file_id,pin_no) WHERE pin_no IS NOT NULL;
CREATE TABLE private.wm_board_file_comment_likes_v1 (
 comment_id uuid NOT NULL REFERENCES private.wm_board_file_comments_v1(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL, PRIMARY KEY(comment_id,actor_id)
);
CREATE TABLE private.wm_board_file_comment_requests_v1 (
 request_id uuid PRIMARY KEY,file_id uuid NOT NULL REFERENCES public.work_board_item_files(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL, payload jsonb NOT NULL
);
ALTER TABLE private.wm_board_file_comments_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_file_comment_likes_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_file_comment_requests_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_file_comments_v1,private.wm_board_file_comment_likes_v1,private.wm_board_file_comment_requests_v1 FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.wm_board_file_comment_scope_v1(p_board uuid,p_item uuid,p_file uuid,p_permission text) RETURNS boolean
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND private.wm_r142_ordinary_board_v1(p_board,p_permission) IS TRUE
 AND EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items i ON i.id=f.item_id AND i.board_id=f.board_id
 WHERE f.id=p_file AND f.board_id=p_board AND f.item_id=p_item AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id));
$$;
REVOKE ALL ON FUNCTION private.wm_board_file_comment_scope_v1(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.wm_board_file_comments_read_v1(p_board_id uuid,p_item_id uuid,p_file_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'view') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'File comment view denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'fileId',p_file_id,'actorId',auth.uid(),
 'canComment',private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'edit'),
 'comments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'parentId',c.parent_id,'authorId',c.author_id,
 'authorName',coalesce(nullif(p.display_name,''),'Board member'),'body',c.body,'x',c.x,'y',c.y,'pin',c.pin_no,
 'resolved',c.resolved,'revision',c.revision,'createdAt',c.created_at,'likes',coalesce(l.count,0),'liked',coalesce(l.mine,false)) ORDER BY c.created_at,c.id)
 FROM private.wm_board_file_comments_v1 c LEFT JOIN public.profiles p ON p.id=c.author_id
 LEFT JOIN LATERAL (SELECT count(*) AS count,bool_or(actor_id=auth.uid()) AS mine FROM private.wm_board_file_comment_likes_v1 WHERE comment_id=c.id) l ON true
 WHERE c.file_id=p_file_id AND c.deleted_at IS NULL AND (c.parent_id IS NULL OR EXISTS(
 SELECT 1 FROM private.wm_board_file_comments_v1 root WHERE root.id=c.parent_id AND root.file_id=c.file_id AND root.deleted_at IS NULL))),'[]'::jsonb));
END $$;

CREATE FUNCTION public.wm_board_file_comment_mutate_v1(p_board_id uuid,p_item_id uuid,p_file_id uuid,p_request_id uuid,p_action text,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); target uuid; parent uuid; item_group uuid; message text; px numeric; py numeric; ordinal integer; desired boolean;
 row_now private.wm_board_file_comments_v1%ROWTYPE; previous private.wm_board_file_comment_requests_v1%ROWTYPE; receipt jsonb;
BEGIN
 IF private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'File comment edit denied' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_action IS NULL OR p_action NOT IN ('post','reply','edit','delete','like','resolve')
 OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>24000 THEN
  RAISE EXCEPTION 'Invalid file comment request' USING ERRCODE='22023'; END IF;
 receipt:=jsonb_build_object('action',p_action,'data',p_data);
 -- Serialize changes to a single file and re-check signed scope under the lock.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT group_id INTO item_group FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL;
 PERFORM 1 FROM public.work_board_groups WHERE id=item_group AND board_id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND group_id=item_group AND archived_at IS NULL FOR UPDATE;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_file_id::text,0));
 PERFORM 1 FROM public.work_board_item_files WHERE id=p_file_id AND board_id=p_board_id AND item_id=p_item_id FOR SHARE;
 IF NOT FOUND OR private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'edit') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'File comment edit denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO previous FROM private.wm_board_file_comment_requests_v1 WHERE request_id=p_request_id;
 IF FOUND THEN
  IF previous.file_id<>p_file_id OR previous.actor_id<>actor OR previous.payload<>receipt THEN RAISE EXCEPTION 'File comment request conflict' USING ERRCODE='40001'; END IF;
  RETURN public.wm_board_file_comments_read_v1(p_board_id,p_item_id,p_file_id);
 END IF;
 IF p_action IN ('post','reply','edit') THEN
  IF jsonb_typeof(p_data->'body') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Comment text required' USING ERRCODE='22023'; END IF;
  message:=btrim(p_data->>'body'); IF char_length(message) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Invalid comment text' USING ERRCODE='22023'; END IF;
 END IF;
 IF p_action='post' THEN
  IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['body','x','y']) THEN RAISE EXCEPTION 'Invalid new comment' USING ERRCODE='22023'; END IF;
  IF (p_data->'x' IS NULL OR p_data->'x'='null') AND (p_data->'y' IS NULL OR p_data->'y'='null') THEN px:=NULL;py:=NULL;
  ELSE
   IF jsonb_typeof(p_data->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(p_data->'y') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid annotation point' USING ERRCODE='22023'; END IF;
   px:=(p_data->>'x')::numeric;py:=(p_data->>'y')::numeric;
   IF px NOT BETWEEN 0 AND 1 OR py NOT BETWEEN 0 AND 1 OR NOT EXISTS(SELECT 1 FROM public.work_board_item_files WHERE id=p_file_id AND mime_type IN ('image/png','image/jpeg','image/gif','image/webp')) THEN
    RAISE EXCEPTION 'Invalid image annotation point' USING ERRCODE='22023'; END IF;
   SELECT coalesce(max(pin_no),0)+1 INTO ordinal FROM private.wm_board_file_comments_v1 WHERE file_id=p_file_id;
  END IF;
  INSERT INTO private.wm_board_file_comments_v1(id,file_id,author_id,body,x,y,pin_no) VALUES(p_request_id,p_file_id,actor,message,px,py,ordinal);
 ELSE
  IF jsonb_typeof(p_data->'id') IS DISTINCT FROM 'string' OR p_data->>'id' !~ '^[0-9a-fA-F-]{36}$' THEN RAISE EXCEPTION 'Invalid comment identifier' USING ERRCODE='22023'; END IF;
  target:=(p_data->>'id')::uuid;
  SELECT * INTO row_now FROM private.wm_board_file_comments_v1 WHERE id=target AND file_id=p_file_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR row_now.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM private.wm_board_file_comments_v1 WHERE id=row_now.parent_id AND file_id=p_file_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Comment not available' USING ERRCODE='42501'; END IF;
  IF p_action='reply' THEN
   IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','body']) THEN RAISE EXCEPTION 'Invalid reply' USING ERRCODE='22023'; END IF;
   parent:=coalesce(row_now.parent_id,row_now.id);
   INSERT INTO private.wm_board_file_comments_v1(id,file_id,parent_id,author_id,body) VALUES(p_request_id,p_file_id,parent,actor,message);
  ELSIF p_action='like' THEN
   IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','desired']) OR jsonb_typeof(p_data->'desired') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid like' USING ERRCODE='22023'; END IF;
   desired:=(p_data->>'desired')::boolean;
   IF desired THEN INSERT INTO private.wm_board_file_comment_likes_v1 VALUES(target,actor) ON CONFLICT DO NOTHING;
   ELSE DELETE FROM private.wm_board_file_comment_likes_v1 WHERE comment_id=target AND actor_id=actor; END IF;
  ELSIF p_action='resolve' THEN
   IF row_now.parent_id IS NOT NULL OR NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','desired']) OR jsonb_typeof(p_data->'desired') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid resolution' USING ERRCODE='22023'; END IF;
   desired:=(p_data->>'desired')::boolean;
   UPDATE private.wm_board_file_comments_v1 SET resolved=desired WHERE id=target AND resolved IS DISTINCT FROM desired;
  ELSE
   IF row_now.author_id<>actor THEN RAISE EXCEPTION 'Comment author required' USING ERRCODE='42501'; END IF;
   IF jsonb_typeof(p_data->'revision') IS DISTINCT FROM 'number' OR p_data->>'revision' !~ '^[1-9][0-9]{0,8}$' OR (p_data->>'revision')::integer<>row_now.revision THEN RAISE EXCEPTION 'Comment changed; refresh and retry' USING ERRCODE='40001'; END IF;
   IF p_action='edit' THEN
    IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','body','revision']) THEN RAISE EXCEPTION 'Invalid edit' USING ERRCODE='22023'; END IF;
    UPDATE private.wm_board_file_comments_v1 SET body=message,revision=revision+1 WHERE id=target AND body IS DISTINCT FROM message;
   ELSE
    IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','revision']) THEN RAISE EXCEPTION 'Invalid deletion' USING ERRCODE='22023'; END IF;
    UPDATE private.wm_board_file_comments_v1 SET deleted_at=clock_timestamp(),revision=revision+1 WHERE id=target;
   END IF;
  END IF;
 END IF;
 INSERT INTO private.wm_board_file_comment_requests_v1 VALUES(p_request_id,p_file_id,actor,receipt);
 RETURN public.wm_board_file_comments_read_v1(p_board_id,p_item_id,p_file_id);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_file_comments_read_v1(uuid,uuid,uuid),public.wm_board_file_comment_mutate_v1(uuid,uuid,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_file_comments_read_v1(uuid,uuid,uuid),public.wm_board_file_comment_mutate_v1(uuid,uuid,uuid,uuid,text,jsonb) TO authenticated;
