-- CP-BOARD-UPDATES-05: durable, actor-owned schedules and workspace feed.
-- No role or existing access-policy changes, no dependency that blocks group
-- copy/move. A signed authorization creates a durable instruction; the worker
-- rechecks the stored actor's current workspace membership and Board role.
CREATE TABLE private.wm_board_update_schedules_v1 (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, board_id uuid NOT NULL,
 item_id uuid NOT NULL, actor_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('post','reminder')),
 target_update_id bigint, body text, rich_content jsonb,
 recipients uuid[] NOT NULL DEFAULT '{}',
 due_at timestamptz NOT NULL, next_attempt_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','delivered','cancelled','failed')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), attempts integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 delivered_at timestamptz, posted_update_id bigint, read_at timestamptz, failure text,
 CHECK((kind='post' AND target_update_id IS NULL AND body IS NOT NULL) OR
       (kind='reminder' AND target_update_id IS NOT NULL AND body IS NULL AND rich_content IS NULL AND cardinality(recipients)=0))
);
CREATE INDEX wm_board_update_schedule_due_idx ON private.wm_board_update_schedules_v1(next_attempt_at,due_at,id) WHERE status='pending';
CREATE INDEX wm_board_update_schedule_actor_idx ON private.wm_board_update_schedules_v1(actor_id,workspace_id,due_at DESC,id);
CREATE UNIQUE INDEX wm_board_update_reminder_pending_idx ON private.wm_board_update_schedules_v1(actor_id,target_update_id) WHERE kind='reminder' AND status='pending';
CREATE INDEX wm_board_update_feed_order_idx ON public.work_board_item_updates(board_id,created_at DESC,id DESC);
CREATE TABLE private.wm_board_update_feed_reads_v1 (
 actor_id uuid NOT NULL, update_id bigint NOT NULL, read_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,update_id)
);
ALTER TABLE private.wm_board_update_schedules_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_board_update_feed_reads_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_board_update_schedules_v1,private.wm_board_update_feed_reads_v1 FROM PUBLIC,anon,authenticated;

-- Durable worker authority is not a fabricated JWT or browser session.
-- Match the ordinary Board exclusions and effective role rules in
-- wm_r142_ordinary_board_v1 / work_board_access, but bind to the workspace
-- selected by the genuine user at scheduling time (even if later signed out).
CREATE FUNCTION private.wm_board_scheduled_actor_access_v1(p_actor uuid,p_workspace uuid,p_board uuid,p_item uuid,p_update bigint,p_capability text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_capability IN ('view','edit') AND EXISTS(
  SELECT 1 FROM public.profiles p
  JOIN public.workspace_members w ON w.user_id=p.id AND w.workspace_id=p_workspace AND w.active IS TRUE
  JOIN public.work_boards b ON b.id=p_board AND b.workspace_id=w.workspace_id
  JOIN public.work_board_items i ON i.id=p_item AND i.board_id=b.id AND i.archived_at IS NULL
  LEFT JOIN public.work_board_members m ON m.board_id=b.id AND m.user_id=p.id
  WHERE p.id=p_actor AND p.status='active' AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND NOT private.wm_board_is_protected(b.id) AND NOT private.wm_r143c_hidden_v1(i.group_id)
   AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
   AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99')
   AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs')
   AND (p_capability='view' OR public.apsyntra_crm_explicit_role(p.id,p_workspace) IS DISTINCT FROM 'viewer')
   AND (public.is_platform_admin(p.id) OR (p_capability='edit' AND m.role IN ('owner','editor')) OR (p_capability='view' AND m.role IN ('owner','editor','viewer')))
   AND (p_update IS NULL OR EXISTS(SELECT 1 FROM public.work_board_item_updates u WHERE u.id=p_update AND u.board_id=b.id AND u.item_id=i.id))
 );
$$;
CREATE FUNCTION private.wm_board_schedule_row_v1(s private.wm_board_update_schedules_v1) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',s.id,'workspaceId',s.workspace_id,'boardId',s.board_id,'itemId',s.item_id,'actorId',s.actor_id,
  'kind',s.kind,'targetUpdateId',s.target_update_id::text,'body',s.body,'richContent',s.rich_content,
  'recipients',to_jsonb(s.recipients),'dueAt',s.due_at,'status',s.status,'revision',s.revision::text,
  'deliveredAt',s.delivered_at,'postedUpdateId',s.posted_update_id::text,'readAt',s.read_at,'failure',s.failure,
  'boardName',(SELECT name FROM public.work_boards WHERE id=s.board_id),'itemTitle',(SELECT title FROM public.work_board_items WHERE id=s.item_id));
