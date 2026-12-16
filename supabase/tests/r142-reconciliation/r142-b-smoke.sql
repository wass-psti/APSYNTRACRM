-- Local-only integrated A/S/B smoke test; all fixture rows roll back.
BEGIN;
SET LOCAL statement_timeout='180s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 actor uuid; viewer uuid; sid uuid:=gen_random_uuid(); vsid uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid(); dest uuid:=gen_random_uuid(); bad uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); i uuid:=gen_random_uuid(); keep_g uuid:=gen_random_uuid(); dest_g uuid:=gen_random_uuid(); bad_g uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); dc uuid:=gen_random_uuid(); de uuid:=gen_random_uuid();
 sub_id uuid; u_id bigint; u_created timestamptz; u_updated timestamptz;
 rev timestamptz; original_rev timestamptz; r jsonb; copied_g uuid; copied_i uuid; copied_sub uuid; n integer; last_n integer:=0; size_g uuid:=gen_random_uuid();
 group_count integer; src_count integer; t timestamptz; timings jsonb:='{}';
BEGIN
 SELECT id INTO STRICT actor FROM public.profiles WHERE id='10000000-0000-4000-8000-000000000001' AND status='active';
 SELECT id INTO STRICT viewer FROM public.profiles WHERE lower(email)='melimbaga@watchdogautomation.com.ph' AND status='active';
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sid,actor,now(),now(),now()+interval '1 day'),(vsid,viewer,now(),now(),now()+interval '1 day');
 UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES(sid,actor,w),(vsid,viewer,w);
 INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES(b,w,'Disposable R142-B source','Synthetic ordinary board',actor,actor),(dest,w,'Disposable R142-B destination','Synthetic ordinary board',actor,actor),(bad,w,'Disposable R142-B incompatible','Synthetic ordinary board',actor,actor);
 INSERT INTO public.work_board_members(board_id,user_id,role,added_by) SELECT board_id,user_id,role,actor FROM unnest(ARRAY[b,dest,bad]) AS q(board_id) CROSS JOIN (VALUES(actor,'owner'),(viewer,'viewer')) AS m(user_id,role) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
 INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(g,b,'Source group',0,'#5b7cfa'),(keep_g,b,'Keep group',1,'#5b7cfa'),(dest_g,dest,'Existing destination',0,'#5b7cfa'),(bad_g,bad,'Incompatible destination',0,'#5b7cfa');
 INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,position,created_by,updated_by) VALUES(c,b,'r142_test_value','Value','text',0,actor,actor),(e,b,'r142_test_ref','Reference','long_text',1,actor,actor),(dc,dest,'r142_test_value','Value','text',0,actor,actor),(de,dest,'r142_test_ref','Reference','long_text',1,actor,actor);
 INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(i,b,g,'Parent item',actor,actor);
 INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(i,c,to_jsonb('Ordinary cell'::text),actor);
 INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by) VALUES(b,i,e,'Synthetic extended reference',actor);
 IF private.wm_group_ops_compatible_v1(b,dest) IS DISTINCT FROM true OR private.wm_group_ops_compatible_v1(b,bad) IS DISTINCT FROM false THEN RAISE EXCEPTION 'B fixture compatibility mismatch'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 r:=public.wm_board_subitems_mutate_v1(b,i,'create',NULL,NULL,jsonb_build_object('title','Child to copy','owner_id',viewer,'status','working'));
 sub_id:=(r->'items'->0->>'id')::uuid;
 r:=public.wm_r142_item_update_post_v1(b,i,'Update to copy'); u_id:=(r->>'id')::bigint;
 EXECUTE 'RESET ROLE';
 SELECT created_at,updated_at INTO STRICT u_created,u_updated FROM public.work_board_item_updates WHERE id=u_id;
 SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=g;
 EXECUTE 'SET LOCAL ROLE authenticated';
 r:=public.wm_r142_group_appearance_v1(b,g,rev,'Renamed source','#A1B2C3'); rev:=(r->>'updatedAt')::timestamptz;
 r:=public.wm_group_destinations_v1(b,g);
 IF NOT coalesce((r->'destinations') ? dest::text,false) OR coalesce((r->'destinations') ? bad::text,false) THEN RAISE EXCEPTION 'B destination picker mismatch'; END IF;
 BEGIN
  PERFORM public.wm_group_operation_v1(b,g,rev,'move',bad); RAISE EXCEPTION 'Incompatible transfer accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 original_rev:=rev;
 r:=public.wm_group_operation_v1(b,g,rev,'items',NULL); copied_g:=(r->>'groupId')::uuid;
 EXECUTE 'RESET ROLE';
 SELECT id INTO STRICT copied_i FROM public.work_board_items WHERE group_id=copied_g;
 IF copied_g=g OR copied_i=i OR NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE id=copied_g AND board_id=b AND accent_color='#a1b2c3') OR NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE parent_id=copied_i AND id<>sub_id AND title='Child to copy' AND owner_id=viewer AND status='working') OR EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE item_id=copied_i) THEN RAISE EXCEPTION 'B items-only copy mismatch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_item_values WHERE item_id=copied_i AND column_id=c AND value=to_jsonb('Ordinary cell'::text)) OR NOT EXISTS(SELECT 1 FROM public.work_board_import_extended_refs WHERE item_id=copied_i AND column_id=e AND board_id=b AND content='Synthetic extended reference') THEN RAISE EXCEPTION 'B cell/reference copy mismatch'; END IF;
 SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=g;
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN
  PERFORM public.wm_group_operation_v1(b,g,original_rev,'items',NULL); RAISE EXCEPTION 'B stale duplication accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 r:=public.wm_group_operation_v1(b,g,rev,'updates',NULL); copied_g:=(r->>'groupId')::uuid;
 EXECUTE 'RESET ROLE';
 SELECT id INTO STRICT copied_i FROM public.work_board_items WHERE group_id=copied_g;
 SELECT id INTO STRICT copied_sub FROM private.wm_board_subitems_v1 WHERE parent_id=copied_i AND archived_at IS NULL;
 IF copied_i=i OR copied_sub=sub_id OR NOT EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE item_id=copied_i AND board_id=b AND id<>u_id AND body='Update to copy' AND created_by=actor AND created_at=u_created AND updated_at=u_updated) THEN RAISE EXCEPTION 'B update copy identity/authorship mismatch'; END IF;
 SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=g;
 EXECUTE 'SET LOCAL ROLE authenticated';
 r:=public.wm_group_operation_v1(b,g,rev,'move',dest);
 IF (r->>'groupId')::uuid IS DISTINCT FROM g OR (r->>'destinationId')::uuid IS DISTINCT FROM dest THEN RAISE EXCEPTION 'B move receipt mismatch'; END IF;
 r:=public.wm_board_subitems_read_v1(dest,i);
 IF jsonb_array_length(r->'items') IS DISTINCT FROM 1 OR (r->'items'->0->>'id')::uuid IS DISTINCT FROM sub_id THEN RAISE EXCEPTION 'B moved subitem read mismatch'; END IF;
 r:=public.wm_r142_item_updates_read_v1(dest,i);
 IF jsonb_array_length(r->'updates') IS DISTINCT FROM 1 OR (r->'updates'->0->>'id')::bigint IS DISTINCT FROM u_id THEN RAISE EXCEPTION 'B moved update read mismatch'; END IF;
 EXECUTE 'RESET ROLE';
 IF NOT EXISTS(SELECT 1 FROM public.work_board_groups WHERE id=g AND board_id=dest) OR NOT EXISTS(SELECT 1 FROM public.work_board_items WHERE id=i AND group_id=g AND board_id=dest) OR NOT EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE id=sub_id AND parent_id=i) OR NOT EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE id=u_id AND item_id=i AND board_id=dest AND created_by=actor AND created_at=u_created AND updated_at=u_updated) OR NOT EXISTS(SELECT 1 FROM public.work_board_item_values WHERE item_id=i AND column_id=dc AND value=to_jsonb('Ordinary cell'::text)) OR NOT EXISTS(SELECT 1 FROM public.work_board_import_extended_refs WHERE item_id=i AND column_id=de AND board_id=dest AND content='Synthetic extended reference') OR EXISTS(SELECT 1 FROM public.work_board_item_values WHERE item_id=i AND column_id=c) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs WHERE item_id=i AND column_id=e) THEN RAISE EXCEPTION 'B move persistence/remapping mismatch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_items WHERE id=copied_i AND group_id=copied_g AND board_id=b) THEN RAISE EXCEPTION 'B move modified independent duplicate'; END IF;
 SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=g;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'role','authenticated','session_id',vsid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN
  PERFORM public.wm_group_operation_v1(dest,g,rev,'items',NULL); RAISE EXCEPTION 'Viewer duplicate accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM public.wm_group_operation_v1(dest,g,rev,'move',b); RAISE EXCEPTION 'Viewer transfer accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 -- Capacity boundary tests: incremental parent rows, then fresh duplication at each size.
 INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) SELECT size_g,b,'Capacity fixture',coalesce(max(position),-1)+1,'#5b7cfa' FROM public.work_board_groups WHERE board_id=b;
 FOREACH n IN ARRAY ARRAY[200,201,500,501] LOOP
  INSERT INTO public.work_board_items(board_id,group_id,title,position,created_by,updated_by) SELECT b,size_g,'Capacity item '||k,k-1,actor,actor FROM generate_series(last_n+1,n) k;
  last_n:=n;
  SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=size_g;
  SELECT count(*) INTO group_count FROM public.work_board_groups WHERE board_id=b;
  SELECT count(*) INTO src_count FROM public.work_board_items WHERE board_id=b;
  EXECUTE 'SET LOCAL ROLE authenticated';
  IF n<=500 THEN
   t:=clock_timestamp(); r:=public.wm_group_operation_v1(b,size_g,rev,'items',NULL);
   timings:=timings||jsonb_build_object(n::text,extract(epoch FROM clock_timestamp()-t)*1000);
   copied_g:=(r->>'groupId')::uuid;
   EXECUTE 'RESET ROLE';
   IF (SELECT count(*) FROM public.work_board_items WHERE group_id=copied_g)<>n OR (SELECT count(*) FROM public.work_board_items WHERE group_id=size_g)<>n THEN RAISE EXCEPTION 'B capacity copy mismatch at %',n; END IF;
  ELSE
   BEGIN
    PERFORM public.wm_group_operation_v1(b,size_g,rev,'items',NULL); RAISE EXCEPTION 'B 501-item duplicate accepted';
   EXCEPTION WHEN program_limit_exceeded THEN NULL; END;
   EXECUTE 'RESET ROLE';
   IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=b)<>group_count OR (SELECT count(*) FROM public.work_board_items WHERE board_id=b)<>src_count OR (SELECT updated_at FROM public.work_board_groups WHERE id=size_g) IS DISTINCT FROM rev THEN RAISE EXCEPTION 'B capacity rejection mutated state'; END IF;
  END IF;
 END LOOP;
 RAISE NOTICE 'B capacity duplication timings in milliseconds (single run, not benchmark): %',timings;
END;
$test$;
ROLLBACK;
SELECT 'R142_B_SMOKE_PASS';
