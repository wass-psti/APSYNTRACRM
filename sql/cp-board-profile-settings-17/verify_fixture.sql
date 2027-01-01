\set ON_ERROR_STOP on
\ir ../cp-board-profile-working-16/verify_fixture.sql
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE auth.sessions(id uuid primary key,user_id uuid not null,created_at timestamptz,updated_at timestamptz,refreshed_at timestamp,user_agent text,ip inet,not_after timestamptz);
CREATE TABLE auth.refresh_tokens(id int primary key,session_id uuid references auth.sessions(id) ON DELETE CASCADE);
CREATE OR REPLACE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE plpgsql STABLE AS $$
DECLARE a uuid:=current_setting('fixture.actor')::uuid; s uuid:=current_setting('fixture.session')::uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE id=s AND user_id=a AND (not_after IS NULL OR not_after>now())) THEN RAISE EXCEPTION 'Revoked' USING ERRCODE='42501'; END IF;
 RETURN s;
END $$;
INSERT INTO auth.sessions VALUES
 ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000003',now(),now(),now(),'Windows Chrome','192.0.2.1',null),
 ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000003',now(),now(),now(),'Android Chrome','192.0.2.2',null),
 ('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000011',now(),now(),now(),'Different actor','192.0.2.3',null);
INSERT INTO auth.refresh_tokens VALUES(1,'00000000-0000-4000-8000-000000000022'),(2,'00000000-0000-4000-8000-000000000023');
\ir apply.sql
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
SELECT set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; r jsonb;
BEGIN
 r:=public.apsyntra_own_profile_region_v1(w);
 IF r->>'timezone'<>'Asia/Manila' OR r->>'revision'<>'0' THEN RAISE EXCEPTION 'Bad defaults'; END IF;
 r:=public.apsyntra_own_profile_region_set_v1(w,0,'fr','Europe/Paris','24','dmy','sunday');
 IF r->>'language'<>'fr' OR r->>'firstDay'<>'sunday' OR r->>'revision'<>'1' THEN RAISE EXCEPTION 'Bad save: %',r; END IF;
 BEGIN PERFORM public.apsyntra_own_profile_region_set_v1(w,0,'en','UTC','12','mdy','monday'); RAISE EXCEPTION 'Stale save'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.apsyntra_own_profile_region_set_v1(w,1,'en','Imaginary/Timezone','12','mdy','monday'); RAISE EXCEPTION 'Invalid timezone'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.apsyntra_own_profile_sessions_v1(w);
 IF r->>'total'<>'2' OR jsonb_array_length(r->'sessions')<>2 OR r#>>'{sessions,0,id}'<>'00000000-0000-4000-8000-000000000021' THEN RAISE EXCEPTION 'Bad session list: %',r; END IF;
 BEGIN PERFORM public.apsyntra_own_profile_session_revoke_v1(w,'00000000-0000-4000-8000-000000000023'); RAISE EXCEPTION 'Foreign revoke'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.apsyntra_own_profile_session_revoke_v1(w,'00000000-0000-4000-8000-000000000021'); RAISE EXCEPTION 'Current revoke bypass'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.apsyntra_own_profile_session_revoke_v1(w,'00000000-0000-4000-8000-000000000022');
 IF r->>'total'<>'1' THEN RAISE EXCEPTION 'Other session not revoked'; END IF;
 PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000022',false);
 BEGIN PERFORM public.apsyntra_own_profile_sessions_v1(w); RAISE EXCEPTION 'Revoked session could list'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000011',false);
 PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 r:=public.apsyntra_own_profile_region_v1(w);
 IF r->>'revision'<>'0' THEN RAISE EXCEPTION 'Preferences leaked'; END IF;
 r:=public.apsyntra_own_profile_sessions_v1(w);
 IF r->>'total'<>'1' THEN RAISE EXCEPTION 'Other account changed'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM auth.refresh_tokens WHERE id=1) OR NOT EXISTS(SELECT 1 FROM auth.refresh_tokens WHERE id=2) THEN RAISE EXCEPTION 'Refresh token cascade incorrect'; END IF;
 IF has_table_privilege('authenticated','private.apsyntra_profile_region_v1','SELECT') OR has_function_privilege('anon','public.apsyntra_own_profile_sessions_v1(uuid)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_profile_session_revoke_v1(uuid,uuid)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_profile_region_v1(uuid)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_profile_region_set_v1(uuid,bigint,text,text,text,text,text)','EXECUTE') THEN RAISE EXCEPTION 'Access exposed'; END IF;
END $$;
SELECT 'PROFILE_SETTINGS_17_FIXTURE_PASS' AS result;
