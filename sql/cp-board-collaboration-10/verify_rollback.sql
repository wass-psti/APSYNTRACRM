BEGIN;
-- Rollback-only fixture; production data is never modified.
SET LOCAL apsyntra.realtime_suppress='on';
DO $fixture$
DECLARE a record; e record; v record; b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); i uuid:=gen_random_uuid(); j uuid:=gen_random_uuid(); w uuid; cfg jsonb;
BEGIN
 -- Only session identifiers already known to the database are used locally, never returned.
 CREATE TEMP TABLE status_qualification_actors ON COMMIT DROP AS
 SELECT DISTINCT ON (p.id) p.id AS actor,s.id AS sid,
 coalesce((SELECT ch.workspace_id FROM private.ws01_session_choices ch JOIN public.workspace_members wm
 ON wm.user_id=p.id AND wm.workspace_id=ch.workspace_id AND wm.active
 WHERE ch.session_id=s.id AND ch.actor_id=p.id LIMIT 1),
 (SELECT wm.workspace_id FROM public.workspace_members wm WHERE wm.user_id=p.id AND wm.active ORDER BY wm.created_at LIMIT 1)) AS ws
 FROM public.profiles p JOIN auth.sessions s ON s.user_id=p.id
 WHERE p.status='active' AND (s.not_after IS NULL OR s.not_after>now())
 ORDER BY p.id,s.id;
 SELECT x.* INTO a FROM status_qualification_actors x WHERE x.ws IS NOT NULL AND public.is_platform_admin(x.actor)
 AND coalesce(public.apsyntra_crm_explicit_role(x.actor,x.ws),'') NOT IN ('viewer','employee','supervisor')
 AND EXISTS(SELECT 1 FROM status_qualification_actors y WHERE y.ws=x.ws AND NOT public.is_platform_admin(y.actor)
 AND coalesce(public.apsyntra_crm_explicit_role(y.actor,y.ws),'')<>'viewer')
 AND (SELECT count(*) FROM status_qualification_actors y WHERE y.ws=x.ws AND NOT public.is_platform_admin(y.actor))>=2 LIMIT 1;
 IF a.actor IS NULL THEN RAISE EXCEPTION 'No eligible owner test session'; END IF;
 w:=a.ws;
 SELECT x.* INTO e FROM status_qualification_actors x WHERE x.ws=w AND x.actor<>a.actor AND NOT public.is_platform_admin(x.actor)
 AND coalesce(public.apsyntra_crm_explicit_role(x.actor,w),'')<>'viewer' LIMIT 1;
 SELECT x.* INTO v FROM status_qualification_actors x WHERE x.ws=w AND x.actor NOT IN (a.actor,e.actor) AND NOT public.is_platform_admin(x.actor) LIMIT 1;
 IF e.actor IS NULL OR v.actor IS NULL THEN RAISE EXCEPTION 'No eligible non-admin test sessions'; END IF;
 PERFORM set_config('fixture.owner',jsonb_build_object('sub',a.actor,'session_id',a.sid,'role','authenticated')::text,true);
 PERFORM set_config('fixture.editor',jsonb_build_object('sub',e.actor,'session_id',e.sid,'role','authenticated')::text,true);
 PERFORM set_config('fixture.viewer',jsonb_build_object('sub',v.actor,'session_id',v.sid,'role','authenticated')::text,true);
 PERFORM set_config('request.jwt.claims',current_setting('fixture.owner'),true);
 PERFORM set_config('fixture.board',b::text,true);
 PERFORM set_config('fixture.column',c::text,true);
 PERFORM set_config('fixture.group',g::text,true);
 PERFORM set_config('fixture.item',i::text,true);
 PERFORM set_config('fixture.blank',j::text,true);
 PERFORM set_config('fixture.workspace',w::text,true);
 PERFORM set_config('fixture.editor_id',e.actor::text,true);
 PERFORM set_config('fixture.viewer_id',v.actor::text,true);
 INSERT INTO public.work_boards(id,workspace_id,name,created_by,updated_by) VALUES(b,w,'CP Collaboration 10 Qualification (rollback only)',a.actor,a.actor);
 INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(b,a.actor,'owner'),(b,e.actor,'editor'),(b,v.actor,'viewer');
 INSERT INTO public.work_board_groups(id,board_id,title) VALUES(g,b,'Rollback group');
 cfg:=public.work_board_normalize_column_config('status','{"labels":[{"id":"todo","name":"To do","color":"#808080","active":true},{"id":"done","name":"Done","color":"#00c875","active":true},{"id":"blocked","name":"Blocked","color":"#e2445c","active":true}],"default_label_id":"todo"}');
 INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,config,created_by,updated_by)
 VALUES(c,b,'custom:'||c::text,'Status','status',cfg,a.actor,a.actor);
 INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by)
 VALUES(i,b,g,'Rollback item 1',a.actor,a.actor),(j,b,g,'Rollback item 2',a.actor,a.actor);
 PERFORM set_config('fixture.revision',(SELECT updated_at::text FROM public.work_boards WHERE id=b),true);
END $fixture$;

SET LOCAL ROLE authenticated;
DO $test$
DECLARE b uuid:=current_setting('fixture.board')::uuid; c uuid:=current_setting('fixture.column')::uuid;
 v uuid:=current_setting('fixture.viewer_id')::uuid; e uuid:=current_setting('fixture.editor_id')::uuid;
 saved uuid; post uuid; reply uuid; req uuid:=gen_random_uuid(); r jsonb; revision timestamptz; denied boolean;
