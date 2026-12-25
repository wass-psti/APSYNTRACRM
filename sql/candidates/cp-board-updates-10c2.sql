-- M10C.2: new file threads use existing canonical Board updates/replies.
-- Existing M10C.1 comments remain readable and editable as legacy threads;
-- no backfill, new access model, duplicate Storage registration or role change.
ALTER TABLE private.wm_board_file_comments_v1 ADD COLUMN canonical_update_id bigint;
CREATE UNIQUE INDEX wm_board_file_comment_canonical_v2 ON private.wm_board_file_comments_v1(canonical_update_id) WHERE canonical_update_id IS NOT NULL;
ALTER TABLE private.wm_board_update_replies_v1 ADD COLUMN file_comment_revision integer NOT NULL DEFAULT 1;
CREATE TABLE private.wm_board_file_comment_requests_v2 (
 request_id uuid PRIMARY KEY, file_id uuid NOT NULL, actor_id uuid NOT NULL, payload jsonb NOT NULL
);
ALTER TABLE private.wm_board_file_comment_requests_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_file_comment_requests_v2 FROM PUBLIC,anon,authenticated;
CREATE TABLE private.wm_board_file_reply_likes_v2 (reply_id uuid NOT NULL, actor_id uuid NOT NULL, PRIMARY KEY(reply_id,actor_id));
ALTER TABLE private.wm_board_file_reply_likes_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_file_reply_likes_v2 FROM PUBLIC,anon,authenticated;

-- Keep existing preview and old-client text accurate when the canonical update
-- is edited/deleted from the item workspace. The mapping is not a lifecycle FK:
-- a deleted or moved file/record can never be projected across its signed scope.
CREATE FUNCTION private.wm_board_file_comment_sync_v2() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  UPDATE private.wm_board_file_comments_v1 SET deleted_at=clock_timestamp(),revision=revision+1 WHERE canonical_update_id=OLD.id AND deleted_at IS NULL;
  DELETE FROM private.wm_board_file_reply_likes_v2 l USING private.wm_board_update_replies_v1 r WHERE r.update_id=OLD.id AND l.reply_id=r.id;
  RETURN OLD;
 END IF;
 IF NEW.body IS DISTINCT FROM OLD.body OR NEW.rich_content IS DISTINCT FROM OLD.rich_content THEN
  UPDATE private.wm_board_file_comments_v1 SET body=NEW.body,revision=revision+1 WHERE canonical_update_id=NEW.id AND deleted_at IS NULL;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.wm_board_file_comment_sync_v2() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER wm_board_file_comment_sync_edit_v2 AFTER UPDATE OF body,rich_content ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_board_file_comment_sync_v2();
CREATE TRIGGER wm_board_file_comment_sync_delete_v2 BEFORE DELETE ON public.work_board_item_updates FOR EACH ROW EXECUTE FUNCTION private.wm_board_file_comment_sync_v2();

