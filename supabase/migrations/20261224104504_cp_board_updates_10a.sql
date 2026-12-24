-- M10A scheduled replies: extend the existing M5/M7 queue and dispatcher,
-- retain existing post/reminder endpoints, policies and cron. No operational writes.
ALTER TABLE private.wm_board_update_schedules_v1
 DROP CONSTRAINT wm_board_update_schedules_v1_kind_check,
 DROP CONSTRAINT wm_board_update_schedules_v1_check,
 ADD COLUMN team_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
 ADD COLUMN posted_reply_id uuid,
 ADD CONSTRAINT wm_board_update_schedules_v1_kind_check CHECK(kind IN ('post','reminder','reply')),
 ADD CONSTRAINT wm_board_update_schedule_content_check CHECK(
   (kind='post' AND target_update_id IS NULL AND body IS NOT NULL AND cardinality(team_ids)=0)
   OR (kind='reply' AND target_update_id IS NOT NULL AND body IS NOT NULL)
   OR (kind='reminder' AND target_update_id IS NOT NULL AND body IS NULL AND rich_content IS NULL AND cardinality(recipients)=0 AND cardinality(team_ids)=0)),
 ADD CONSTRAINT wm_board_update_schedule_reply_identity_check CHECK(
   (kind='reply' AND ((status='delivered' AND posted_reply_id IS NOT NULL) OR (status<>'delivered' AND posted_reply_id IS NULL)))
   OR (kind<>'reply' AND posted_reply_id IS NULL));

-- Explicit stored actor, not a synthetic JWT. Match the existing mention scope.
CREATE FUNCTION private.wm_board_scheduled_reply_selection_v1(p_actor uuid,p_workspace uuid,p_board uuid,p_people uuid[],p_teams uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE team_rows jsonb; recipients uuid[]; eligible uuid[];
BEGIN
 IF p_actor IS NULL OR p_people IS NULL OR p_teams IS NULL OR cardinality(p_people)>50 OR cardinality(p_teams)>50
  OR array_position(p_people,NULL) IS NOT NULL OR array_position(p_teams,NULL) IS NOT NULL
  OR cardinality(p_people)<>(SELECT count(DISTINCT x) FROM unnest(p_people) t(x))
  OR cardinality(p_teams)<>(SELECT count(DISTINCT x) FROM unnest(p_teams) t(x))
 THEN RAISE EXCEPTION 'Invalid reply schedule mentions' USING ERRCODE='22023'; END IF;
 SELECT coalesce(array_agg(m.user_id ORDER BY m.user_id),'{}'::uuid[]) INTO eligible
 FROM public.work_board_members m JOIN public.work_boards b ON b.id=m.board_id AND b.workspace_id=p_workspace
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=p_workspace AND w.active IS TRUE
 WHERE m.board_id=p_board AND m.role IN ('owner','editor','viewer') AND m.user_id<>p_actor;
 IF NOT p_people<@eligible THEN RAISE EXCEPTION 'Scheduled mention recipient unavailable' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'label',t.name) ORDER BY t.id),'[]'::jsonb) INTO team_rows
 FROM private.apsyntra_org_teams t WHERE t.workspace_id=p_workspace AND t.id=ANY(p_teams)
  AND EXISTS(SELECT 1 FROM private.apsyntra_org_team_members tm
   WHERE tm.workspace_id=p_workspace AND tm.team_id=t.id AND tm.user_id=ANY(eligible));
 IF jsonb_array_length(team_rows)<>cardinality(p_teams) THEN RAISE EXCEPTION 'Scheduled mention team unavailable' USING ERRCODE='42501'; END IF;
 SELECT coalesce(array_agg(id ORDER BY id),'{}'::uuid[]) INTO recipients FROM (
   SELECT unnest(p_people) id UNION SELECT tm.user_id FROM private.apsyntra_org_team_members tm
   WHERE tm.workspace_id=p_workspace AND tm.team_id=ANY(p_teams) AND tm.user_id=ANY(eligible)) q;
 IF cardinality(recipients)>50 THEN RAISE EXCEPTION 'Mention at most 50 eligible recipients' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('people',to_jsonb(p_people),'teamIds',to_jsonb(p_teams),'teams',team_rows,'recipients',to_jsonb(recipients));
