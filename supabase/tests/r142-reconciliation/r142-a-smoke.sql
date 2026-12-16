-- Disposable fixture only. All test rows roll back. Candidate installation is separate.
BEGIN;
SET LOCAL statement_timeout='60s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 actor uuid; sid uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); i uuid:=gen_random_uuid();
 original_revision timestamptz; result jsonb; update_id bigint; viewer uuid; viewer_sid uuid:=gen_random_uuid();
 target uuid; checked integer:=0;
BEGIN
 -- Test observed guard against both established synthetic bootstrap identities.
 FOR target IN SELECT p.id FROM public.profiles p JOIN public.apsyntra_role_bootstrap_identities bi ON bi.user_id=p.id WHERE p.status='active' LOOP
   BEGIN
     UPDATE public.profiles SET platform_role='employee' WHERE id=target;
     RAISE EXCEPTION 'Bootstrap demotion unexpectedly allowed';
   EXCEPTION WHEN insufficient_privilege THEN
     IF SQLERRM<>'Bootstrap Administrator platform role and active status are protected' THEN RAISE; END IF;
   END;
   BEGIN
     DELETE FROM public.profiles WHERE id=target;
     RAISE EXCEPTION 'Bootstrap deletion unexpectedly allowed';
   EXCEPTION WHEN insufficient_privilege THEN
     IF SQLERRM<>'Bootstrap Administrator profile cannot be deleted' THEN RAISE; END IF;
   END;
   checked:=checked+1;
 END LOOP;
 IF checked<>2 THEN RAISE EXCEPTION 'Expected two protected synthetic identities'; END IF;
 SELECT p.id INTO STRICT actor FROM public.profiles p WHERE p.id='10000000-0000-4000-8000-000000000001' AND p.status='active';
 SELECT p.id INTO STRICT viewer FROM public.profiles p WHERE lower(p.email)='melimbaga@watchdogautomation.com.ph' AND p.status='active';
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sid,actor,now(),now(),now()+interval '1 day'),(viewer_sid,viewer,now(),now(),now()+interval '1 day');
 UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES(sid,actor,w),(viewer_sid,viewer,w);
 INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES(b,w,'Disposable R142-A acceptance','Synthetic ordinary board',actor,actor);
 INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(b,actor,'owner',actor),(b,viewer,'viewer',actor)
 ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
 INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(g,b,'Original group',0,'#5b7cfa') RETURNING updated_at INTO original_revision;
 INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(i,b,g,'Synthetic item',actor,actor);
 SELECT updated_at INTO STRICT original_revision FROM public.work_board_groups WHERE id=g;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF auth.uid() IS DISTINCT FROM actor OR public.work_board_access(b,'edit') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Owner signed context unavailable'; END IF;
 result:=public.wm_r142_group_appearance_v1(b,g,original_revision,'Renamed group','#A1B2C3');
 IF result->>'title' IS DISTINCT FROM 'Renamed group' OR result->>'accentColor' IS DISTINCT FROM '#a1b2c3' THEN RAISE EXCEPTION 'Appearance receipt mismatch'; END IF;
 BEGIN
   PERFORM public.wm_r142_group_appearance_v1(b,g,original_revision,'Stale title','#000000');
   RAISE EXCEPTION 'Stale appearance revision accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
   PERFORM public.wm_r142_group_appearance_v1(b,g,(result->>'updatedAt')::timestamptz,'Invalid color','red');
   RAISE EXCEPTION 'Invalid color accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 result:=public.wm_r142_item_update_post_v1(b,i,'  Synthetic update  ');
 update_id:=(result->>'id')::bigint;
 IF result->>'body' IS DISTINCT FROM 'Synthetic update' OR (result->>'authorId')::uuid IS DISTINCT FROM actor OR update_id IS NULL THEN RAISE EXCEPTION 'Update receipt mismatch'; END IF;
 result:=public.wm_r142_item_updates_read_v1(b,i);
 IF jsonb_array_length(result->'updates') IS DISTINCT FROM 1 OR result->'updates'->0->>'id' IS DISTINCT FROM update_id::text OR result->>'canPost' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Update read mismatch'; END IF;
 BEGIN
   PERFORM public.wm_r142_item_update_post_v1(b,i,'   ');
   RAISE EXCEPTION 'Empty update accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
   PERFORM public.wm_r142_item_update_post_v1(b,i,repeat('x',5001));
   RAISE EXCEPTION 'Oversize update accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 EXECUTE 'RESET ROLE';
 IF NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE id=g AND title='Renamed group' AND accent_color='#a1b2c3') OR NOT EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE id=update_id AND item_id=i AND board_id=b AND created_by=actor AND body='Synthetic update') THEN RAISE EXCEPTION 'Persisted appearance or update mismatch'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'role','authenticated','session_id',viewer_sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.work_board_access(b,'view') IS DISTINCT FROM true OR public.work_board_access(b,'edit') IS DISTINCT FROM false THEN RAISE EXCEPTION 'Viewer fixture access mismatch'; END IF;
 result:=public.wm_r142_item_updates_read_v1(b,i);
 IF result->>'canPost' IS DISTINCT FROM 'false' OR jsonb_array_length(result->'updates') IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Viewer read mismatch'; END IF;
 BEGIN
   PERFORM public.wm_r142_item_update_post_v1(b,i,'Viewer should not post');
   RAISE EXCEPTION 'Viewer update posting unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
   PERFORM public.wm_r142_group_appearance_v1(b,g,original_revision,'Viewer title','#000000');
   RAISE EXCEPTION 'Viewer appearance write unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',gen_random_uuid())::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN
   PERFORM public.wm_r142_item_updates_read_v1(b,i);
   RAISE EXCEPTION 'Invalid signed session unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 IF (SELECT count(*) FROM public.work_board_item_updates WHERE item_id=i)<>1 THEN RAISE EXCEPTION 'Denied update attempts mutated state'; END IF;
END;
$test$;
ROLLBACK;
SELECT 'R142_A_SMOKE_PASS';
