-- CP-BOARD-UPDATES-11: Monday-style row updates and board customizing.
-- 1. Inline @mentions: people with access to the board, everyone on the board,
--    everyone on the item. Recipients are resolved on the server.
-- 2. Item members (who follows an item) and checklist progress per item.
-- 3. Board type: Main (everyone in the workspace) or Private (invited people).
--    Every existing board stays Private.
-- 4. New boards can start with two groups, five items, Person, Status and Date.
-- 5. Board Discussion: a saved board-level chat with formatting, mentions,
--    replies and reactions, delivered to the same notification bell.
-- Re-runnable. No existing board, item, update or membership is changed.
BEGIN;
SET LOCAL lock_timeout='15s';

-- ---------------------------------------------------------------- board type
ALTER TABLE public.work_boards ADD COLUMN IF NOT EXISTS board_type text NOT NULL DEFAULT 'private';
ALTER TABLE public.work_boards DROP CONSTRAINT IF EXISTS work_boards_board_type_check;
ALTER TABLE public.work_boards ADD CONSTRAINT work_boards_board_type_check CHECK (board_type IN ('main','private'));

-- Main boards use ordinary membership rows, exactly as admin ownership does, so
-- every existing access, mention, realtime and Person check keeps working. This
-- table remembers which rows came from the board type and may be taken back.
CREATE TABLE IF NOT EXISTS private.wm_board_main_grants (
 board_id uuid NOT NULL,
 user_id uuid NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY (board_id,user_id),
 FOREIGN KEY (board_id,user_id) REFERENCES public.work_board_members(board_id,user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS wm_board_main_grants_user_idx ON private.wm_board_main_grants(user_id);
ALTER TABLE private.wm_board_main_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_main_grants FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_main_sync_v1(p_board uuid DEFAULT NULL,p_user uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE prior text:=current_setting('apsyntra.realtime_suppress',true);
BEGIN
 -- One board change is announced by the caller; do not send one event a person.
 PERFORM set_config('apsyntra.realtime_suppress','on',true);
 -- Take back rows whose board is no longer Main, or whose person left.
 WITH stale AS (
  SELECT g.board_id,g.user_id FROM private.wm_board_main_grants g
  JOIN public.work_boards b ON b.id=g.board_id
  WHERE (p_board IS NULL OR g.board_id=p_board) AND (p_user IS NULL OR g.user_id=p_user)
   AND (b.board_type<>'main' OR NOT EXISTS(
    SELECT 1 FROM public.workspace_members w JOIN public.profiles p ON p.id=w.user_id AND p.status='active'
    WHERE w.workspace_id=b.workspace_id AND w.user_id=g.user_id AND w.active IS TRUE))
 ), demoted AS (
  -- An admin keeps the owner row; losing admin later must not leave access.
  UPDATE private.wm_board_admin_owner_grants a SET previous_role=NULL
  FROM stale s WHERE a.board_id=s.board_id AND a.user_id=s.user_id RETURNING a.board_id,a.user_id
 ), kept AS (
  DELETE FROM private.wm_board_main_grants g USING stale s,public.work_board_members m
  WHERE g.board_id=s.board_id AND g.user_id=s.user_id
   AND m.board_id=s.board_id AND m.user_id=s.user_id AND m.role='owner' RETURNING g.board_id
 )
 DELETE FROM public.work_board_members m USING stale s
 WHERE m.board_id=s.board_id AND m.user_id=s.user_id AND m.role<>'owner';
 -- Give everyone active in the workspace a row on its Main boards.
 WITH added AS (
  INSERT INTO public.work_board_members(board_id,user_id,role,added_by)
  SELECT b.id,w.user_id,CASE WHEN public.apsyntra_crm_explicit_role(w.user_id,b.workspace_id)='viewer' THEN 'viewer' ELSE 'editor' END,NULL
  FROM public.work_boards b
  JOIN public.workspace_members w ON w.workspace_id=b.workspace_id AND w.active IS TRUE
  JOIN public.profiles p ON p.id=w.user_id AND p.status='active'
  WHERE b.board_type='main' AND (p_board IS NULL OR b.id=p_board) AND (p_user IS NULL OR w.user_id=p_user)
   AND NOT EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities z WHERE z.user_id=w.user_id)
   AND NOT EXISTS(SELECT 1 FROM public.work_board_members m WHERE m.board_id=b.id AND m.user_id=w.user_id)
  ORDER BY b.id,w.user_id
  ON CONFLICT (board_id,user_id) DO NOTHING
  RETURNING board_id,user_id
 )
 INSERT INTO private.wm_board_main_grants(board_id,user_id) SELECT board_id,user_id FROM added
 ON CONFLICT DO NOTHING;
 PERFORM set_config('apsyntra.realtime_suppress',coalesce(prior,''),true);
END $function$;

CREATE OR REPLACE FUNCTION private.wm_board_main_on_person_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE who uuid;
BEGIN
 IF TG_TABLE_NAME='profiles' THEN who:=NEW.id;
 ELSE who:=CASE WHEN TG_OP='DELETE' THEN OLD.user_id ELSE NEW.user_id END; END IF;
 IF who IS NOT NULL AND EXISTS(SELECT 1 FROM public.profiles WHERE id=who) THEN
  PERFORM private.wm_board_main_sync_v1(NULL,who);
 END IF;
 RETURN NULL;
END $function$;
DROP TRIGGER IF EXISTS wm_board_main_membership ON public.workspace_members;
CREATE TRIGGER wm_board_main_membership AFTER INSERT OR DELETE OR UPDATE OF active,workspace_id ON public.workspace_members
 FOR EACH ROW EXECUTE FUNCTION private.wm_board_main_on_person_v1();
DROP TRIGGER IF EXISTS wm_board_main_profile ON public.profiles;
CREATE TRIGGER wm_board_main_profile AFTER UPDATE OF status ON public.profiles
 FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM NEW.status) EXECUTE FUNCTION private.wm_board_main_on_person_v1();

-- A person an owner promotes or re-invites by hand is a chosen member from then on.
CREATE OR REPLACE FUNCTION private.wm_board_main_on_member_role_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF current_setting('apsyntra.wm_admin_owner_sync',true) IS DISTINCT FROM 'on' THEN
  DELETE FROM private.wm_board_main_grants WHERE board_id=NEW.board_id AND user_id=NEW.user_id;
 END IF;
 RETURN NULL;
END $function$;
DROP TRIGGER IF EXISTS wm_board_main_member_role ON public.work_board_members;
CREATE TRIGGER wm_board_main_member_role AFTER UPDATE OF role ON public.work_board_members
 FOR EACH ROW WHEN (OLD.role IS DISTINCT FROM NEW.role) EXECUTE FUNCTION private.wm_board_main_on_member_role_v1();

CREATE OR REPLACE FUNCTION public.wm_board_type_set_v1(p_board_id uuid,p_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE b public.work_boards%ROWTYPE; people integer;
BEGIN
 IF p_type IS NULL OR p_type NOT IN ('main','private') THEN RAISE EXCEPTION 'Choose Main or Private' USING ERRCODE='22023'; END IF;
 IF private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Only board owners can change the board type' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF b.board_type IS DISTINCT FROM p_type THEN
  -- Drop access first or add it after: the sync reads the saved type.
  UPDATE public.work_boards SET board_type=p_type,updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=p_board_id;
  PERFORM private.wm_board_main_sync_v1(p_board_id,NULL);
  PERFORM public.work_board_log(p_board_id,'board.type_changed',CASE WHEN p_type='main' THEN 'Board changed to Main' ELSE 'Board changed to Private' END,
   'board',p_board_id::text,jsonb_build_object('from',b.board_type,'to',p_type));
 END IF;
 SELECT count(*) INTO people FROM public.work_board_members WHERE board_id=p_board_id;
 RETURN jsonb_build_object('boardId',p_board_id,'type',p_type,'changed',b.board_type IS DISTINCT FROM p_type,'memberCount',people);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_remove_board_member(p_board_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare role_now text;
begin
  if not public.work_board_access(p_board_id,'manage') then raise exception 'Board management access denied' using errcode='42501'; end if;
  select role into role_now from public.work_board_members where board_id=p_board_id and user_id=p_user_id;
  if role_now='owner' then raise exception 'Board owner cannot be removed'; end if;
  if exists(select 1 from private.wm_board_main_grants g where g.board_id=p_board_id and g.user_id=p_user_id) then
   raise exception 'Everyone in the workspace can open a Main board. Change it to Private to choose its members.' using errcode='22023'; end if;
  delete from public.work_board_members where board_id=p_board_id and user_id=p_user_id;
  perform public.work_board_log(p_board_id,'member.removed','Board member removed','member',p_user_id::text,'{}');
end $function$;

-- Access that came only from a Main board does not subscribe someone to its feed.
CREATE OR REPLACE FUNCTION private.wm_board_feed_boards_v2(p_workspace_id uuid)
 RETURNS TABLE(board_id uuid, board_name text, can_post boolean, subscribed boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT b.id,b.name,private.wm_r142_ordinary_board_v1(b.id,'edit') IS TRUE,
 coalesce(f.subscribed,EXISTS(SELECT 1 FROM public.work_board_members m WHERE m.board_id=b.id AND m.user_id=auth.uid()
  AND NOT EXISTS(SELECT 1 FROM private.wm_board_main_grants g WHERE g.board_id=m.board_id AND g.user_id=m.user_id)))
 FROM public.work_boards b LEFT JOIN private.wm_board_feed_preferences_v1 f
 ON f.board_id=b.id AND f.actor_id=auth.uid()
 WHERE auth.uid() IS NOT NULL AND p_workspace_id=public.current_workspace_id(auth.uid())
 AND b.workspace_id=p_workspace_id AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE
$function$;

CREATE OR REPLACE FUNCTION private.wm_board_feed_badge_v1(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 WITH actor AS MATERIALIZED (
  SELECT auth.uid() AS actor_id
  WHERE auth.uid() IS NOT NULL AND p_workspace_id=public.current_workspace_id(auth.uid())
 ), unread AS MATERIALIZED (
  SELECT u.id AS update_id,u.board_id,u.item_id,i.created_by,i.assignee_id,a.actor_id
  FROM actor a
  JOIN public.work_boards b ON b.workspace_id=p_workspace_id
  JOIN public.work_board_item_updates u ON u.board_id=b.id
  JOIN public.work_board_items i ON i.id=u.item_id AND i.board_id=u.board_id
  WHERE i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
   AND NOT EXISTS(SELECT 1 FROM private.wm_board_update_feed_reads_v1 r
    WHERE r.actor_id=a.actor_id AND r.update_id=u.id)
 ), candidate_boards AS MATERIALIZED (
  SELECT DISTINCT board_id,actor_id FROM unread
 ), visible_boards AS MATERIALIZED (
  SELECT b.board_id,b.actor_id,
   coalesce(f.subscribed,EXISTS(SELECT 1 FROM public.work_board_members m
    WHERE m.board_id=b.board_id AND m.user_id=b.actor_id
     AND NOT EXISTS(SELECT 1 FROM private.wm_board_main_grants g WHERE g.board_id=m.board_id AND g.user_id=m.user_id))) AS subscribed
  FROM candidate_boards b
  LEFT JOIN private.wm_board_feed_preferences_v1 f
   ON f.board_id=b.board_id AND f.actor_id=b.actor_id
  WHERE private.wm_r142_ordinary_board_v1(b.board_id,'view') IS TRUE
 )
 SELECT jsonb_build_object('workspaceId',p_workspace_id,'userId',auth.uid(),
  'unreadCount',count(*)::text,'asOf',statement_timestamp())
 FROM unread u JOIN visible_boards b ON b.board_id=u.board_id AND b.actor_id=u.actor_id
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f
  ON f.item_id=u.item_id AND f.actor_id=u.actor_id
 WHERE coalesce(f.subscribed,b.subscribed OR coalesce(u.created_by=u.actor_id,false)
  OR coalesce(u.assignee_id=u.actor_id,false))
  OR EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m
   WHERE m.recipient_id=u.actor_id AND m.update_id=u.update_id AND m.notified)
$function$;

-- ------------------------------------------------------------- starter board
CREATE OR REPLACE FUNCTION public.wm_create_board_starter_v1(p_name text,p_description text DEFAULT '',p_type text DEFAULT 'private')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE caller uuid:=auth.uid(); ws uuid; bid uuid; g1 uuid; g2 uuid; item uuid; status_col uuid; date_col uuid; col record; pos integer:=0;
BEGIN
 IF caller IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 IF p_type IS NULL OR p_type NOT IN ('main','private') THEN RAISE EXCEPTION 'Choose Main or Private' USING ERRCODE='22023'; END IF;
 -- The established creator keeps the workspace, name and ownership rules.
 bid:=public.wm_create_board(p_name,p_description);
 SELECT workspace_id INTO ws FROM public.work_boards WHERE id=bid;
 SELECT id INTO g1 FROM public.work_board_groups WHERE board_id=bid ORDER BY position,id LIMIT 1;
 UPDATE public.work_board_groups SET title='Group Title',accent_color='#579bfc' WHERE id=g1;
 INSERT INTO public.work_board_groups(board_id,title,position,accent_color) VALUES(bid,'Group Title',1,'#a25ddc') RETURNING id INTO g2;
 FOR col IN SELECT * FROM (VALUES
  (0,'Person','people','{}'::jsonb),
  (1,'Status','status','{"labels":[{"id":"done","name":"Done","color":"#00c875","active":true,"position":0,"description":""},{"id":"in_progress","name":"Working on it","color":"#fdab3d","active":true,"position":1,"description":""},{"id":"blocked","name":"Stuck","color":"#e2445c","active":true,"position":2,"description":""},{"id":"mb107_default","name":"Default Label","color":"#c4c4c4","active":true,"position":3,"description":""}],"default_label_id":"mb107_default"}'::jsonb),
  (2,'Date','date','{}'::jsonb)) AS v(n,label,kind,config) ORDER BY n LOOP
  INSERT INTO public.work_board_columns(board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by)
  VALUES(bid,'custom:'||gen_random_uuid()::text,col.label,col.kind,NULL,col.n,true,false,
   public.work_board_normalize_column_config(col.kind,col.config),caller,caller) RETURNING id INTO item;
  IF col.kind='status' THEN status_col:=item; ELSIF col.kind='date' THEN date_col:=item; END IF;
 END LOOP;
 FOR col IN SELECT * FROM (VALUES
  (1,'Item 1',true,'in_progress',0),(2,'Item 2',true,'done',2),(3,'Item 3',true,NULL,4),
  (4,'Item 4',false,NULL,NULL),(5,'Item 5',false,NULL,NULL)) AS v(n,label,first_group,status,days) ORDER BY n LOOP
  IF col.n=4 THEN pos:=0; END IF;
  INSERT INTO public.work_board_items(board_id,group_id,title,status,position,created_by,updated_by)
  VALUES(bid,CASE WHEN col.first_group THEN g1 ELSE g2 END,col.label,'not_started',pos,caller,caller) RETURNING id INTO item;
  pos:=pos+1;
  IF col.status IS NOT NULL THEN INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(item,status_col,to_jsonb(col.status),caller); END IF;
  IF col.days IS NOT NULL THEN INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by)
   VALUES(item,date_col,to_jsonb(to_char((clock_timestamp() AT TIME ZONE 'Asia/Manila')::date+col.days,'YYYY-MM-DD')),caller); END IF;
 END LOOP;
 IF p_type='main' THEN
  UPDATE public.work_boards SET board_type='main' WHERE id=bid;
  PERFORM private.wm_board_main_sync_v1(bid,NULL);
 END IF;
 RETURN bid;
END $function$;

-- ----------------------------------------------------- inline @mentions
CREATE OR REPLACE FUNCTION private.wm_board_update_rich_node_v1(p_node jsonb, p_depth integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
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
   WHEN kind='mention' THEN ARRAY['id','label']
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
 -- CP-BOARD-UPDATES-11: an inline mention stores who was mentioned. The label is
 -- display text only; recipients are always resolved against board access.
 IF kind='mention' THEN
  IF p_node ? 'text' OR p_node ? 'marks' OR p_node ? 'content'
   OR jsonb_typeof(attrs->'id') IS DISTINCT FROM 'string'
   OR attrs->>'id' !~ '^(board|item|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$'
   OR jsonb_typeof(attrs->'label') IS DISTINCT FROM 'string' OR char_length(attrs->>'label') NOT BETWEEN 1 AND 240 OR attrs->>'label' ~ '[[:cntrl:]]'
   OR attrs->>'label' IS DISTINCT FROM btrim(attrs->>'label')
   THEN RAISE EXCEPTION 'Invalid inline mention' USING ERRCODE='22023'; END IF;
  RETURN jsonb_build_object('text','@'||(attrs->>'label'),'nodes',1);
 END IF;
 IF kind='text' THEN
  IF p_node ? 'content' OR jsonb_typeof(p_node->'text') IS DISTINCT FROM 'string' OR p_node->>'text'='' THEN RAISE EXCEPTION 'Invalid rich text' USING ERRCODE='22023'; END IF;
  IF p_node ? 'marks' THEN
   IF jsonb_typeof(p_node->'marks') IS DISTINCT FROM 'array' OR jsonb_array_length(p_node->'marks')>9 THEN RAISE EXCEPTION 'Invalid formatting marks' USING ERRCODE='22023'; END IF;
   FOR mark IN SELECT value FROM jsonb_array_elements(p_node->'marks') LOOP
    IF NOT private.wm_board_update_rich_keys_v1(mark,ARRAY['type','attrs']) OR jsonb_typeof(mark->'type') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid mark' USING ERRCODE='22023'; END IF;
    mark_type:=mark->>'type';
    IF mark_type=ANY(seen) THEN RAISE EXCEPTION 'Duplicate mark' USING ERRCODE='22023'; END IF;
    seen:=array_append(seen,mark_type);
    IF mark_type IN ('bold','italic','underline','strike','code') THEN
     IF mark ? 'attrs' THEN RAISE EXCEPTION 'Unexpected mark attributes' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='textColor' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['color']) OR jsonb_typeof(mark->'attrs'->'color') IS DISTINCT FROM 'string' OR mark->'attrs'->>'color' NOT IN ('gray','red','orange','green','blue','purple') THEN RAISE EXCEPTION 'Invalid text color' USING ERRCODE='22023'; END IF;
    ELSIF mark_type='highlight' THEN
     IF NOT private.wm_board_update_rich_keys_v1(mark->'attrs',ARRAY['color']) OR jsonb_typeof(mark->'attrs'->'color') IS DISTINCT FROM 'string' OR mark->'attrs'->>'color' NOT IN ('#000000','#ffffff','#11dd80','#00c875','#00a359','#207245','#ff642e','#ff7575','#f65f7c','#f74875','#df2f4a','#ff3e59','#fb275d','#ff007f','#ff5ac4','#f279f2','#9d50dd','#893dc5','#784bd1','#595ad4','#597bfc','#579bfc','#2ea2e9','#00cff4','#00a9ff','#0085ff','#0071d9','#2a5699','#575c96','#5d6387','#757575','#9699a6','#d8d8d8','#ffcb00','#fcb800','#e4901c','#fdab3d','#cab641') THEN RAISE EXCEPTION 'Invalid highlight color' USING ERRCODE='22023'; END IF;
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
  WHEN kind IN ('paragraph','heading') THEN ARRAY['text','hardBreak','attachmentImage','mention']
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
END $function$;

-- Only people who can open the board can be mentioned on it.
CREATE OR REPLACE FUNCTION private.wm_board_update_mention_people_v1(p_board_id uuid)
 RETURNS TABLE(id uuid, label text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT m.user_id,coalesce(nullif(btrim(p.display_name),''),'Board member')
 FROM public.work_board_members m JOIN public.work_boards b ON b.id=m.board_id
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=b.workspace_id AND w.active
 WHERE m.board_id=p_board_id AND m.role IN ('owner','editor','viewer') AND m.user_id<>auth.uid();
$function$;

CREATE OR REPLACE FUNCTION private.wm_board_update_mentions_commit_v1(p_board_id uuid, p_update_id bigint, p_reply_id uuid, p_recipients uuid[], p_replay boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE existing uuid[]; desired uuid[];
BEGIN
 IF p_recipients IS NULL OR cardinality(p_recipients) NOT BETWEEN 1 AND 500 OR array_position(p_recipients,NULL) IS NOT NULL
 OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) AS t(x))
 THEN RAISE EXCEPTION 'Invalid mention recipients' USING ERRCODE='22023'; END IF;
 SELECT array_agg(x ORDER BY x) INTO desired FROM unnest(p_recipients) AS t(x);
 IF p_replay THEN
  SELECT coalesce(array_agg(recipient_id ORDER BY recipient_id),'{}'::uuid[]) INTO existing FROM private.wm_board_update_mentions_v1
   WHERE update_id=p_update_id AND reply_id IS NOT DISTINCT FROM p_reply_id;
  IF existing IS DISTINCT FROM desired THEN RAISE EXCEPTION 'Mention request already used with different recipients' USING ERRCODE='40001'; END IF;
 ELSE
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(desired))<>cardinality(desired)
   THEN RAISE EXCEPTION 'Mention recipient is not an active Board member' USING ERRCODE='42501'; END IF;
  INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
   SELECT p_update_id,p_reply_id,id,label,auth.uid() FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(desired);
 END IF;
 RETURN private.wm_board_update_mentions_rows_v1(p_update_id,p_reply_id);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_update_reply_rich_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint, p_request_id uuid, p_body text, p_rich_content jsonb, p_files jsonb, p_recipients uuid[], p_teams uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); r private.wm_board_update_replies_v1%ROWTYPE; cleaned text;
 f jsonb; object_row storage.objects%ROWTYPE; path text; name text; mime text; size_bytes bigint; fingerprint text;
 paths text[]:='{}'; expected jsonb; linked jsonb; fid uuid; updated_files integer; replay boolean; ids uuid[]; team_ids uuid[]; direct_ids uuid[]; teams jsonb; selection jsonb;
BEGIN
 IF p_update_id IS NULL OR p_request_id IS NULL OR jsonb_typeof(p_files) IS DISTINCT FROM 'array' OR jsonb_array_length(p_files)>20
 OR p_recipients IS NULL OR cardinality(p_recipients)>500 OR array_position(p_recipients,NULL) IS NOT NULL
 OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) t(x))
 OR p_teams IS NULL OR cardinality(p_teams)>50 OR array_position(p_teams,NULL) IS NOT NULL OR cardinality(p_teams)<>(SELECT count(DISTINCT x) FROM unnest(p_teams) t(x))
 THEN RAISE EXCEPTION 'Invalid reply' USING ERRCODE='22023'; END IF;
 IF p_rich_content IS NOT NULL THEN
  cleaned:=private.wm_board_update_rich_body_v1(p_rich_content);
  IF p_body IS DISTINCT FROM cleaned THEN RAISE EXCEPTION 'Formatted reply and body differ' USING ERRCODE='22023'; END IF;
 ELSE
  cleaned:=btrim(coalesce(p_body,''));
  IF cleaned !~ '[^[:space:]]' AND jsonb_array_length(p_files)>0 THEN cleaned:='Attached files ('||jsonb_array_length(p_files)::text||')'; END IF;
 END IF;
 IF cleaned !~ '[^[:space:]]' OR char_length(cleaned)>46000 THEN RAISE EXCEPTION 'Reply must contain 1-46000 characters or attachments' USING ERRCODE='22023'; END IF;
 -- Validate all receipt metadata before locking or writing. Names are immutable.
 FOR f IN SELECT value FROM jsonb_array_elements(p_files) LOOP
  IF NOT private.wm_board_update_rich_keys_v1(f,ARRAY['storagePath','fileName','mimeType','sizeBytes','sha256'])
   OR jsonb_typeof(f->'storagePath') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'fileName') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'mimeType') IS DISTINCT FROM 'string'
   OR jsonb_typeof(f->'sizeBytes') IS DISTINCT FROM 'number'
   OR jsonb_typeof(f->'sha256') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid attachment receipt' USING ERRCODE='22023'; END IF;
  path:=f->>'storagePath';name:=f->>'fileName';mime:=f->>'mimeType';fingerprint:=f->>'sha256';
  IF path !~ ('^'||p_board_id::text||'/'||p_item_id::text||'/update-'||p_request_id::text||'-[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
   OR path=ANY(paths) OR char_length(name) NOT BETWEEN 1 AND 240 OR name IS DISTINCT FROM btrim(name) OR name ~ '[[:cntrl:]]'
   OR char_length(mime)>160 OR mime !~ '^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$'
   OR f->>'sizeBytes' !~ '^(0|[1-9][0-9]{0,7})$'
   OR fingerprint !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid attachment receipt' USING ERRCODE='22023'; END IF;
  size_bytes:=(f->>'sizeBytes')::bigint;
  IF size_bytes>20971520 THEN RAISE EXCEPTION 'Files must be 20 MB or smaller' USING ERRCODE='22023'; END IF;
  paths:=array_append(paths,path);
 END LOOP;
 SELECT coalesce(jsonb_agg(value ORDER BY value->>'storagePath'),'[]'::jsonb) INTO expected FROM jsonb_array_elements(p_files);

 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,p_update_id,'edit');
 SELECT * INTO r FROM private.wm_board_update_replies_v1 WHERE update_id=p_update_id AND author_id=actor AND request_id=p_request_id FOR UPDATE;
 replay:=FOUND;
 SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO direct_ids FROM unnest(p_recipients) t(x);
 SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO team_ids FROM unnest(p_teams) t(x);
 IF replay THEN
  SELECT coalesce(jsonb_agg(value-'id' ORDER BY value->>'storagePath'),'[]'::jsonb) INTO linked FROM jsonb_array_elements(private.wm_board_reply_attachment_rows_v1(p_board_id,p_item_id,r.id));
  SELECT coalesce(array_agg(recipient_id ORDER BY recipient_id),'{}'::uuid[]) INTO ids FROM private.wm_board_update_mentions_v1 WHERE update_id=p_update_id AND reply_id=r.id;
  IF r.body IS DISTINCT FROM cleaned OR r.rich_content IS DISTINCT FROM p_rich_content OR linked IS DISTINCT FROM expected
   OR (r.mention_selection IS NULL AND (cardinality(team_ids)<>0 OR ids IS DISTINCT FROM direct_ids))
   OR (r.mention_selection IS NOT NULL AND (r.mention_selection->'people' IS DISTINCT FROM to_jsonb(direct_ids) OR r.mention_selection->'teamIds' IS DISTINCT FROM to_jsonb(team_ids)))
   THEN RAISE EXCEPTION 'Reply request already used with different content' USING ERRCODE='40001'; END IF;
 ELSE
  -- Validate actual signed Storage ownership, object size and MIME; no arbitrary existing files.
  FOR f IN SELECT value FROM jsonb_array_elements(expected) LOOP
   path:=f->>'storagePath';mime:=f->>'mimeType';size_bytes:=(f->>'sizeBytes')::bigint;
   SELECT o.* INTO object_row FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.name=path FOR SHARE;
   IF NOT FOUND OR object_row.owner_id IS DISTINCT FROM actor::text
    OR coalesce(object_row.metadata->>'mimetype','')<>mime OR coalesce(object_row.metadata->>'size','') !~ '^[0-9]{1,12}$'
    OR (object_row.metadata->>'size')::bigint<>size_bytes THEN RAISE EXCEPTION 'Uploaded attachment is missing or differs from declared metadata' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT 1 FROM public.work_board_item_files WHERE storage_path=path) THEN RAISE EXCEPTION 'Attachment already registered to an update or item' USING ERRCODE='23505'; END IF;
  END LOOP;

  -- Team membership never grants Board access. Only eligible existing Board
  -- members receive a mention. Resolve recipients once at commit, then retain
  -- the exact original selection and labels for lost-response replay.
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(direct_ids))<>cardinality(direct_ids)
   THEN RAISE EXCEPTION 'Mention recipient unavailable' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'label',t.name) ORDER BY t.id),'[]'::jsonb) INTO teams
  FROM private.apsyntra_org_teams t JOIN public.work_boards b ON b.workspace_id=t.workspace_id AND b.id=p_board_id
  WHERE t.id=ANY(team_ids) AND EXISTS(SELECT 1 FROM private.apsyntra_org_team_members tm JOIN private.wm_board_update_mention_people_v1(p_board_id) p ON p.id=tm.user_id WHERE tm.team_id=t.id AND tm.workspace_id=t.workspace_id);
  IF jsonb_array_length(teams)<>cardinality(team_ids) THEN RAISE EXCEPTION 'Mention team unavailable' USING ERRCODE='42501'; END IF;
  SELECT coalesce(array_agg(id ORDER BY id),'{}'::uuid[]) INTO ids FROM (
   SELECT unnest(direct_ids) id UNION SELECT tm.user_id FROM private.apsyntra_org_team_members tm
   JOIN public.work_boards b ON b.id=p_board_id AND b.workspace_id=tm.workspace_id
   JOIN private.wm_board_update_mention_people_v1(p_board_id) p ON p.id=tm.user_id WHERE tm.team_id=ANY(team_ids)) q;
  IF cardinality(ids)>500 THEN RAISE EXCEPTION 'Mention at most 500 eligible recipients' USING ERRCODE='22023'; END IF;
  selection:=jsonb_build_object('people',to_jsonb(direct_ids),'teamIds',to_jsonb(team_ids),'teams',teams);
  INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,rich_content,mention_selection)
   VALUES(p_update_id,actor,cleaned,p_request_id,p_rich_content,selection) RETURNING * INTO r;
  FOR f IN SELECT value FROM jsonb_array_elements(expected) LOOP
   fid:=public.wm_register_board_item_file(p_item_id,f->>'storagePath',f->>'fileName',f->>'mimeType',(f->>'sizeBytes')::bigint);
   UPDATE public.work_board_item_files SET reply_id=r.id,attachment_sha256=f->>'sha256'
    WHERE id=fid AND board_id=p_board_id AND item_id=p_item_id AND created_by=actor AND storage_path=f->>'storagePath' AND update_id IS NULL AND reply_id IS NULL;
   GET DIAGNOSTICS updated_files=ROW_COUNT;
   IF updated_files<>1 THEN RAISE EXCEPTION 'Reply attachment registration scope changed' USING ERRCODE='40001'; END IF;
  END LOOP;
  IF cardinality(ids)>0 THEN PERFORM private.wm_board_update_mentions_commit_v1(p_board_id,p_update_id,r.id,ids,false); END IF;
  PERFORM public.work_board_log(p_board_id,'item.update_reply_added','Reply posted','item',p_item_id::text,jsonb_build_object('update_id',p_update_id,'reply_id',r.id,'attachments',jsonb_array_length(expected)));
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'updateId',p_update_id::text,'reply',private.wm_board_rich_reply_row_v1(p_board_id,p_item_id,r),
  'social',private.wm_board_update_social_summary_v1(p_update_id));