$$;
CREATE FUNCTION private.wm_board_schedule_body_v1(p_body text,p_rich jsonb) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $$
DECLARE cleaned text:=btrim(coalesce(p_body,''));
BEGIN
 IF p_rich IS NOT NULL THEN
  IF private.wm_board_update_rich_body_v1(p_rich) IS DISTINCT FROM p_body THEN RAISE EXCEPTION 'Formatted update and body differ' USING ERRCODE='22023'; END IF;
  cleaned:=p_body;
 END IF;
 IF char_length(cleaned) NOT BETWEEN 1 AND 5000 OR cleaned !~ '[^[:space:]]' THEN RAISE EXCEPTION 'Update must contain 1-5000 characters' USING ERRCODE='22023'; END IF;
 RETURN cleaned;
END $$;
CREATE FUNCTION public.wm_board_update_schedule_v1(p_workspace_id uuid,p_action text,p_id uuid,p_board_id uuid,p_item_id uuid,p_kind text,p_due_at timestamptz,p_body text,p_rich_content jsonb,p_recipients uuid[],p_update_id bigint,p_expected_revision bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; actor uuid:=auth.uid(); cleaned text; ids uuid[]; needed text;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','edit','cancel') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_action='create' THEN
  IF p_kind IS NULL OR p_kind NOT IN ('post','reminder') OR (p_kind='post' AND p_update_id IS NOT NULL) OR (p_kind='reminder' AND p_update_id IS NULL) THEN RAISE EXCEPTION 'Invalid schedule kind' USING ERRCODE='22023'; END IF;
  needed:=CASE WHEN p_kind='post' THEN 'edit' ELSE 'view' END;
  IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,9145));
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id;
 ELSE
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id AND actor_id=actor AND workspace_id=p_workspace_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  needed:=CASE WHEN p_action='cancel' OR s.kind='reminder' THEN 'view' ELSE 'edit' END;
  IF NOT private.wm_board_update_social_scope_v1(s.board_id,s.item_id,s.target_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  IF p_action='cancel' THEN
   IF s.status='cancelled' THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
   IF s.status NOT IN ('pending','failed') OR s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='cancelled',revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
   RETURN private.wm_board_schedule_row_v1(s);
  END IF;
  IF s.status NOT IN ('pending','failed') THEN RAISE EXCEPTION 'Schedule no longer editable' USING ERRCODE='40001'; END IF;
  IF p_kind IS DISTINCT FROM s.kind OR p_board_id IS DISTINCT FROM s.board_id OR p_item_id IS DISTINCT FROM s.item_id OR p_update_id IS DISTINCT FROM s.target_update_id THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 END IF;
 IF p_kind='post' THEN
  cleaned:=private.wm_board_schedule_body_v1(p_body,p_rich_content);
  IF p_recipients IS NULL OR cardinality(p_recipients)>50 OR array_position(p_recipients,NULL) IS NOT NULL
   OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) t(x)) THEN RAISE EXCEPTION 'Invalid recipients' USING ERRCODE='22023'; END IF;
  SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO ids FROM unnest(p_recipients) t(x);
  IF (SELECT count(*) FROM private.wm_board_update_mention_people_v1(p_board_id) WHERE id=ANY(ids))<>cardinality(ids) THEN RAISE EXCEPTION 'Mention recipient unavailable' USING ERRCODE='42501'; END IF;
 ELSE
  IF p_body IS NOT NULL OR p_rich_content IS NOT NULL OR coalesce(cardinality(p_recipients),0)<>0 THEN RAISE EXCEPTION 'Invalid reminder' USING ERRCODE='22023'; END IF;
  ids:='{}'::uuid[];
 END IF;
 IF s.id IS NOT NULL AND s.actor_id=actor AND s.workspace_id=p_workspace_id AND s.board_id=p_board_id AND s.item_id=p_item_id
  AND s.kind=p_kind AND s.target_update_id IS NOT DISTINCT FROM p_update_id AND s.due_at IS NOT DISTINCT FROM p_due_at
  AND s.body IS NOT DISTINCT FROM cleaned AND s.rich_content IS NOT DISTINCT FROM p_rich_content AND s.recipients=ids
  AND (p_action='create' OR s.status='pending') THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
 IF p_due_at IS NULL OR NOT isfinite(p_due_at) OR p_due_at<=clock_timestamp() THEN RAISE EXCEPTION 'Choose a future time' USING ERRCODE='22023'; END IF;
 IF p_action='create' THEN
  IF s.id IS NOT NULL THEN RAISE EXCEPTION 'Schedule identity reused' USING ERRCODE='40001'; END IF;
  INSERT INTO private.wm_board_update_schedules_v1(id,workspace_id,board_id,item_id,actor_id,kind,target_update_id,body,rich_content,recipients,due_at,next_attempt_at)
  VALUES(p_id,p_workspace_id,p_board_id,p_item_id,actor,p_kind,p_update_id,cleaned,p_rich_content,ids,p_due_at,p_due_at) RETURNING * INTO s;
 ELSE
  IF s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
  UPDATE private.wm_board_update_schedules_v1 SET body=cleaned,rich_content=p_rich_content,recipients=ids,due_at=p_due_at,next_attempt_at=p_due_at,
   status='pending',attempts=0,failure=NULL,revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
 END IF;
 RETURN private.wm_board_schedule_row_v1(s);
