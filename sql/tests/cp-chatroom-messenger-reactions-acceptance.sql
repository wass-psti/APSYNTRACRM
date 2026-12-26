-- Disposable only. Existing signed fixture and M1/M2 replay must be complete.
\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'w',false);
SELECT set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Reaction fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS g \gset
SELECT public.chatroom_change_group_member_v1(:'w',:'g',:'c',false);
SELECT public.chatroom_send_message_v1(:'w',:'g',gen_random_uuid(),'React to this')->'message'->>'id' AS mid \gset
SELECT public.chatroom_change_group_member_v1(:'w',:'g',:'c',true);
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert((public.chatroom_set_reaction_v1(:'w',:'g',:'mid','love',NULL)->>'changed')::boolean,'first reaction changes');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_reaction_v1(:'w',:'g',:'mid','love',NULL)->>'changed')::boolean,'identical retry has no write');
SELECT public.chatroom_test_assert((public.chatroom_set_reaction_v1(:'w',:'g',:'mid','laugh','love')->'reactionState'->>'version')::int=2,'replace one actor reaction');
SELECT set_config('app.test_workspace',:'w',false), set_config('app.reaction_group',:'g',false),set_config('app.reaction_message',:'mid',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_reaction_v1(current_setting('app.test_workspace')::uuid,current_setting('app.reaction_group')::uuid,current_setting('app.reaction_message')::uuid,'wow','love');
    RAISE EXCEPTION 'stale reaction accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_set_reaction_v1(:'w',:'g',:'mid','like',NULL)->'reactionState'->'entries')=2,'multiple actors counted');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'g')->'messages'->0->'reactionState'=public.chatroom_read_reactions_v1(:'w',:'g',ARRAY[1]::bigint[])->'items'->0->'reactionState','initial projection and batched update match');
SELECT set_config('app.test_actor',:'c',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_read_reactions_v1(:'w',:'g',ARRAY[1]::bigint[])->'items')=0,'history floor respected');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_reaction_v1(current_setting('app.test_workspace')::uuid,current_setting('app.reaction_group')::uuid,current_setting('app.reaction_message')::uuid,'wow',NULL);
    RAISE EXCEPTION 'hidden history accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert((public.chatroom_set_reaction_v1(:'w',:'g',:'mid',NULL,'laugh')->'reactionState'->>'version')::int=4,'remove reaction');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_reaction_v1(:'w',:'g',:'mid',NULL,'laugh')->>'changed')::boolean,'duplicate removal no write');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_delete_message_v1(:'w',:'g',:'mid',0);
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'g')->'messages'->0->'reactionState'->'entries'='[]'::jsonb,'deleted message masks reactions');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_reactions WHERE message_id=:'mid')=1,'no duplicate writes; retained historical reaction');
SELECT public.chatroom_test_assert((SELECT reaction_version FROM private.chatroom_messages WHERE id=:'mid')=4,'exactly four mutation versions');
SELECT public.chatroom_test_assert((SELECT count(*) FROM realtime.messages WHERE payload->>'conversation_id'=:'g' AND payload->>'kind'='reaction')=8,'one hint per eligible recipient and mutation, no replay or late join hint');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_message_reactions','SELECT') AND NOT has_function_privilege('anon','public.chatroom_set_reaction_v1(uuid,uuid,uuid,text,text)','EXECUTE'),'private storage and signed RPC boundary');
\echo CP_CHATROOM_MESSENGER_REACTIONS_SQL_PASS