END $function$;

-- People who follow one item: chosen members, its creator and its assignee,
-- unless they asked not to be.
CREATE OR REPLACE FUNCTION private.wm_board_item_member_ids_v1(p_board_id uuid,p_item_id uuid)
RETURNS TABLE(id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT m.user_id FROM public.work_board_members m
 JOIN public.work_boards b ON b.id=m.board_id
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=b.workspace_id AND w.active
 JOIN public.work_board_items i ON i.id=p_item_id AND i.board_id=b.id
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f ON f.item_id=i.id AND f.actor_id=m.user_id
 WHERE m.board_id=p_board_id AND coalesce(f.subscribed,m.user_id=i.created_by OR m.user_id=i.assignee_id,false);
$function$;

-- After an edit, mention people newly named in the text and drop removed ones.
CREATE OR REPLACE FUNCTION private.wm_board_update_mentions_from_doc_v1(u public.work_board_item_updates)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE named text[];
BEGIN
 IF u.rich_content IS NULL THEN RETURN; END IF;
 SELECT coalesce(array_agg(DISTINCT x#>>'{}'),'{}') INTO named
 FROM jsonb_path_query(u.rich_content,'strict $.document.** ? (@.type == "mention").attrs.id',silent => true) x;
 -- Updates written before inline mentions keep their original recipients.
 IF cardinality(named)=0 THEN RETURN; END IF;
 WITH wanted AS (
  SELECT p.id,p.label FROM private.wm_board_update_mention_people_v1(u.board_id) p
  WHERE 'board'=ANY(named) OR p.id::text=ANY(named)
   OR ('item'=ANY(named) AND EXISTS(SELECT 1 FROM private.wm_board_item_member_ids_v1(u.board_id,u.item_id) i WHERE i.id=p.id))
 ), removed AS (
  DELETE FROM private.wm_board_update_mentions_v1 m WHERE m.update_id=u.id AND m.reply_id IS NULL
   AND NOT EXISTS(SELECT 1 FROM wanted w WHERE w.id=m.recipient_id) RETURNING m.id
 )
 INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
 SELECT u.id,NULL,w.id,w.label,u.created_by FROM wanted w
 ON CONFLICT (update_id,reply_id,recipient_id) DO NOTHING;
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_update_manage_v1(p_board_id uuid, p_item_id uuid, p_update_id bigint, p_action text, p_expected_updated_at timestamp with time zone, p_body text, p_rich_content jsonb, p_desired boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u public.work_board_item_updates%ROWTYPE; cleaned text; updated boolean:=false; capability text;
BEGIN
 IF p_update_id IS NULL OR p_update_id<=0 OR p_action IS NULL OR p_action NOT IN ('edit','delete','pin','bookmark') THEN RAISE EXCEPTION 'Invalid update action' USING ERRCODE='22023'; END IF;
 capability:=CASE WHEN p_action='bookmark' THEN 'view' ELSE 'edit' END;
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,capability);
 SELECT * INTO u FROM public.work_board_item_updates WHERE id=p_update_id AND board_id=p_board_id AND item_id=p_item_id FOR UPDATE;
 IF NOT FOUND THEN
  IF p_action='delete' AND EXISTS(SELECT 1 FROM private.wm_board_update_deleted_v1 WHERE update_id=p_update_id AND board_id=p_board_id AND item_id=p_item_id AND deleted_by=auth.uid()) THEN
   RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',p_update_id::text,'deleted',true);
  END IF;
  RAISE EXCEPTION 'Update unavailable' USING ERRCODE='42501';
 END IF;
 IF p_action='edit' THEN
  IF u.created_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Only the update author can edit text' USING ERRCODE='42501'; END IF;
  cleaned:=btrim(coalesce(p_body,''));
  IF p_rich_content IS NOT NULL THEN
   IF private.wm_board_update_rich_body_v1(p_rich_content) IS DISTINCT FROM p_body THEN RAISE EXCEPTION 'Formatted update and body differ' USING ERRCODE='22023'; END IF;
   cleaned:=p_body;
  END IF;
  IF cleaned !~ '[^[:space:]]' OR char_length(cleaned)>46000 THEN RAISE EXCEPTION 'Update must contain 1-46000 characters' USING ERRCODE='22023'; END IF;
  IF u.body IS DISTINCT FROM cleaned OR u.rich_content IS DISTINCT FROM p_rich_content THEN
   IF u.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Update changed; reopen before retrying' USING ERRCODE='40001'; END IF;
   UPDATE public.work_board_item_updates SET body=cleaned,rich_content=p_rich_content,updated_at=clock_timestamp() WHERE id=u.id RETURNING * INTO u;
   -- People added to the text while editing are mentioned too.
   PERFORM private.wm_board_update_mentions_from_doc_v1(u);
   updated:=true;
  END IF;
 ELSIF p_action='delete' THEN
  IF u.created_by IS DISTINCT FROM auth.uid() AND public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Only the update author or board owner can delete this update' USING ERRCODE='42501'; END IF;
  IF u.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Update changed; reopen before retrying' USING ERRCODE='40001'; END IF;
  INSERT INTO private.wm_board_update_deleted_v1(update_id,board_id,item_id,author_id,deleted_by,client_request_id) VALUES(u.id,p_board_id,p_item_id,u.created_by,auth.uid(),u.client_request_id);
  -- The established delete logs once and enforces author/manager ownership.
  -- Its SET NULL file FK retains the registered item file and Storage bytes.
  PERFORM public.wm_delete_board_item_update(u.id);
  RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'id',u.id::text,'deleted',true);
 ELSIF p_action='pin' THEN
  IF p_desired IS NULL THEN RAISE EXCEPTION 'Invalid pin state' USING ERRCODE='22023'; END IF;
  IF p_desired IS DISTINCT FROM (u.pinned_at IS NOT NULL) THEN
   IF p_desired THEN UPDATE public.work_board_item_updates SET pinned_at=NULL WHERE board_id=p_board_id AND item_id=p_item_id AND pinned_at IS NOT NULL; END IF;
   UPDATE public.work_board_item_updates SET pinned_at=CASE WHEN p_desired THEN clock_timestamp() ELSE NULL END WHERE id=u.id RETURNING * INTO u;
   updated:=true;
  END IF;
 ELSE
  IF p_desired IS NULL THEN RAISE EXCEPTION 'Invalid bookmark state' USING ERRCODE='22023'; END IF;
  IF p_desired THEN INSERT INTO private.wm_board_update_bookmarks_v1(update_id,actor_id) VALUES(u.id,auth.uid()) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM private.wm_board_update_bookmarks_v1 WHERE update_id=u.id AND actor_id=auth.uid(); END IF;
 END IF;
 IF updated THEN
  UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=auth.uid() WHERE id=p_board_id;
  PERFORM public.work_board_log(p_board_id,CASE WHEN p_action='edit' THEN 'item.update_edited' ELSE 'item.update_pin_changed' END,CASE WHEN p_action='edit' THEN 'Update edited' ELSE 'Update pin changed' END,'item',p_item_id::text,jsonb_build_object('update_id',u.id,'pinned',u.pinned_at IS NOT NULL));
 END IF;
 RETURN private.wm_board_update_managed_row_v1(u,private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,public.work_board_access(p_board_id,'manage') IS TRUE);
END $function$;

-- Everyone a person can mention on this board, with job title and picture path.
CREATE OR REPLACE FUNCTION public.wm_board_mention_directory_v2(p_board_id uuid,p_item_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE people jsonb; members jsonb;
BEGIN
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'view') THEN RAISE EXCEPTION 'Mention directory denied' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'label',coalesce(nullif(btrim(p.display_name),''),'Board member'),
   'title',coalesce(nullif(btrim(j.job_title),''),''),'avatarPath',p.avatar_path,'self',m.user_id=auth.uid())
   ORDER BY lower(coalesce(nullif(btrim(p.display_name),''),'Board member')),m.user_id),'[]'::jsonb) INTO people
 FROM (SELECT x.* FROM public.work_board_members x WHERE x.board_id=p_board_id ORDER BY x.user_id LIMIT 500) m
 JOIN public.work_boards b ON b.id=m.board_id
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=b.workspace_id AND w.active
 LEFT JOIN private.apsyntra_employee_job_titles j ON j.workspace_id=b.workspace_id AND j.user_id=m.user_id;
 SELECT coalesce(jsonb_agg(i.id ORDER BY i.id),'[]'::jsonb) INTO members FROM private.wm_board_item_member_ids_v1(p_board_id,p_item_id) i;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'people',people,'itemMembers',members,
  'canEdit',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_item_member_set_v1(p_board_id uuid,p_item_id uuid,p_user_id uuid,p_member boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF p_user_id IS NULL OR p_member IS NULL THEN RAISE EXCEPTION 'Choose a person' USING ERRCODE='22023'; END IF;
 -- Viewers may follow or unfollow for themselves; editors manage the list.
 PERFORM private.wm_board_update_social_lock_v1(p_board_id,p_item_id,NULL,CASE WHEN p_user_id=auth.uid() THEN 'view' ELSE 'edit' END);
 IF p_member AND p_user_id<>auth.uid() AND NOT EXISTS(SELECT 1 FROM private.wm_board_update_mention_people_v1(p_board_id) p WHERE p.id=p_user_id) THEN
  RAISE EXCEPTION 'Only people with access to this board can follow its items' USING ERRCODE='42501'; END IF;
 INSERT INTO private.wm_board_item_feed_preferences_v1(actor_id,item_id,subscribed) VALUES(p_user_id,p_item_id,p_member)
 ON CONFLICT(actor_id,item_id) DO UPDATE SET subscribed=excluded.subscribed;
 IF p_user_id<>auth.uid() THEN
  PERFORM public.work_board_log(p_board_id,CASE WHEN p_member THEN 'item.member_added' ELSE 'item.member_removed' END,
   CASE WHEN p_member THEN 'Item member added' ELSE 'Item member removed' END,'item',p_item_id::text,jsonb_build_object('user_id',p_user_id));
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,'userId',p_user_id,'member',p_member,
  'itemMembers',(SELECT coalesce(jsonb_agg(i.id ORDER BY i.id),'[]'::jsonb) FROM private.wm_board_item_member_ids_v1(p_board_id,p_item_id) i));
