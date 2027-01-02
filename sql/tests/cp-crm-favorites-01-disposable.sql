-- CP-CRM-FAVORITES-01: disposable acceptance on an empty PostgreSQL 16 with stand-ins
-- for Supabase auth and workspace membership. Never run against production.
\set ON_ERROR_STOP on
CREATE ROLE anon; CREATE ROLE authenticated;
CREATE SCHEMA auth; CREATE SCHEMA private;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('t.uid',true),'')::uuid$$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT CASE WHEN current_setting('t.signed',true)='yes' THEN auth.uid() END$$;
CREATE FUNCTION private.apsyntra_app_order_member(p uuid) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN IF auth.uid() IS NULL OR p IS DISTINCT FROM '00000000-0000-4000-8000-0000000000a1'::uuid THEN
 RAISE EXCEPTION 'Active workspace membership required' USING ERRCODE='42501'; END IF; RETURN auth.uid(); END$$;
GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;
INSERT INTO auth.users VALUES('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
INSERT INTO public.workspaces VALUES('00000000-0000-4000-8000-0000000000a1');
\ir ../../supabase/migrations/20270102160000_cp_crm_favorites_01.sql
\ir ../../supabase/migrations/20270102160000_cp_crm_favorites_01.sql
SET ROLE authenticated;
SET t.uid='00000000-0000-4000-8000-000000000001'; SET t.signed='yes';
DO $$
DECLARE ws uuid:='00000000-0000-4000-8000-0000000000a1'; b text:='board:00000000-0000-4000-8000-0000000000b1'; r jsonb; bad text;
BEGIN
 ASSERT public.apsyntra_favorites_read(ws)->'items'='[]'::jsonb;
 PERFORM public.apsyntra_favorite_set(ws,'app:#/time-tracker',true);
 PERFORM public.apsyntra_favorite_set(ws,b,true);
 r:=public.apsyntra_favorite_set(ws,'app:#/time-tracker',true);
 ASSERT r->'items'=jsonb_build_array('app:#/time-tracker',b),'repeat pin changes nothing and keeps order';
 ASSERT r->>'userId'='00000000-0000-4000-8000-000000000001';
 -- another account starts empty and cannot touch the first
 PERFORM set_config('t.uid','00000000-0000-4000-8000-000000000002',false);
 ASSERT public.apsyntra_favorites_read(ws)->'items'='[]'::jsonb,'accounts are separate';
 PERFORM public.apsyntra_favorite_set(ws,b,false);
 PERFORM set_config('t.uid','00000000-0000-4000-8000-000000000001',false);
 ASSERT jsonb_array_length(public.apsyntra_favorites_read(ws)->'items')=2,'unpinning is per account';
 r:=public.apsyntra_favorite_set(ws,'app:#/time-tracker',false);
 ASSERT r->'items'=jsonb_build_array(b);
 FOREACH bad IN ARRAY ARRAY['','app:javascript:x','app:#/A','board:1','https://x','app:#/a?b=c'] LOOP
  BEGIN PERFORM public.apsyntra_favorite_set(ws,bad,true); ASSERT false,'accepted '||bad;
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 END LOOP;
 FOR i IN 1..99 LOOP PERFORM public.apsyntra_favorite_set(ws,'app:#/x'||i,true); END LOOP;
 BEGIN PERFORM public.apsyntra_favorite_set(ws,'app:#/one-more',true); ASSERT false,'limit';
 EXCEPTION WHEN program_limit_exceeded THEN NULL; END;
 BEGIN PERFORM public.apsyntra_favorites_read('00000000-0000-4000-8000-0000000000a2'); ASSERT false,'foreign workspace';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('t.signed','no',false);
 BEGIN PERFORM public.apsyntra_favorite_set(ws,b,true); ASSERT false,'unsigned write';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM 1 FROM private.apsyntra_user_favorites; ASSERT false,'direct table read';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END$$;
RESET ROLE; SET ROLE anon;
DO $$BEGIN PERFORM public.apsyntra_favorites_read('00000000-0000-4000-8000-0000000000a1'); ASSERT false,'anon';
EXCEPTION WHEN insufficient_privilege THEN NULL; END$$;
RESET ROLE;
\echo CP_CRM_FAVORITES_01_PASS
