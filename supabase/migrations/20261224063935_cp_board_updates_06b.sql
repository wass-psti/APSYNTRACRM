-- M6B: inline image nodes reference existing immutable private attachment keys.
-- No image bytes, public URLs, credentials, HTML or new role grants in rich JSON.
CREATE OR REPLACE FUNCTION private.wm_board_update_rich_node_v1(p_node jsonb,p_depth integer) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE kind text; attrs jsonb; children jsonb; child jsonb; mark jsonb; mark_type text;
 seen text[]:='{}'; allowed text[]; result jsonb; plain text:=''; n integer:=1; first_child boolean:=true;
 inline_block boolean;
BEGIN
 IF p_depth>12 OR NOT private.wm_board_update_rich_keys_v1(p_node,ARRAY['type','attrs','text','marks','content'])
    OR jsonb_typeof(p_node->'type') IS DISTINCT FROM 'string' THEN
  RAISE EXCEPTION 'Invalid rich update node' USING ERRCODE='22023';
 END IF;
 kind:=p_node->>'type'; attrs:=coalesce(p_node->'attrs','{}'::jsonb);
 IF NOT private.wm_board_update_rich_keys_v1(attrs,CASE
   WHEN kind='heading' THEN ARRAY['level','textAlign']
   WHEN kind='paragraph' THEN ARRAY['textAlign']
   WHEN kind='taskItem' THEN ARRAY['checked']
   WHEN kind='orderedList' THEN ARRAY['start']
   WHEN kind='attachmentImage' THEN ARRAY['fileKey','width','alt']
   ELSE ARRAY[]::text[] END) THEN RAISE EXCEPTION 'Unexpected rich node attributes' USING ERRCODE='22023'; END IF;
 IF kind='heading' AND (jsonb_typeof(attrs->'level') IS DISTINCT FROM 'number' OR attrs->>'level' NOT IN ('1','2','3')) THEN RAISE EXCEPTION 'Invalid heading level' USING ERRCODE='22023'; END IF;
 IF attrs ? 'textAlign' AND (jsonb_typeof(attrs->'textAlign') IS DISTINCT FROM 'string' OR attrs->>'textAlign' NOT IN ('center','right','justify')) THEN RAISE EXCEPTION 'Invalid alignment' USING ERRCODE='22023'; END IF;
 IF kind='taskItem' AND jsonb_typeof(attrs->'checked') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid checklist state' USING ERRCODE='22023'; END IF;
 IF kind='orderedList' AND (jsonb_typeof(attrs->'start') IS DISTINCT FROM 'number' OR attrs->>'start' !~ '^[1-9][0-9]{0,5}$') THEN RAISE EXCEPTION 'Invalid ordered list' USING ERRCODE='22023'; END IF;
 IF kind='attachmentImage' THEN
  IF p_node ? 'text' OR p_node ? 'marks' OR p_node ? 'content'
   OR jsonb_typeof(attrs->'fileKey') IS DISTINCT FROM 'string'
   OR attrs->>'fileKey' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
   OR jsonb_typeof(attrs->'width') IS DISTINCT FROM 'number' OR attrs->>'width' !~ '^(2[5-9]|[3-9][0-9]|100)$'
   OR jsonb_typeof(attrs->'alt') IS DISTINCT FROM 'string' OR char_length(attrs->>'alt')>240 OR attrs->>'alt' ~ '[[:cntrl:]]'
   THEN RAISE EXCEPTION 'Invalid inline image' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('text','[Image]','nodes',1);
 END IF;
 IF kind='text' THEN
  IF p_node ? 'content' OR jsonb_typeof(p_node->'text') IS DISTINCT FROM 'string' OR p_node->>'text'='' THEN RAISE EXCEPTION 'Invalid rich text' USING ERRCODE='22023'; END IF;
  IF p_node ? 'marks' THEN
   IF jsonb_typeof(p_node->'marks') IS DISTINCT FROM 'array' OR jsonb_array_length(p_node->'marks')>7 THEN RAISE EXCEPTION 'Invalid formatting marks' USING ERRCODE='22023'; END IF;
   FOR mark IN SELECT value FROM jsonb_array_elements(p_node->'marks') LOOP
    IF NOT private.wm_board_update_rich_keys_v1(mark,ARRAY['type','attrs']) OR jsonb_typeof(mark->'type') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid mark' USING ERRCODE='22023'; END IF;
    mark_type:=mark->>'type';
    IF mark_type=ANY(seen) THEN RAISE EXCEPTION 'Duplicate mark' USING ERRCODE='22023'; END IF;
    seen:=array_append(seen,mark_type);
    IF mark_type IN ('bold','italic','underline','strike','code') THEN
     IF mark ? 'attrs' THEN RAISE EXCEPTION 'Unexpected mark attributes' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='textColor' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['color']) OR jsonb_typeof(mark->'attrs'->'color') IS DISTINCT FROM 'string' OR mark->'attrs'->>'color' NOT IN ('gray','red','orange','green','blue','purple') THEN RAISE EXCEPTION 'Invalid text color' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='link' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['href']) OR jsonb_typeof(mark->'attrs'->'href') IS DISTINCT FROM 'string'
       OR char_length(mark->'attrs'->>'href')>2048 OR mark->'attrs'->>'href' ~ '[[:space:][:cntrl:]]'
       OR mark->'attrs'->>'href' !~* '^(https?://[^/?#]+|mailto:.+)' OR mark->'attrs'->>'href' ~* '^https?://[^/?#]*@'
       THEN RAISE EXCEPTION 'Invalid rich link' USING ERRCODE='22023'; END IF;
    ELSE RAISE EXCEPTION 'Unsupported formatting mark' USING ERRCODE='22023';
    END IF;
   END LOOP;
  END IF;
  RETURN jsonb_build_object('text',p_node->>'text','nodes',1);
 END IF;
 IF p_node ? 'text' OR p_node ? 'marks' THEN RAISE EXCEPTION 'Invalid block content' USING ERRCODE='22023'; END IF;
 IF kind IN ('hardBreak','horizontalRule') THEN
  IF p_node ? 'content' THEN RAISE EXCEPTION 'Invalid break' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('text',CASE WHEN kind='hardBreak' THEN E'\n' ELSE '' END,'nodes',1);
 END IF;
 children:=p_node->'content';
 IF jsonb_typeof(children) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid block content' USING ERRCODE='22023'; END IF;
 allowed:=CASE
  WHEN kind IN ('doc','blockquote','listItem','taskItem') THEN ARRAY['paragraph','heading','blockquote','codeBlock','bulletList','orderedList','taskList','horizontalRule']
  WHEN kind IN ('paragraph','heading') THEN ARRAY['text','hardBreak','attachmentImage']
  WHEN kind='codeBlock' THEN ARRAY['text']
  WHEN kind IN ('bulletList','orderedList') THEN ARRAY['listItem']
  WHEN kind='taskList' THEN ARRAY['taskItem']
  ELSE NULL END;
 IF allowed IS NULL OR (kind IN ('doc','blockquote','bulletList','orderedList','taskList','listItem','taskItem') AND jsonb_array_length(children)=0)
   OR (kind IN ('listItem','taskItem') AND children->0->>'type' IS DISTINCT FROM 'paragraph') THEN RAISE EXCEPTION 'Invalid block structure' USING ERRCODE='22023'; END IF;
 inline_block:=kind IN ('paragraph','heading','codeBlock');
 FOR child IN SELECT value FROM jsonb_array_elements(children) LOOP
  IF jsonb_typeof(child->'type') IS DISTINCT FROM 'string' OR NOT (child->>'type'=ANY(allowed))
    OR (kind='codeBlock' AND child ? 'marks') THEN RAISE EXCEPTION 'Unsupported child node' USING ERRCODE='22023'; END IF;
  result:=private.wm_board_update_rich_node_v1(child,p_depth+1);
  n:=n+(result->>'nodes')::integer;
  IF n>1500 THEN RAISE EXCEPTION 'Too many formatting nodes' USING ERRCODE='22023'; END IF;
  IF NOT first_child AND NOT inline_block THEN plain:=plain||E'\n'; END IF;
  plain:=plain||(result->>'text');first_child:=false;
 END LOOP;
 RETURN jsonb_build_object('text',plain,'nodes',n);