END $$;
REVOKE ALL ON FUNCTION private.wm_board_scheduled_reply_selection_v1(uuid,uuid,uuid,uuid[],uuid[]) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_inline_image_check_v1(p_rich jsonb,p_board uuid,p_item uuid,p_update bigint,p_reply uuid)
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
    AND (f.storage_path LIKE p_board::text||'/'||p_item::text||'/update-%' OR f.storage_path LIKE p_board::text||'/'||p_item::text||'/schedule-%')
    AND f.mime_type IN ('image/png','image/jpeg','image/webp','image/gif')
    AND f.attachment_sha256 ~ '^[a-f0-9]{64}$')<>1
  THEN RAISE EXCEPTION 'Inline image must be an exact attachment of this message' USING ERRCODE='42501'; END IF;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION private.wm_board_schedule_row_v1(s private.wm_board_update_schedules_v1) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('id',s.id,'workspaceId',s.workspace_id,'boardId',s.board_id,'itemId',s.item_id,'actorId',s.actor_id,
  'kind',s.kind,'targetUpdateId',s.target_update_id::text,'body',s.body,'richContent',s.rich_content,
  'attachments',(SELECT coalesce(jsonb_agg(f||jsonb_build_object('id',right(f->>'storagePath',36)) ORDER BY f->>'storagePath'),'[]'::jsonb) FROM jsonb_array_elements(s.attachments) f),
  'cleanupWarning',s.status='cancelled' AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.owner_id=s.actor_id::text
   AND o.name LIKE s.board_id::text||'/'||s.item_id::text||'/schedule-'||s.id::text||'-%'
   AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name)),
  'teamIds',to_jsonb(s.team_ids),'postedReplyId',s.posted_reply_id,'recipients',to_jsonb(s.recipients),'dueAt',s.due_at,'status',s.status,'revision',s.revision::text,
  'deliveredAt',s.delivered_at,'postedUpdateId',s.posted_update_id::text,'readAt',s.read_at,'failure',s.failure,
  'boardName',(SELECT name FROM public.work_boards WHERE id=s.board_id),'itemTitle',(SELECT title FROM public.work_board_items WHERE id=s.item_id));
$$;

