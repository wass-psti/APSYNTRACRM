-- CP-BOARD-UPDATES-02A: rich updates and checklist CAS within existing Board edit scope.
-- Existing text updates, legacy routines, Board roles and permissions remain unchanged.
ALTER TABLE public.work_board_item_updates ADD COLUMN rich_content jsonb;

CREATE FUNCTION private.wm_board_update_rich_keys_v1(p_value jsonb,p_keys text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN jsonb_typeof(p_value)='object'
  THEN NOT EXISTS(SELECT 1 FROM jsonb_object_keys(p_value) AS k(key) WHERE NOT key=ANY(p_keys))
  ELSE false END;
$$;

-- Return the exact unformatted text and node count. Do not interpret HTML.
CREATE FUNCTION private.wm_board_update_rich_node_v1(p_node jsonb,p_depth integer) RETURNS jsonb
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
   ELSE ARRAY[]::text[] END) THEN RAISE EXCEPTION 'Unexpected rich node attributes' USING ERRCODE='22023'; END IF;
 IF kind='heading' AND (jsonb_typeof(attrs->'level') IS DISTINCT FROM 'number' OR attrs->>'level' NOT IN ('1','2','3')) THEN RAISE EXCEPTION 'Invalid heading level' USING ERRCODE='22023'; END IF;
 IF attrs ? 'textAlign' AND (jsonb_typeof(attrs->'textAlign') IS DISTINCT FROM 'string' OR attrs->>'textAlign' NOT IN ('center','right','justify')) THEN RAISE EXCEPTION 'Invalid alignment' USING ERRCODE='22023'; END IF;
 IF kind='taskItem' AND jsonb_typeof(attrs->'checked') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid checklist state' USING ERRCODE='22023'; END IF;
 IF kind='orderedList' AND (jsonb_typeof(attrs->'start') IS DISTINCT FROM 'number' OR attrs->>'start' !~ '^[1-9][0-9]{0,5}$') THEN RAISE EXCEPTION 'Invalid ordered list' USING ERRCODE='22023'; END IF;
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
  WHEN kind IN ('paragraph','heading') THEN ARRAY['text','hardBreak']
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

CREATE FUNCTION private.wm_board_update_rich_body_v1(p_content jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE plain text;
BEGIN
 IF NOT private.wm_board_update_rich_keys_v1(p_content,ARRAY['version','document'])
  OR p_content->'version' IS DISTINCT FROM '1'::jsonb
  OR p_content->'document'->>'type' IS DISTINCT FROM 'doc'
  OR octet_length(p_content::text)>90000 THEN RAISE EXCEPTION 'Invalid formatted update' USING ERRCODE='22023'; END IF;
 plain:=private.wm_board_update_rich_node_v1(p_content->'document',0)->>'text';
 -- Match ECMAScript trim for whitespace and line terminators.
 plain:=btrim(plain,' '||chr(9)||chr(10)||chr(11)||chr(12)||chr(13)||chr(160)||chr(5760)||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279));
 IF char_length(plain) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'Update must contain 1-5000 characters' USING ERRCODE='22023'; END IF;
 RETURN plain;
END $$;

REVOKE ALL ON FUNCTION private.wm_board_update_rich_keys_v1(jsonb,text[]),private.wm_board_update_rich_node_v1(jsonb,integer),
 private.wm_board_update_rich_body_v1(jsonb) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.wm_board_item_updates_page_v2(
 p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; total bigint;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE
    OR NOT EXISTS(SELECT 1 FROM public.work_board_items i
      WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL
      AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 IF (p_before_at IS NULL)<>(p_before_id IS NULL) OR p_before_id<=0
    OR (p_before_at IS NOT NULL AND NOT isfinite(p_before_at)) THEN
  RAISE EXCEPTION 'Invalid update cursor' USING ERRCODE='22023';
 END IF;
 WITH window_rows AS (
  SELECT id,body,created_by,created_at,updated_at,rich_content FROM public.work_board_item_updates
  WHERE board_id=p_board_id AND item_id=p_item_id
    AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
  ORDER BY created_at DESC,id DESC LIMIT 51
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
    'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content)
    ORDER BY u.created_at DESC,u.id DESC),'[]'::jsonb),
    (SELECT count(*)>50 FROM window_rows)
 INTO rows,more
 FROM (SELECT * FROM window_rows ORDER BY created_at DESC,id DESC LIMIT 50) u;
 SELECT count(*) INTO total FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
  'canPost',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'richEnabled',true,'hasMore',more,'totalCount',total::text,'updates',rows);
END $$;

CREATE FUNCTION public.wm_board_item_rich_update_post_v1(p_board_id uuid,p_item_id uuid,p_body text,p_rich_content jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g uuid; u public.work_board_item_updates%ROWTYPE; cleaned text;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Item update edit denied' USING ERRCODE='42501'; END IF;
 cleaned:=private.wm_board_update_rich_body_v1(p_rich_content);
 IF p_body IS DISTINCT FROM cleaned THEN RAISE EXCEPTION 'Formatted update and body differ' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT group_id INTO g FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Item update edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND OR private.wm_r143c_hidden_v1(g) THEN RAISE EXCEPTION 'Item group is inconsistent' USING ERRCODE='55000'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND group_id=g AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Item update edit denied' USING ERRCODE='42501'; END IF;
 INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,rich_content) VALUES(p_board_id,p_item_id,cleaned,auth.uid(),p_rich_content) RETURNING * INTO u;
 UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
 PERFORM public.work_board_log(p_board_id,'item.update_added','Update posted','item',p_item_id::text,jsonb_build_object('update_id',u.id));
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content);
END $$;

