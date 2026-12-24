-- M10A composer formatting: extend canonical bounded version-1 rich JSON.
-- Existing access checks, image references, record validators and limits stay unchanged.
CREATE OR REPLACE FUNCTION private.wm_board_update_rich_node_v1(p_node jsonb,p_depth integer) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE kind text; attrs jsonb; children jsonb; child jsonb; mark jsonb; mark_type text;
 seen text[]:='{}'; allowed text[]; result jsonb; plain text:=''; n integer:=1; first_child boolean:=true;
 inline_block boolean; expected_columns integer; child_columns integer;
BEGIN
 IF p_depth>12 OR NOT private.wm_board_update_rich_keys_v1(p_node,ARRAY['type','attrs','text','marks','content'])
    OR jsonb_typeof(p_node->'type') IS DISTINCT FROM 'string' THEN
  RAISE EXCEPTION 'Invalid rich update node' USING ERRCODE='22023';
 END IF;
 kind:=p_node->>'type'; attrs:=coalesce(p_node->'attrs','{}'::jsonb);
 IF NOT private.wm_board_update_rich_keys_v1(attrs,CASE
   WHEN kind='heading' THEN ARRAY['level','textAlign','direction']
   WHEN kind='paragraph' THEN ARRAY['textAlign','direction']
   WHEN kind='taskItem' THEN ARRAY['checked']
   WHEN kind='orderedList' THEN ARRAY['start']
   WHEN kind='attachmentImage' THEN ARRAY['fileKey','width','alt']
   ELSE ARRAY[]::text[] END) THEN RAISE EXCEPTION 'Unexpected rich node attributes' USING ERRCODE='22023'; END IF;
 IF kind='heading' AND (jsonb_typeof(attrs->'level') IS DISTINCT FROM 'number' OR attrs->>'level' NOT IN ('1','2','3')) THEN RAISE EXCEPTION 'Invalid heading level' USING ERRCODE='22023'; END IF;
 IF attrs ? 'textAlign' AND (jsonb_typeof(attrs->'textAlign') IS DISTINCT FROM 'string' OR attrs->>'textAlign' NOT IN ('center','right','justify')) THEN RAISE EXCEPTION 'Invalid alignment' USING ERRCODE='22023'; END IF;
 IF attrs ? 'direction' AND (jsonb_typeof(attrs->'direction') IS DISTINCT FROM 'string' OR attrs->>'direction' NOT IN ('ltr','rtl')) THEN RAISE EXCEPTION 'Invalid text direction' USING ERRCODE='22023'; END IF;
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
   IF jsonb_typeof(p_node->'marks') IS DISTINCT FROM 'array' OR jsonb_array_length(p_node->'marks')>8 THEN RAISE EXCEPTION 'Invalid formatting marks' USING ERRCODE='22023'; END IF;
   FOR mark IN SELECT value FROM jsonb_array_elements(p_node->'marks') LOOP
    IF NOT private.wm_board_update_rich_keys_v1(mark,ARRAY['type','attrs']) OR jsonb_typeof(mark->'type') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid mark' USING ERRCODE='22023'; END IF;
    mark_type:=mark->>'type';
    IF mark_type=ANY(seen) THEN RAISE EXCEPTION 'Duplicate mark' USING ERRCODE='22023'; END IF;
    seen:=array_append(seen,mark_type);
    IF mark_type IN ('bold','italic','underline','strike','code') THEN
     IF mark ? 'attrs' THEN RAISE EXCEPTION 'Unexpected mark attributes' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='textColor' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['color']) OR jsonb_typeof(mark->'attrs'->'color') IS DISTINCT FROM 'string' OR mark->'attrs'->>'color' NOT IN ('gray','red','orange','green','blue','purple') THEN RAISE EXCEPTION 'Invalid text color' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='textSize' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['size'])
       OR jsonb_typeof(mark->'attrs'->'size') IS DISTINCT FROM 'number'
       OR mark->'attrs'->>'size' NOT IN ('12','14','16','18','20','24','28','32')
       THEN RAISE EXCEPTION 'Invalid font size' USING ERRCODE='22023'; END IF;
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
  WHEN kind='doc' THEN ARRAY['paragraph','heading','blockquote','codeBlock','bulletList','orderedList','taskList','horizontalRule','table']
  WHEN kind IN ('blockquote','listItem','taskItem') THEN ARRAY['paragraph','heading','blockquote','codeBlock','bulletList','orderedList','taskList','horizontalRule']
  WHEN kind IN ('paragraph','heading') THEN ARRAY['text','hardBreak','attachmentImage']
  WHEN kind='codeBlock' THEN ARRAY['text']
  WHEN kind IN ('bulletList','orderedList') THEN ARRAY['listItem']
  WHEN kind='taskList' THEN ARRAY['taskItem']
  WHEN kind='table' THEN ARRAY['tableRow']
  WHEN kind='tableRow' THEN ARRAY['tableCell','tableHeader']
  WHEN kind IN ('tableCell','tableHeader') THEN ARRAY['paragraph']
  ELSE NULL END;
 IF allowed IS NULL OR (kind IN ('doc','blockquote','bulletList','orderedList','taskList','listItem','taskItem','table','tableRow','tableCell','tableHeader') AND jsonb_array_length(children)=0)
   OR (kind IN ('listItem','taskItem') AND children->0->>'type' IS DISTINCT FROM 'paragraph') THEN RAISE EXCEPTION 'Invalid block structure' USING ERRCODE='22023'; END IF;
 IF kind IN ('table','tableRow') AND jsonb_array_length(children)>10 THEN RAISE EXCEPTION 'Tables support up to 10 rows and columns' USING ERRCODE='22023'; END IF;
 inline_block:=kind IN ('paragraph','heading','codeBlock');
 FOR child IN SELECT value FROM jsonb_array_elements(children) LOOP
  IF jsonb_typeof(child->'type') IS DISTINCT FROM 'string' OR NOT (child->>'type'=ANY(allowed))
    OR (kind='codeBlock' AND child ? 'marks') THEN RAISE EXCEPTION 'Unsupported child node' USING ERRCODE='22023'; END IF;
  result:=private.wm_board_update_rich_node_v1(child,p_depth+1);
  IF kind='table' THEN
   child_columns:=jsonb_array_length(child->'content');
   IF expected_columns IS NULL THEN expected_columns:=child_columns;
   ELSIF expected_columns<>child_columns THEN RAISE EXCEPTION 'Table rows must have equal column counts' USING ERRCODE='22023'; END IF;
  END IF;
  n:=n+(result->>'nodes')::integer;
  IF n>1500 THEN RAISE EXCEPTION 'Too many formatting nodes' USING ERRCODE='22023'; END IF;
  IF NOT first_child AND NOT inline_block THEN plain:=plain||CASE WHEN kind='tableRow' THEN E'\t' ELSE E'\n' END; END IF;
  plain:=plain||(result->>'text');first_child:=false;
 END LOOP;
 RETURN jsonb_build_object('text',plain,'nodes',n);
END $$;
