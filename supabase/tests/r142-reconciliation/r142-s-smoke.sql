-- Local-only, rollback-only acceptance. Uses the same signed identity fixtures as V6.
BEGIN;
SET LOCAL statement_timeout='90s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 actor uuid; viewer uuid; sid uuid:=gen_random_uuid(); vsid uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); i uuid:=gen_random_uuid(); other_i uuid:=gen_random_uuid();
 child uuid; archived_child uuid; rev timestamptz; old_rev timestamptz; r jsonb;
BEGIN
 SELECT id INTO STRICT actor FROM public.profiles WHERE id='10000000-0000-4000-8000-000000000001' AND status='active';
 SELECT id INTO STRICT viewer FROM public.profiles WHERE lower(email)='melimbaga@watchdogautomation.com.ph' AND status='active';
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sid,actor,now(),now(),now()+interval '1 day'),(vsid,viewer,now(),now(),now()+interval '1 day');
 UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES(sid,actor,w),(vsid,viewer,w);
 INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES(b,w,'Disposable R142-S acceptance','Synthetic ordinary board',actor,actor);
 INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(b,actor,'owner',actor),(b,viewer,'viewer',actor) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
 INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(g,b,'S fixture',0,'#5b7cfa');
 INSERT INTO public.work_board_items(id,board_id,group_id,title,position,created_by,updated_by) VALUES(i,b,g,'Parent',0,actor,actor),(other_i,b,g,'Other parent',1,actor,actor);
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='private.wm_board_subitems_v1'::regclass) OR has_table_privilege('authenticated','private.wm_board_subitems_v1','SELECT,INSERT,UPDATE,DELETE') OR has_table_privilege('anon','private.wm_board_subitems_v1','SELECT,INSERT,UPDATE,DELETE') THEN RAISE EXCEPTION 'Subitem direct table access is not restricted'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.work_board_access(b,'edit') IS DISTINCT FROM true THEN RAISE EXCEPTION 'S owner context unavailable'; END IF;
 r:=public.wm_board_subitems_mutate_v1(b,i,'create',NULL,NULL,jsonb_build_object('title','  First child  ','owner_id',viewer,'status','working','due_date','2026-12-20','due_time','09:15:00'));
 IF jsonb_array_length(r->'items') IS DISTINCT FROM 1 OR r->'items'->0->>'title' IS DISTINCT FROM 'First child' OR (r->'items'->0->>'parent_id')::uuid IS DISTINCT FROM i OR (r->'items'->0->>'owner_id')::uuid IS DISTINCT FROM viewer OR (r->'items'->0->>'created_by')::uuid IS DISTINCT FROM actor THEN RAISE EXCEPTION 'S create receipt mismatch'; END IF;
 child:=(r->'items'->0->>'id')::uuid; old_rev:=(r->'items'->0->>'updated_at')::timestamptz;
 r:=public.wm_board_subitems_mutate_v1(b,i,'update',child,old_rev,'{"title":"Updated child","status":"done"}'::jsonb);
 rev:=(r->'items'->0->>'updated_at')::timestamptz;
 IF (r->'items'->0->>'id')::uuid IS DISTINCT FROM child OR r->'items'->0->>'title' IS DISTINCT FROM 'Updated child' OR r->'items'->0->>'status' IS DISTINCT FROM 'done' OR rev IS NOT DISTINCT FROM old_rev THEN RAISE EXCEPTION 'S update receipt mismatch'; END IF;
 BEGIN
  PERFORM public.wm_board_subitems_mutate_v1(b,i,'update',child,old_rev,'{"title":"stale"}'); RAISE EXCEPTION 'S stale accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.wm_board_subitems_mutate_v1(b,other_i,'update',child,rev,'{"title":"wrong parent"}'); RAISE EXCEPTION 'S wrong parent accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN
  PERFORM public.wm_board_subitems_mutate_v1(b,i,'create',NULL,NULL,'{"title":"invalid","due_time":"09:00"}'); RAISE EXCEPTION 'S time without date accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.wm_board_subitems_mutate_v1(b,i,'create',NULL,NULL,'{"title":"invalid","status":"invalid"}'); RAISE EXCEPTION 'S invalid status accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.wm_board_subitems_mutate_v1(b,other_i,'create',NULL,NULL,'{"title":"Archive me"}');
 archived_child:=(r->'items'->0->>'id')::uuid;
 r:=public.wm_board_subitems_mutate_v1(b,other_i,'archive',archived_child,(r->'items'->0->>'updated_at')::timestamptz,'{}');
 IF jsonb_array_length(r->'items') IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'Archived child still visible'; END IF;
 EXECUTE 'RESET ROLE';
 IF NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE id=child AND parent_id=i AND title='Updated child' AND status='done' AND owner_id=viewer AND due_date='2026-12-20' AND due_time='09:15' AND created_by=actor) OR NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE id=archived_child AND archived_at IS NOT NULL) THEN RAISE EXCEPTION 'S persistence mismatch'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'role','authenticated','session_id',vsid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 r:=public.wm_board_subitems_read_v1(b,i);
 IF jsonb_array_length(r->'items') IS DISTINCT FROM 1 OR r->>'editable' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'S viewer read mismatch'; END IF;
 BEGIN
  PERFORM public.wm_board_subitems_mutate_v1(b,i,'create',NULL,NULL,'{"title":"denied"}'); RAISE EXCEPTION 'S viewer create accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.wm_board_subitems_mutate_v1(b,i,'delete',child,rev,'{}'); RAISE EXCEPTION 'S viewer delete accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',gen_random_uuid())::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN
  PERFORM public.wm_board_subitems_read_v1(b,i); RAISE EXCEPTION 'S invalid session accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 r:=public.wm_board_subitems_mutate_v1(b,i,'delete',child,rev,'{}');
 IF jsonb_array_length(r->'items') IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'S delete receipt mismatch'; END IF;
 EXECUTE 'RESET ROLE';
 IF EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE id=child) THEN RAISE EXCEPTION 'S delete did not persist'; END IF;
 DELETE FROM public.work_board_items WHERE id=other_i;
 IF EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE parent_id=other_i) THEN RAISE EXCEPTION 'S parent cascade failed'; END IF;
END;
$test$;
ROLLBACK;
SELECT 'R142_S_SMOKE_PASS';
