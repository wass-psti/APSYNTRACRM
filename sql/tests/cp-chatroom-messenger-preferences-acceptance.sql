\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Personal preferences fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS cid \gset
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'Original message');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_mark_read_v1(:'w',:'cid',1);
SELECT public.chatroom_list_messages_v1(:'w',:'cid') AS history \gset
SELECT public.chatroom_set_preference_v1(:'w',:'cid','mute',15,NULL,0) AS muted \gset
SELECT public.chatroom_test_assert((:'muted'::jsonb->>'muteUntil')::timestamptz > now()+interval '14 minutes' AND (:'muted'::jsonb->>'muteUntil')::timestamptz <= now()+interval '15 minutes','bounded database-clock mute');
SELECT public.chatroom_set_preference_v1(:'w',:'cid','unread',NULL,true,1) AS marked \gset
SELECT public.chatroom_test_assert((:'marked'::jsonb->>'manualUnread')::boolean AND :'marked'::jsonb->>'preferenceVersion'='2','personal reminder');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_preference_v1(:'w',:'cid','unread',NULL,true,1)->>'changed')::boolean,'duplicate desired-state no-op');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')=:'history'::jsonb,'message and receipt history unchanged');
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND c->>'manualUnread'='true' AND c->>'unreadCount'='0'),'manual unread is separate from actual unread count');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND c->>'manualUnread'='false' AND c->>'muteUntil' IS NULL),'other participant unaffected');
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'Still delivered');
SELECT set_config('app.test_actor',:'b',false),set_config('app.pref_cid',:'cid',false);
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND c->>'unreadCount'='1'),'muted message still unread');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_preference_v1(current_setting('app.test_workspace')::uuid,current_setting('app.pref_cid')::uuid,'mute',480,NULL,0);
    RAISE EXCEPTION 'stale preference accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT public.chatroom_set_preference_v1(:'w',:'cid','mute',-1,NULL,2);
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_preference_v1(:'w',:'cid','mute',-1,NULL,2)->>'changed')::boolean,'indefinite retry no-op');
SELECT public.chatroom_set_preference_v1(:'w',:'cid','mute',0,NULL,3);
SELECT public.chatroom_set_preference_v1(:'w',:'cid','unread',NULL,false,4);
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND c->>'manualUnread'='false' AND c->>'muteUntil' IS NULL AND c->>'unreadCount'='1'),'unmute and clear reminder preserve unread messages');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_change_group_member_v1(:'w',:'cid',:'c',false);
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_preference_v1(current_setting('app.test_workspace')::uuid,current_setting('app.pref_cid')::uuid,'unread',NULL,true,0);
    RAISE EXCEPTION 'removed member preference accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_set_preference_v1(uuid,uuid,text,integer,boolean,bigint)','EXECUTE'),'anonymous denied');
SELECT public.chatroom_test_assert((SELECT preference_version FROM private.chatroom_participants WHERE conversation_id=:'cid' AND user_id=:'b')=5,'one version increment per changed preference');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=:'cid')=2,'no duplicate message rows');
\echo CP_CHATROOM_MESSENGER_PREFERENCES_SQL_PASS