END $$;

CREATE FUNCTION public.wm_board_update_schedule_list_v1(p_workspace_id uuid,p_board_id uuid DEFAULT NULL,p_item_id uuid DEFAULT NULL,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR ((p_board_id IS NULL)<>(p_item_id IS NULL)) OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_board_id IS NOT NULL AND NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'view') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 WITH page AS MATERIALIZED (
 SELECT x AS schedule FROM private.wm_board_update_schedules_v1 x WHERE x.actor_id=actor AND x.workspace_id=p_workspace_id
  AND (p_board_id IS NULL OR (x.board_id=p_board_id AND x.item_id=p_item_id))
  AND x.status IN ('pending','failed','delivered')
  AND (p_before_id IS NULL OR (x.due_at,x.id)<(p_before_at,p_before_id))
  AND private.wm_board_update_social_scope_v1(x.board_id,x.item_id,x.target_update_id,'view')
  ORDER BY x.due_at DESC,x.id DESC LIMIT 51)
 SELECT coalesce(jsonb_agg(private.wm_board_schedule_row_v1(s.schedule) ORDER BY (s.schedule).due_at DESC,(s.schedule).id DESC),'[]'::jsonb),
  (SELECT count(*)>50 FROM page) INTO rows,more FROM
  (SELECT schedule FROM page ORDER BY (schedule).due_at DESC,(schedule).id DESC LIMIT 50) s;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',rows,'hasMore',more);
END $$;

