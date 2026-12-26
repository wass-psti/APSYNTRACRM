-- M10E: one locked delivery transaction shared by cron and signed Post update.
DO $guard$
BEGIN
 IF md5(pg_get_functiondef('private.wm_board_updates_dispatch_due_v1()'::regprocedure)) <> 'a64b1902d2c46c5bdeb9985df5e6ddc3'
 THEN RAISE EXCEPTION 'Scheduled dispatcher drifted; reconcile before activation'; END IF;
END $guard$;

CREATE FUNCTION private.wm_board_updates_deliver_locked_v1(s private.wm_board_update_schedules_v1) RETURNS integer
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE g uuid; posted bigint; cap text; f jsonb; fid uuid; replied uuid; selection jsonb; ids uuid[];
BEGIN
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
   RETURN 1;
  EXCEPTION WHEN insufficient_privilege OR invalid_parameter_value THEN
   UPDATE private.wm_board_update_schedules_v1 SET status='failed',failure='Access or scheduled content changed. Review before retrying.',updated_at=clock_timestamp(),attempts=attempts+1,revision=revision+1 WHERE id=s.id;
  WHEN OTHERS THEN
   UPDATE private.wm_board_update_schedules_v1 SET status=CASE WHEN attempts>=4 THEN 'failed' ELSE 'pending' END,
    failure=CASE WHEN attempts>=4 THEN 'Delivery could not be confirmed. Review and retry.' ELSE NULL END,
    next_attempt_at=clock_timestamp()+interval '1 minute',updated_at=clock_timestamp(),attempts=attempts+1,revision=revision+1 WHERE id=s.id;
  END;
 RETURN 0;
END $$;
REVOKE ALL ON FUNCTION private.wm_board_updates_deliver_locked_v1(private.wm_board_update_schedules_v1) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_board_updates_dispatch_due_v1() RETURNS integer
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s private.wm_board_update_schedules_v1%ROWTYPE; delivered integer:=0;
BEGIN
 IF NOT pg_try_advisory_xact_lock(9145,5) THEN RETURN 0; END IF;
 FOR s IN SELECT * FROM private.wm_board_update_schedules_v1
   WHERE status='pending' AND due_at<=clock_timestamp() AND next_attempt_at<=clock_timestamp()
   ORDER BY next_attempt_at,due_at,id LIMIT 25 FOR UPDATE SKIP LOCKED LOOP
   delivered:=delivered+private.wm_board_updates_deliver_locked_v1(s);
 END LOOP;
 RETURN delivered;
END $$;

CREATE FUNCTION public.wm_board_update_schedule_publish_v1(p_workspace_id uuid,p_board_id uuid,p_item_id uuid,p_id uuid,p_expected_revision bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); s private.wm_board_update_schedules_v1%ROWTYPE;
BEGIN
 IF actor IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR p_id IS NULL
 OR p_expected_revision IS NULL OR p_expected_revision<1 OR NOT private.wm_board_update_social_scope_v1(p_board_id,p_item_id,NULL,'edit')
 THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 -- Match cron's lock order, never dispatch an unrelated schedule or wait for the global dispatcher.
 IF NOT pg_try_advisory_xact_lock(9145,5) THEN RAISE EXCEPTION 'Schedule dispatcher busy; retry' USING ERRCODE='PT409'; END IF;
 SELECT * INTO s FROM private.wm_board_update_schedules_v1
 WHERE id=p_id AND actor_id=actor AND workspace_id=p_workspace_id AND board_id=p_board_id AND item_id=p_item_id AND kind='post' FOR UPDATE;
 IF NOT FOUND OR NOT private.wm_board_scheduled_actor_access_v1(actor,p_workspace_id,p_board_id,p_item_id,NULL,'edit')
 THEN RAISE EXCEPTION 'Schedule scope denied' USING ERRCODE='42501'; END IF;
 -- A retry after either manual or cron delivery returns exactly the existing receipt.
 IF s.status='delivered' AND s.revision-1=p_expected_revision AND s.posted_update_id IS NOT NULL THEN
  RETURN private.wm_board_schedule_row_v1(s);
 END IF;
 IF s.status<>'pending' OR s.revision IS DISTINCT FROM p_expected_revision
 THEN RAISE EXCEPTION 'Schedule changed; refresh' USING ERRCODE='PT409'; END IF;
 PERFORM private.wm_board_updates_deliver_locked_v1(s);
 SELECT * INTO STRICT s FROM private.wm_board_update_schedules_v1 WHERE id=p_id;
 RETURN private.wm_board_schedule_row_v1(s);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_update_schedule_publish_v1(uuid,uuid,uuid,uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_update_schedule_publish_v1(uuid,uuid,uuid,uuid,bigint) TO authenticated;
NOTIFY pgrst,'reload schema';
