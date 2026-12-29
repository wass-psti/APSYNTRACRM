-- Disposable only. The actual unchanged sidebar/app-order migrations and
-- signed Board access predicate are exercised with simulated signed claims.
-- Never run this setup against a production project. See CP-SHELL-CONTENT-PERSIST-02.
\set ON_ERROR_STOP 1
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.uid',true),'')::uuid $$;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid,status text,
 archived_at timestamptz,trashed_at timestamptz);
CREATE TABLE public.work_board_members(board_id uuid,user_id uuid,role text,
 PRIMARY KEY(board_id,user_id));
CREATE FUNCTION public.current_workspace_id(u uuid) RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT workspace_id FROM public.workspace_members WHERE user_id=u AND active IS TRUE LIMIT 1 $$;
CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT auth.uid()='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT CASE WHEN current_setting('test.session',true)='1' THEN auth.uid() END $$;
CREATE FUNCTION public.apsyntra_crm_explicit_role(u uuid,ws uuid) RETURNS text LANGUAGE sql STABLE AS
$$ SELECT CASE WHEN u='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid THEN 'viewer' ELSE null END $$;
CREATE FUNCTION public.is_platform_admin(u uuid) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT u='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
-- Actual production access predicate from 20261031012212_cp_frt_sec08_crm_platform_role_activation.sql.
CREATE OR REPLACE FUNCTION public.work_board_access(
 p_board_id uuid,p_required text DEFAULT 'view')
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='public'
AS $$
DECLARE caller uuid:=auth.uid(); member_role text; ws uuid; board_ws uuid; cap text;
BEGIN
 IF caller IS NULL THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p
               WHERE p.id=caller AND p.status='active') THEN RETURN false; END IF;
 SELECT workspace_id INTO board_ws FROM public.work_boards WHERE id=p_board_id;
 IF board_ws IS NULL THEN RETURN false; END IF;
 ws:=public.current_workspace_id(caller);
 IF ws IS NULL OR ws<>board_ws THEN RETURN false; END IF;
 IF p_required IS NULL OR p_required NOT IN ('view','edit','manage') THEN RETURN false; END IF;
 cap:=public.apsyntra_crm_explicit_role(caller,ws);
 IF cap='viewer' AND p_required IN ('edit','manage') THEN RETURN false; END IF;
 IF cap IN ('employee','supervisor') AND p_required='manage' THEN RETURN false; END IF;
 IF public.is_platform_admin(caller) THEN RETURN true; END IF;
 SELECT role INTO member_role FROM public.work_board_members
  WHERE board_id=p_board_id AND user_id=caller;
 IF p_required='manage' THEN RETURN coalesce(member_role='owner',false); END IF;
 IF p_required='edit' THEN RETURN coalesce(member_role IN ('owner','editor'),false); END IF;
 RETURN coalesce(member_role IN ('owner','editor','viewer'),false);