CREATE FUNCTION public.wm_board_update_reply_schedule_v1(p_workspace_id uuid,p_action text,p_id uuid,p_board_id uuid,p_item_id uuid,p_kind text,p_due_at timestamptz,p_body text,p_rich_content jsonb,p_recipients uuid[],p_update_id bigint,p_expected_revision bigint,p_files jsonb,p_teams uuid[])
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; actor uuid:=auth.uid(); cleaned text; ids uuid[]; needed text; expected jsonb; desired_teams uuid[]; selection jsonb;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR p_id IS NULL OR p_action IS NULL OR p_action NOT IN ('create','edit','cancel') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_action='create' THEN
  IF p_kind IS DISTINCT FROM 'reply' OR p_update_id IS NULL THEN RAISE EXCEPTION 'Invalid schedule kind' USING ERRCODE='22023'; END IF;
  needed:='edit';
  IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text,9145));
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id;
 ELSE
  SELECT * INTO s FROM private.wm_board_update_schedules_v1 WHERE id=p_id AND actor_id=actor AND workspace_id=p_workspace_id AND kind='reply' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  needed:=CASE WHEN p_action='cancel' THEN 'view' ELSE 'edit' END;
  IF NOT private.wm_board_update_social_scope_v1(s.board_id,s.item_id,CASE WHEN p_action='cancel' THEN NULL ELSE s.target_update_id END,needed) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  IF p_board_id IS DISTINCT FROM s.board_id OR p_item_id IS DISTINCT FROM s.item_id OR p_kind IS DISTINCT FROM s.kind OR p_update_id IS DISTINCT FROM s.target_update_id THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
  IF p_action='cancel' THEN
   IF s.status='cancelled' THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
   IF s.status NOT IN ('pending','failed') OR s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='cancelled',revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
   RETURN private.wm_board_schedule_row_v1(s);
  END IF;
  IF s.status NOT IN ('pending','failed') THEN RAISE EXCEPTION 'Schedule no longer editable' USING ERRCODE='40001'; END IF;
  IF p_kind IS DISTINCT FROM s.kind OR p_board_id IS DISTINCT FROM s.board_id OR p_item_id IS DISTINCT FROM s.item_id OR p_update_id IS DISTINCT FROM s.target_update_id THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 END IF;
 expected:=private.wm_board_schedule_media_validate_v1(p_files,p_rich_content,p_board_id,p_item_id,p_id,actor,false);
 IF p_kind IS DISTINCT FROM 'reply' OR p_update_id IS NULL THEN RAISE EXCEPTION 'Invalid reply schedule kind' USING ERRCODE='22023'; END IF;
 cleaned:=private.wm_board_schedule_body_v1(p_body,p_rich_content);
 IF p_recipients IS NULL OR cardinality(p_recipients)>50 OR array_position(p_recipients,NULL) IS NOT NULL
  OR cardinality(p_recipients)<>(SELECT count(DISTINCT x) FROM unnest(p_recipients) t(x))
  OR p_teams IS NULL OR cardinality(p_teams)>50 OR array_position(p_teams,NULL) IS NOT NULL
  OR cardinality(p_teams)<>(SELECT count(DISTINCT x) FROM unnest(p_teams) t(x))
 THEN RAISE EXCEPTION 'Invalid scheduled reply recipients' USING ERRCODE='22023'; END IF;
 SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO ids FROM unnest(p_recipients) t(x);
 SELECT coalesce(array_agg(x ORDER BY x),'{}'::uuid[]) INTO desired_teams FROM unnest(p_teams) t(x);
 IF s.id IS NOT NULL AND s.actor_id=actor AND s.workspace_id=p_workspace_id AND s.board_id=p_board_id AND s.item_id=p_item_id
  AND s.kind=p_kind AND s.target_update_id IS NOT DISTINCT FROM p_update_id AND s.due_at IS NOT DISTINCT FROM p_due_at
  AND s.body IS NOT DISTINCT FROM cleaned AND s.rich_content IS NOT DISTINCT FROM p_rich_content AND s.recipients=ids AND s.team_ids=desired_teams AND s.attachments=expected
  AND (p_action='create' OR s.status='pending') THEN RETURN private.wm_board_schedule_row_v1(s); END IF;
 IF p_due_at IS NULL OR NOT isfinite(p_due_at) OR p_due_at<=clock_timestamp() THEN RAISE EXCEPTION 'Choose a future time' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 IF NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,p_update_id,'edit') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 selection:=private.wm_board_scheduled_reply_selection_v1(actor,p_workspace_id,p_board_id,ids,desired_teams);
 PERFORM private.wm_board_schedule_media_validate_v1(expected,p_rich_content,p_board_id,p_item_id,p_id,actor,true);
 IF p_action='create' THEN
  IF s.id IS NOT NULL THEN RAISE EXCEPTION 'Schedule identity reused' USING ERRCODE='40001'; END IF;
  INSERT INTO private.wm_board_update_schedules_v1(id,workspace_id,board_id,item_id,actor_id,kind,target_update_id,body,rich_content,recipients,due_at,next_attempt_at,attachments,team_ids)
  VALUES(p_id,p_workspace_id,p_board_id,p_item_id,actor,p_kind,p_update_id,cleaned,p_rich_content,ids,p_due_at,p_due_at,expected,desired_teams) RETURNING * INTO s;
 ELSE
  IF s.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'Schedule changed' USING ERRCODE='40001'; END IF;
  UPDATE private.wm_board_update_schedules_v1 SET body=cleaned,rich_content=p_rich_content,recipients=ids,team_ids=desired_teams,attachments=expected,due_at=p_due_at,next_attempt_at=p_due_at,
   status='pending',attempts=0,failure=NULL,revision=revision+1,updated_at=clock_timestamp() WHERE id=s.id RETURNING * INTO s;
 END IF;
 RETURN private.wm_board_schedule_row_v1(s);
END $$;

