-- Disposable acceptance, using simulated authenticated claims only.
\set ON_ERROR_STOP on
\set wid '00000000-0000-4000-8000-000000000001'
\set actor '20000000-0000-4000-8000-000000000001'
\set other '20000000-0000-4000-8000-000000000002'
\set third '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'wid',false);
SELECT set_config('app.test_actor',:'actor',false);
SET ROLE authenticated;
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_directory_v1(:'wid')->'contacts')=3,'active account directory');
SELECT public.chatroom_test_assert((SELECT count(*) FROM jsonb_array_elements(public.chatroom_directory_v1(:'wid')->'contacts') c WHERE (c->>'hasPersonnel')::boolean)=1,'UUID reconciliation');
SELECT public.chatroom_open_direct_v1(:'wid',:'other')->>'id' AS cid \gset
SELECT public.chatroom_test_assert(public.chatroom_open_direct_v1(:'wid',:'other')->>'id'=:'cid','unique direct pair');
SELECT set_config('app.test_conversation',:'cid',false);
SELECT public.chatroom_send_message_v1(:'wid',:'cid','30000000-0000-4000-8000-000000000001','First')->'message'->>'id' AS mid \gset
SELECT public.chatroom_test_assert(public.chatroom_send_message_v1(:'wid',:'cid','30000000-0000-4000-8000-000000000001','First')->'message'->>'id'=:'mid','idempotent retry');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v1(:'wid',:'cid','30000000-0000-4000-8000-000000000002','Second')->'message'->>'sequence')::int=2,'server order');
SELECT set_config('app.test_actor',:'other',false);
SELECT public.chatroom_test_assert(public.chatroom_open_direct_v1(:'wid',:'actor')->>'id'=:'cid','reverse pair reuse');
SELECT public.chatroom_test_assert((public.chatroom_list_conversations_v1(:'wid')->'conversations'->0->>'unreadCount')::int=2,'unread two');
SELECT public.chatroom_mark_delivered_v1(:'wid',:'cid',2);
SELECT public.chatroom_mark_read_v1(:'wid',:'cid',1);
SELECT public.chatroom_mark_read_v1(:'wid',:'cid',0);
SELECT public.chatroom_test_assert((public.chatroom_list_conversations_v1(:'wid')->'conversations'->0->>'unreadCount')::int=1,'monotonic read');
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'cid',NULL,1)->>'hasMore')::boolean,'pagination');
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'cid',2,1)->'messages'->0->>'sequence')::int=1,'older page');
SELECT set_config('app.test_actor',:'third',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_conversations_v1(:'wid')->'conversations')=0,'nonparticipant list');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_list_messages_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_conversation')::uuid);
    RAISE EXCEPTION 'Nonparticipant read was permitted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(NOT public.chatroom_realtime_topic_access('chatroom:user:' || :'other'),'foreign topic denied');
SELECT set_config('app.test_topic','chatroom:user:' || :'third',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE topic=current_setting('app.test_topic'))=0,'nonparticipant receives no events');
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'cid')->'messages'->0->>'readCount')::int=1,'sender read receipt');
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'cid')->'messages'->1->>'deliveredCount')::int=1,'sender delivery receipt');
SELECT public.chatroom_create_group_v1(:'wid','Project group',ARRAY[:'other'::uuid,:'third'::uuid])->>'id' AS gid \gset
SELECT public.chatroom_test_assert((public.chatroom_send_message_v1(:'wid',:'gid','30000000-0000-4000-8000-000000000003','Group')->'message'->>'recipientCount')::int=2,'group recipient count');
SELECT public.chatroom_test_assert(public.chatroom_realtime_topic_access('chatroom:user:' || :'actor'),'own topic allowed');
SELECT set_config('app.test_topic','chatroom:user:' || :'actor',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE topic=current_setting('app.test_topic'))>0,'participant notifications');
SELECT public.chatroom_test_assert(NOT EXISTS(SELECT 1 FROM realtime.messages WHERE payload ? 'body'),'no message bodies in events');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=:'cid')=2,'database contains exactly two direct messages');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_messages','SELECT'),'private table not directly exposed');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_directory_v1(uuid)','EXECUTE'),'anonymous RPC denied');
SELECT 'CP-CHATROOM-01B disposable acceptance passed' AS result;
