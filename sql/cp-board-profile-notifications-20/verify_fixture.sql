\set ON_ERROR_STOP on
\ir ../cp-board-profile-notifications-19/verify_fixture.sql
-- Synthetic production-shaped prerequisites; no real addresses, data or service credentials.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role; END IF; END $$;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE TABLE vault.decrypted_secrets(name text PRIMARY KEY,decrypted_secret text);
INSERT INTO vault.decrypted_secrets VALUES('apsyntra_board_email_worker_token_v1',repeat('a',64));
CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,banned_until timestamptz,deleted_at timestamptz);
INSERT INTO auth.users SELECT id,'fixture-'||right(id::text,4)||'@example.invalid',now(),NULL,NULL FROM public.profiles;
ALTER TABLE public.work_boards ADD COLUMN IF NOT EXISTS status text DEFAULT 'active',ADD COLUMN IF NOT EXISTS archived_at timestamptz,ADD COLUMN IF NOT EXISTS trashed_at timestamptz,ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.work_board_members ADD COLUMN IF NOT EXISTS role text DEFAULT 'viewer';
CREATE TABLE private.wm_board_update_mentions_v1(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),update_id bigint,reply_id uuid,recipient_id uuid,author_id uuid);
CREATE TABLE private.wm_board_discussion_posts_v1(id bigint PRIMARY KEY,board_id uuid,author_id uuid);
CREATE TABLE private.wm_board_discussion_replies_v1(id uuid PRIMARY KEY,post_id bigint,author_id uuid);
CREATE TABLE private.wm_board_discussion_mentions_v1(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),post_id bigint,reply_id uuid,recipient_id uuid);
CREATE TABLE private.wm_board_update_schedules_v1(id uuid PRIMARY KEY,workspace_id uuid,actor_id uuid,board_id uuid,item_id uuid,target_update_id bigint,kind text,status text);
CREATE OR REPLACE FUNCTION private.wm_board_scheduled_actor_access_v1(p_actor uuid,p_workspace uuid,p_board uuid,p_item uuid,p_update bigint,p_capability text) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT p_capability='view' AND EXISTS(SELECT 1 FROM public.workspace_members w JOIN public.profiles p ON p.id=w.user_id WHERE w.workspace_id=p_workspace AND w.user_id=p_actor AND w.active AND p.status='active')
 AND EXISTS(SELECT 1 FROM public.work_board_items WHERE id=p_item AND board_id=p_board)
 AND (p_update IS NULL OR EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE id=p_update AND board_id=p_board AND item_id=p_item))
$$;
DO $$ BEGIN
 IF to_regprocedure('private.wm_board_is_protected(uuid)') IS NULL THEN EXECUTE 'CREATE FUNCTION private.wm_board_is_protected(uuid) RETURNS boolean LANGUAGE sql AS ''SELECT false'''; END IF;
 IF to_regprocedure('public.is_platform_admin(uuid)') IS NULL THEN EXECUTE 'CREATE FUNCTION public.is_platform_admin(uuid) RETURNS boolean LANGUAGE sql AS ''SELECT false'''; END IF;
 IF to_regprocedure('private.wm_is_workspace_board_admin(uuid,uuid)') IS NULL THEN EXECUTE 'CREATE FUNCTION private.wm_is_workspace_board_admin(uuid,uuid) RETURNS boolean LANGUAGE sql AS ''SELECT false'''; END IF;
 IF to_regprocedure('private.wm_board_shared_rules_v1(uuid)') IS NULL THEN EXECUTE 'CREATE FUNCTION private.wm_board_shared_rules_v1(uuid) RETURNS boolean LANGUAGE sql AS ''SELECT true'''; END IF;
