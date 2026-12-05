-- CP-FT-STATIONS-01 + CP-TT-AVATARS-01: disposable stub acceptance.
-- Run ONLY against an empty throwaway PostgreSQL 15+/16 database, never Supabase:
--   createdb stations_check && psql -v ON_ERROR_STOP=1 -d stations_check \
--     -f sql/tests/cp-ft-stations-01-stub-acceptance.sql
\set ON_ERROR_STOP 1
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated; END IF;
END $$;
CREATE SCHEMA auth; CREATE SCHEMA private;
GRANT USAGE ON SCHEMA auth, private, public TO authenticated, anon;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY, status text, avatar_path text);
CREATE TABLE public.workspace_members(workspace_id uuid, user_id uuid, active boolean);
CREATE FUNCTION public.current_workspace_id(u uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.ws',true),'')::uuid $$;
CREATE FUNCTION private.fueltrans_current_role(p uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.ftrole',true),'') $$;
GRANT EXECUTE ON FUNCTION private.fueltrans_current_role(uuid) TO authenticated;
CREATE TABLE public.fueltrans_audit_events(id bigint GENERATED ALWAYS AS IDENTITY, workspace_id uuid NOT NULL, actor_user_id uuid, target_user_id uuid,
 event_type text NOT NULL, action text, user_name text, details jsonb NOT NULL DEFAULT '{}', occurred_at timestamptz NOT NULL DEFAULT now());
INSERT INTO public.workspaces VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
INSERT INTO public.profiles VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.webp'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','active',null),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','active','dddddddd-dddd-4ddd-8ddd-dddddddddddd/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee.webp');
INSERT INTO public.workspace_members VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true),
 ('22222222-2222-4222-8222-222222222222','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);

\i supabase/migrations/20261205090000_cp_tt_avatars_01_workspace_member_avatars.sql
\i supabase/migrations/20261205093000_cp_ft_stations_01_station_manager.sql

CREATE FUNCTION public.expect_denied(statement text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN EXECUTE statement; RAISE EXCEPTION 'expected denial, but it succeeded: %', statement USING ERRCODE='P0099';
EXCEPTION WHEN SQLSTATE 'P0099' THEN RAISE; WHEN OTHERS THEN NULL; END $$;
GRANT EXECUTE ON FUNCTION public.expect_denied(text) TO authenticated, anon;

-- ---- Member avatars ----
SET test.uid='cccccccc-cccc-4ccc-8ccc-cccccccccccc'; SET test.ws='11111111-1111-4111-8111-111111111111';
SET ROLE authenticated;
DO $$ DECLARE r jsonb := public.apsyntra_workspace_member_avatars('11111111-1111-4111-8111-111111111111'); BEGIN
 ASSERT r->>'contract'='apsyntra-member-avatars-v1';
 ASSERT jsonb_array_length(r->'avatars')=1, 'only members with a photo';
 ASSERT r->'avatars'->0->>'userId'='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 ASSERT NOT (r::text LIKE '%dddddddd%'), 'other workspace never listed';
END $$;
SELECT public.expect_denied($q$SELECT public.apsyntra_workspace_member_avatars('22222222-2222-4222-8222-222222222222')$q$);
RESET ROLE; SET ROLE anon;
SELECT public.expect_denied($q$SELECT public.apsyntra_workspace_member_avatars('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE;

-- ---- Station Manager ----
SET test.uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; SET test.ftrole='admin'; SET ROLE authenticated;
DO $$ DECLARE r jsonb; s jsonb; BEGIN
 r := public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111');
 ASSERT r->>'contract'='fueltrans-stations-v1' AND jsonb_array_length(r->'stations')=0, 'no seeded stations';
 ASSERT (r->>'canEdit')::boolean AND (r->>'canRevealSecrets')::boolean;
 s := public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111',
   '{"network":"UNIOIL","siteId":"1010B","name":"FB HARRISON","anydeskPos":"174 742 6055","anydeskBos":"129 010 9200","anydeskPassword":"s3cret!","deployment":{"no_of_slaves":"2","region":" "}}'::jsonb,0);
 ASSERT s->>'siteId'='1010B' AND (s->>'hasPassword')::boolean AND NOT (s ? 'password') AND NOT (s::text LIKE '%s3cret%'), 'password never returned';
 ASSERT s->'deployment'='{"no_of_slaves":"2"}'::jsonb, 'blank deployment values dropped';
 PERFORM set_config('test.sid', s->>'id', false);
END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111','{"network":"UNIOIL","siteId":"1010b","name":"Duplicate"}'::jsonb,0)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111','{"network":"SHELL","siteId":"9","name":"Bad network"}'::jsonb,0)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111','{"network":"UNIOIL","siteId":"<x>","name":"Bad id"}'::jsonb,0)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111',jsonb_build_object('id',current_setting('test.sid'),'name','Stale'),99)$q$);
DO $$ DECLARE s jsonb; BEGIN
 s := public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111',jsonb_build_object('id',current_setting('test.sid'),'hasPtu',true),1);
 ASSERT (s->>'revision')::int=2 AND (s->>'hasPtu')::boolean AND s->>'anydeskPos'='174 742 6055' AND (s->>'hasPassword')::boolean, 'partial update keeps other fields';
 s := public.fueltrans_station_document_add_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid,'{"kind":"permit","name":"PTU scan","link":"https://example.com/ptu.pdf"}'::jsonb);
 ASSERT (s->>'isLink')::boolean;
 ASSERT jsonb_array_length(public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111')->'stations'->0->'documents')=1;
 ASSERT public.fueltrans_station_secret_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid)->>'password'='s3cret!';
 s := public.fueltrans_station_variables_save_v1('11111111-1111-4111-8111-111111111111','[{"key":"core","label":"Core Hardware","fields":[{"key":"no_of_slaves","label":"No. of slaves"}]}]'::jsonb,0);
 ASSERT (s->>'revision')::int=1;
