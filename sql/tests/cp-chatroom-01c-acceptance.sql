-- Run after the original 01B disposable acceptance; tests the migration against preexisting messages.
\set ON_ERROR_STOP on
\set wid '00000000-0000-4000-8000-000000000001'
\set actor '20000000-0000-4000-8000-000000000001'
\set other '20000000-0000-4000-8000-000000000002'
\set third '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'wid',false);
SELECT set_config('app.test_actor',:'actor',false);
SET ROLE authenticated;
SELECT public.chatroom_open_direct_v1(:'wid',:'other')->>'id' AS cid \gset
SELECT public.chatroom_list_messages_v1(:'wid',:'cid')->'messages'->0->>'id' AS mid \gset
SELECT set_config('app.test_message',:'mid',false);
SELECT set_config('app.test_conversation',:'cid',false);
SELECT public.chatroom_test_assert((public.chatroom_edit_message_v1(:'wid',:'cid',:'mid',0,'Edited first')->'message'->>'revision')::int=1,'edit revision');
SELECT public.chatroom_test_assert(public.chatroom_send_message_v1(:'wid',:'cid','30000000-0000-4000-8000-000000000001','First')->'message'->>'body'='Edited first','original idempotency retained');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_edit_message_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_conversation')::uuid,current_setting('app.test_message')::uuid,0,'stale');
    RAISE EXCEPTION 'stale edit permitted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'other',false);
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'wid',:'cid')->'messages'->0->>'body'='Edited first','recipient sees edit');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_delete_message_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_conversation')::uuid,current_setting('app.test_message')::uuid,1);
    RAISE EXCEPTION 'foreign delete permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert(public.chatroom_delete_message_v1(:'wid',:'cid',:'mid',1)->'message'->>'body'='Message deleted','tombstone');
SELECT public.chatroom_test_assert((public.chatroom_delete_message_v1(:'wid',:'cid',:'mid',1)->'message'->>'revision')::int=2,'delete retry idempotent');
SELECT set_config('app.test_actor',:'other',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'cid')->'messages')=2,'delete retains contiguous sequence');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'wid',:'cid')->'messages'->0->>'body'='Message deleted','recipient sees tombstone');
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert((public.chatroom_delete_conversation_v1(:'wid',:'cid')->>'deleted')::boolean,'personal conversation deletion');
SELECT public.chatroom_test_assert(NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'id'=:'cid'),'hidden from personal list');
SELECT set_config('app.test_actor',:'other',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'cid')->'messages')=2,'other history preserved');
SELECT public.chatroom_send_message_v1(:'wid',:'cid','30000000-0000-4000-8000-000000000010','After deletion');
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'cid')->'messages')=1,'only new message appears after clear');
SELECT public.chatroom_test_assert(EXISTS(SELECT 1 FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'id'=:'cid'),'new message restores list');
SELECT c->>'id' AS gid FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'title'='Project group' \gset
SELECT set_config('app.test_group',:'gid',false);
SELECT public.chatroom_test_assert((public.chatroom_change_group_member_v1(:'wid',:'gid',:'third',false)->>'changed')::boolean,'remove member');
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'gid')->'messages'->0->>'recipientCount')::int=2,'old recipient count unchanged');
SELECT set_config('app.test_actor',:'third',false);
SELECT public.chatroom_test_assert(NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'id'=:'gid'),'removed group disappears');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_list_messages_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_group')::uuid);
    RAISE EXCEPTION 'removed member read permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert((public.chatroom_send_message_v1(:'wid',:'gid','30000000-0000-4000-8000-000000000011','Two members')->'message'->>'recipientCount')::int=1,'new recipient count after removal');
SELECT public.chatroom_test_assert((public.chatroom_change_group_member_v1(:'wid',:'gid',:'third',true)->>'changed')::boolean,'rejoin member');
SELECT public.chatroom_test_assert(NOT (public.chatroom_change_group_member_v1(:'wid',:'gid',:'third',true)->>'changed')::boolean,'duplicate addition no-op');
SELECT set_config('app.test_actor',:'third',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=0,'join-forward history');
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert((public.chatroom_send_message_v1(:'wid',:'gid','30000000-0000-4000-8000-000000000012','Three members')->'message'->>'recipientCount')::int=2,'new recipient count after rejoin');
SELECT set_config('app.test_actor',:'third',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=1,'rejoined member sees only new message');
SELECT public.chatroom_mark_read_v1(:'wid',:'gid',3);
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'gid')->'messages'->0->>'readCount')::int=0,'rejoin does not fabricate old receipts');
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_message_recipients','SELECT'),'private recipients');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_edit_message_v1(uuid,uuid,uuid,integer,text)','EXECUTE'),'anonymous management denied');
SELECT 'CP-CHATROOM-01C disposable management acceptance passed' AS result;
