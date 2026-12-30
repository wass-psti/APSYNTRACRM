BEGIN;
SET LOCAL apsyntra.realtime_suppress='on';
DO $fixture$
DECLARE a record; b record; bid uuid:=gen_random_uuid();
BEGIN
 CREATE TEMP TABLE qualify_profile_actors ON COMMIT DROP AS
 SELECT DISTINCT ON (p.id) p.id actor,s.id sid,
 coalesce((SELECT ch.workspace_id FROM private.ws01_session_choices ch JOIN public.workspace_members wm ON wm.user_id=p.id AND wm.workspace_id=ch.workspace_id AND wm.active WHERE ch.session_id=s.id AND ch.actor_id=p.id LIMIT 1),
 (SELECT wm.workspace_id FROM public.workspace_members wm WHERE wm.user_id=p.id AND wm.active ORDER BY wm.created_at LIMIT 1)) ws
 FROM public.profiles p JOIN auth.sessions s ON s.user_id=p.id WHERE p.status='active' AND (s.not_after IS NULL OR s.not_after>now()) ORDER BY p.id,s.id;
 SELECT * INTO a FROM qualify_profile_actors x WHERE ws IS NOT NULL AND EXISTS(SELECT 1 FROM qualify_profile_actors y WHERE y.ws=x.ws AND y.actor<>x.actor) LIMIT 1;
 SELECT * INTO b FROM qualify_profile_actors WHERE ws=a.ws AND actor<>a.actor LIMIT 1;
 IF b.actor IS NULL THEN RAISE EXCEPTION 'No eligible test sessions'; END IF;
 PERFORM set_config('fixture.a',jsonb_build_object('sub',a.actor,'session_id',a.sid,'role','authenticated')::text,true);
 PERFORM set_config('fixture.b',jsonb_build_object('sub',b.actor,'session_id',b.sid,'role','authenticated')::text,true);
 PERFORM set_config('fixture.ws',a.ws::text,true);
 PERFORM set_config('fixture.board',bid::text,true);
 PERFORM set_config('request.jwt.claims',current_setting('fixture.a'),true);
 INSERT INTO public.work_boards(id,workspace_id,name,created_by,updated_by) VALUES(bid,a.ws,'Profile qualification (rollback)',a.actor,a.actor);
 INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(bid,a.actor,'owner'),(bid,b.actor,'viewer');
 -- Isolate qualification from any existing personal records, all changes rolled back.
 DELETE FROM private.apsyntra_profile_pto_v1 WHERE workspace_id=a.ws AND user_id IN (a.actor,b.actor);
 DELETE FROM private.apsyntra_profile_availability_v1 WHERE workspace_id=a.ws AND user_id IN (a.actor,b.actor);
END $fixture$;
SET LOCAL ROLE authenticated;
DO $tests$
DECLARE w uuid:=current_setting('fixture.ws')::uuid; bid uuid:=current_setting('fixture.board')::uuid; req uuid:=gen_random_uuid(); r jsonb; denied boolean;
BEGIN
 PERFORM set_config('request.jwt.claims',current_setting('fixture.a'),true);
 r:=public.apsyntra_own_board_profile_availability_v1(w,2098);
 IF r->>'revision'<>'0' OR jsonb_array_length(r->'pto')<>0 THEN RAISE EXCEPTION 'Default snapshot'; END IF;
 r:=public.apsyntra_own_board_profile_preferences_set_v1(w,0,'working_from_home','forest','[{"start":"08:00","end":"17:00"},null,null,null,null,null,null]',2098);
 IF r->>'revision'<>'1' OR r->>'status'<>'working_from_home' OR r->>'theme'<>'forest' THEN RAISE EXCEPTION 'Preferences not persisted'; END IF;
 denied:=false; BEGIN PERFORM public.apsyntra_own_board_profile_preferences_set_v1(w,0,'out_sick','rose','[null,null,null,null,null,null,null]',2098); EXCEPTION WHEN SQLSTATE 'PT409' THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Stale preference accepted'; END IF;
 denied:=false; BEGIN PERFORM public.apsyntra_own_board_profile_preferences_set_v1(w,1,'out_sick','rose','[{"start":"17:00","end":"08:00"},null,null,null,null,null,null]',2098); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Invalid hours accepted'; END IF;
 r:=public.apsyntra_own_board_profile_pto_add_v1(w,req,'2098-12-30','2099-01-02','Qualification',2098);
 IF jsonb_array_length(r->'pto')<>1 OR r->'pto'->0->>'days'<>'4' THEN RAISE EXCEPTION 'PTO not persisted'; END IF;
 r:=public.apsyntra_own_board_profile_pto_add_v1(w,req,'2098-12-30','2099-01-02','Qualification',2099);
 IF jsonb_array_length(r->'pto')<>1 THEN RAISE EXCEPTION 'Retry or crossing year failure'; END IF;
 denied:=false; BEGIN PERFORM public.apsyntra_own_board_profile_pto_add_v1(w,gen_random_uuid(),'2099-01-01','2099-01-04','Overlap',2099); EXCEPTION WHEN SQLSTATE 'PT409' THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Overlapping PTO accepted'; END IF;
 PERFORM set_config('request.jwt.claims',current_setting('fixture.b'),true);
 r:=public.apsyntra_board_creator_presence_v1(bid);
 IF r->>'status'<>'working_from_home' OR r ? 'pto' OR r ? 'week' THEN RAISE EXCEPTION 'Presence projection'; END IF;
 r:=public.apsyntra_own_board_profile_pto_remove_v1(w,req,2098);
 IF jsonb_array_length(r->'pto')<>0 THEN RAISE EXCEPTION 'Cross-account visibility'; END IF;
 denied:=false; BEGIN PERFORM public.apsyntra_own_board_profile_availability_v1(gen_random_uuid(),2098); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Cross-workspace accepted'; END IF;
 denied:=false; BEGIN PERFORM 1 FROM private.apsyntra_profile_pto_v1; EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Direct private table access'; END IF;
 PERFORM set_config('request.jwt.claims',current_setting('fixture.a'),true);
 r:=public.apsyntra_own_board_profile_availability_v1(w,2098);
 IF jsonb_array_length(r->'pto')<>1 THEN RAISE EXCEPTION 'Another user deleted PTO'; END IF;
 r:=public.apsyntra_own_board_profile_pto_remove_v1(w,req,2098);
 IF jsonb_array_length(r->'pto')<>0 THEN RAISE EXCEPTION 'PTO not removed'; END IF;
END $tests$;
RESET ROLE;
DO $$ BEGIN IF has_function_privilege('anon','public.apsyntra_own_board_profile_availability_v1(uuid,integer)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_board_profile_pto_add_v1(uuid,uuid,date,date,text,integer)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous execute'; END IF; END $$;
ROLLBACK;
SELECT 'PASS: signed profile preferences, revision, hours, PTO retry/overlap/year/delete, account/workspace isolation, board presence, grants' AS qualification;