-- One signed projection combines legacy threads and the canonical content.
CREATE FUNCTION public.wm_board_file_comments_read_v2(p_board_id uuid,p_item_id uuid,p_file_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE base jsonb; rows jsonb;
BEGIN
 base:=public.wm_board_file_comments_read_v1(p_board_id,p_item_id,p_file_id);
 WITH legacy AS (
  SELECT r.value AS row FROM jsonb_array_elements(base->'comments') r(value)
  JOIN private.wm_board_file_comments_v1 c ON c.id=(r.value->>'id')::uuid
  LEFT JOIN private.wm_board_file_comments_v1 root ON root.id=c.parent_id
  WHERE c.canonical_update_id IS NULL AND root.canonical_update_id IS NULL
 ), linked AS (
  SELECT c.*,u.body AS content_body,u.rich_content,u.updated_at,u.created_by
  FROM private.wm_board_file_comments_v1 c JOIN public.work_board_item_updates u ON u.id=c.canonical_update_id
  WHERE c.file_id=p_file_id AND c.deleted_at IS NULL AND u.board_id=p_board_id AND u.item_id=p_item_id
 ), canonical AS (
  SELECT jsonb_build_object('id',c.id,'parentId',NULL,'authorId',c.author_id,'authorName',coalesce(nullif(p.display_name,''),'Board member'),
   'body',c.content_body,'x',c.x,'y',c.y,'pin',c.pin_no,'resolved',c.resolved,'revision',c.revision,'createdAt',c.created_at,
   'likes',coalesce(l.count,0),'liked',coalesce(l.mine,false),'updateId',c.canonical_update_id::text,'updatedAt',c.updated_at,
   'richContent',c.rich_content,'mentions',private.wm_board_update_mentions_rows_v1(c.canonical_update_id,NULL),
   'attachments',private.wm_board_update_attachment_rows_v1(p_board_id,p_item_id,c.canonical_update_id)) AS row
  FROM linked c LEFT JOIN public.profiles p ON p.id=c.author_id
  LEFT JOIN LATERAL(SELECT count(*) count,bool_or(actor_id=auth.uid()) mine FROM private.wm_board_update_reactions_v1 WHERE update_id=c.canonical_update_id AND reaction='like') l ON true
  UNION ALL
  SELECT jsonb_build_object('id',r.id,'parentId',c.id,'authorId',r.author_id,'authorName',coalesce(nullif(p.display_name,''),'Board member'),
   'body',r.body,'x',NULL,'y',NULL,'pin',NULL,'resolved',false,'revision',r.file_comment_revision,'createdAt',r.created_at,
   'likes',coalesce(l.count,0),'liked',coalesce(l.mine,false),'updateId',c.canonical_update_id::text,
   'richContent',r.rich_content,'mentions',private.wm_board_update_mentions_rows_v1(r.update_id,r.id),
   'attachments',private.wm_board_reply_attachment_rows_v1(p_board_id,p_item_id,r.id)) AS row
  FROM linked c JOIN private.wm_board_update_replies_v1 r ON r.update_id=c.canonical_update_id
  LEFT JOIN public.profiles p ON p.id=r.author_id LEFT JOIN LATERAL(SELECT count(*) count,bool_or(actor_id=auth.uid()) mine FROM private.wm_board_file_reply_likes_v2 WHERE reply_id=r.id) l ON true
 ) SELECT coalesce(jsonb_agg(row ORDER BY row->>'createdAt',row->>'id'),'[]'::jsonb) INTO rows FROM (SELECT row FROM legacy UNION ALL SELECT row FROM canonical) s;
 RETURN base||jsonb_build_object('richEnabled',true,'comments',rows);
END $$;

-- One transaction for pin + canonical update, validated existing Storage
-- registration, notification recipients and idempotent receipt. No shadow post.
CREATE FUNCTION public.wm_board_file_comment_mutate_v2(p_board_id uuid,p_item_id uuid,p_file_id uuid,p_request_id uuid,p_action text,p_data jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
#variable_conflict use_variable
DECLARE actor uuid:=auth.uid(); root private.wm_board_file_comments_v1%ROWTYPE; old_request private.wm_board_file_comment_requests_v2%ROWTYPE;
 target uuid; reply private.wm_board_update_replies_v1%ROWTYPE; uid bigint; result jsonb; receipt jsonb; body text; doc jsonb; files jsonb; mentions uuid[]; desired boolean; legacy boolean;
BEGIN
 IF private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'edit') IS DISTINCT FROM true THEN RAISE EXCEPTION 'File comment edit denied' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_action IS NULL OR p_action NOT IN ('post','reply','edit','delete','like','resolve') OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>120000 THEN RAISE EXCEPTION 'Invalid file comment request' USING ERRCODE='22023'; END IF;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,'edit');
 PERFORM pg_advisory_xact_lock(hashtextextended(p_file_id::text,0));
 PERFORM 1 FROM public.work_board_item_files WHERE id=p_file_id AND board_id=p_board_id AND item_id=p_item_id FOR SHARE;
 IF NOT FOUND OR private.wm_board_file_comment_scope_v1(p_board_id,p_item_id,p_file_id,'edit') IS DISTINCT FROM true THEN RAISE EXCEPTION 'File comment edit denied' USING ERRCODE='42501'; END IF;
 receipt:=jsonb_build_object('action',p_action,'data',p_data);
 SELECT * INTO old_request FROM private.wm_board_file_comment_requests_v2 WHERE request_id=p_request_id;
 IF FOUND THEN
  IF old_request.actor_id<>actor OR old_request.file_id<>p_file_id OR old_request.payload<>receipt THEN RAISE EXCEPTION 'File comment request conflict' USING ERRCODE='40001'; END IF;
  RETURN public.wm_board_file_comments_read_v2(p_board_id,p_item_id,p_file_id);
 END IF;
 IF p_action IN ('post','reply','edit') THEN
  IF jsonb_typeof(p_data->'body') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Comment text required' USING ERRCODE='22023'; END IF;
  body:=p_data->>'body'; doc:=nullif(p_data->'richContent','null'::jsonb); files:=coalesce(p_data->'files','[]'::jsonb);
  IF jsonb_typeof(files) IS DISTINCT FROM 'array' OR jsonb_array_length(files)>20 OR jsonb_typeof(coalesce(p_data->'mentions','[]'::jsonb)) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid file comment content' USING ERRCODE='22023'; END IF;
  SELECT coalesce(array_agg(value::uuid),'{}'::uuid[]) INTO mentions FROM jsonb_array_elements_text(coalesce(p_data->'mentions','[]'::jsonb));
  IF cardinality(mentions)>50 OR array_position(mentions,NULL) IS NOT NULL OR cardinality(mentions)<>(SELECT count(DISTINCT x) FROM unnest(mentions) t(x)) THEN RAISE EXCEPTION 'Invalid mentions' USING ERRCODE='22023'; END IF;
  IF doc IS NOT NULL THEN
   IF private.wm_board_update_rich_body_v1(doc) IS DISTINCT FROM body THEN RAISE EXCEPTION 'Formatted comment and body differ' USING ERRCODE='22023'; END IF;
  ELSE body:=btrim(body); IF body='' AND jsonb_array_length(files)>0 THEN body:='Attached files ('||jsonb_array_length(files)||')'; END IF; END IF;
  IF body !~ '[^[:space:]]' OR char_length(body)>5000 THEN RAISE EXCEPTION 'Invalid comment text' USING ERRCODE='22023'; END IF;
 END IF;
 IF p_action='post' THEN
  IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['body','x','y','richContent','files','mentions']) THEN RAISE EXCEPTION 'Invalid new comment' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id AND created_by=actor AND client_request_id=p_request_id) OR EXISTS(SELECT 1 FROM private.wm_board_file_comments_v1 WHERE id=p_request_id) THEN RAISE EXCEPTION 'File comment request already used' USING ERRCODE='40001'; END IF;
  -- The existing M10C writer validates the image point and allocates its pin.
  PERFORM public.wm_board_file_comment_mutate_v1(p_board_id,p_item_id,p_file_id,p_request_id,'post',jsonb_build_object('body',body,'x',p_data->'x','y',p_data->'y'));
  IF cardinality(mentions)>0 THEN result:=public.wm_board_update_post_mentions_v1(p_board_id,p_item_id,p_request_id,body,doc,files,mentions);
  ELSIF jsonb_array_length(files)>0 THEN result:=public.wm_board_item_update_post_files_v1(p_board_id,p_item_id,body,doc,p_request_id,files);
  ELSE
   IF doc IS NULL THEN result:=public.wm_r142_item_update_post_v1(p_board_id,p_item_id,body);
   ELSE result:=public.wm_board_item_rich_update_post_v1(p_board_id,p_item_id,body,doc); END IF;
   UPDATE public.work_board_item_updates SET client_request_id=p_request_id WHERE id=(result->>'id')::bigint AND board_id=p_board_id AND item_id=p_item_id AND created_by=actor;
  END IF;
  uid:=(result->>'id')::bigint;
  UPDATE private.wm_board_file_comments_v1 SET canonical_update_id=uid WHERE id=p_request_id AND file_id=p_file_id AND parent_id IS NULL;
 ELSE
  IF jsonb_typeof(p_data->'id') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid comment identifier' USING ERRCODE='22023'; END IF;
  target:=(p_data->>'id')::uuid;
  SELECT * INTO root FROM private.wm_board_file_comments_v1 WHERE id=target AND file_id=p_file_id AND deleted_at IS NULL FOR UPDATE;
  IF FOUND THEN
   legacy:=root.canonical_update_id IS NULL;
   IF root.parent_id IS NOT NULL THEN legacy:=true; END IF;
  ELSE
   SELECT r.* INTO reply FROM private.wm_board_update_replies_v1 r JOIN private.wm_board_file_comments_v1 c ON c.canonical_update_id=r.update_id WHERE r.id=target AND c.file_id=p_file_id AND c.deleted_at IS NULL FOR UPDATE OF r;
   IF NOT FOUND THEN RAISE EXCEPTION 'Comment not available' USING ERRCODE='42501'; END IF;
   SELECT * INTO STRICT root FROM private.wm_board_file_comments_v1 WHERE canonical_update_id=reply.update_id AND file_id=p_file_id FOR UPDATE;
   legacy:=false;
  END IF;
  IF legacy THEN
   IF p_action IN ('reply','edit') AND (doc IS NOT NULL OR jsonb_array_length(files)>0 OR cardinality(mentions)>0) THEN RAISE EXCEPTION 'Legacy thread supports plain comments only' USING ERRCODE='22023'; END IF;
   PERFORM public.wm_board_file_comment_mutate_v1(p_board_id,p_item_id,p_file_id,p_request_id,p_action,p_data-ARRAY['richContent','files','mentions','updatedAt']);
  ELSE
   uid:=root.canonical_update_id;
   IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,uid,'edit') THEN RAISE EXCEPTION 'File thread unavailable' USING ERRCODE='42501'; END IF;
   IF p_action='reply' THEN
    IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','body','richContent','files','mentions']) THEN RAISE EXCEPTION 'Invalid reply' USING ERRCODE='22023'; END IF;
    PERFORM public.wm_board_update_reply_rich_v1(p_board_id,p_item_id,uid,p_request_id,body,doc,files,mentions,'{}'::uuid[]);
   ELSIF p_action='resolve' THEN
    IF reply.id IS NOT NULL THEN RAISE EXCEPTION 'Resolve the root comment' USING ERRCODE='22023'; END IF;
    PERFORM public.wm_board_file_comment_mutate_v1(p_board_id,p_item_id,p_file_id,p_request_id,'resolve',p_data);
   ELSIF p_action='like' THEN
    IF NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','desired']) OR jsonb_typeof(p_data->'desired') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid like' USING ERRCODE='22023'; END IF;
    desired:=(p_data->>'desired')::boolean;
    IF reply.id IS NOT NULL THEN
     IF desired THEN INSERT INTO private.wm_board_file_reply_likes_v2 VALUES(reply.id,actor) ON CONFLICT DO NOTHING;
     ELSE DELETE FROM private.wm_board_file_reply_likes_v2 WHERE reply_id=reply.id AND actor_id=actor; END IF;
    ELSIF desired OR EXISTS(SELECT 1 FROM private.wm_board_update_reactions_v1 WHERE update_id=uid AND actor_id=actor AND reaction='like') THEN
     PERFORM public.wm_board_update_reaction_set_v1(p_board_id,p_item_id,uid,CASE WHEN desired THEN 'like' ELSE NULL END);
    END IF;
   ELSE
    IF jsonb_typeof(p_data->'revision') IS DISTINCT FROM 'number' OR p_data->>'revision' !~ '^[1-9][0-9]{0,8}$' THEN RAISE EXCEPTION 'Invalid revision' USING ERRCODE='22023'; END IF;
    IF p_action='edit' AND (jsonb_array_length(files)>0 OR cardinality(mentions)>0 OR NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','revision','updatedAt','body','richContent','files','mentions'])) THEN RAISE EXCEPTION 'Invalid edit' USING ERRCODE='22023'; END IF;
    IF p_action='delete' AND NOT private.wm_board_update_rich_keys_v1(p_data,ARRAY['id','revision','updatedAt']) THEN RAISE EXCEPTION 'Invalid deletion' USING ERRCODE='22023'; END IF;
    IF reply.id IS NOT NULL THEN
     IF reply.author_id<>actor OR reply.file_comment_revision<>(p_data->>'revision')::integer THEN RAISE EXCEPTION 'Reply changed or author required' USING ERRCODE='40001'; END IF;
     IF p_action='edit' THEN UPDATE private.wm_board_update_replies_v1 SET body=body,rich_content=doc,file_comment_revision=file_comment_revision+1 WHERE id=reply.id;
      PERFORM public.work_board_log(p_board_id,'item.update_reply_edited','Reply edited','item',p_item_id::text,jsonb_build_object('update_id',uid,'reply_id',reply.id));
     ELSE DELETE FROM private.wm_board_file_reply_likes_v2 WHERE reply_id=reply.id; DELETE FROM private.wm_board_update_replies_v1 WHERE id=reply.id; PERFORM public.work_board_log(p_board_id,'item.update_reply_deleted','Reply deleted','item',p_item_id::text,jsonb_build_object('update_id',uid,'reply_id',reply.id)); END IF;
    ELSE
     IF root.author_id<>actor OR root.revision<>(p_data->>'revision')::integer THEN RAISE EXCEPTION 'Comment changed or author required' USING ERRCODE='40001'; END IF;
     IF jsonb_typeof(p_data->'updatedAt') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid comment timestamp' USING ERRCODE='22023'; END IF;
     PERFORM public.wm_board_update_manage_v1(p_board_id,p_item_id,uid,p_action,(p_data->>'updatedAt')::timestamptz,body,doc,NULL);
    END IF;
   END IF;
  END IF;
 END IF;
 INSERT INTO private.wm_board_file_comment_requests_v2 VALUES(p_request_id,p_file_id,actor,receipt);
 RETURN public.wm_board_file_comments_read_v2(p_board_id,p_item_id,p_file_id);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_file_comments_read_v2(uuid,uuid,uuid),public.wm_board_file_comment_mutate_v2(uuid,uuid,uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_file_comments_read_v2(uuid,uuid,uuid),public.wm_board_file_comment_mutate_v2(uuid,uuid,uuid,uuid,text,jsonb) TO authenticated;

-- A stale V1 client cannot silently diverge from a linked canonical update.
CREATE OR REPLACE FUNCTION public.wm_board_file_comment_mutate_v1(p_board_id uuid,p_item_id uuid,p_file_id uuid,p_request_id uuid,p_action text,p_data jsonb) RETURNS jsonb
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
  IF row_now.canonical_update_id IS NOT NULL AND p_action<>'resolve' THEN RAISE EXCEPTION 'Refresh file comments before editing this thread' USING ERRCODE='40001'; END IF;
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

-- A canonical item update carries the scoped original-asset destination.
CREATE FUNCTION private.wm_board_file_annotation_target_v2(p_board uuid,p_item uuid,p_update bigint) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('fileId',f.id,'commentId',c.id,'fileName',f.file_name)
 FROM private.wm_board_file_comments_v1 c JOIN public.work_board_item_files f ON f.id=c.file_id
 WHERE c.canonical_update_id=p_update AND c.deleted_at IS NULL AND f.board_id=p_board AND f.item_id=p_item
 AND private.wm_board_file_comment_scope_v1(p_board,p_item,f.id,'view')
$$;
REVOKE ALL ON FUNCTION private.wm_board_file_annotation_target_v2(uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION private.wm_board_update_managed_row_v1(u public.work_board_item_updates,p_can_edit boolean,p_can_manage boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('boardId',u.board_id,'itemId',u.item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content,
  'attachments',private.wm_board_update_attachment_rows_v1(u.board_id,u.item_id,u.id),
  'social',private.wm_board_update_social_summary_v1(u.id),'mentions',private.wm_board_update_mentions_rows_v1(u.id,NULL),
  'management',jsonb_build_object('pinned',u.pinned_at IS NOT NULL,'bookmarked',EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 WHERE update_id=u.id AND actor_id=auth.uid()),
   'canEdit',p_can_edit AND u.created_by=auth.uid(),
   'canDelete',p_can_edit AND (u.created_by=auth.uid() OR p_can_manage),
   'canPin',p_can_edit),'fileAnnotation',private.wm_board_file_annotation_target_v2(u.board_id,u.item_id,u.id));
$$;

CREATE OR REPLACE FUNCTION public.wm_board_update_mention_target_v2(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_notification_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; r private.wm_board_update_replies_v1%ROWTYPE;
BEGIN
 result:=public.wm_board_update_mention_target_v1(p_board_id,p_item_id,p_update_id,p_notification_id);
 IF jsonb_typeof(result->'focusReply')='object' THEN
  SELECT * INTO STRICT r FROM private.wm_board_update_replies_v1 WHERE id=(result->'focusReply'->>'id')::uuid AND update_id=p_update_id;
  result:=jsonb_set(result,'{focusReply}',private.wm_board_rich_reply_row_v1(p_board_id,p_item_id,r));
 END IF;
 RETURN result||jsonb_build_object('fileAnnotation',private.wm_board_file_annotation_target_v2(p_board_id,p_item_id,p_update_id));
END $$;