-- PostgreSQL owns delivery; SKIP LOCKED + one transaction per invocation
-- + immutable client_request_id means retry/overlap cannot create a duplicate.
-- Lock item/group/board membership before rechecking durable authorization.
CREATE FUNCTION private.wm_board_updates_dispatch_due_v1() RETURNS integer
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; delivered integer:=0; g uuid; posted bigint; cap text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(9145,5) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM private.wm_board_update_schedules_v1
   WHERE status='pending' AND due_at<=clock_timestamp() AND next_attempt_at<=clock_timestamp()
   ORDER BY next_attempt_at,due_at,id LIMIT 25 FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   cap:=CASE WHEN s.kind='post' THEN 'edit' ELSE 'view' END;
   PERFORM pg_advisory_xact_lock(hashtextextended(s.board_id::text,0));
   PERFORM 1 FROM public.work_boards WHERE id=s.board_id FOR UPDATE;
   PERFORM 1 FROM public.work_board_members WHERE board_id=s.board_id ORDER BY user_id FOR UPDATE;
   PERFORM 1 FROM public.profiles WHERE id=s.actor_id FOR UPDATE;
   PERFORM 1 FROM public.workspace_members WHERE workspace_id=s.workspace_id AND user_id=s.actor_id FOR UPDATE;
   PERFORM 1 FROM public.apsyntra_crm_platform_roles WHERE workspace_id=s.workspace_id AND user_id=s.actor_id FOR UPDATE;
   SELECT group_id INTO g FROM public.work_board_items WHERE id=s.item_id AND board_id=s.board_id;
   PERFORM 1 FROM public.work_board_groups WHERE id=g AND board_id=s.board_id FOR UPDATE;
   PERFORM 1 FROM public.work_board_items WHERE id=s.item_id AND board_id=s.board_id AND group_id=g FOR UPDATE;
   IF s.target_update_id IS NOT NULL THEN PERFORM 1 FROM public.work_board_item_updates WHERE id=s.target_update_id FOR UPDATE; END IF;
   IF g IS NULL OR NOT private.wm_board_scheduled_actor_access_v1(s.actor_id,s.workspace_id,s.board_id,s.item_id,s.target_update_id,cap) THEN
    RAISE EXCEPTION 'Schedule access changed' USING ERRCODE='42501';
   END IF;
   posted:=NULL;
   IF s.kind='post' THEN
    PERFORM private.wm_board_schedule_body_v1(s.body,s.rich_content);
    PERFORM 1 FROM public.profiles WHERE id=ANY(s.recipients) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM public.workspace_members WHERE workspace_id=s.workspace_id AND user_id=ANY(s.recipients) ORDER BY user_id FOR UPDATE;
    IF (SELECT count(*) FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
       JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=s.workspace_id AND w.active IS TRUE
       WHERE m.board_id=s.board_id AND m.role IN ('owner','editor','viewer') AND m.user_id<>s.actor_id AND m.user_id=ANY(s.recipients))<>cardinality(s.recipients) THEN
     RAISE EXCEPTION 'Scheduled mention recipient unavailable' USING ERRCODE='42501';
    END IF;
    INSERT INTO public.work_board_item_updates(board_id,item_id,body,rich_content,created_by,client_request_id)
    VALUES(s.board_id,s.item_id,s.body,s.rich_content,s.actor_id,s.id) RETURNING id INTO posted;
    INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
     SELECT posted,NULL,p.id,coalesce(nullif(btrim(p.display_name),''),'Board member'),s.actor_id
     FROM public.profiles p WHERE p.id=ANY(s.recipients);
    UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
    UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=s.actor_id WHERE id=s.board_id;
    INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
     VALUES(s.board_id,s.actor_id,'item.update_added','Scheduled update posted','item',s.item_id::text,jsonb_build_object('update_id',posted,'schedule_id',s.id));
   END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='delivered',posted_update_id=posted,delivered_at=clock_timestamp(),updated_at=clock_timestamp(),revision=revision+1,attempts=attempts+1 WHERE id=s.id;
   delivered:=delivered+1;
  EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN
   UPDATE private.wm_board_update_schedules_v1 SET status='failed',failure='Access or scheduled content changed. Review before retrying.',updated_at=clock_timestamp(),attempts=attempts+1,revision=revision+1 WHERE id=s.id;
  WHEN OTHERS THEN
   UPDATE private.wm_board_update_schedules_v1 SET status=CASE WHEN attempts>=4 THEN 'failed' ELSE 'pending' END,
    failure=CASE WHEN attempts>=4 THEN 'Delivery could not be confirmed. Review and retry.' ELSE NULL END,
    next_attempt_at=clock_timestamp()+interval '1 minute',updated_at=clock_timestamp(),attempts=attempts+1,revision=revision+1 WHERE id=s.id;
  END;
 END LOOP;
 RETURN delivered;