BEGIN
 PERFORM set_config('request.jwt.claims',current_setting('fixture.owner'),true);
 saved:=public.wm_board_saved_view_save_v2(b,'Qualification view','{"groups":[],"savedView":{"grouping":{"key":"record"},"layout":{"hidden":[]}}}','[{"key":"record","direction":"asc"}]');
 IF NOT EXISTS(SELECT 1 FROM public.wm_board_saved_views_read_v2(b) x WHERE x.id=saved AND x.name='Qualification view' AND x.filters->'savedView'->'grouping'->>'key'='record') THEN RAISE EXCEPTION 'saved view persistence'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.wm_board_views_read(b) x WHERE x.id=saved) THEN RAISE EXCEPTION 'legacy read mismatch'; END IF;
 post:=public.wm_board_discussion_create_v1(b,'Qualification update',NULL,req);
 IF public.wm_board_discussion_create_v1(b,'Qualification update',NULL,req)<>post THEN RAISE EXCEPTION 'retry duplicated update'; END IF;
 r:=public.wm_board_discussion_read_v1(b,NULL);
 IF jsonb_array_length(r->'posts')<>1 OR r->'posts'->0->>'body'<>'Qualification update' THEN RAISE EXCEPTION 'post not persisted'; END IF;
 revision:=(r->'posts'->0->>'updated_at')::timestamptz;
 PERFORM set_config('request.jwt.claims',current_setting('fixture.editor'),true);
 reply:=public.wm_board_discussion_create_v1(b,'Qualification reply',post,gen_random_uuid());
 r:=public.wm_board_discussion_read_v1(b,NULL);
 IF r->'posts'->0->'replies'->0->>'id'<>reply::text THEN RAISE EXCEPTION 'reply not persisted'; END IF;
 denied:=false; BEGIN PERFORM public.wm_board_discussion_edit_v1(b,post,'Unauthorized alteration',revision); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'another author altered post'; END IF;
 PERFORM set_config('request.jwt.claims',current_setting('fixture.viewer'),true);
 r:=public.wm_board_discussion_read_v1(b,NULL);
 IF (r->>'can_post')::boolean THEN RAISE EXCEPTION 'viewer can post'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.wm_board_saved_views_read_v2(b) x WHERE x.id=saved) THEN RAISE EXCEPTION 'viewer cannot read shared view'; END IF;
 denied:=false; BEGIN PERFORM public.wm_board_discussion_create_v1(b,'Unauthorized viewer post',NULL,gen_random_uuid()); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'viewer published update'; END IF;
 denied:=false; BEGIN PERFORM public.wm_board_saved_view_delete_v2(b,saved); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'viewer deleted view'; END IF;
 denied:=false; BEGIN PERFORM public.wm_board_discussion_read_v1(gen_random_uuid(),NULL); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'cross-board access'; END IF;
 PERFORM set_config('request.jwt.claims',current_setting('fixture.owner'),true);
 PERFORM public.wm_board_discussion_edit_v1(b,post,'Edited qualification update',revision);
 denied:=false; BEGIN PERFORM public.wm_board_discussion_edit_v1(b,post,'Stale edit',revision); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'stale edit accepted'; END IF;
 r:=public.wm_board_discussion_read_v1(b,NULL);
 IF r->'posts'->0->>'body'<>'Edited qualification update' THEN RAISE EXCEPTION 'edit did not persist'; END IF;
 revision:=(r->'posts'->0->>'updated_at')::timestamptz;
 PERFORM public.wm_board_discussion_delete_v1(b,post,revision);
 IF jsonb_array_length(public.wm_board_discussion_read_v1(b,NULL)->'posts')<>0 THEN RAISE EXCEPTION 'deleted thread visible'; END IF;
 -- Verify a restricted projection cannot read a shared view or discussion.
 PERFORM public.wm_board_column_access_set_v1(b,c,(SELECT (public.wm_get_board_shell(b)->'board'->>'updated_at')::timestamptz),'view',ARRAY[e]);
 PERFORM set_config('request.jwt.claims',current_setting('fixture.viewer'),true);
 denied:=false; BEGIN PERFORM public.wm_board_saved_views_read_v2(b); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'restricted view leak'; END IF;
 denied:=false; BEGIN PERFORM public.wm_board_discussion_read_v1(b,NULL); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'restricted discussion leak'; END IF;
 PERFORM set_config('request.jwt.claims',current_setting('fixture.owner'),true);
 PERFORM public.wm_board_saved_view_delete_v2(b,saved);
 IF EXISTS(SELECT 1 FROM public.wm_board_saved_views_read_v2(b) x WHERE x.id=saved) THEN RAISE EXCEPTION 'deleted view remains'; END IF;
 PERFORM set_config('request.jwt.claims','{}',true);
 denied:=false; BEGIN PERFORM public.wm_board_discussion_read_v1(b,NULL); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'unsigned read'; END IF;
END $test$;
RESET ROLE;
DO $grants$
BEGIN
 IF has_function_privilege('anon','public.wm_board_discussion_read_v1(uuid,uuid)','EXECUTE') OR
 has_function_privilege('anon','public.wm_board_saved_views_read_v2(uuid)','EXECUTE') OR
 has_table_privilege('authenticated','private.wm_board_discussion_messages_v1','SELECT') OR
 has_table_privilege('authenticated','public.work_board_views','INSERT')
 THEN RAISE EXCEPTION 'unintended direct access'; END IF;
END $grants$;
ROLLBACK;
SELECT 'CP_BOARD_COLLABORATION_10_ROLLBACK_PASS' AS result;