CREATE FUNCTION public.wm_board_item_update_checklist_v1(p_board_id uuid,p_item_id uuid,
 p_update_id bigint,p_expected_updated_at timestamptz,p_path integer[],p_checked boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g uuid; u public.work_board_item_updates%ROWTYPE; path text[]:=ARRAY['document']; idx integer; task jsonb; next_content jsonb;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Checklist edit denied' USING ERRCODE='42501'; END IF;
 IF p_update_id IS NULL OR p_update_id<=0 OR p_expected_updated_at IS NULL OR p_checked IS NULL OR p_path IS NULL
  OR cardinality(p_path) NOT BETWEEN 1 AND 12 OR array_position(p_path,NULL) IS NOT NULL THEN RAISE EXCEPTION 'Invalid checklist target' USING ERRCODE='22023'; END IF;
 FOREACH idx IN ARRAY p_path LOOP
  IF idx<0 OR idx>1500 THEN RAISE EXCEPTION 'Invalid checklist target' USING ERRCODE='22023'; END IF;
  path:=path||ARRAY['content',idx::text];
 END LOOP;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 SELECT group_id INTO g FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Checklist edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND OR private.wm_r143c_hidden_v1(g) THEN RAISE EXCEPTION 'Checklist edit denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE id=p_item_id AND board_id=p_board_id AND group_id=g AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND OR private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Checklist edit denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=p_update_id AND board_id=p_board_id AND item_id=p_item_id FOR UPDATE;
 IF NOT FOUND OR u.rich_content IS NULL THEN RAISE EXCEPTION 'Checklist update unavailable' USING ERRCODE='42501'; END IF;
 IF u.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Update changed; reopen before retrying' USING ERRCODE='40001'; END IF;
 task:=u.rich_content#>path;
 IF task->>'type' IS DISTINCT FROM 'taskItem' OR jsonb_typeof(task->'attrs'->'checked') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid checklist target' USING ERRCODE='22023'; END IF;
 IF (task->'attrs'->>'checked')::boolean IS DISTINCT FROM p_checked THEN
  next_content:=jsonb_set(u.rich_content,path||ARRAY['attrs','checked'],to_jsonb(p_checked),false);
  IF private.wm_board_update_rich_body_v1(next_content) IS DISTINCT FROM u.body THEN RAISE EXCEPTION 'Checklist body changed' USING ERRCODE='22023'; END IF;
  UPDATE public.work_board_item_updates SET rich_content=next_content,updated_at=clock_timestamp() WHERE id=u.id RETURNING * INTO u;
  UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
  UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
  PERFORM public.work_board_log(p_board_id,'item.update_checklist_changed','Checklist updated','item',p_item_id::text,jsonb_build_object('update_id',u.id,'path',p_path,'checked',p_checked));
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at,'updatedAt',u.updated_at,'richContent',u.rich_content);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_item_updates_page_v2(uuid,uuid,timestamptz,bigint),
 public.wm_board_item_rich_update_post_v1(uuid,uuid,text,jsonb),
 public.wm_board_item_update_checklist_v1(uuid,uuid,bigint,timestamptz,integer[],boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_updates_page_v2(uuid,uuid,timestamptz,bigint),
 public.wm_board_item_rich_update_post_v1(uuid,uuid,text,jsonb),
 public.wm_board_item_update_checklist_v1(uuid,uuid,bigint,timestamptz,integer[],boolean) TO authenticated;

-- Preserve all existing group-operation semantics; only copy the new nullable field.
DO $preserve_group_copy$
DECLARE function_id regprocedure:=to_regprocedure('public.wm_group_operation_v1(uuid,uuid,timestamptz,text,uuid)');
 definition text; acl_before aclitem[];
BEGIN
 SELECT pg_get_functiondef(p.oid),p.proacl INTO definition,acl_before FROM pg_proc p WHERE p.oid=function_id
  AND md5(replace(p.prosrc,E'\r\n',E'\n'))='efac2d43abbb9fabb328b04acce490ed' AND p.prosecdef;
 IF definition IS NULL OR strpos(definition,'INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at)')=0
 OR strpos(definition,'SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at FROM')=0
 THEN RAISE EXCEPTION 'Unexpected group copy definition; rich history not activated'; END IF;
 definition:=replace(definition,'INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at)','INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by,created_at,updated_at,rich_content)');
 definition:=replace(definition,'SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at FROM','SELECT p_board_id,m.new_id,u.body,u.created_by,u.created_at,u.updated_at,u.rich_content FROM');
 EXECUTE definition;
 IF (SELECT p.proacl FROM pg_proc p WHERE p.oid=function_id) IS DISTINCT FROM acl_before THEN RAISE EXCEPTION 'Unexpected group copy privileges'; END IF;
END $preserve_group_copy$;