END $$;

CREATE FUNCTION public.wm_board_update_reminders_inbox_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE entries jsonb; unread bigint; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Reminder inbox denied' USING ERRCODE='42501'; END IF;
 WITH eligible AS (
 SELECT s.id,s.board_id,s.item_id,s.target_update_id,s.delivered_at,s.read_at,b.name,i.title
 FROM private.wm_board_update_schedules_v1 s JOIN public.work_boards b ON b.id=s.board_id JOIN public.work_board_items i ON i.id=s.item_id
 WHERE s.actor_id=actor AND s.workspace_id=p_workspace_id AND s.kind='reminder' AND s.status='delivered'
 AND private.wm_board_update_social_scope_v1(s.board_id,s.item_id,s.target_update_id,'view')
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'boardId',board_id,'itemId',item_id,'updateId',target_update_id::text,
  'createdAt',delivered_at,'readAt',read_at,'boardName',name,'itemTitle',title) ORDER BY delivered_at DESC,id),'[]'::jsonb),
  (SELECT count(*) FROM eligible WHERE read_at IS NULL) INTO entries,unread FROM (SELECT * FROM eligible ORDER BY delivered_at DESC,id LIMIT 50) r;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',entries,'unread',unread);
END $$;
-- Preserve the existing mention inbox and combine both signed projections
-- into one network round trip for the shared notification host.
CREATE FUNCTION public.wm_board_update_inbox_v2(p_workspace_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('mentions',public.wm_board_update_mentions_inbox_v1(p_workspace_id),
 'reminders',public.wm_board_update_reminders_inbox_v1(p_workspace_id));
$$;
REVOKE ALL ON FUNCTION public.wm_board_update_inbox_v2(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_inbox_v2(uuid) TO authenticated;
CREATE FUNCTION public.wm_board_update_reminder_read_v1(p_workspace_id uuid,p_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result uuid;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Reminder inbox denied' USING ERRCODE='42501'; END IF;
 UPDATE private.wm_board_update_schedules_v1 s SET read_at=coalesce(s.read_at,clock_timestamp())
 WHERE id=p_id AND workspace_id=p_workspace_id AND actor_id=actor AND kind='reminder' AND status='delivered'
 AND private.wm_board_update_social_scope_v1(s.board_id,s.item_id,s.target_update_id,'view') RETURNING id INTO result;
 IF result IS NULL THEN RAISE EXCEPTION 'Reminder receipt denied' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;

CREATE FUNCTION public.wm_board_update_feed_v1(p_workspace_id uuid,p_filter text,p_before_at timestamptz,p_before_id bigint)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); entries jsonb; more boolean;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN RAISE EXCEPTION 'Update Feed denied' USING ERRCODE='42501'; END IF;
 IF p_filter IS NULL OR p_filter NOT IN ('all','unread','mentioned','bookmarked') OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Invalid feed filter' USING ERRCODE='22023'; END IF;
 WITH boards AS MATERIALIZED (
  SELECT id,name FROM public.work_boards WHERE workspace_id=p_workspace_id AND private.wm_r142_ordinary_board_v1(id,'view')
 ), page AS MATERIALIZED (
  SELECT u.id,u.board_id,u.item_id,u.created_at,u.body,u.created_by,b.name,i.title,
   EXISTS(SELECT 1 FROM private.wm_board_update_feed_reads_v1 r WHERE r.actor_id=actor AND r.update_id=u.id) read,
   EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m WHERE m.recipient_id=actor AND m.update_id=u.id AND m.notified) mentioned,
   EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 m WHERE m.actor_id=actor AND m.update_id=u.id) bookmarked
  FROM boards b JOIN public.work_board_item_updates u ON u.board_id=b.id JOIN public.work_board_items i ON i.id=u.item_id AND i.board_id=b.id
  WHERE i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
  AND (p_before_id IS NULL OR (u.created_at,u.id)<(p_before_at,p_before_id))
  AND (p_filter<>'unread' OR NOT EXISTS(SELECT 1 FROM private.wm_board_update_feed_reads_v1 r WHERE r.actor_id=actor AND r.update_id=u.id))
  AND (p_filter<>'mentioned' OR EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m WHERE m.recipient_id=actor AND m.update_id=u.id AND m.notified))
  AND (p_filter<>'bookmarked' OR EXISTS(SELECT 1 FROM private.wm_board_update_bookmarks_v1 m WHERE m.actor_id=actor AND m.update_id=u.id))
  ORDER BY u.created_at DESC,u.id DESC LIMIT 51)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id::text,'boardId',q.board_id,'itemId',q.item_id,'boardName',q.name,'itemTitle',q.title,
  'body',q.body,'authorId',q.created_by,'authorName',coalesce(nullif(btrim(p.display_name),''),'Board member'),'createdAt',q.created_at,
  'read',q.read,'mentioned',q.mentioned,'bookmarked',q.bookmarked) ORDER BY q.created_at DESC,q.id DESC),'[]'::jsonb),
  (SELECT count(*)>50 FROM page) INTO entries,more FROM (SELECT * FROM page ORDER BY created_at DESC,id DESC LIMIT 50) q LEFT JOIN public.profiles p ON p.id=q.created_by;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'filter',p_filter,'items',entries,'hasMore',more);