END $function$;

-- ----------------------------------------------- row badge with checklist
CREATE OR REPLACE FUNCTION public.wm_board_item_update_counts_v1(p_board_id uuid, p_item_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE rows jsonb;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 IF p_item_ids IS NULL OR cardinality(p_item_ids) NOT BETWEEN 1 AND 500
    OR array_position(p_item_ids,NULL) IS NOT NULL
    OR cardinality(p_item_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_item_ids) AS ids(id)) THEN
  RAISE EXCEPTION 'Invalid item count batch' USING ERRCODE='22023';
 END IF;
 IF (SELECT count(*) FROM public.work_board_items i
     WHERE i.board_id=p_board_id AND i.id=ANY(p_item_ids) AND i.archived_at IS NULL
       AND NOT private.wm_r143c_hidden_v1(i.group_id))<>cardinality(p_item_ids) THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_agg(jsonb_build_object('itemId',i.id,'count',c.total::text,'latestCreatedAt',c.latest,
  'checklist',jsonb_build_object('done',c.done,'total',c.tasks)) ORDER BY i.id) INTO rows
 FROM public.work_board_items i
 CROSS JOIN LATERAL (SELECT count(*) AS total,max(u.created_at) AS latest,
  coalesce(sum(t.done),0)::integer AS done,coalesce(sum(t.total),0)::integer AS tasks FROM public.work_board_item_updates u
  LEFT JOIN LATERAL (SELECT count(*) FILTER(WHERE (task->'attrs'->>'checked')='true') AS done,count(*) AS total
   FROM jsonb_path_query(u.rich_content,'strict $.document.** ? (@.type == "taskItem")',silent => true) AS task) t ON u.rich_content IS NOT NULL
  WHERE u.board_id=p_board_id AND u.item_id=i.id) c
 WHERE i.board_id=p_board_id AND i.id=ANY(p_item_ids);
 RETURN jsonb_build_object('boardId',p_board_id,'counts',rows);