CREATE OR REPLACE FUNCTION private.wm_board_updates_dispatch_due_v1() RETURNS integer
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; delivered integer:=0; g uuid; posted bigint; cap text; f jsonb; fid uuid; replied uuid; selection jsonb; ids uuid[];
BEGIN
 IF NOT pg_try_advisory_xact_lock(9145,5) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM private.wm_board_update_schedules_v1
   WHERE status='pending' AND due_at<=clock_timestamp() AND next_attempt_at<=clock_timestamp()
   ORDER BY next_attempt_at,due_at,id LIMIT 25 FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   cap:=CASE WHEN s.kind IN ('post','reply') THEN 'edit' ELSE 'view' END;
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
   posted:=NULL;replied:=NULL;
   IF s.kind='post' THEN
    PERFORM private.wm_board_schedule_body_v1(s.body,s.rich_content);
    PERFORM private.wm_board_schedule_media_validate_v1(s.attachments,s.rich_content,s.board_id,s.item_id,s.id,s.actor_id,true);
    PERFORM 1 FROM public.profiles WHERE id=ANY(s.recipients) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM public.workspace_members WHERE workspace_id=s.workspace_id AND user_id=ANY(s.recipients) ORDER BY user_id FOR UPDATE;
    IF (SELECT count(*) FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
       JOIN public.workspace_members w ON w.user_id=m.user_id AND w.workspace_id=s.workspace_id AND w.active IS TRUE
       WHERE m.board_id=s.board_id AND m.role IN ('owner','editor','viewer') AND m.user_id<>s.actor_id AND m.user_id=ANY(s.recipients))<>cardinality(s.recipients) THEN
     RAISE EXCEPTION 'Scheduled mention recipient unavailable' USING ERRCODE='42501';
    END IF;
    INSERT INTO public.work_board_item_updates(board_id,item_id,body,rich_content,created_by,client_request_id)
    VALUES(s.board_id,s.item_id,s.body,s.rich_content,s.actor_id,s.id) RETURNING id INTO posted;
    FOR f IN SELECT value FROM jsonb_array_elements(s.attachments) LOOP
     INSERT INTO public.work_board_item_files(board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by,update_id,attachment_sha256)
     VALUES(s.board_id,s.item_id,f->>'storagePath',f->>'fileName',f->>'mimeType',(f->>'sizeBytes')::bigint,s.actor_id,posted,f->>'sha256')
     RETURNING id INTO fid;
     INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
     VALUES(s.board_id,s.actor_id,'item.file_added','Scheduled attachment posted','item',s.item_id::text,jsonb_build_object('file_id',fid,'file_name',f->>'fileName','schedule_id',s.id));
    END LOOP;
    INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
     SELECT posted,NULL,p.id,coalesce(nullif(btrim(p.display_name),''),'Board member'),s.actor_id
     FROM public.profiles p WHERE p.id=ANY(s.recipients);
    UPDATE public.work_board_groups SET updated_at=clock_timestamp() WHERE id=g;
    UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=s.actor_id WHERE id=s.board_id;
    INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
     VALUES(s.board_id,s.actor_id,'item.update_added','Scheduled update posted','item',s.item_id::text,jsonb_build_object('update_id',posted,'schedule_id',s.id));
   ELSIF s.kind='reply' THEN
    PERFORM private.wm_board_schedule_body_v1(s.body,s.rich_content);
    PERFORM private.wm_board_schedule_media_validate_v1(s.attachments,s.rich_content,s.board_id,s.item_id,s.id,s.actor_id,true);
    -- Resolve teams at delivery, never granting someone Board access. Lock the
    -- existing team rows/members and recheck current signed actor eligibility.
    PERFORM 1 FROM private.apsyntra_org_teams t WHERE t.workspace_id=s.workspace_id AND t.id=ANY(s.team_ids) ORDER BY t.id FOR SHARE;
    PERFORM 1 FROM private.apsyntra_org_team_members tm WHERE tm.workspace_id=s.workspace_id AND tm.team_id=ANY(s.team_ids) ORDER BY tm.team_id,tm.user_id FOR SHARE;
    selection:=private.wm_board_scheduled_reply_selection_v1(s.actor_id,s.workspace_id,s.board_id,s.recipients,s.team_ids);
    SELECT coalesce(array_agg(x::uuid ORDER BY x),'{}'::uuid[]) INTO ids FROM jsonb_array_elements_text(selection->'recipients') x;
    PERFORM 1 FROM public.profiles WHERE id=ANY(ids) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM public.workspace_members WHERE workspace_id=s.workspace_id AND user_id=ANY(ids) ORDER BY user_id FOR UPDATE;
    IF selection IS DISTINCT FROM private.wm_board_scheduled_reply_selection_v1(s.actor_id,s.workspace_id,s.board_id,s.recipients,s.team_ids)
    THEN RAISE EXCEPTION 'Scheduled reply recipients changed during delivery' USING ERRCODE='42501'; END IF;
    INSERT INTO private.wm_board_update_replies_v1(update_id,author_id,body,request_id,rich_content,mention_selection)
     VALUES(s.target_update_id,s.actor_id,s.body,s.id,s.rich_content,selection-'recipients') RETURNING id INTO replied;
    posted:=s.target_update_id;
    FOR f IN SELECT value FROM jsonb_array_elements(s.attachments) LOOP
     INSERT INTO public.work_board_item_files(board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by,reply_id,attachment_sha256)
     VALUES(s.board_id,s.item_id,f->>'storagePath',f->>'fileName',f->>'mimeType',(f->>'sizeBytes')::bigint,s.actor_id,replied,f->>'sha256')
     RETURNING id INTO fid;
     INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
      VALUES(s.board_id,s.actor_id,'item.file_added','Scheduled reply attachment posted','item',s.item_id::text,jsonb_build_object('file_id',fid,'file_name',f->>'fileName','schedule_id',s.id,'reply_id',replied));
    END LOOP;
    INSERT INTO private.wm_board_update_mentions_v1(update_id,reply_id,recipient_id,label,author_id)
     SELECT posted,replied,p.id,coalesce(nullif(btrim(p.display_name),''),'Board member'),s.actor_id FROM public.profiles p WHERE p.id=ANY(ids);
    PERFORM private.wm_board_inline_image_check_v1(s.rich_content,s.board_id,s.item_id,NULL,replied);
    INSERT INTO public.work_board_events(board_id,actor_id,event_type,message,entity_type,entity_id,payload)
     VALUES(s.board_id,s.actor_id,'item.update_reply_added','Scheduled reply posted','item',s.item_id::text,jsonb_build_object('update_id',posted,'reply_id',replied,'schedule_id',s.id,'attachments',jsonb_array_length(s.attachments)));
   END IF;
   IF s.kind='post' THEN PERFORM private.wm_board_inline_image_check_v1(s.rich_content,s.board_id,s.item_id,posted,NULL); END IF;
   UPDATE private.wm_board_update_schedules_v1 SET status='delivered',posted_update_id=posted,posted_reply_id=replied,delivered_at=clock_timestamp(),updated_at=clock_timestamp(),revision=revision+1,attempts=attempts+1 WHERE id=s.id;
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

