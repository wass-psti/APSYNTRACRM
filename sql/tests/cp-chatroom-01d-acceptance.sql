-- Disposable PostgreSQL only, after 01C management and concurrency.
\set ON_ERROR_STOP on
\set wid '00000000-0000-4000-8000-000000000001'
\set actor '20000000-0000-4000-8000-000000000001'
\set third '20000000-0000-4000-8000-000000000003'
\set fourth '20000000-0000-4000-8000-000000000004'
SELECT set_config('app.test_workspace',:'wid',false);
SELECT set_config('app.test_actor',:'actor',false);
SET ROLE authenticated;
SELECT c->>'id' AS gid FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'title'='Project group' \gset
SELECT set_config('app.test_group',:'gid',false);
SELECT public.chatroom_change_group_member_v1(:'wid',:'gid',:'fourth',false);
SELECT public.chatroom_test_assert((SELECT (c->>'batchAddSupported')::boolean FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'id'=:'gid'),'batch capability');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_add_group_members_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_group')::uuid,
      ARRAY['20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000005']::uuid[]);
    RAISE EXCEPTION 'invalid batch succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert((SELECT jsonb_array_length(c->'participants') FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'id'=:'gid')=2,'invalid batch no partial additions');
SELECT set_config('app.test_actor','20000000-0000-4000-8000-000000000002',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_add_group_members_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_group')::uuid,
      ARRAY['20000000-0000-4000-8000-000000000003']::uuid[]);
    RAISE EXCEPTION 'noncreator batch succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_add_group_members_v1(:'wid',:'gid',ARRAY[:'third',:'fourth',:'third']::uuid[]) AS batch_result \gset
SELECT public.chatroom_test_assert(jsonb_array_length(:'batch_result'::jsonb->'addedParticipantIds')=2,'two distinct members added');
SELECT public.chatroom_test_assert(jsonb_array_length(:'batch_result'::jsonb->'alreadyMemberIds')=0,'both newly active');
SELECT public.chatroom_add_group_members_v1(:'wid',:'gid',ARRAY[:'third',:'fourth']::uuid[]) AS retry_result \gset
SELECT public.chatroom_test_assert(jsonb_array_length(:'retry_result'::jsonb->'addedParticipantIds')=0 AND jsonb_array_length(:'retry_result'::jsonb->'alreadyMemberIds')=2,'retry idempotent');
SELECT set_config('app.test_actor',:'third',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=0,'third join-forward');
SELECT set_config('app.test_actor',:'fourth',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=0,'fourth join-forward');
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'wid',:'gid')->'messages'->0->>'recipientCount')::int=2,'historical receipt preserved');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v1(:'wid',:'gid','30000000-0000-4000-8000-000000000020','Batch recipients')->'message'->>'recipientCount')::int=3,'new message reaches all recipients');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(distinct joined_after_sequence) FROM private.chatroom_participants WHERE conversation_id=:'gid' AND user_id IN (:'third',:'fourth'))=1,'common join boundary');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_add_group_members_v1(uuid,uuid,uuid[])','EXECUTE'),'anonymous denied');
-- Verify initial insertion as well as reactivation, using only synthetic identities.
INSERT INTO public.profiles VALUES ('20000000-0000-4000-8000-000000000006','New fixture','active');
INSERT INTO public.workspace_members VALUES (:'wid','20000000-0000-4000-8000-000000000006',true);
SET ROLE authenticated;
SELECT public.chatroom_add_group_members_v1(:'wid',:'gid',ARRAY[:'third','20000000-0000-4000-8000-000000000006']::uuid[]) AS mixed_result \gset
SELECT public.chatroom_test_assert(jsonb_array_length(:'mixed_result'::jsonb->'addedParticipantIds')=1 AND jsonb_array_length(:'mixed_result'::jsonb->'alreadyMemberIds')=1,'new and already present mixed batch');
SELECT set_config('app.test_actor','20000000-0000-4000-8000-000000000006',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=0,'new account has no prejoin messages');
RESET ROLE;
SELECT 'CP_CHATROOM_01D_BATCH_SQL_PASS' AS result;
