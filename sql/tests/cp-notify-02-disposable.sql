-- CP-NOTIFY-02 disposable check: stand-ins for auth and the Board tables, then the migration.
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth; CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('t.uid',true),'')::uuid $$;
CREATE FUNCTION public.current_workspace_id(uuid) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT '22222222-2222-4222-8222-222222222222'::uuid $$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text);
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid);
CREATE TABLE public.work_board_item_updates(id bigint PRIMARY KEY,board_id uuid,item_id uuid,created_by uuid,body text);
CREATE TABLE private.wm_board_update_replies_v1(id uuid PRIMARY KEY,update_id bigint,author_id uuid,body text);
CREATE TABLE private.wm_board_update_mentions_v1(id uuid PRIMARY KEY,update_id bigint,reply_id uuid,recipient_id uuid,notified boolean);
CREATE FUNCTION private.wm_board_update_social_scope_v1(b uuid,i uuid,u bigint,c text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT b<>'99999999-9999-4999-8999-999999999999'::uuid $$;
\set ON_ERROR_STOP 1
\i supabase/migrations/20261225130000_cp_notify_02_mention_details.sql
\i supabase/migrations/20261225130000_cp_notify_02_mention_details.sql
INSERT INTO public.profiles VALUES ('77777777-7777-4777-8777-777777777777','Ma. Elizabeth Cataytay'),('88888888-8888-4888-8888-888888888888',' ');
INSERT INTO public.work_boards VALUES ('33333333-3333-4333-8333-333333333333','22222222-2222-4222-8222-222222222222'),('99999999-9999-4999-8999-999999999999','22222222-2222-4222-8222-222222222222');
INSERT INTO public.work_board_item_updates VALUES (1,'33333333-3333-4333-8333-333333333333',gen_random_uuid(),'77777777-7777-4777-8777-777777777777',E'Good day\n  @Everyone'),
 (2,'99999999-9999-4999-8999-999999999999',gen_random_uuid(),'77777777-7777-4777-8777-777777777777','hidden board');
INSERT INTO private.wm_board_update_replies_v1 VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',1,'88888888-8888-4888-8888-888888888888','reply text');
INSERT INTO private.wm_board_update_mentions_v1 VALUES
 ('a0000000-0000-4000-8000-000000000001',1,NULL,'11111111-1111-4111-8111-111111111111',true),
 ('a0000000-0000-4000-8000-000000000002',1,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',true),
 ('a0000000-0000-4000-8000-000000000003',1,NULL,'44444444-4444-4444-8444-444444444444',true),
 ('a0000000-0000-4000-8000-000000000004',2,NULL,'11111111-1111-4111-8111-111111111111',true);
SET t.uid='11111111-1111-4111-8111-111111111111';
DO $$ DECLARE r jsonb:=public.wm_board_update_mention_details_v1('22222222-2222-4222-8222-222222222222',
 ARRAY['a0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000004']::uuid[]);
BEGIN
 IF jsonb_array_length(r->'items')<>2 THEN RAISE EXCEPTION 'FAIL: own visible mentions only: %',r; END IF;
 IF r#>>'{items,0,authorName}'<>'Ma. Elizabeth Cataytay' OR r#>>'{items,0,snippet}'<>'Good day @Everyone' THEN RAISE EXCEPTION 'FAIL update author/snippet: %',r; END IF;
 IF r#>>'{items,1,authorName}'<>'Board member' OR r#>>'{items,1,snippet}'<>'reply text' THEN RAISE EXCEPTION 'FAIL reply author: %',r; END IF;
 BEGIN PERFORM public.wm_board_update_mention_details_v1(gen_random_uuid(),ARRAY[]::uuid[]); RAISE EXCEPTION 'FAIL other workspace allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'ok: details, reply author, scope, visibility';
END $$;
SELECT has_function_privilege('anon','public.wm_board_update_mention_details_v1(uuid,uuid[])','EXECUTE') AS anon_can, has_function_privilege('authenticated','public.wm_board_update_mention_details_v1(uuid,uuid[])','EXECUTE') AS auth_can;