CREATE OR REPLACE FUNCTION public.wm_board_update_schedule_list_v1(p_workspace_id uuid,p_board_id uuid DEFAULT NULL,p_item_id uuid DEFAULT NULL,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR ((p_board_id IS NULL)<>(p_item_id IS NULL)) OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_board_id IS NOT NULL AND NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'view') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 WITH page AS MATERIALIZED (
 SELECT x AS schedule FROM private.wm_board_update_schedules_v1 x WHERE x.actor_id=actor AND x.workspace_id=p_workspace_id AND x.kind<>'reply'
  AND (p_board_id IS NULL OR (x.board_id=p_board_id AND x.item_id=p_item_id))
  AND (x.status IN ('pending','failed','delivered') OR (x.status='cancelled' AND jsonb_array_length(x.attachments)>0 AND EXISTS(
   SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.owner_id=x.actor_id::text
   AND o.name LIKE x.board_id::text||'/'||x.item_id::text||'/schedule-'||x.id::text||'-%'
   AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name))))
  AND (p_before_id IS NULL OR (x.due_at,x.id)<(p_before_at,p_before_id))
  AND private.wm_board_update_social_scope_v1(x.board_id,x.item_id,x.target_update_id,'view')
  ORDER BY x.due_at DESC,x.id DESC LIMIT 51)
 SELECT coalesce(jsonb_agg(private.wm_board_schedule_row_v1(s.schedule) ORDER BY (s.schedule).due_at DESC,(s.schedule).id DESC),'[]'::jsonb),
  (SELECT count(*)>50 FROM page) INTO rows,more FROM
  (SELECT schedule FROM page ORDER BY (schedule).due_at DESC,(schedule).id DESC LIMIT 50) s;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',rows,'hasMore',more);