END $$;
\ir apply.sql
\ir worker_hardening.sql
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000002'; a uuid:='00000000-0000-4000-8000-000000000003'; b uuid:='00000000-0000-4000-8000-000000000011'; c uuid:='00000000-0000-4000-8000-000000000012'; board uuid:='00000000-0000-4000-8000-000000000001'; item uuid:='00000000-0000-4000-8000-000000000041'; token text; challenge text; prefs jsonb:='{"mention":true,"owned":true,"subscribed":true,"thread_reply":true,"own_reply":true,"assigned":true,"reminder":true}'; off jsonb:='{"mention":false,"owned":false,"subscribed":false,"thread_reply":false,"own_reply":false,"assigned":false,"reminder":false}'; r jsonb; rev bigint; qid uuid; lease uuid;
BEGIN
 PERFORM set_config('fixture.actor',a::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 r:=public.apsyntra_own_board_email_preferences_v1(w);
 IF r->'events' IS DISTINCT FROM off OR r->>'revision'<>'0' OR r->>'deliveryReady'<>'false' THEN RAISE EXCEPTION 'Email not default-off'; END IF;
 r:=public.apsyntra_own_board_email_preferences_set_v1(w,0,prefs);
 IF r->'events' IS DISTINCT FROM prefs OR public.apsyntra_own_board_email_preferences_v1(w) IS DISTINCT FROM r THEN RAISE EXCEPTION 'Email preference persistence failed'; END IF;
 BEGIN PERFORM public.apsyntra_own_board_email_preferences_set_v1(w,0,off); RAISE EXCEPTION 'Stale revision accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.apsyntra_own_board_email_preferences_set_v1(w,1,prefs||'{"reactions":true}'); RAISE EXCEPTION 'Unsupported key accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.apsyntra_own_board_email_preferences_v1('00000000-0000-4000-8000-000000000099'); RAISE EXCEPTION 'Foreign workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 rev:=(public.apsyntra_own_board_desktop_preferences_v1(w)->>'revision')::bigint;
 PERFORM public.apsyntra_own_board_activity_preferences_set_v2(w,rev,false,false,false,false,false,false);
 IF public.apsyntra_own_board_email_preferences_v1(w)->'events' IS DISTINCT FROM prefs THEN RAISE EXCEPTION 'In-app save changed email'; END IF;
 PERFORM set_config('fixture.actor',b::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000023',false);
 IF public.apsyntra_own_board_email_preferences_v1(w)->'events' IS DISTINCT FROM off THEN RAISE EXCEPTION 'Cross-account leak'; END IF;
 PERFORM public.apsyntra_own_board_email_preferences_set_v1(w,0,prefs);
 PERFORM set_config('fixture.actor',c::text,false);
 INSERT INTO public.work_board_item_updates VALUES(10,board,item,c);
 IF EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1) THEN RAISE EXCEPTION 'Paused worker queued mail'; END IF;
 challenge:=private.apsyntra_board_email_issue_challenge_v1();
 IF public.apsyntra_board_email_worker_authorize_v1(challenge) OR public.apsyntra_board_email_worker_exchange_v1(repeat('b',64)) IS NOT NULL THEN RAISE EXCEPTION 'Challenge accepted as session'; END IF;
 token:=public.apsyntra_board_email_worker_exchange_v1(challenge);
 IF token IS NULL OR token=challenge OR public.apsyntra_board_email_worker_exchange_v1(challenge) IS NOT NULL OR NOT public.apsyntra_board_email_worker_authorize_v1(token) OR public.apsyntra_board_email_worker_authorize_v1(repeat('a',64)) THEN RAISE EXCEPTION 'Worker token exchange check failed'; END IF;
 PERFORM public.apsyntra_board_email_worker_heartbeat_v1(token,true);
 INSERT INTO public.work_board_item_updates VALUES(11,board,item,c);
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE update_id=11 AND recipient_id=a AND kind='owned') OR EXISTS(SELECT 1 FROM private.apsyntra_board_activity_notifications_v1 WHERE update_id=11 AND recipient_id=a) THEN RAISE EXCEPTION 'Email-only event failed'; END IF;
 INSERT INTO private.wm_board_update_mentions_v1(update_id,recipient_id,author_id) VALUES(11,a,c);
 IF (SELECT count(*) FROM private.apsyntra_board_email_queue_v1 WHERE update_id=11 AND recipient_id=a)<>1 THEN RAISE EXCEPTION 'Duplicate mention/update'; END IF;
 -- b explicitly follows the item.
 UPDATE private.wm_board_item_feed_preferences_v1 SET subscribed=true WHERE item_id=item AND actor_id=b;
 INSERT INTO public.work_board_item_updates VALUES(12,board,item,c);
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE update_id=12 AND recipient_id=b AND kind='subscribed') THEN RAISE EXCEPTION 'Subscribed event absent'; END IF;
 INSERT INTO private.apsyntra_board_mention_mutes VALUES(w,b,board);
 INSERT INTO public.work_board_item_updates VALUES(13,board,item,c);
 IF EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE update_id=13 AND recipient_id=b) THEN RAISE EXCEPTION 'Muted user queued'; END IF;
 -- Claim rechecks mute and disabled preferences, not just capture-time scope.
 DELETE FROM private.apsyntra_board_mention_mutes WHERE user_id=b;
 UPDATE public.work_board_items SET assignee_id=a WHERE id=item;
 UPDATE public.work_board_items SET assignee_id=a WHERE id=item;
 IF (SELECT count(*) FROM private.apsyntra_board_email_queue_v1 WHERE recipient_id=a AND kind='assigned')<>1 THEN RAISE EXCEPTION 'Assignment dedup failed'; END IF;
 INSERT INTO private.wm_board_update_replies_v1 VALUES('00000000-0000-4000-8000-000000000061',1,c);
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE recipient_id=a AND kind='own_reply') OR NOT EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE recipient_id=b AND kind='thread_reply') THEN RAISE EXCEPTION 'Reply fanout failed'; END IF;
 INSERT INTO private.wm_board_update_schedules_v1 VALUES('00000000-0000-4000-8000-000000000071',w,b,board,item,1,'reminder','pending');
 INSERT INTO private.apsyntra_board_mention_mutes VALUES(w,b,board);
 UPDATE private.wm_board_update_schedules_v1 SET status='delivered' WHERE id='00000000-0000-4000-8000-000000000071';
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE recipient_id=b AND kind='reminder') THEN RAISE EXCEPTION 'Explicit reminder incorrectly muted'; END IF;
 r:=public.apsyntra_board_email_worker_claim_v1(token);
 IF r->>'to' IS DISTINCT FROM 'fixture-0003@example.invalid' THEN RAISE EXCEPTION 'Verified recipient not resolved: %',r; END IF;
 qid:=(r->>'id')::uuid;lease:=(r->>'lease')::uuid;
 IF public.apsyntra_board_email_worker_finish_v1(token,qid,gen_random_uuid(),'submitted') OR NOT public.apsyntra_board_email_worker_finish_v1(token,qid,lease,'retry') THEN RAISE EXCEPTION 'Lease or retry failed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE id=qid AND status='pending' AND attempts=1 AND next_attempt_at>now()) THEN RAISE EXCEPTION 'Retry backoff not persisted'; END IF;
 IF public.apsyntra_board_email_worker_finish_v1(token,qid,lease,'submitted') THEN RAISE EXCEPTION 'Replayed lease accepted'; END IF;
 PERFORM set_config('fixture.actor',a::text,false); PERFORM set_config('fixture.session','00000000-0000-4000-8000-000000000021',false);
 PERFORM public.apsyntra_own_board_email_preferences_set_v1(w,1,off);
 UPDATE private.apsyntra_board_email_queue_v1 SET next_attempt_at=now() WHERE id=qid;
 r:=public.apsyntra_board_email_worker_claim_v1(token);
 IF r->>'kind' IS DISTINCT FROM 'reminder' OR r->>'to' IS DISTINCT FROM 'fixture-0011@example.invalid' THEN RAISE EXCEPTION 'Opt-out or mute not rechecked at claim: %',r; END IF;
 IF NOT public.apsyntra_board_email_worker_finish_v1(token,(r->>'id')::uuid,(r->>'lease')::uuid,'submitted') THEN RAISE EXCEPTION 'Submission not persisted'; END IF;
 IF EXISTS(SELECT 1 FROM private.apsyntra_board_email_queue_v1 WHERE recipient_id=a AND status IN ('pending','claimed')) THEN RAISE EXCEPTION 'Opted-out queue still eligible'; END IF;
 IF has_table_privilege('authenticated','private.apsyntra_board_email_queue_v1','SELECT') OR has_table_privilege('anon','private.apsyntra_board_email_preferences_v1','SELECT') OR has_function_privilege('authenticated','public.apsyntra_board_email_worker_claim_v1(text)','EXECUTE') OR has_function_privilege('anon','public.apsyntra_own_board_email_preferences_v1(uuid)','EXECUTE') OR NOT has_function_privilege('service_role','public.apsyntra_board_email_worker_claim_v1(text)','EXECUTE') THEN RAISE EXCEPTION 'Email privileges exposed'; END IF;
END $$;
SELECT 'PROFILE_NOTIFICATIONS_20_FIXTURE_PASS' AS result;