END $function$;

-- ------------------------------------------------------- board discussion
-- The board-level chat behind the header's chat icon. Posts belong to a board,
-- not to an item; the read shapes match item updates so one panel shows both.
CREATE TABLE IF NOT EXISTS private.wm_board_discussion_posts_v1 (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 46000),
 rich_content jsonb,
 request_id uuid NOT NULL,
 pinned_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE (author_id,request_id)
);
CREATE INDEX IF NOT EXISTS wm_board_discussion_posts_board_idx ON private.wm_board_discussion_posts_v1(board_id,created_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS private.wm_board_discussion_replies_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 post_id bigint NOT NULL REFERENCES private.wm_board_discussion_posts_v1(id) ON DELETE CASCADE,
 author_id uuid NOT NULL,
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 46000),
 rich_content jsonb,
 request_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE (author_id,request_id)
);
CREATE INDEX IF NOT EXISTS wm_board_discussion_replies_post_idx ON private.wm_board_discussion_replies_v1(post_id,created_at,id);
CREATE TABLE IF NOT EXISTS private.wm_board_discussion_marks_v1 (
 post_id bigint NOT NULL REFERENCES private.wm_board_discussion_posts_v1(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL,
 seen_at timestamptz,
 reaction text CHECK (reaction IN ('like','love','celebrate','support','insightful','eyes')),
 PRIMARY KEY (post_id,actor_id)
);
CREATE TABLE IF NOT EXISTS private.wm_board_discussion_mentions_v1 (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 post_id bigint NOT NULL REFERENCES private.wm_board_discussion_posts_v1(id) ON DELETE CASCADE,
 reply_id uuid REFERENCES private.wm_board_discussion_replies_v1(id) ON DELETE CASCADE,
 recipient_id uuid NOT NULL,
 label text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 read_at timestamptz,
 UNIQUE NULLS NOT DISTINCT (post_id,reply_id,recipient_id)
);
CREATE INDEX IF NOT EXISTS wm_board_discussion_mentions_recipient_idx ON private.wm_board_discussion_mentions_v1(recipient_id,created_at DESC);
ALTER TABLE private.wm_board_discussion_posts_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_discussion_replies_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_discussion_marks_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_discussion_mentions_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_discussion_posts_v1,private.wm_board_discussion_replies_v1,
 private.wm_board_discussion_marks_v1,private.wm_board_discussion_mentions_v1 FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_discussion_social_v1(p_post bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT jsonb_build_object('replyCount',(SELECT count(*) FROM private.wm_board_discussion_replies_v1 WHERE post_id=p_post),
  'reactions',coalesce((SELECT jsonb_object_agg(r.reaction,r.n) FROM (SELECT reaction,count(*) AS n FROM private.wm_board_discussion_marks_v1
    WHERE post_id=p_post AND reaction IS NOT NULL GROUP BY reaction) r),'{}'::jsonb),
  'myReaction',(SELECT reaction FROM private.wm_board_discussion_marks_v1 WHERE post_id=p_post AND actor_id=auth.uid()),
  'seenCount',(SELECT count(*) FROM private.wm_board_discussion_marks_v1 WHERE post_id=p_post AND seen_at IS NOT NULL),
  'seenByMe',EXISTS(SELECT 1 FROM private.wm_board_discussion_marks_v1 WHERE post_id=p_post AND actor_id=auth.uid() AND seen_at IS NOT NULL));
$function$;
CREATE OR REPLACE FUNCTION private.wm_board_discussion_people_v1(p_post bigint,p_reply uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',recipient_id,'label',label) ORDER BY recipient_id),'[]'::jsonb)
 FROM private.wm_board_discussion_mentions_v1 WHERE post_id=p_post AND reply_id IS NOT DISTINCT FROM p_reply;
$function$;
CREATE OR REPLACE FUNCTION private.wm_board_discussion_row_v1(p private.wm_board_discussion_posts_v1)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT jsonb_build_object('boardId',p.board_id,'itemId',p.board_id,'id',p.id::text,'body',p.body,'authorId',p.author_id,
  'createdAt',p.created_at,'updatedAt',p.updated_at,'richContent',p.rich_content,'attachments','[]'::jsonb,
  'social',private.wm_board_discussion_social_v1(p.id),'mentions',private.wm_board_discussion_people_v1(p.id,NULL),
  'management',jsonb_build_object('pinned',p.pinned_at IS NOT NULL,'bookmarked',false,
   'canEdit',p.author_id=auth.uid() AND private.wm_r142_ordinary_board_v1(p.board_id,'edit') IS TRUE,
   'canDelete',private.wm_r142_ordinary_board_v1(p.board_id,CASE WHEN p.author_id=auth.uid() THEN 'edit' ELSE 'manage' END) IS TRUE,
   'canPin',private.wm_r142_ordinary_board_v1(p.board_id,'edit') IS TRUE));
$function$;
CREATE OR REPLACE FUNCTION private.wm_board_discussion_reply_row_v1(p private.wm_board_discussion_replies_v1)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
 SELECT jsonb_build_object('id',p.id,'authorId',p.author_id,'body',p.body,'createdAt',p.created_at,'richContent',p.rich_content,
  'attachments','[]'::jsonb,'mentions',private.wm_board_discussion_people_v1(p.post_id,p.id),'teams','[]'::jsonb);
$function$;
-- Validates the text, and the formatted copy of it when there is one.
CREATE OR REPLACE FUNCTION private.wm_board_discussion_text_v1(p_body text,p_rich jsonb)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path TO '' AS $function$
DECLARE cleaned text:=btrim(coalesce(p_body,''));
BEGIN
 IF p_rich IS NOT NULL THEN
  IF private.wm_board_update_rich_body_v1(p_rich) IS DISTINCT FROM p_body THEN RAISE EXCEPTION 'Formatted post and body differ' USING ERRCODE='22023'; END IF;
  -- Discussion has no attachments, so an inline image has nothing to point to.
  IF jsonb_path_exists(p_rich,'strict $.document.** ? (@.type == "attachmentImage")',silent => true) THEN RAISE EXCEPTION 'Images are not available in Board Discussion' USING ERRCODE='22023'; END IF;
  cleaned:=p_body;
 END IF;
 IF cleaned !~ '[^[:space:]]' OR char_length(cleaned)>46000 THEN RAISE EXCEPTION 'Post must contain 1-46000 characters' USING ERRCODE='22023'; END IF;
 RETURN cleaned;
END $function$;
-- "item" has no meaning for a whole board, so it counts as everyone here.
CREATE OR REPLACE FUNCTION private.wm_board_discussion_mention_v1(p_board uuid,p_post bigint,p_reply uuid,p_rich jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE named text[];
BEGIN
 SELECT coalesce(array_agg(DISTINCT x#>>'{}'),'{}') INTO named
 FROM jsonb_path_query(p_rich,'strict $.document.** ? (@.type == "mention").attrs.id',silent => true) x;
 DELETE FROM private.wm_board_discussion_mentions_v1 m WHERE m.post_id=p_post AND m.reply_id IS NOT DISTINCT FROM p_reply
  AND NOT ('board'=ANY(named) OR 'item'=ANY(named) OR m.recipient_id::text=ANY(named));
 INSERT INTO private.wm_board_discussion_mentions_v1(post_id,reply_id,recipient_id,label)
 SELECT p_post,p_reply,p.id,p.label FROM private.wm_board_update_mention_people_v1(p_board) p
 WHERE 'board'=ANY(named) OR 'item'=ANY(named) OR p.id::text=ANY(named)
 ON CONFLICT (post_id,reply_id,recipient_id) DO NOTHING;
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_discussion_read_v1(p_board_id uuid,p_before_at timestamptz DEFAULT NULL,p_before_id bigint DEFAULT NULL,p_post_id bigint DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE rows jsonb; more boolean; pinned jsonb; people jsonb; can_post boolean;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Board Discussion denied' USING ERRCODE='42501'; END IF;
 IF (p_before_at IS NULL)<>(p_before_id IS NULL) OR p_before_id<=0 THEN RAISE EXCEPTION 'Invalid discussion cursor' USING ERRCODE='22023'; END IF;
 can_post:=private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE;
 IF p_post_id IS NOT NULL THEN
  SELECT private.wm_board_discussion_row_v1(p) INTO rows FROM private.wm_board_discussion_posts_v1 p WHERE p.id=p_post_id AND p.board_id=p_board_id;
  IF rows IS NULL THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE='42501'; END IF;
  RETURN rows;
 END IF;
 WITH page AS (SELECT p AS post,p.created_at,p.id,row_number() OVER (ORDER BY p.created_at DESC,p.id DESC) AS n
  FROM private.wm_board_discussion_posts_v1 p WHERE p.board_id=p_board_id AND (p_before_at IS NULL OR (p.created_at,p.id)<(p_before_at,p_before_id))
  ORDER BY p.created_at DESC,p.id DESC LIMIT 51)
 SELECT coalesce(jsonb_agg(private.wm_board_discussion_row_v1(post) ORDER BY created_at DESC,id DESC) FILTER (WHERE n<=50),'[]'::jsonb),count(*)>50 INTO rows,more FROM page;
 IF p_before_id IS NULL THEN
  SELECT private.wm_board_discussion_row_v1(p) INTO pinned FROM private.wm_board_discussion_posts_v1 p WHERE p.board_id=p_board_id AND p.pinned_at IS NOT NULL ORDER BY p.pinned_at DESC LIMIT 1;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'label',coalesce(nullif(btrim(p.display_name),''),'Board member'),
   'title',coalesce(nullif(btrim(j.job_title),''),''),'avatarPath',p.avatar_path,'self',m.user_id=auth.uid())
   ORDER BY lower(coalesce(nullif(btrim(p.display_name),''),'Board member')),m.user_id),'[]'::jsonb) INTO people
 FROM (SELECT x.* FROM public.work_board_members x WHERE x.board_id=p_board_id ORDER BY x.user_id LIMIT 500) m
 JOIN public.work_boards b ON b.id=m.board_id
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=b.workspace_id AND w.active
 LEFT JOIN private.apsyntra_employee_job_titles j ON j.workspace_id=b.workspace_id AND j.user_id=m.user_id;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_board_id,'richEnabled',true,'attachmentsEnabled',true,'socialEnabled',true,
  'mentionsEnabled',true,'managementEnabled',true,'savedOnly',false,'canPost',can_post,'hasMore',more,
  'totalCount',(SELECT count(*)::text FROM private.wm_board_discussion_posts_v1 WHERE board_id=p_board_id),'updates',rows,'pinnedUpdate',pinned,
  'directory',jsonb_build_object('people',people,'itemMembers','[]'::jsonb,'canEdit',can_post));
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_discussion_thread_v1(p_board_id uuid,p_post_id bigint,p_after_at timestamptz DEFAULT NULL,p_after_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE rows jsonb; more boolean;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE
  OR NOT EXISTS(SELECT 1 FROM private.wm_board_discussion_posts_v1 WHERE id=p_post_id AND board_id=p_board_id) THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE='42501'; END IF;
 WITH page AS (SELECT r AS reply,r.created_at,r.id,row_number() OVER (ORDER BY r.created_at,r.id) AS n
  FROM private.wm_board_discussion_replies_v1 r WHERE r.post_id=p_post_id AND (p_after_at IS NULL OR (r.created_at,r.id)>(p_after_at,p_after_id))
  ORDER BY r.created_at,r.id LIMIT 51)
 SELECT coalesce(jsonb_agg(private.wm_board_discussion_reply_row_v1(reply) ORDER BY created_at,id) FILTER (WHERE n<=50),'[]'::jsonb),count(*)>50 INTO rows,more FROM page;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_board_id,'updateId',p_post_id::text,'replies',rows,'hasMore',more,
  'social',private.wm_board_discussion_social_v1(p_post_id),'richRepliesEnabled',true);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_discussion_post_v1(p_board_id uuid,p_post_id bigint,p_request_id uuid,p_body text,p_rich_content jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE actor uuid:=auth.uid(); cleaned text; post private.wm_board_discussion_posts_v1%ROWTYPE; reply private.wm_board_discussion_replies_v1%ROWTYPE;
BEGIN
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Invalid post' USING ERRCODE='22023'; END IF;
 cleaned:=private.wm_board_discussion_text_v1(p_body,p_rich_content);
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Board Discussion denied' USING ERRCODE='42501'; END IF;
 IF p_post_id IS NULL THEN
  SELECT * INTO post FROM private.wm_board_discussion_posts_v1 WHERE author_id=actor AND request_id=p_request_id;
  IF FOUND THEN
   IF post.board_id<>p_board_id OR post.body<>cleaned OR post.rich_content IS DISTINCT FROM p_rich_content THEN RAISE EXCEPTION 'Request already used' USING ERRCODE='40001'; END IF;
   RETURN private.wm_board_discussion_row_v1(post);
  END IF;
  INSERT INTO private.wm_board_discussion_posts_v1(board_id,author_id,body,rich_content,request_id) VALUES(p_board_id,actor,cleaned,p_rich_content,p_request_id) RETURNING * INTO post;
  PERFORM private.wm_board_discussion_mention_v1(p_board_id,post.id,NULL,p_rich_content);
  PERFORM public.work_board_log(p_board_id,'board.discussion_posted','Board Discussion post added','board',p_board_id::text,jsonb_build_object('post_id',post.id));
  RETURN private.wm_board_discussion_row_v1(post);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM private.wm_board_discussion_posts_v1 WHERE id=p_post_id AND board_id=p_board_id) THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE='42501'; END IF;
 SELECT * INTO reply FROM private.wm_board_discussion_replies_v1 WHERE author_id=actor AND request_id=p_request_id;
 IF FOUND THEN
  IF reply.post_id<>p_post_id OR reply.body<>cleaned OR reply.rich_content IS DISTINCT FROM p_rich_content THEN RAISE EXCEPTION 'Request already used' USING ERRCODE='40001'; END IF;
 ELSE
  INSERT INTO private.wm_board_discussion_replies_v1(post_id,author_id,body,rich_content,request_id) VALUES(p_post_id,actor,cleaned,p_rich_content,p_request_id) RETURNING * INTO reply;
  PERFORM private.wm_board_discussion_mention_v1(p_board_id,p_post_id,reply.id,p_rich_content);
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_board_id,'updateId',p_post_id::text,'reply',private.wm_board_discussion_reply_row_v1(reply),
  'social',private.wm_board_discussion_social_v1(p_post_id));
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_discussion_manage_v1(p_board_id uuid,p_post_id bigint,p_action text,p_expected_updated_at timestamptz DEFAULT NULL,
 p_body text DEFAULT NULL,p_rich_content jsonb DEFAULT NULL,p_desired boolean DEFAULT NULL,p_path integer[] DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE post private.wm_board_discussion_posts_v1%ROWTYPE; cleaned text; path text[]:=ARRAY['document']; idx integer; task jsonb;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('edit','delete','pin','check') THEN RAISE EXCEPTION 'Invalid post action' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 IF private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Board Discussion denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO post FROM private.wm_board_discussion_posts_v1 WHERE id=p_post_id AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE='42501'; END IF;
 IF p_action<>'pin' AND post.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Post changed; reopen before retrying' USING ERRCODE='40001'; END IF;
 IF p_action='edit' THEN
  IF post.author_id<>auth.uid() THEN RAISE EXCEPTION 'Only the author can edit this post' USING ERRCODE='42501'; END IF;
  cleaned:=private.wm_board_discussion_text_v1(p_body,p_rich_content);
  UPDATE private.wm_board_discussion_posts_v1 SET body=cleaned,rich_content=p_rich_content,updated_at=clock_timestamp() WHERE id=post.id RETURNING * INTO post;
  PERFORM private.wm_board_discussion_mention_v1(p_board_id,post.id,NULL,p_rich_content);
 ELSIF p_action='delete' THEN
  IF post.author_id<>auth.uid() AND public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Only the author or a board owner can delete this post' USING ERRCODE='42501'; END IF;
  DELETE FROM private.wm_board_discussion_posts_v1 WHERE id=post.id;
  PERFORM public.work_board_log(p_board_id,'board.discussion_deleted','Board Discussion post deleted','board',p_board_id::text,jsonb_build_object('post_id',post.id));
  RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_board_id,'id',post.id::text,'deleted',true);
 ELSIF p_action='pin' THEN
  IF p_desired IS NULL THEN RAISE EXCEPTION 'Invalid pin state' USING ERRCODE='22023'; END IF;
  IF p_desired THEN UPDATE private.wm_board_discussion_posts_v1 SET pinned_at=NULL WHERE board_id=p_board_id AND pinned_at IS NOT NULL AND id<>post.id; END IF;
  UPDATE private.wm_board_discussion_posts_v1 SET pinned_at=CASE WHEN p_desired THEN coalesce(pinned_at,clock_timestamp()) END WHERE id=post.id RETURNING * INTO post;
 ELSE
  IF p_desired IS NULL OR p_path IS NULL OR cardinality(p_path) NOT BETWEEN 1 AND 12 OR array_position(p_path,NULL) IS NOT NULL THEN RAISE EXCEPTION 'Invalid checklist target' USING ERRCODE='22023'; END IF;
  FOREACH idx IN ARRAY p_path LOOP
   IF idx<0 OR idx>1500 THEN RAISE EXCEPTION 'Invalid checklist target' USING ERRCODE='22023'; END IF;
   path:=path||ARRAY['content',idx::text];
  END LOOP;
  task:=post.rich_content#>path;
  IF task->>'type' IS DISTINCT FROM 'taskItem' THEN RAISE EXCEPTION 'Invalid checklist target' USING ERRCODE='22023'; END IF;
  UPDATE private.wm_board_discussion_posts_v1 SET rich_content=jsonb_set(rich_content,path||ARRAY['attrs','checked'],to_jsonb(p_desired),false),updated_at=clock_timestamp() WHERE id=post.id RETURNING * INTO post;
 END IF;
 RETURN private.wm_board_discussion_row_v1(post);
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_discussion_mark_v1(p_board_id uuid,p_post_ids bigint[],p_action text,p_reaction text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('seen','react') OR p_post_ids IS NULL OR cardinality(p_post_ids) NOT BETWEEN 1 AND 50 OR (p_action='react' AND cardinality(p_post_ids)<>1)
  OR (p_reaction IS NOT NULL AND p_reaction NOT IN ('like','love','celebrate','support','insightful','eyes')) THEN RAISE EXCEPTION 'Invalid discussion action' USING ERRCODE='22023'; END IF;
 IF private.wm_r142_ordinary_board_v1(p_board_id,CASE WHEN p_action='react' THEN 'edit' ELSE 'view' END) IS DISTINCT FROM TRUE
  OR (SELECT count(*) FROM private.wm_board_discussion_posts_v1 WHERE board_id=p_board_id AND id=ANY(p_post_ids))<>(SELECT count(DISTINCT x) FROM unnest(p_post_ids) t(x))
 THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE='42501'; END IF;
 IF p_action='react' THEN
  INSERT INTO private.wm_board_discussion_marks_v1(post_id,actor_id,reaction) VALUES(p_post_ids[1],auth.uid(),p_reaction)
  ON CONFLICT(post_id,actor_id) DO UPDATE SET reaction=excluded.reaction;
 ELSE
  INSERT INTO private.wm_board_discussion_marks_v1(post_id,actor_id,seen_at) SELECT DISTINCT x,auth.uid(),clock_timestamp() FROM unnest(p_post_ids) t(x)
  ON CONFLICT(post_id,actor_id) DO UPDATE SET seen_at=coalesce(wm_board_discussion_marks_v1.seen_at,excluded.seen_at);
  UPDATE private.wm_board_discussion_mentions_v1 SET read_at=clock_timestamp() WHERE recipient_id=auth.uid() AND read_at IS NULL AND post_id=ANY(p_post_ids);
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_board_id,'updates',(SELECT jsonb_agg(jsonb_build_object('id',x::text,'social',private.wm_board_discussion_social_v1(x))) FROM (SELECT DISTINCT unnest(p_post_ids) x) t));
END $function$;

-- Discussion mentions arrive in the same bell list. itemId equals boardId for them.
CREATE OR REPLACE FUNCTION public.wm_board_update_inbox_v3(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid();
 entries jsonb:='[]'::jsonb; unread bigint:=0; enabled boolean;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Mention inbox scope denied' USING ERRCODE='42501'; END IF;
 SELECT p.mentions_enabled INTO enabled FROM private.apsyntra_board_mention_preferences p
 WHERE p.workspace_id=p_workspace_id AND p.user_id=actor;
 IF coalesce(enabled,true) THEN
  WITH eligible AS (
   SELECT m.id,m.created_at,m.read_at,u.id::text AS update_id,u.board_id,u.item_id,m.reply_id,b.name,i.title,NULL::text AS body,NULL::uuid AS author_id,NULL::text AS author_name
   FROM private.wm_board_update_mentions_v1 m JOIN public.work_board_item_updates u ON u.id=m.update_id
   JOIN public.work_boards b ON b.id=u.board_id JOIN public.work_board_items i ON i.id=u.item_id
   WHERE m.recipient_id=actor AND m.notified AND b.workspace_id=p_workspace_id
    AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view')
    AND NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes muted
       WHERE muted.workspace_id=p_workspace_id AND muted.user_id=actor AND muted.board_id=u.board_id)
   UNION ALL
   SELECT m.id,m.created_at,m.read_at,d.id::text,d.board_id,d.board_id,m.reply_id,b.name,'Board Discussion',left(coalesce(r.body,d.body),500),coalesce(r.author_id,d.author_id),p.display_name
   FROM private.wm_board_discussion_mentions_v1 m JOIN private.wm_board_discussion_posts_v1 d ON d.id=m.post_id
   LEFT JOIN private.wm_board_discussion_replies_v1 r ON r.id=m.reply_id
   LEFT JOIN public.profiles p ON p.id=coalesce(r.author_id,d.author_id)
   JOIN public.work_boards b ON b.id=d.board_id
   WHERE m.recipient_id=actor AND b.workspace_id=p_workspace_id
    AND private.wm_r142_ordinary_board_v1(d.board_id,'view') IS TRUE
    AND NOT EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes muted
       WHERE muted.workspace_id=p_workspace_id AND muted.user_id=actor AND muted.board_id=d.board_id)
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'createdAt',created_at,'readAt',read_at,'updateId',update_id,
    'boardId',board_id,'itemId',item_id,'replyId',reply_id,'boardName',name,'itemTitle',title)||CASE WHEN body IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('body',body,'authorId',author_id,'authorName',author_name) END ORDER BY created_at DESC,id),'[]'::jsonb),
   (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread
  FROM (SELECT * FROM eligible ORDER BY created_at DESC,id LIMIT 50) s;
 END IF;
 RETURN jsonb_build_object('mentions',jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',entries,'unread',unread),
  'reminders',public.wm_board_update_reminders_inbox_v1(p_workspace_id),'feedBadge',private.wm_board_feed_badge_v1(p_workspace_id));
END $function$;

CREATE OR REPLACE FUNCTION public.wm_board_update_mention_read_v1(p_workspace_id uuid, p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE result uuid;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN RAISE EXCEPTION 'Mention inbox scope denied' USING ERRCODE='42501'; END IF;
 UPDATE private.wm_board_update_mentions_v1 m SET read_at=coalesce(m.read_at,clock_timestamp())
 FROM public.work_board_item_updates u JOIN public.work_boards b ON b.id=u.board_id
 WHERE m.id=p_id AND m.recipient_id=auth.uid() AND m.notified AND m.update_id=u.id AND b.workspace_id=p_workspace_id
 AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view') RETURNING m.id INTO result;
 IF result IS NULL THEN
  UPDATE private.wm_board_discussion_mentions_v1 m SET read_at=coalesce(m.read_at,clock_timestamp())
  FROM private.wm_board_discussion_posts_v1 d JOIN public.work_boards b ON b.id=d.board_id
  WHERE m.id=p_id AND m.recipient_id=auth.uid() AND m.post_id=d.id AND b.workspace_id=p_workspace_id
  AND private.wm_r142_ordinary_board_v1(d.board_id,'view') IS TRUE RETURNING m.id INTO result;
 END IF;
 IF result IS NULL THEN RAISE EXCEPTION 'Mention receipt denied' USING ERRCODE='42501'; END IF;RETURN result;
END $function$;

REVOKE ALL ON FUNCTION private.wm_board_discussion_social_v1(bigint),private.wm_board_discussion_people_v1(bigint,uuid),
 private.wm_board_discussion_row_v1(private.wm_board_discussion_posts_v1),private.wm_board_discussion_reply_row_v1(private.wm_board_discussion_replies_v1),
 private.wm_board_discussion_text_v1(text,jsonb),private.wm_board_discussion_mention_v1(uuid,bigint,uuid,jsonb) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_discussion_read_v1(uuid,timestamptz,bigint,bigint),public.wm_board_discussion_thread_v1(uuid,bigint,timestamptz,uuid),
 public.wm_board_discussion_post_v1(uuid,bigint,uuid,text,jsonb),public.wm_board_discussion_manage_v1(uuid,bigint,text,timestamptz,text,jsonb,boolean,integer[]),
 public.wm_board_discussion_mark_v1(uuid,bigint[],text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_discussion_read_v1(uuid,timestamptz,bigint,bigint),public.wm_board_discussion_thread_v1(uuid,bigint,timestamptz,uuid),
 public.wm_board_discussion_post_v1(uuid,bigint,uuid,text,jsonb),public.wm_board_discussion_manage_v1(uuid,bigint,text,timestamptz,text,jsonb,boolean,integer[]),
 public.wm_board_discussion_mark_v1(uuid,bigint[],text,text) TO authenticated;

REVOKE ALL ON FUNCTION private.wm_board_main_sync_v1(uuid,uuid),private.wm_board_main_on_person_v1(),private.wm_board_main_on_member_role_v1(),
 private.wm_board_item_member_ids_v1(uuid,uuid),private.wm_board_update_mentions_from_doc_v1(public.work_board_item_updates) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_type_set_v1(uuid,text),public.wm_create_board_starter_v1(text,text,text),
 public.wm_board_mention_directory_v2(uuid,uuid),public.wm_board_item_member_set_v1(uuid,uuid,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_type_set_v1(uuid,text),public.wm_create_board_starter_v1(text,text,text),
 public.wm_board_mention_directory_v2(uuid,uuid),public.wm_board_item_member_set_v1(uuid,uuid,uuid,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
