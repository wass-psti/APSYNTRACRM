\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Poll fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS cid \gset
SELECT public.chatroom_open_direct_v1(:'w',:'b')->>'id' AS directid \gset
SELECT public.chatroom_test_assert(
  (SELECT (row->>'pollSupported')::boolean FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') row WHERE row->>'id'=:'cid')
  AND NOT (SELECT (row->>'pollSupported')::boolean FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') row WHERE row->>'id'=:'directid'),
  'poll support only on group conversations');
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'Ordinary history before poll')->'message' AS ordinary \gset
SELECT gen_random_uuid() AS client \gset
SELECT public.chatroom_create_poll_v1(:'w',:'cid',:'client','Choose a meeting time',ARRAY['Morning','Afternoon','Evening']) AS created \gset
SELECT (:'created'::jsonb->'message'->>'id') AS mid \gset
SELECT public.chatroom_test_assert(
  :'created'::jsonb->'message'->>'body'='Poll: Choose a meeting time'
  AND :'created'::jsonb->'message'->'poll'->'options'='["Morning","Afternoon","Evening"]'::jsonb
  AND :'created'::jsonb->'message'->'poll'->>'version'='0'
  AND :'created'::jsonb->'message'->'poll'->'votes'='[]'::jsonb
  AND NOT (:'created'::jsonb->>'replayed')::boolean,'atomic poll creation');
SELECT public.chatroom_test_assert((public.chatroom_create_poll_v1(:'w',:'cid',:'client','Choose a meeting time',
  ARRAY['Morning','Afternoon','Evening'])->>'replayed')::boolean,'creation replay');
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'w',:'cid')->'messages')=2,
  'one poll plus one ordinary message');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')->'messages'->0=:'ordinary'::jsonb,
  'non-poll projection byte exact');
SELECT public.chatroom_test_assert(public.chatroom_search_messages_v1(:'w',:'cid','meeting time')->'messages'->0->>'isPoll'='true','search labels poll result');
SELECT set_config('app.poll_cid',:'cid',false),set_config('app.poll_mid',:'mid',false),
  set_config('app.poll_client',:'client',false),set_config('app.poll_direct',:'directid',false);
DO $$ DECLARE w uuid:=current_setting('app.test_workspace')::uuid; c uuid:=current_setting('app.poll_cid')::uuid;
  m uuid:=current_setting('app.poll_mid')::uuid; d uuid:=current_setting('app.poll_direct')::uuid; BEGIN
  BEGIN
    PERFORM public.chatroom_create_poll_v1(w,d,gen_random_uuid(),'Not a group',ARRAY['A','B']);
    RAISE EXCEPTION 'direct poll accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_create_poll_v1(w,c,gen_random_uuid(),'Duplicate options',ARRAY['A','a']);
    RAISE EXCEPTION 'duplicate options accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_create_poll_v1(w,c,gen_random_uuid(),'Blank options',ARRAY['A',E'\t']);
    RAISE EXCEPTION 'blank option accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_create_poll_v1(w,c,current_setting('app.poll_client')::uuid,'Choose a meeting time',ARRAY['Changed','Other']);
    RAISE EXCEPTION 'different replay accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_vote_poll_v1(w,c,m,4,NULL);
    RAISE EXCEPTION 'out of range option accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_edit_message_v1(w,c,m,0,'Different question');
    RAISE EXCEPTION 'poll edit accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_set_pin_v1(w,c,m,true);
    RAISE EXCEPTION 'poll pin accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_forward_message_v1(w,c,m,0,d,gen_random_uuid());
    RAISE EXCEPTION 'poll forwarding accepted';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
END $$;

SELECT public.chatroom_test_assert((public.chatroom_vote_poll_v1(:'w',:'cid',:'mid',1,NULL)->>'changed')::boolean,'initial vote');
SELECT public.chatroom_test_assert(NOT (public.chatroom_vote_poll_v1(:'w',:'cid',:'mid',1,NULL)->>'changed')::boolean,'same vote retry no-op');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert((public.chatroom_vote_poll_v1(:'w',:'cid',:'mid',2,NULL)->>'changed')::boolean,'peer vote');
SELECT public.chatroom_test_assert((public.chatroom_vote_poll_v1(:'w',:'cid',:'mid',1,2)->>'changed')::boolean,'change vote');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_vote_poll_v1(current_setting('app.test_workspace')::uuid,current_setting('app.poll_cid')::uuid,
      current_setting('app.poll_mid')::uuid,3,2);
    RAISE EXCEPTION 'stale expected vote accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT public.chatroom_read_polls_v1(:'w',:'cid',ARRAY[1,2]::bigint[]) AS batch \gset
SELECT public.chatroom_test_assert(jsonb_array_length(:'batch'::jsonb->'items')=1 AND
  :'batch'::jsonb->'items'->0->'poll'->>'version'='3'
  AND jsonb_array_length(:'batch'::jsonb->'items'->0->'poll'->'votes')=2
  AND (SELECT count(*) FROM jsonb_array_elements(:'batch'::jsonb->'items'->0->'poll'->'votes') v WHERE v->>'choice'='1')=2,
  'one batch, exact two voters, three real changes, no duplicate');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')->'messages'->1->'poll'=
  :'batch'::jsonb->'items'->0->'poll','history includes exact poll state');
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'w',:'cid')->'messages'->1)-'poll'=
  (:'created'::jsonb->'message')-'poll','vote does not change message or receipts');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_change_group_member_v1(:'w',:'cid',:'c',false);
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_read_polls_v1(current_setting('app.test_workspace')::uuid,current_setting('app.poll_cid')::uuid,ARRAY[2]::bigint[]);
    RAISE EXCEPTION 'removed member reads poll';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_vote_poll_v1(current_setting('app.test_workspace')::uuid,current_setting('app.poll_cid')::uuid,
      current_setting('app.poll_mid')::uuid,2,NULL);
    RAISE EXCEPTION 'removed member votes';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_change_group_member_v1(:'w',:'cid',:'c',true);
SELECT set_config('app.test_actor',:'c',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_read_polls_v1(:'w',:'cid',ARRAY[2]::bigint[])->'items')=0,'rejoin history floor excludes poll');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_delete_message_v1(:'w',:'cid',:'mid',0);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_read_polls_v1(:'w',:'cid',ARRAY[2]::bigint[])->'items')=0,'deleted poll unavailable');
SELECT public.chatroom_test_assert(NOT (public.chatroom_list_messages_v1(:'w',:'cid')->'messages'->1 ? 'poll'),'deleted projection has no poll data');
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_vote_poll_v1(uuid,uuid,uuid,integer,integer)','EXECUTE'),'anonymous denied');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_poll_votes','SELECT'),'private vote storage not exposed');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_poll_votes WHERE message_id=:'mid')=2,'historical vote count preserved');
\echo CP_CHATROOM_MESSENGER_POLLS_SQL_PASS
