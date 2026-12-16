-- Disposable replay only. All synthetic records and test mutations roll back.
BEGIN;
SET LOCAL statement_timeout='60s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 actor uuid; viewer uuid; sid uuid:=gen_random_uuid(); vsid uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid(); other_b uuid:=gen_random_uuid(); protected_b uuid:=gen_random_uuid();
 c uuid:=gen_random_uuid(); hidden_c uuid:=gen_random_uuid(); required_c uuid:=gen_random_uuid(); foreign_c uuid:=gen_random_uuid();
 rev timestamptz; initial_rev timestamptz; protected_rev timestamptz; r jsonb; text_value text:='<b>synthetic & description</b>'; n integer;
BEGIN
 SELECT id INTO STRICT actor FROM public.profiles WHERE id='10000000-0000-4000-8000-000000000001' AND status='active';
 SELECT id INTO STRICT viewer FROM public.profiles WHERE lower(email)='melimbaga@watchdogautomation.com.ph' AND status='active';
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sid,actor,now(),now(),now()+interval '1 day'),(vsid,viewer,now(),now(),now()+interval '1 day');
 UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES(sid,actor,w),(vsid,viewer,w);
 INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES
 (b,w,'Disposable V13 description board','Synthetic ordinary board',actor,actor),
 (other_b,w,'Disposable V13 other board','Synthetic ordinary board',actor,actor),
 (protected_b,w,'Disposable V13 protected board','[APSYNTRA:MODULE:V13_TEST]',actor,actor);
 INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(b,actor,'owner',actor),(b,viewer,'viewer',actor),(other_b,actor,'owner',actor),(protected_b,actor,'owner',actor) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
 INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,position,visible,required,created_by,updated_by) VALUES
 (c,b,'custom_v13_description','Description target','text',0,true,false,actor,actor),
 (hidden_c,b,'custom_v13_hidden','Hidden target','text',1,false,false,actor,actor),
 (required_c,b,'custom_v13_required','Required target','text',2,true,true,actor,actor),
 (foreign_c,other_b,'custom_v13_foreign','Other target','text',0,true,false,actor,actor);
 SELECT updated_at INTO STRICT rev FROM public.work_boards WHERE id=b;
 initial_rev:=rev;
 SELECT updated_at INTO STRICT protected_rev FROM public.work_boards WHERE id=protected_b;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.work_board_access(b,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Owner fixture is not authorized'; END IF;
 r:=public.wm_board_column_description(b,c,rev,'read',NULL);
 IF r->>'description' IS DISTINCT FROM '' THEN RAISE EXCEPTION 'Initial manager read mismatch'; END IF;
 r:=public.wm_board_column_descriptions_read(b,rev);
 IF r->'descriptions' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'Initial batch read mismatch'; END IF;
 r:=public.wm_board_column_description(b,c,rev,'save',text_value);
 IF r->>'description' IS DISTINCT FROM text_value OR (r->>'column_id')::uuid IS DISTINCT FROM c OR (r->>'board_id')::uuid IS DISTINCT FROM b THEN RAISE EXCEPTION 'Save receipt mismatch'; END IF;
 rev:=(r->>'updated_at')::timestamptz;
 IF rev IS NULL OR rev=initial_rev THEN RAISE EXCEPTION 'Board revision was not advanced'; END IF;
 r:=public.wm_board_column_description(b,c,rev,'save',text_value);
 IF (r->>'updated_at')::timestamptz IS DISTINCT FROM rev THEN RAISE EXCEPTION 'Identical save changed revision'; END IF;
 BEGIN PERFORM public.wm_board_column_description(b,c,initial_rev,'save','stale'); RAISE EXCEPTION 'Stale write accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_descriptions_read(b,initial_rev); RAISE EXCEPTION 'Stale read accepted'; EXCEPTION WHEN serialization_failure THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,c,rev,'save',repeat('x',501)); RAISE EXCEPTION 'Oversize description accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,c,rev,'save',NULL); RAISE EXCEPTION 'Null description accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,c,rev,'unknown',NULL); RAISE EXCEPTION 'Unknown operation accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,foreign_c,rev,'save','foreign'); RAISE EXCEPTION 'Cross-board write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,required_c,rev,'save','required'); RAISE EXCEPTION 'Required column write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_descriptions_read(protected_b,protected_rev); RAISE EXCEPTION 'Protected board read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(protected_b,c,protected_rev,'save','protected'); RAISE EXCEPTION 'Protected board write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 r:=public.wm_board_column_description(b,hidden_c,rev,'save','Hidden metadata'); rev:=(r->>'updated_at')::timestamptz;
 r:=public.wm_board_column_descriptions_read(b,rev);
 IF r->'descriptions' IS DISTINCT FROM jsonb_build_array(jsonb_build_object('column_id',c,'description',text_value)) THEN RAISE EXCEPTION 'Visible batch read mismatch or hidden metadata exposed'; END IF;
 EXECUTE 'RESET ROLE';
 IF NOT EXISTS(SELECT 1 FROM private.wm_column_descriptions WHERE column_id=c AND description=text_value) OR NOT EXISTS(SELECT 1 FROM private.wm_column_descriptions WHERE column_id=hidden_c AND description='Hidden metadata') THEN RAISE EXCEPTION 'Persisted metadata mismatch'; END IF;
 IF (SELECT count(*) FROM public.work_board_events WHERE board_id=b AND event_type='column.updated' AND entity_id=c::text AND payload->>'description_changed'='true' AND actor_id=actor)<>1 THEN RAISE EXCEPTION 'Audit event missing or duplicate'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',viewer,'role','authenticated','session_id',vsid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',viewer::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.work_board_access(b,'view') IS DISTINCT FROM true OR public.work_board_access(b,'manage') IS DISTINCT FROM false OR public.work_board_access(other_b,'view') IS DISTINCT FROM false THEN RAISE EXCEPTION 'Viewer fixture access mismatch'; END IF;
 r:=public.wm_board_column_descriptions_read(b,rev);
 IF r->'descriptions' IS DISTINCT FROM jsonb_build_array(jsonb_build_object('column_id',c,'description',text_value)) THEN RAISE EXCEPTION 'Viewer read mismatch'; END IF;
 BEGIN PERFORM public.wm_board_column_description(b,c,rev,'save','viewer'); RAISE EXCEPTION 'Viewer write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,c,rev,'read',NULL); RAISE EXCEPTION 'Manager-only read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_descriptions_read(other_b,rev); RAISE EXCEPTION 'Nonmember read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',gen_random_uuid())::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 BEGIN PERFORM public.wm_board_column_descriptions_read(b,rev); RAISE EXCEPTION 'Invalid session read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.wm_board_column_description(b,c,rev,'save','invalid session'); RAISE EXCEPTION 'Invalid session write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 IF (SELECT description FROM private.wm_column_descriptions WHERE column_id=c) IS DISTINCT FROM text_value OR (SELECT updated_at FROM public.work_boards WHERE id=b) IS DISTINCT FROM rev THEN RAISE EXCEPTION 'Denied actions changed state'; END IF;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 r:=public.wm_board_column_description(b,c,rev,'save',repeat('x',500)); rev:=(r->>'updated_at')::timestamptz;
 IF char_length(r->>'description') IS DISTINCT FROM 500 THEN RAISE EXCEPTION '500-character boundary mismatch'; END IF;
 r:=public.wm_board_column_description(b,c,rev,'save',''); rev:=(r->>'updated_at')::timestamptz;
 IF r->>'description' IS DISTINCT FROM '' THEN RAISE EXCEPTION 'Clear receipt mismatch'; END IF;
 r:=public.wm_board_column_descriptions_read(b,rev);
 IF r->'descriptions' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'Cleared or hidden metadata still exposed'; END IF;
 EXECUTE 'RESET ROLE';
 IF EXISTS(SELECT 1 FROM private.wm_column_descriptions WHERE column_id=c) THEN RAISE EXCEPTION 'Clear did not remove metadata'; END IF;
 DELETE FROM public.work_board_columns WHERE id=hidden_c;
 IF EXISTS(SELECT 1 FROM private.wm_column_descriptions WHERE column_id=hidden_c) THEN RAISE EXCEPTION 'Column deletion did not cascade'; END IF;
 RAISE NOTICE 'R142_V13 owner save/read, CAS, 500-character boundary, visibility, viewer/nonmember/invalid-session denials, protected/required/foreign column denials, audit and cascade PASS';
END;
$test$;
ROLLBACK;
SELECT 'R142_V13_COLUMN_DESCRIPTION_SMOKE_PASS';