END $$;
CREATE FUNCTION public.wm_board_update_feed_mark_v1(p_workspace_id uuid,p_board_id uuid,p_item_id uuid,p_update_id bigint,p_read boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR p_update_id IS NULL OR p_read IS NULL
 OR NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,'view') THEN RAISE EXCEPTION 'Update Feed denied' USING ERRCODE='42501'; END IF;
 IF p_read THEN INSERT INTO private.wm_board_update_feed_reads_v1(actor_id,update_id) VALUES(actor,p_update_id) ON CONFLICT DO NOTHING;
 ELSE DELETE FROM private.wm_board_update_feed_reads_v1 WHERE actor_id=actor AND update_id=p_update_id; END IF;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'id',p_update_id::text,'read',p_read);
END $$;

REVOKE ALL ON FUNCTION private.wm_board_scheduled_actor_access_v1(uuid,uuid,uuid,uuid,bigint,text),private.wm_board_schedule_row_v1(private.wm_board_update_schedules_v1),private.wm_board_schedule_body_v1(text,jsonb),private.wm_board_updates_dispatch_due_v1() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.wm_board_update_schedule_v1(uuid,text,uuid,uuid,uuid,text,timestamptz,text,jsonb,uuid[],bigint,bigint),
 public.wm_board_update_schedule_list_v1(uuid,uuid,uuid,timestamptz,uuid),public.wm_board_update_reminders_inbox_v1(uuid),public.wm_board_update_reminder_read_v1(uuid,uuid),
 public.wm_board_update_feed_v1(uuid,text,timestamptz,bigint),public.wm_board_update_feed_mark_v1(uuid,uuid,uuid,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_schedule_v1(uuid,text,uuid,uuid,uuid,text,timestamptz,text,jsonb,uuid[],bigint,bigint),
 public.wm_board_update_schedule_list_v1(uuid,uuid,uuid,timestamptz,uuid),public.wm_board_update_reminders_inbox_v1(uuid),public.wm_board_update_reminder_read_v1(uuid,uuid),
 public.wm_board_update_feed_v1(uuid,text,timestamptz,bigint),public.wm_board_update_feed_mark_v1(uuid,uuid,uuid,bigint,boolean) TO authenticated;

-- Production already has pg_cron. Keep activation separate from the disposable
-- function test, and never touch the existing FM1/TimeTracker/IntraCom jobs.
DO $cron$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
  PERFORM cron.schedule('wm-board-updates-due-v1','* * * * *','SELECT private.wm_board_updates_dispatch_due_v1()');
 END IF;
END $cron$;
