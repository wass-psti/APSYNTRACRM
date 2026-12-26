-- Disposable only, after existing exact messaging/media/mention contracts.
\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
\set key '84000000-0000-4000-8000-000000000001'
SELECT set_config('app.test_workspace',:'w',false);
SELECT set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Quoted reply fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS g \gset
SELECT public.chatroom_create_group_v1(:'w','Separate quoted reply fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS other \gset
SELECT set_config('app.reply_group',:'g',false);
SELECT set_config('app.reply_other',:'other',false);
SELECT public.chatroom_change_group_member_v1(:'w',:'g',:'c',false);
SELECT public.chatroom_send_message_v1(:'w',:'g',gen_random_uuid(),'Original source text')->'message' AS source \gset
SELECT :'source'::jsonb->>'id' AS source_id \gset
SELECT set_config('app.reply_source',:'source_id',false);
SELECT public.chatroom_test_assert(:'source'::jsonb->'reply'='null'::jsonb,'activated capability present without a quote');
SELECT public.chatroom_change_group_member_v1(:'w',:'g',:'c',true);
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_send_message_v3(:'w',:'g',:'key','Actual reply body','[]',:'source_id') AS sent \gset
SELECT :'sent'::jsonb->'message'->>'id' AS reply_id \gset
SELECT set_config('app.reply_message',:'reply_id',false);
SELECT public.chatroom_test_assert(:'sent'::jsonb->'message'->>'body'='Actual reply body'
  AND :'sent'::jsonb->'message'->'reply'->>'body'='Original source text'
  AND :'sent'::jsonb->'message'->'reply'->>'senderName'='Alpha'
  AND :'sent'::jsonb->'message'->'reply'->>'messageId'=:'source_id','one send preserves separate body and authoritative quote');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v3(:'w',:'g',:'key','Actual reply body','[]',:'source_id')->>'replayed')::boolean,'identical retry');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_message_v3(current_setting('app.test_workspace')::uuid,current_setting('app.reply_group')::uuid,
      '84000000-0000-4000-8000-000000000001','Actual reply body','[]',current_setting('app.reply_message')::uuid);
    RAISE EXCEPTION 'changed source retry accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_send_message_v3(current_setting('app.test_workspace')::uuid,current_setting('app.reply_other')::uuid,
      gen_random_uuid(),'Cross-thread attempt','[]',current_setting('app.reply_source')::uuid);
    RAISE EXCEPTION 'cross-conversation source accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'w',:'other')->'messages')=0,'invalid source rolls back the complete send');
SELECT set_config('app.test_actor',:'c',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'w',:'g')->'messages')=1 AND
  public.chatroom_list_messages_v1(:'w',:'g')->'messages'->0->'reply'='{"status":"unavailable"}'::jsonb,'late join sees reply but no source identity or content');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_message_v3(current_setting('app.test_workspace')::uuid,current_setting('app.reply_group')::uuid,
      gen_random_uuid(),'Hidden-history attempt','[]',current_setting('app.reply_source')::uuid);
    RAISE EXCEPTION 'source below join floor accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_edit_message_v1(:'w',:'g',:'source_id',0,'Edited source text');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'g')->'messages'->1->'reply'->>'body'='Edited source text','quote projects current signed source');
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'g')->'messages'->1->>'body'='Actual reply body','source edit never changes reply body');
SELECT public.chatroom_delete_message_v1(:'w',:'g',:'source_id',1);
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'g')->'messages'->1->'reply'=
  jsonb_build_object('status','deleted','messageId',:'source_id','sequence',1),'deleted source returns tombstone without original text/name');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v3(:'w',:'g',:'key','Actual reply body','[]',:'source_id')->>'replayed')::boolean,'lost receipt retry still works after source deletion');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_message_v3(current_setting('app.test_workspace')::uuid,current_setting('app.reply_group')::uuid,
      gen_random_uuid(),'New reply to deleted source','[]',current_setting('app.reply_source')::uuid);
    RAISE EXCEPTION 'new reply to deleted source accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
-- Owner clears local history after the first two messages; a later reply to an
-- earlier source must not disclose that source to the cleared actor.
SELECT public.chatroom_delete_conversation_v1(:'w',:'g',2);
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_send_message_v3(:'w',:'g',gen_random_uuid(),'After clear','[]',:'reply_id') AS after_clear \gset
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'w',:'g')->'messages')=1 AND
  public.chatroom_list_messages_v1(:'w',:'g')->'messages'->0->'reply'='{"status":"unavailable"}'::jsonb,'cleared history cannot be reconstructed through quote');
SELECT set_config('app.test_actor',:'a',false);
SELECT concat_ws('/',:'w',:'g',:'a','84000000-0000-4000-8000-000000000002') AS object_path \gset
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('chatroom-media',:'object_path',:'a','{"size":12,"mimetype":"text/plain"}');
SELECT public.chatroom_send_media_v3(:'w',:'g','84000000-0000-4000-8000-000000000002','File reply','file','quote.txt','text/plain',12,'[]',:'reply_id') AS media \gset
SELECT public.chatroom_test_assert(:'media'::jsonb->'message'->'media'->>'name'='quote.txt'
  AND :'media'::jsonb->'message'->'reply'->>'body'='Actual reply body','existing media registration and quote atomic');
SELECT public.chatroom_test_assert((public.chatroom_send_media_v3(:'w',:'g','84000000-0000-4000-8000-000000000002','File reply','file','quote.txt','text/plain',12,'[]',:'reply_id')->>'replayed')::boolean,'identical media retry');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=:'g')=4,
  'four contiguous messages only, failed/replayed sends add none');
SELECT public.chatroom_test_assert((SELECT count(DISTINCT sequence) FROM private.chatroom_messages WHERE conversation_id=:'g')=4,
  'sequence unchanged across rejected/replayed requests');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_messages WHERE conversation_id=:'g' AND reply_to_message_id IS NOT NULL)=3,
  'three exact durable reply relations');
SELECT public.chatroom_test_assert((SELECT body FROM private.chatroom_messages WHERE id=:'source_id')='Original source text',
  'existing source history preserved after edit and deletion');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_messages','SELECT')
  AND NOT has_function_privilege('anon','public.chatroom_send_message_v3(uuid,uuid,uuid,text,jsonb,uuid)','EXECUTE')
  AND NOT has_function_privilege('anon','public.chatroom_send_media_v3(uuid,uuid,uuid,text,text,text,text,bigint,jsonb,uuid)','EXECUTE')
  AND has_function_privilege('authenticated','public.chatroom_send_message_v1(uuid,uuid,uuid,text)','EXECUTE'),
  'private table and old access unchanged; anonymous v3 denied');
SELECT set_config('app.test_actor','20000000-0000-4000-8000-000000000005',false);
SET ROLE authenticated;
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_message_v3(current_setting('app.test_workspace')::uuid,current_setting('app.reply_group')::uuid,
      gen_random_uuid(),'Nonmember attempt','[]',current_setting('app.reply_message')::uuid);
    RAISE EXCEPTION 'nonmember accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
\echo CP_CHATROOM_MESSENGER_REPLIES_SQL_PASS