END $$;

CREATE FUNCTION public.wm_board_update_schedule_list_v2(p_workspace_id uuid,p_board_id uuid DEFAULT NULL,p_item_id uuid DEFAULT NULL,p_before_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR ((p_board_id IS NULL)<>(p_item_id IS NULL)) OR ((p_before_at IS NULL)<>(p_before_id IS NULL)) THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 IF p_board_id IS NOT NULL AND NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'view') THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 WITH page AS MATERIALIZED (
 SELECT x AS schedule FROM private.wm_board_update_schedules_v1 x WHERE x.actor_id=actor AND x.workspace_id=p_workspace_id
  AND (p_board_id IS NULL OR (x.board_id=p_board_id AND x.item_id=p_item_id))
  AND (x.status IN ('pending','failed','delivered') OR (x.status='cancelled' AND jsonb_array_length(x.attachments)>0 AND EXISTS(
   SELECT 1 FROM storage.objects o WHERE o.bucket_id='work-board-files' AND o.owner_id=x.actor_id::text
   AND o.name LIKE x.board_id::text||'/'||x.item_id::text||'/schedule-'||x.id::text||'-%'
   AND NOT EXISTS(SELECT 1 FROM public.work_board_item_files f WHERE f.storage_path=o.name))))
  AND (p_before_id IS NULL OR (x.due_at,x.id)<(p_before_at,p_before_id))
  AND private.wm_board_update_social_scope_v1(x.board_id,x.item_id,CASE WHEN x.kind='reply' THEN NULL ELSE x.target_update_id END,'view')
  ORDER BY x.due_at DESC,x.id DESC LIMIT 51)
 SELECT coalesce(jsonb_agg(private.wm_board_schedule_row_v1(s.schedule) ORDER BY (s.schedule).due_at DESC,(s.schedule).id DESC),'[]'::jsonb),
  (SELECT count(*)>50 FROM page) INTO rows,more FROM
  (SELECT schedule FROM page ORDER BY (schedule).due_at DESC,(schedule).id DESC LIMIT 50) s;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'userId',actor,'items',rows,'hasMore',more);
END $$;

CREATE OR REPLACE FUNCTION public.wm_board_update_thread_page_v3(p_board_id uuid,p_item_id uuid,p_update_id bigint,p_after_at timestamptz,p_after_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 result:=public.wm_board_update_thread_page_v2(p_board_id,p_item_id,p_update_id,p_after_at,p_after_id);
 RETURN result||jsonb_build_object('richRepliesEnabled',true,'scheduledRepliesEnabled',true,'replies',coalesce((SELECT jsonb_agg(private.wm_board_rich_reply_row_v1(p_board_id,p_item_id,r) ORDER BY row.ordinality)
 FROM jsonb_array_elements(result->'replies') WITH ORDINALITY row(value,ordinality)
 JOIN private.wm_board_update_replies_v1 r ON r.id=(row.value->>'id')::uuid AND r.update_id=p_update_id),'[]'::jsonb));
END $$;
REVOKE ALL ON FUNCTION public.wm_board_update_reply_schedule_v1(uuid,text,uuid,uuid,uuid,text,timestamptz,text,jsonb,uuid[],bigint,bigint,jsonb,uuid[]),public.wm_board_update_schedule_list_v2(uuid,uuid,uuid,timestamptz,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_reply_schedule_v1(uuid,text,uuid,uuid,uuid,text,timestamptz,text,jsonb,uuid[],bigint,bigint,jsonb,uuid[]),public.wm_board_update_schedule_list_v2(uuid,uuid,uuid,timestamptz,uuid) TO authenticated;
