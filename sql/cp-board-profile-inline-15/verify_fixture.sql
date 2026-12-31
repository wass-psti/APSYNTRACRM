-- Disposable blank PostgreSQL database only. Reuse the status-14 projection
-- fixture before testing the expanded projection and write contract.
\set ON_ERROR_STOP on
\ir ../cp-board-profile-status-14/verify_fixture.sql
CREATE ROLE service_role;
-- Model the signed actor and active membership guard for two synthetic users.
CREATE OR REPLACE FUNCTION private.apsyntra_own_profile_details_actor_v1(w uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE actor uuid:=current_setting('fixture.actor',true)::uuid;
BEGIN
 IF w::text IS DISTINCT FROM current_setting('fixture.workspace',true)
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id
 WHERE wm.workspace_id=w AND wm.user_id=actor AND wm.active AND p.status='active')
 THEN RAISE EXCEPTION 'Workspace unavailable' USING ERRCODE='42501'; END IF;
 RETURN actor;
END $$;
CREATE FUNCTION private.apsyntra_own_profile_clean_text_v1(p_value text,p_max integer) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v text;
BEGIN
 IF p_value IS NULL THEN RETURN NULL; END IF;
 IF p_value ~ '[[:cntrl:]<>]' THEN RAISE EXCEPTION 'Invalid text' USING ERRCODE='22023'; END IF;
 v:=nullif(btrim(pg_catalog.normalize(p_value,'NFC')),'');
 IF char_length(v)>p_max THEN RAISE EXCEPTION 'Too long' USING ERRCODE='22023'; END IF;
 RETURN v;
END $$;
UPDATE public.workspace_members SET active=true;
INSERT INTO public.profiles VALUES ('00000000-0000-4000-8000-000000000011','active');
INSERT INTO public.workspace_members VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000011',true);
\ir apply.sql
SET ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000002',false);
SELECT set_config('fixture.board','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; b uuid:='00000000-0000-4000-8000-000000000001'; r jsonb;
BEGIN
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF (r->'headline') IS DISTINCT FROM 'null'::jsonb OR (r->>'headlineRevision')::int IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'Wrong initial projection: %',r; END IF;
 r:=public.apsyntra_own_board_profile_headline_set_v1(w,0,' Personal headline ');
 IF r->>'headline' IS DISTINCT FROM 'Personal headline' OR (r->>'headlineRevision')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Unexpected write response: %',r; END IF;
 r:=public.apsyntra_own_board_profile_headline_set_v1(w,0,'Personal headline');
 IF (r->>'headlineRevision')::int IS DISTINCT FROM 1 THEN RAISE EXCEPTION 'Idempotent retry changed revision'; END IF;
 BEGIN
  PERFORM public.apsyntra_own_board_profile_headline_set_v1(w,0,'Stale change');
  RAISE EXCEPTION 'Stale edit accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.apsyntra_own_board_profile_headline_set_v1(w,1,'<bad>');
  RAISE EXCEPTION 'Invalid text accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000011',false);
 r:=public.apsyntra_own_board_profile_headline_set_v1(w,0,'Other member headline');
 r:=public.apsyntra_board_creator_presence_v1(b);
 IF r->>'headline' IS DISTINCT FROM 'Personal headline' OR r->>'crmRole' IS DISTINCT FROM 'supervisor' OR (r->>'headlineRevision')::int IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'Other member changed creator identity or role: %',r; END IF;
 PERFORM set_config('fixture.board','denied',false);
 BEGIN
  PERFORM public.apsyntra_board_creator_presence_v1(b);
  RAISE EXCEPTION 'Unauthorized board accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.board',b::text,false);
 BEGIN
  PERFORM public.apsyntra_own_board_profile_headline_set_v1('00000000-0000-4000-8000-000000000099',0,'Other workspace');
  RAISE EXCEPTION 'Cross-workspace write accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
 r:=public.apsyntra_own_board_profile_headline_set_v1(w,1,NULL);
 IF (r->'headline') IS DISTINCT FROM 'null'::jsonb OR (r->>'headlineRevision')::int IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Clear failed: %',r; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF has_table_privilege('authenticated','private.apsyntra_board_profile_headline_v1','SELECT') OR has_table_privilege('authenticated','private.apsyntra_board_profile_headline_v1','UPDATE') THEN RAISE EXCEPTION 'Direct private table grants'; END IF;
END $$;
UPDATE public.workspace_members SET active=false WHERE user_id='00000000-0000-4000-8000-000000000003';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.apsyntra_own_board_profile_headline_set_v1('00000000-0000-4000-8000-000000000002',2,'Inactive');
  RAISE EXCEPTION 'Inactive actor could write';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN
  PERFORM public.apsyntra_own_board_profile_headline_set_v1('00000000-0000-4000-8000-000000000002',0,'Anonymous');
  RAISE EXCEPTION 'Anonymous could write';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PROFILE_INLINE_HEADLINE_FIXTURE_PASS' AS result;
