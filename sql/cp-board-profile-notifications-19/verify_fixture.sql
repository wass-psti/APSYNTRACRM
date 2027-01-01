\set ON_ERROR_STOP on
\ir ../cp-board-profile-notifications-18/verify_fixture.sql
-- Extend the disposable schema using production column/relationship names.
ALTER TABLE public.work_board_items ADD COLUMN created_by uuid, ADD COLUMN assignee_id uuid;
CREATE TABLE public.work_board_members(board_id uuid,user_id uuid,PRIMARY KEY(board_id,user_id));
CREATE TABLE private.wm_board_main_grants(board_id uuid,user_id uuid,PRIMARY KEY(board_id,user_id));
CREATE TABLE private.wm_board_item_feed_preferences_v1(item_id uuid,actor_id uuid,subscribed boolean,PRIMARY KEY(item_id,actor_id));
CREATE TABLE private.wm_board_feed_preferences_v1(board_id uuid,actor_id uuid,subscribed boolean,PRIMARY KEY(board_id,actor_id));
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT current_setting('fixture.actor',true)::uuid $$;
CREATE OR REPLACE FUNCTION private.wm_board_update_social_scope_v1(b uuid,i uuid,u bigint,a text) RETURNS boolean LANGUAGE sql AS $$
 SELECT b::text=current_setting('fixture.board',true) AND a='view' AND EXISTS(SELECT 1 FROM public.work_board_items WHERE id=i AND board_id=b) AND
 (u IS NULL OR EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE id=u AND board_id=b AND item_id=i))
$$;
-- v3 projection dependencies are outside this focused fixture; preserve its
-- activities path so the v4 wrapper and backward-compatible filter are tested.
CREATE OR REPLACE FUNCTION public.wm_board_update_inbox_v3(p_workspace_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('activities',private.apsyntra_board_activity_inbox_v1(p_workspace_id,auth.uid()))
$$;
\ir apply.sql
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; a uuid:='00000000-0000-4000-8000-000000000003'; b uuid:='00000000-0000-4000-8000-000000000011'; c uuid:='00000000-0000-4000-8000-000000000012'; board uuid:='00000000-0000-4000-8000-000000000001'; item uuid:='00000000-0000-4000-8000-000000000041'; r jsonb; target_id uuid; rev bigint;
BEGIN
 PERFORM set_config('fixture.actor',a::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 r:=public.apsyntra_own_board_desktop_preferences_v1(w);
 IF r#>>'{activity,owned}'<>'false' OR r#>>'{activity,subscribed}'<>'false' OR r#>>'{activity,assigned}'<>'false' THEN RAISE EXCEPTION 'New events must be opt-in'; END IF;
 rev:=(r->>'revision')::bigint;
 r:=public.apsyntra_own_board_activity_preferences_set_v2(w,rev,true,true,true,true,true,true);
 IF r#>>'{activity,owned}'<>'true' OR r#>>'{activity,assigned}'<>'true' OR public.apsyntra_own_board_desktop_preferences_v1(w) IS DISTINCT FROM r THEN RAISE EXCEPTION 'New preference persistence failed'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_activity_preferences_set_v2(w,rev,true,true,true,true,true,true); RAISE EXCEPTION 'Stale revision accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.apsyntra_own_board_activity_preferences_set_v1(w,(r->>'revision')::bigint,true,true,true);
 IF public.apsyntra_own_board_desktop_preferences_v1(w)#>>'{activity,owned}'<>'true' THEN RAISE EXCEPTION 'Legacy setter overwrote new preference'; END IF;
 PERFORM set_config('fixture.actor',b::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 r:=public.apsyntra_own_board_desktop_preferences_v1(w);
 IF r#>>'{activity,owned}'<>'false' THEN RAISE EXCEPTION 'Cross-user preference leak'; END IF;
 PERFORM public.apsyntra_own_board_activity_preferences_set_v2(w,(r->>'revision')::bigint,true,true,true,false,true,true);
 UPDATE public.work_board_items SET created_by=a WHERE public.work_board_items.id=item;
 INSERT INTO private.wm_board_item_feed_preferences_v1 VALUES(item,b,true);
 PERFORM set_config('fixture.actor',c::text,false);
 INSERT INTO public.work_board_item_updates VALUES(2,board,item,c);
 IF (SELECT count(*) FROM private.apsyntra_board_activity_notifications_v1 WHERE update_id=2 AND recipient_id=a AND kind='owned')<>1 OR
    (SELECT count(*) FROM private.apsyntra_board_activity_notifications_v1 WHERE update_id=2 AND recipient_id=b AND kind='subscribed')<>1 THEN RAISE EXCEPTION 'Update fanout failed'; END IF;
 UPDATE public.work_board_items SET assignee_id=b WHERE public.work_board_items.id=item;
 UPDATE public.work_board_items SET assignee_id=b WHERE public.work_board_items.id=item;
 IF (SELECT count(*) FROM private.apsyntra_board_activity_notifications_v1 WHERE item_id=item AND recipient_id=b AND kind='assigned')<>1 THEN RAISE EXCEPTION 'Assignment missing or duplicated'; END IF;
 INSERT INTO private.apsyntra_board_mention_mutes VALUES(w,b,board);
 INSERT INTO public.work_board_item_updates VALUES(3,board,item,c);
 IF EXISTS(SELECT 1 FROM private.apsyntra_board_activity_notifications_v1 WHERE update_id=3 AND recipient_id=b) THEN RAISE EXCEPTION 'Muted recipient got new event'; END IF;
 DELETE FROM private.apsyntra_board_mention_mutes WHERE user_id=b;
 UPDATE private.wm_board_item_feed_preferences_v1 SET subscribed=false WHERE item_id=item AND actor_id=b;
 INSERT INTO public.work_board_item_updates VALUES(4,board,item,c);
 IF EXISTS(SELECT 1 FROM private.apsyntra_board_activity_notifications_v1 WHERE update_id=4 AND recipient_id=b) THEN RAISE EXCEPTION 'Explicit unsubscribe ignored'; END IF;
 PERFORM set_config('fixture.actor',b::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 r:=public.wm_board_update_inbox_v4(w);
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(r#>'{activities,items}') q WHERE q->>'kind'='assigned' AND q->'updateId'='null'::jsonb) THEN RAISE EXCEPTION 'Assignment missing in v4'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.wm_board_update_inbox_v3(w)#>'{activities,items}') q WHERE q->>'kind' IN ('owned','subscribed','assigned')) THEN RAISE EXCEPTION 'Legacy inbox contract broken'; END IF;
 SELECT n.id INTO target_id FROM private.apsyntra_board_activity_notifications_v1 n WHERE n.kind='assigned' AND n.recipient_id=b;
 IF public.wm_board_activity_notification_read_v1(w,target_id) IS DISTINCT FROM target_id THEN RAISE EXCEPTION 'Assignment read failed'; END IF;
 PERFORM set_config('fixture.actor',a::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 BEGIN PERFORM public.wm_board_activity_notification_read_v1(w,target_id); RAISE EXCEPTION 'Foreign assignment read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_function_privilege('anon','public.wm_board_update_inbox_v4(uuid)','EXECUTE') OR has_function_privilege('authenticated','private.apsyntra_board_activity_inbox_v2(uuid,uuid)','EXECUTE') OR has_table_privilege('authenticated','private.apsyntra_board_activity_notifications_v1','SELECT') THEN RAISE EXCEPTION 'Activity scope exposed'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_19_FIXTURE_PASS' AS result;
