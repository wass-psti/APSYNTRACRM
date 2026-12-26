-- Disposable signed database, after M1-M4.
\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Archive fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS cid \gset
SELECT gen_random_uuid() AS original_key \gset
SELECT public.chatroom_send_message_v1(:'w',:'cid',:'original_key','Preserve this history')->'message'->>'id' AS mid \gset
SELECT public.chatroom_list_messages_v1(:'w',:'cid') AS history \gset
SELECT public.chatroom_set_archived_v1(:'w',:'cid',true,0,1) AS archived \gset
SELECT public.chatroom_test_assert((:'archived'::jsonb->>'changed')::boolean AND (:'archived'::jsonb->>'archived')::boolean,'archive changed once');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_archived_v1(:'w',:'cid',true,0,1)->>'changed')::boolean,'archive retry no-op');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')=:'history'::jsonb,'unchanged history');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v1(:'w',:'cid',:'original_key','Preserve this history')->>'replayed')::boolean,'replayed send does not restore archive');
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND (c->>'archived')::boolean AND c->>'archiveVersion'='1'),'signed archive projection');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND NOT (c->>'archived')::boolean),'other participant unaffected');
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'New activity returns to chats');
SELECT set_config('app.test_actor',:'a',false),set_config('app.archive_cid',:'cid',false);
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'cid' AND NOT (c->>'archived')::boolean AND c->>'archiveVersion'='2'),'new message restores archive');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_archived_v1(current_setting('app.test_workspace')::uuid,current_setting('app.archive_cid')::uuid,true,1,1);
    RAISE EXCEPTION 'stale archive accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT public.chatroom_set_archived_v1(:'w',:'cid',true,2,2);
SELECT public.chatroom_set_archived_v1(:'w',:'cid',false,3,2);
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_archived_v1(:'w',:'cid',false,3,2)->>'changed')::boolean,'restore retry no-op');
SELECT public.chatroom_change_group_member_v1(:'w',:'cid',:'c',false);
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_archived_v1(current_setting('app.test_workspace')::uuid,current_setting('app.archive_cid')::uuid,true,0,2);
    RAISE EXCEPTION 'removed member archive accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_set_archived_v1(uuid,uuid,boolean,bigint,bigint)','EXECUTE'),'anonymous denied');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=:'cid')=2,'archive never creates/deletes messages');
SELECT public.chatroom_test_assert((SELECT archive_version FROM private.chatroom_participants WHERE conversation_id=:'cid' AND user_id=:'a')=4,'exact desired-state changes');
\echo CP_CHATROOM_MESSENGER_ARCHIVE_SQL_PASS
