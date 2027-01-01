\set ON_ERROR_STOP on
\ir ../cp-board-profile-settings-17/verify_fixture.sql
-- Extend the earlier synthetic guard to model the actual signed session check.
CREATE OR REPLACE FUNCTION private.apsyntra_own_profile_details_actor_v1(w uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE a uuid:=current_setting('fixture.actor',true)::uuid;
BEGIN
 PERFORM private.ws01_signed_actor_session();
 IF w::text IS DISTINCT FROM current_setting('fixture.workspace',true)
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id WHERE wm.workspace_id=w AND wm.user_id=a AND wm.active AND p.status='active')
 THEN RAISE EXCEPTION 'Signed profile scope denied' USING ERRCODE='42501'; END IF;
 RETURN a;
END $$;
ALTER TABLE public.work_boards ADD COLUMN name text DEFAULT 'Fixture board';
CREATE TABLE public.work_board_items(id uuid PRIMARY KEY,board_id uuid,title text);
CREATE TABLE public.work_board_item_updates(id bigint PRIMARY KEY,board_id uuid,item_id uuid,created_by uuid);
CREATE TABLE private.wm_board_update_replies_v1(id uuid PRIMARY KEY,update_id bigint,author_id uuid);
CREATE TABLE private.wm_board_update_reactions_v1(update_id bigint,actor_id uuid,reaction text,PRIMARY KEY(update_id,actor_id));
CREATE TABLE private.apsyntra_board_mention_mutes(workspace_id uuid,user_id uuid,board_id uuid,PRIMARY KEY(workspace_id,user_id,board_id));
CREATE FUNCTION private.wm_board_update_social_scope_v1(b uuid,i uuid,u bigint,a text) RETURNS boolean LANGUAGE sql AS $$
 SELECT b::text=current_setting('fixture.board',true) AND a='view' AND EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE id=u AND board_id=b AND item_id=i)
$$;
CREATE FUNCTION public.apsyntra_own_board_mention_preferences_set_v1(p_workspace_id uuid,p_expected_revision bigint,p_enabled boolean,p_board_id uuid) RETURNS jsonb LANGUAGE plpgsql AS $$
BEGIN
 RETURN jsonb_build_object('actorId',private.apsyntra_own_profile_details_actor_v1(p_workspace_id),'workspaceId',p_workspace_id,'mentionsEnabled',p_enabled,'revision',p_expected_revision+1);
END $$;
\ir apply.sql
SET ROLE authenticated;
SELECT set_config('fixture.actor','00000000-0000-4000-8000-000000000003',false);
SELECT set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; r jsonb;
BEGIN
 r:=public.apsyntra_own_board_desktop_preferences_v1(w);
 IF r->>'enabled'<>'false' OR r->>'revision'<>'0' OR r#>>'{activity,reactions}'<>'true' THEN RAISE EXCEPTION 'Desktop default not off'; END IF;
 r:=public.apsyntra_own_board_desktop_preferences_set_v1(w,0,true);
 IF r->>'enabled'<>'true' OR r->>'revision'<>'1' THEN RAISE EXCEPTION 'Save failed'; END IF;
 IF public.apsyntra_own_board_desktop_preferences_v1(w) IS DISTINCT FROM r THEN RAISE EXCEPTION 'Persistence failed'; END IF;
 r:=public.apsyntra_own_board_activity_preferences_set_v1(w,1,true,true,false);
 IF r#>>'{activity,reactions}'<>'false' OR r->>'enabled'<>'true' OR r->>'revision'<>'2' THEN RAISE EXCEPTION 'Activity save failed'; END IF;
 r:=public.apsyntra_own_board_notification_bulk_v1(w,0,2,true);
 IF r#>>'{desktop,activity,reactions}'<>'true' OR r#>>'{mention,mentionsEnabled}'<>'true' THEN RAISE EXCEPTION 'Bulk save failed'; END IF;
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
-- Exercise real trigger fanout, mute filtering and scoped read acknowledgment.
INSERT INTO public.profiles VALUES ('00000000-0000-4000-8000-000000000012','active');
INSERT INTO public.workspace_members VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000012',true);
INSERT INTO public.work_board_items VALUES ('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000001','Fixture item');
INSERT INTO public.work_board_item_updates VALUES (1,'00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000003');
INSERT INTO private.wm_board_update_replies_v1 VALUES
 ('00000000-0000-4000-8000-000000000051',1,'00000000-0000-4000-8000-000000000011'),
 ('00000000-0000-4000-8000-000000000052',1,'00000000-0000-4000-8000-000000000012');
INSERT INTO private.wm_board_update_reactions_v1 VALUES (1,'00000000-0000-4000-8000-000000000012','like');
SELECT set_config('fixture.board','00000000-0000-4000-8000-000000000001',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; a uuid:='00000000-0000-4000-8000-000000000003'; b uuid:='00000000-0000-4000-8000-000000000011'; r jsonb; target uuid;
BEGIN
 r:=private.apsyntra_board_activity_inbox_v1(w,a);
 IF r->>'unread'<>'3' THEN RAISE EXCEPTION 'Expected 2 owner replies and a reaction: %',r; END IF;
 IF private.apsyntra_board_activity_inbox_v1(w,b)->>'unread'<>'1' THEN RAISE EXCEPTION 'Followed thread wrong'; END IF;
 INSERT INTO private.apsyntra_board_mention_mutes VALUES (w,a,'00000000-0000-4000-8000-000000000001');
 IF private.apsyntra_board_activity_inbox_v1(w,a)->>'unread'<>'0' THEN RAISE EXCEPTION 'Muted activities exposed'; END IF;
 DELETE FROM private.apsyntra_board_mention_mutes WHERE user_id=a;
 SELECT id INTO target FROM private.apsyntra_board_activity_notifications_v1 WHERE recipient_id=a LIMIT 1;
 PERFORM set_config('fixture.actor',b::text,false);PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 BEGIN PERFORM public.wm_board_activity_notification_read_v1(w,target); RAISE EXCEPTION 'Foreign notification marked read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.actor',a::text,false);PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 IF public.wm_board_activity_notification_read_v1(w,target) IS DISTINCT FROM target THEN RAISE EXCEPTION 'Read receipt mismatch'; END IF;
 IF private.apsyntra_board_activity_inbox_v1(w,a)->>'unread'<>'2' THEN RAISE EXCEPTION 'Read state not preserved'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_18_FIXTURE_PASS' AS result;