END;
$$;
REVOKE ALL ON FUNCTION public.work_board_access(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.work_board_access(uuid,text) TO authenticated;
\i supabase/migrations/20261208024100_cp_shell_04_workspace_app_order.sql
\i supabase/migrations/20261227100000_cp_shell_06_workspace_content_tree.sql
\i supabase/migrations/20261229142000_cp_crm_db_cpu_m1_sidebar_idempotency.sql
INSERT INTO public.workspaces VALUES
 ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
INSERT INTO public.profiles VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','active'),('dddddddd-dddd-4ddd-8ddd-dddddddddddd','active');
INSERT INTO public.workspace_members VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('11111111-1111-4111-8111-111111111111','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true),
 ('11111111-1111-4111-8111-111111111111','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true),
 ('22222222-2222-4222-8222-222222222222','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true);
INSERT INTO public.work_boards VALUES
 ('10000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','active',null,null),
 ('10000000-0000-4000-8000-000000000002','11111111-1111-4111-8111-111111111111','active',null,null);
INSERT INTO public.work_board_members VALUES
 ('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','owner'),
 ('10000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','viewer'),
 ('10000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','owner');
CREATE FUNCTION public.fixture_catalog() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS
$$ SELECT id FROM public.work_boards WHERE status='active' AND public.work_board_access(id,'view') IS TRUE ORDER BY id $$;
REVOKE ALL ON FUNCTION public.fixture_catalog() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.fixture_catalog() TO authenticated;
CREATE FUNCTION public.fixture_expect_denied(stmt text,expected text) RETURNS void LANGUAGE plpgsql AS
$$ BEGIN EXECUTE stmt; RAISE EXCEPTION 'Expected denial, statement succeeded' USING ERRCODE='P0099';
 EXCEPTION WHEN OTHERS THEN IF SQLSTATE<>expected THEN RAISE; END IF; END $$;
GRANT EXECUTE ON FUNCTION public.fixture_expect_denied(text,text) TO authenticated,anon;
SET test.uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
SET test.session='1';
SET ROLE authenticated;
DO $fixture$ DECLARE
 r jsonb;
 ws uuid:='11111111-1111-4111-8111-111111111111';
 original_tree jsonb:='[{"k":"folder","id":"f0000000-0000-4000-8000-000000000001","name":"Operations","color":null,"children":[{"k":"folder","id":"f0000000-0000-4000-8000-000000000002","name":"Projects","color":null,"children":[]}]}]'::jsonb;
 saved_at timestamptz;
BEGIN
 r:=public.apsyntra_content_tree_set(ws,original_tree,0);
 ASSERT (r->>'revision')::bigint=1;
 SELECT updated_at INTO saved_at FROM private.apsyntra_workspace_content_tree WHERE workspace_id=ws;

 -- A stale identical replay is idempotent: no conflict, revision bump or timestamp write.
 r:=public.apsyntra_content_tree_set(ws,original_tree,0);
 ASSERT (r->>'revision')::bigint=1;
 ASSERT (SELECT updated_at=saved_at FROM private.apsyntra_workspace_content_tree WHERE workspace_id=ws);

 -- A stale but different tree remains a genuine conflict.
 BEGIN
  PERFORM public.apsyntra_content_tree_set(ws,jsonb_set(original_tree,'{0,name}','"Stale"'),0);
  RAISE EXCEPTION 'Expected a stale different-tree conflict' USING ERRCODE='P0099';
 EXCEPTION WHEN SQLSTATE '40001' THEN NULL;
 END;

 r:=public.apsyntra_content_place_board(ws,'10000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000002');
 ASSERT (r->>'revision')::bigint=2;
 ASSERT r#>>'{tree,0,children,0,children,0,id}'='10000000-0000-4000-8000-000000000001';
 r:=public.apsyntra_content_place_board(ws,'10000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000002');
 ASSERT (r->>'revision')::bigint=3;
 ASSERT r=public.apsyntra_content_tree_read(ws);
 ASSERT r=public.apsyntra_content_place_board(ws,'10000000-0000-4000-8000-000000000001','f0000000-0000-4000-8000-000000000001');

END $fixture$;;
RESET ROLE;
SET test.uid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
SET ROLE authenticated;
DO $$ DECLARE r jsonb:=public.apsyntra_content_tree_read('11111111-1111-4111-8111-111111111111'); BEGIN
 ASSERT (r->>'revision')::bigint=3 AND NOT (r->>'canEdit')::boolean;
 ASSERT r#>>'{tree,0,children,0,children,0,id}'='10000000-0000-4000-8000-000000000001';
 ASSERT (SELECT array_agg(id) FROM public.fixture_catalog() id)=ARRAY['10000000-0000-4000-8000-000000000001'::uuid];
 ASSERT public.work_board_access('10000000-0000-4000-8000-000000000001','view');
 ASSERT NOT public.work_board_access('10000000-0000-4000-8000-000000000001','edit');
 ASSERT NOT public.work_board_access('10000000-0000-4000-8000-000000000002','view');
END $$;
SELECT public.fixture_expect_denied($q$SELECT public.apsyntra_content_tree_set('11111111-1111-4111-8111-111111111111','[]'::jsonb,3)$q$,'42501');
SELECT public.fixture_expect_denied($q$SELECT public.apsyntra_content_place_board('11111111-1111-4111-8111-111111111111','10000000-0000-4000-8000-000000000002','f0000000-0000-4000-8000-000000000001')$q$,'42501');
RESET ROLE;
SET test.uid='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
SET ROLE authenticated;
DO $$ BEGIN
 ASSERT (SELECT count(*) FROM public.fixture_catalog())=0;
 ASSERT (public.apsyntra_content_tree_read('11111111-1111-4111-8111-111111111111')->>'revision')::bigint=3;
END $$;
RESET ROLE;
-- Invite after placement, revoke and restore: only signed catalog membership changes.
INSERT INTO public.work_board_members VALUES ('10000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc','viewer');
SET ROLE authenticated;
DO $$ BEGIN ASSERT (SELECT array_agg(id) FROM public.fixture_catalog() id)=ARRAY['10000000-0000-4000-8000-000000000001'::uuid]; END $$;
RESET ROLE;
DELETE FROM public.work_board_members WHERE user_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
SET ROLE authenticated;
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.fixture_catalog())=0; END $$;
RESET ROLE;
SET test.uid='dddddddd-dddd-4ddd-8ddd-dddddddddddd';
SET ROLE authenticated;
SELECT public.fixture_expect_denied($q$SELECT public.apsyntra_content_tree_read('11111111-1111-4111-8111-111111111111')$q$,'42501');
DO $$ BEGIN ASSERT (SELECT count(*) FROM public.fixture_catalog())=0; END $$;
RESET ROLE;
SET ROLE anon;
SELECT public.fixture_expect_denied($q$SELECT public.apsyntra_content_tree_read('11111111-1111-4111-8111-111111111111')$q$,'42501');
RESET ROLE;
DO $$ BEGIN
 ASSERT (SELECT revision FROM private.apsyntra_workspace_content_tree)=3;
 ASSERT (SELECT count(*) FROM public.work_board_members)=3;
END $$;
SELECT 'CP_SHELL_CONTENT_PERSIST_SIGNED_CLAIMS_PASS' AS result;