END $$;


CREATE FUNCTION private.wm_board_inline_image_keys_v1(p_rich jsonb) RETURNS SETOF text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 WITH RECURSIVE nodes(node) AS (
  SELECT p_rich->'document'
  UNION ALL
  SELECT child.value FROM nodes n CROSS JOIN LATERAL jsonb_array_elements(
   CASE WHEN jsonb_typeof(n.node->'content')='array' THEN n.node->'content' ELSE '[]'::jsonb END) child
 )
 SELECT node->'attrs'->>'fileKey' FROM nodes WHERE node->>'type'='attachmentImage';
$$;

-- Constraint triggers validate the FINAL transaction, after the existing
-- atomic attachment registration, including direct API edits and new posts.
-- A root/update or reply may reference only its own exact private file rows.
CREATE FUNCTION private.wm_board_inline_image_check_v1(p_rich jsonb,p_board uuid,p_item uuid,p_update bigint,p_reply uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE image_key text; keys text[];
BEGIN
 SELECT coalesce(array_agg(k),'{}'::text[]) INTO keys FROM private.wm_board_inline_image_keys_v1(p_rich) k;
 IF cardinality(keys)=0 THEN RETURN; END IF;
 IF cardinality(keys)>20 OR cardinality(keys)<>(SELECT count(DISTINCT k) FROM unnest(keys) k)
  OR array_position(keys,NULL) IS NOT NULL
  THEN RAISE EXCEPTION 'Duplicate or invalid inline image identity' USING ERRCODE='22023'; END IF;
 -- Independently validate node data even if an internal writer bypassed the ordinary RPC.
 PERFORM private.wm_board_update_rich_body_v1(p_rich);
 FOREACH image_key IN ARRAY keys LOOP
  IF (SELECT count(*) FROM public.work_board_item_files f WHERE f.board_id=p_board AND f.item_id=p_item
    AND f.update_id IS NOT DISTINCT FROM p_update AND f.reply_id IS NOT DISTINCT FROM p_reply
    AND right(f.storage_path,36)=image_key
    AND f.storage_path LIKE p_board::text||'/'||p_item::text||'/update-%'
    AND f.mime_type IN ('image/png','image/jpeg','image/webp','image/gif')
    AND f.attachment_sha256 ~ '^[a-f0-9]{64}$')<>1
  THEN RAISE EXCEPTION 'Inline image must be an exact attachment of this message' USING ERRCODE='42501'; END IF;
 END LOOP;
END $$;

CREATE FUNCTION private.wm_board_inline_image_root_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u public.work_board_item_updates%ROWTYPE;
BEGIN
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=NEW.id;
 IF FOUND THEN PERFORM private.wm_board_inline_image_check_v1(u.rich_content,u.board_id,u.item_id,u.id,NULL); END IF;
 RETURN NULL;
END $$;
CREATE FUNCTION private.wm_board_inline_image_reply_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r record;
BEGIN
 SELECT x.rich_content,u.board_id,u.item_id INTO r FROM private.wm_board_update_replies_v1 x
 JOIN public.work_board_item_updates u ON u.id=x.update_id WHERE x.id=NEW.id;
 IF FOUND THEN PERFORM private.wm_board_inline_image_check_v1(r.rich_content,r.board_id,r.item_id,NULL,NEW.id); END IF;
 RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER wm_board_inline_image_root_guard AFTER INSERT OR UPDATE OF rich_content
ON public.work_board_item_updates DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW.rich_content IS NOT NULL) EXECUTE FUNCTION private.wm_board_inline_image_root_guard_v1();
CREATE CONSTRAINT TRIGGER wm_board_inline_image_reply_guard AFTER INSERT OR UPDATE OF rich_content
ON private.wm_board_update_replies_v1 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW.rich_content IS NOT NULL) EXECUTE FUNCTION private.wm_board_inline_image_reply_guard_v1();

-- M5 deliberately does not schedule attachments. Prevent new rich image nodes
-- from entering that queue; existing text-only schedules are unchanged.
CREATE FUNCTION private.wm_board_inline_image_schedule_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM private.wm_board_inline_image_keys_v1(NEW.rich_content))
  THEN RAISE EXCEPTION 'Scheduled inline images are not supported yet' USING ERRCODE='22023'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wm_board_inline_image_schedule_guard BEFORE INSERT OR UPDATE OF rich_content
 ON private.wm_board_update_schedules_v1 FOR EACH ROW EXECUTE FUNCTION private.wm_board_inline_image_schedule_guard_v1();

REVOKE ALL ON FUNCTION private.wm_board_inline_image_keys_v1(jsonb),private.wm_board_inline_image_check_v1(jsonb,uuid,uuid,bigint,uuid),
 private.wm_board_inline_image_root_guard_v1(),private.wm_board_inline_image_reply_guard_v1(),private.wm_board_inline_image_schedule_guard_v1() FROM PUBLIC,anon,authenticated;