END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_document_add_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid,'{"kind":"permit","name":"Bad","link":"javascript:alert(1)"}'::jsonb)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_station_variables_save_v1('11111111-1111-4111-8111-111111111111','[{"key":"a","label":"A","fields":[{"key":"x","label":"X"},{"key":"x","label":"Dup"}]}]'::jsonb,1)$q$);
-- Other workspace sees nothing of workspace 1.
DO $$ BEGIN ASSERT jsonb_array_length(public.fueltrans_station_list_v1('22222222-2222-4222-8222-222222222222')->'stations')=0; END $$;

-- L1 support: read and reveal (audited), but no writes.
RESET ROLE; SET test.ftrole='global_l1_support'; SET ROLE authenticated;
DO $$ DECLARE r jsonb := public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111'); BEGIN
 ASSERT NOT (r->>'canEdit')::boolean AND (r->>'canRevealSecrets')::boolean;
 ASSERT NOT (r::text LIKE '%s3cret%'), 'list never carries passwords';
 ASSERT public.fueltrans_station_secret_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid)->>'password'='s3cret!';
END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_save_v1('11111111-1111-4111-8111-111111111111',jsonb_build_object('id',current_setting('test.sid'),'name','X'),2)$q$);
SELECT public.expect_denied($q$SELECT public.fueltrans_station_delete_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid,2)$q$);

-- FuelTrans staff role: reads details but cannot reveal passwords.
RESET ROLE; SET test.ftrole='fueltrans'; SET ROLE authenticated;
DO $$ BEGIN ASSERT NOT (public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111')->>'canRevealSecrets')::boolean; END $$;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_secret_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid)$q$);

-- Client and viewer roles, no role, and anon: no access at all.
RESET ROLE; SET test.ftrole='unioil'; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE; SET test.ftrole='viewer'; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111')$q$);
RESET ROLE; SET test.ftrole=''; SET ROLE authenticated;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111')$q$);
SELECT public.expect_denied($q$SELECT count(*) FROM private.fueltrans_stations$q$);
RESET ROLE; SET ROLE anon;
SELECT public.expect_denied($q$SELECT public.fueltrans_station_list_v1('11111111-1111-4111-8111-111111111111')$q$);

-- Admin removes the station; documents cascade; every reveal was audited.
RESET ROLE; SET test.ftrole='admin'; SET ROLE authenticated;
DO $$ BEGIN
 ASSERT (public.fueltrans_station_delete_v1('11111111-1111-4111-8111-111111111111',current_setting('test.sid')::uuid,2)->>'removed')::boolean;
END $$;
RESET ROLE;
DO $$ BEGIN
 ASSERT (SELECT count(*) FROM private.fueltrans_station_documents)=0, 'documents removed with the station';
 ASSERT (SELECT count(*) FROM public.fueltrans_audit_events WHERE event_type='station_secret_viewed')=2, 'two audited reveals';
 ASSERT NOT EXISTS (SELECT 1 FROM public.fueltrans_audit_events WHERE details::text LIKE '%s3cret%'), 'audit never stores passwords';
END $$;
SELECT 'CP-FT-STATIONS-01 + CP-TT-AVATARS-01 stub acceptance: PASS' AS result;
