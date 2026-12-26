-- Disposable PostgreSQL only, after exact M1-M3 replay.
\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
\set key '86000000-0000-4000-8000-000000000001'
\set mkey '86000000-0000-4000-8000-000000000002'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_open_direct_v1(:'w',:'b')->>'id' AS src \gset
SELECT public.chatroom_open_direct_v1(:'w',:'c')->>'id' AS dst \gset
SELECT public.chatroom_send_message_v1(:'w',:'src',gen_random_uuid(),'Quoted origin')->'message'->>'id' AS qid \gset
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_send_message_v3(:'w',:'src',gen_random_uuid(),'Forward @Alpha','[{"userId":"20000000-0000-4000-8000-000000000001","displayName":"Alpha","start":8,"length":6}]',:'qid')->'message'->>'id' AS mid \gset
SELECT public.chatroom_set_reaction_v1(:'w',:'src',:'mid','like',NULL);
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_forward_message_v1(:'w',:'src',:'mid',0,:'dst',:'key') AS result \gset
SELECT :'result'::jsonb->'message'->>'id' AS fid \gset
SELECT public.chatroom_test_assert(:'result'::jsonb->'message'->>'body'='Forward @Alpha'
  AND (:'result'::jsonb->'message'->>'forwarded')::boolean
  AND :'result'::jsonb->'message'->'reply'='null'::jsonb
  AND :'result'::jsonb->'message'->'mentions'='[]'::jsonb
  AND :'result'::jsonb->'message'->'reactionState'->'entries'='[]'::jsonb
  AND NOT (:'result'::jsonb->'message' ? 'forwardSourceId'),'destination contains only copied text and forwarded marker');
SELECT public.chatroom_test_assert((public.chatroom_forward_message_v1(:'w',:'src',:'mid',0,:'dst',:'key')->>'replayed')::boolean,'identical forward retry');
SELECT set_config('app.forward_src',:'src',false),set_config('app.forward_dst',:'dst',false),set_config('app.forward_mid',:'mid',false);
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_forward_message_v1(current_setting('app.test_workspace')::uuid,current_setting('app.forward_src')::uuid,current_setting('app.forward_mid')::uuid,0,current_setting('app.forward_dst')::uuid,gen_random_uuid());
    RAISE EXCEPTION 'non-source-member forward accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(EXISTS(SELECT FROM jsonb_array_elements(public.chatroom_list_messages_v1(:'w',:'dst')->'messages') m WHERE m->>'id'=:'fid' AND (m->>'forwarded')::boolean),'destination member reads forwarded message');
SELECT set_config('app.test_actor',:'b',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_forward_message_v1(current_setting('app.test_workspace')::uuid,current_setting('app.forward_src')::uuid,current_setting('app.forward_mid')::uuid,0,current_setting('app.forward_dst')::uuid,gen_random_uuid());
    RAISE EXCEPTION 'non-destination-member forward accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.chatroom_edit_message_v1(:'w',:'src',:'mid',0,'Changed source');
SELECT set_config('app.test_actor',:'a',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_forward_message_v1(current_setting('app.test_workspace')::uuid,current_setting('app.forward_src')::uuid,current_setting('app.forward_mid')::uuid,0,current_setting('app.forward_dst')::uuid,gen_random_uuid());
    RAISE EXCEPTION 'stale source revision accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert((public.chatroom_forward_message_v1(:'w',:'src',:'mid',0,:'dst',:'key')->>'replayed')::boolean,'lost confirmation after source edit returns original forward');

-- Real storage bytes are checked by signed browser; SQL verifies storage scope and registration.
SELECT set_config('app.test_actor',:'b',false);
SELECT gen_random_uuid() AS original_client \gset
SELECT concat_ws('/',:'w',:'src',:'b',:'original_client') AS original_path \gset
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('chatroom-media',:'original_path',:'b','{"size":12,"mimetype":"text/plain"}');
SELECT public.chatroom_send_media_v1(:'w',:'src',:'original_client','Source file','file','forward.txt','text/plain',12)->'message'->>'id' AS media_id \gset
SELECT set_config('app.test_actor',:'a',false);
SELECT concat_ws('/',:'w',:'dst',:'a',:'mkey') AS destination_path \gset
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('chatroom-media',:'destination_path',:'a','{"size":12,"mimetype":"text/plain"}');
SELECT public.chatroom_forward_message_v1(:'w',:'src',:'media_id',0,:'dst',:'mkey') AS media_result \gset
SELECT public.chatroom_test_assert(:'media_result'::jsonb->'message'->'media'->>'objectPath'=:'destination_path'
 AND :'media_result'::jsonb->'message'->'media'->>'name'='forward.txt','destination-scoped attachment registration');
SELECT public.chatroom_test_assert((public.chatroom_forward_message_v1(:'w',:'src',:'media_id',0,:'dst',:'mkey')->>'replayed')::boolean,'media retry is idempotent');
SELECT set_config('app.test_actor',:'c',false);
SELECT public.chatroom_test_assert(public.chatroom_media_storage_allowed(:'destination_path','read') AND
 NOT public.chatroom_media_storage_allowed(:'original_path','read'),'destination member cannot read original object');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=:'dst' AND forward_source_id IN (:'mid',:'media_id'))=2,'exactly two forward records');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_forward_message_v1(uuid,uuid,uuid,integer,uuid,uuid)','EXECUTE'),'anonymous forward denied');
SELECT set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Forward hidden history',ARRAY[:'b',:'c']::uuid[])->>'id' AS hidden_group \gset
SELECT public.chatroom_change_group_member_v1(:'w',:'hidden_group',:'c',false);
SELECT public.chatroom_send_message_v1(:'w',:'hidden_group',gen_random_uuid(),'Hidden origin')->'message'->>'id' AS hidden_message \gset
SELECT public.chatroom_change_group_member_v1(:'w',:'hidden_group',:'c',true);
SELECT set_config('app.forward_src',:'hidden_group',false),set_config('app.forward_mid',:'hidden_message',false),set_config('app.test_actor',:'c',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_forward_message_v1(current_setting('app.test_workspace')::uuid,current_setting('app.forward_src')::uuid,current_setting('app.forward_mid')::uuid,0,current_setting('app.forward_dst')::uuid,gen_random_uuid());
    RAISE EXCEPTION 'late member was able to forward hidden history';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
\echo CP_CHATROOM_MESSENGER_FORWARDING_SQL_PASS
