\set ON_ERROR_STOP on
\ir ../cp-board-profile-settings-17/verify_fixture.sql
\ir apply.sql
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
SELECT set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; r jsonb;
BEGIN
 r:=public.apsyntra_own_board_desktop_preferences_v1(w);
 IF r->>'enabled'<>'false' OR r->>'revision'<>'0' THEN RAISE EXCEPTION 'Desktop default not off'; END IF;
 r:=public.apsyntra_own_board_desktop_preferences_set_v1(w,0,true);
 IF r->>'enabled'<>'true' OR r->>'revision'<>'1' THEN RAISE EXCEPTION 'Save failed'; END IF;
 IF public.apsyntra_own_board_desktop_preferences_v1(w) IS DISTINCT FROM r THEN RAISE EXCEPTION 'Persistence failed'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_desktop_preferences_set_v1(w,0,false); RAISE EXCEPTION 'Stale accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.apsyntra_own_board_desktop_preferences_v1('00000000-0000-4000-8000-000000000099'); RAISE EXCEPTION 'Foreign workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000022',false);
 BEGIN PERFORM public.apsyntra_own_board_desktop_preferences_v1(w); RAISE EXCEPTION 'Revoked session accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000011',false);
 PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 r:=public.apsyntra_own_board_desktop_preferences_v1(w);
 IF r->>'enabled'<>'false' OR r->>'revision'<>'0' THEN RAISE EXCEPTION 'Data leaked across accounts'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('authenticated','private.apsyntra_board_desktop_preferences_v1','SELECT') OR has_table_privilege('anon','private.apsyntra_board_desktop_preferences_v1','SELECT')
 OR has_function_privilege('anon','public.apsyntra_own_board_desktop_preferences_v1(uuid)','EXECUTE')
 OR has_function_privilege('anon','public.apsyntra_own_board_desktop_preferences_set_v1(uuid,bigint,boolean)','EXECUTE')
 OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='private.apsyntra_board_desktop_preferences_v1'::regclass)
 THEN RAISE EXCEPTION 'Desktop access is exposed'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_18_FIXTURE_PASS' AS result;
