\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Discovery fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS cid \gset
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'older unique invoice 100%');
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'another unique invoice');
SELECT public.chatroom_list_messages_v1(:'w',:'cid') AS history \gset
SELECT (:'history'::jsonb->'messages'->0->>'id') AS mid \gset
SELECT public.chatroom_test_assert((public.chatroom_set_pin_v1(:'w',:'cid',:'mid',true)->>'changed')::boolean,'pin once');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_pin_v1(:'w',:'cid',:'mid',true)->>'changed')::boolean,'pin retry no-op');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')=:'history'::jsonb,'message and receipts unchanged');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(public.chatroom_list_pins_v1(:'w',:'cid')->'messages'->0->>'id'=:'mid','pin visible to participant');
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_search_messages_v1(:'w',:'cid','unique invoice')->'messages')=2,'both matching messages');
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_search_messages_v1(:'w',:'cid','100%')->'messages')=1,'literal percent');
SELECT public.chatroom_test_assert(public.chatroom_search_messages_v1(:'w',:'cid','unique invoice',2)->'messages'->0->>'id'=:'mid','cursor finds older message');
SELECT public.chatroom_set_pin_v1(:'w',:'cid',:'mid',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_pins_v1(:'w',:'cid')->'messages')=0,'unpin shared');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_change_group_member_v1(:'w',:'cid',:'c',false);
SELECT set_config('app.test_actor',:'c',false),set_config('app.discovery_cid',:'cid',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_search_messages_v1(current_setting('app.test_workspace')::uuid,current_setting('app.discovery_cid')::uuid,'unique invoice');
    RAISE EXCEPTION 'removed member search accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_create_group_v1(:'w','Discovery boundary fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS bulkid \gset
SELECT public.chatroom_send_message_v1(:'w',:'bulkid',gen_random_uuid(),'Searchable fixture '||g) FROM generate_series(1,51) g;
SELECT public.chatroom_search_messages_v1(:'w',:'bulkid','searchable fixture') AS firstpage \gset
SELECT public.chatroom_test_assert(jsonb_array_length(:'firstpage'::jsonb->'messages')=30 AND (:'firstpage'::jsonb->>'hasMore')::boolean,'bounded first search page');
SELECT public.chatroom_search_messages_v1(:'w',:'bulkid','searchable fixture',(:'firstpage'::jsonb->'messages'->29->>'sequence')::bigint) AS secondpage \gset
SELECT public.chatroom_test_assert(jsonb_array_length(:'secondpage'::jsonb->'messages')=21 AND NOT (:'secondpage'::jsonb->>'hasMore')::boolean,'exact final search page');
SELECT public.chatroom_list_messages_v1(:'w',:'bulkid',NULL,100) AS bulk_history \gset
SELECT public.chatroom_set_pin_v1(:'w',:'bulkid',(m->>'id')::uuid,true) FROM jsonb_array_elements(:'bulk_history'::jsonb->'messages') m LIMIT 50;
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_pins_v1(:'w',:'bulkid')->'messages')=50,'50 pin maximum');
SELECT set_config('app.discovery_bulkid',:'bulkid',false),set_config('app.discovery_lastmid',:'bulk_history'::jsonb->'messages'->50->>'id',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_pin_v1(current_setting('app.test_workspace')::uuid,current_setting('app.discovery_bulkid')::uuid,current_setting('app.discovery_lastmid')::uuid,true);
    RAISE EXCEPTION '51st pin accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'bulkid',NULL,100)=:'bulk_history'::jsonb,'pin limit and search preserve history');
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_list_pins_v1(uuid,uuid)','EXECUTE'),'anonymous denied');
\echo CP_CHATROOM_MESSENGER_DISCOVERY_SQL_PASS
