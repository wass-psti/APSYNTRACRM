-- Disposable only. Existing messaging and media fixtures must have been loaded.
\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
\set d '20000000-0000-4000-8000-000000000004'
\set k '82000000-0000-4000-8000-000000000001'
SELECT set_config('app.test_workspace',:'w',false);
SELECT set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Mention fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS g \gset
SELECT set_config('app.mention_group',:'g',false);
SELECT public.chatroom_send_message_v1(:'w',:'g',gen_random_uuid(),'Legacy @Bravo')->'message' AS legacy \gset
SELECT public.chatroom_test_assert(:'legacy'::jsonb->'mentions'='[]'::jsonb,'unselected legacy text has no mentions');
SELECT jsonb_build_array(
  jsonb_build_object('userId',:'b','displayName','Bravo','start',2,'length',6),
  jsonb_build_object('userId',:'b','displayName','Bravo','start',9,'length',6),
  jsonb_build_object('userId',:'c','displayName','Same name','start',16,'length',10)
) AS payload \gset
SELECT set_config('app.mention_payload',:'payload',false);
SELECT public.chatroom_send_message_v2(:'w',:'g',:'k','😀 @Bravo @Bravo @Same name',:'payload') AS sent \gset
SELECT :'sent'::jsonb->'message'->>'id' AS mid \gset
SELECT set_config('app.mention_message',:'mid',false);
SELECT public.chatroom_test_assert(jsonb_array_length(:'sent'::jsonb->'message'->'mentions')=3,'three occurrences');
SELECT public.chatroom_test_assert((:'sent'::jsonb->'message'->>'recipientCount')::int=2,'recipient snapshot preserved');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v2(:'w',:'g',:'k','😀 @Bravo @Bravo @Same name',:'payload')->>'replayed')::boolean,'identical retry');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_message_v2(current_setting('app.test_workspace')::uuid,current_setting('app.mention_group')::uuid,
      '82000000-0000-4000-8000-000000000001','😀 @Bravo @Bravo @Same name','[]');
    RAISE EXCEPTION 'different mention replay accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_send_message_v2(current_setting('app.test_workspace')::uuid,current_setting('app.mention_group')::uuid,
      gen_random_uuid(),'@Bravo','[{"userId":"20000000-0000-4000-8000-000000000004","displayName":"Bravo","start":0,"length":6}]');
    RAISE EXCEPTION 'nonrecipient accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_send_message_v2(current_setting('app.test_workspace')::uuid,current_setting('app.mention_group')::uuid,
      gen_random_uuid(),'@Bravo','[{"userId":"20000000-0000-4000-8000-000000000002","displayName":"Bravo","start":1,"length":6}]');
    RAISE EXCEPTION 'invalid offset accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'w',:'g')->'messages')=2,'failed sends roll back messages');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_mentions WHERE message_id=:'mid')=2,'one relation per recipient');
SET ROLE authenticated;
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=1,'targeted unread count');
SELECT public.chatroom_mark_read_v1(:'w',:'g',2);
SELECT public.chatroom_mark_mention_read_v1(:'w',:'g',:'mid',0);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=0,'ack clears recipient mention');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=0,'sender receives no mention');
SELECT jsonb_build_array(jsonb_build_object('userId',:'b','displayName','Bravo','start',0,'length',6)) AS one \gset
SELECT public.chatroom_edit_message_v2(:'w',:'g',:'mid',0,'@Bravo',:'one') AS edited \gset
SELECT public.chatroom_test_assert((:'edited'::jsonb->'message'->>'revision')::int=1,'edit revision preserved');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=0,'retained mention stays read');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_edit_message_v2(:'w',:'g',:'mid',1,'@Bravo','[]');
SELECT public.chatroom_edit_message_v2(:'w',:'g',:'mid',2,'@Bravo',:'one');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert((public.chatroom_list_mentions_v1(:'w',:'g')->'mentions'->0->>'introducedRevision')::int=3,'reintroduced mention on read message');
SELECT public.chatroom_test_assert(NOT (public.chatroom_mark_mention_read_v1(:'w',:'g',:'mid',0)->>'changed')::boolean,'stale ack cannot consume new mention');
SELECT public.chatroom_test_assert((public.chatroom_mark_mention_read_v1(:'w',:'g',:'mid',3)->>'changed')::boolean,'current ack succeeds');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_edit_message_v1(:'w',:'g',:'mid',3,'Legacy edit @Bravo');
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'w',:'g')->'messages'->1->'mentions')='[]'::jsonb,'legacy edit clears stale ranges');
SELECT public.chatroom_test_assert((public.chatroom_send_message_v2(:'w',:'g',:'k','😀 @Bravo @Bravo @Same name',:'payload')->>'replayed')::boolean,'retry uses original payload after edits');
SELECT public.chatroom_edit_message_v2(:'w',:'g',:'mid',4,'@Bravo',:'one');
SELECT public.chatroom_delete_message_v1(:'w',:'g',:'mid',5);
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=0,'deleted mention cleared');
SELECT set_config('app.test_actor',:'a',false);
SELECT concat_ws('/',:'w',:'g',:'a','82000000-0000-4000-8000-000000000002') AS object_path \gset
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('chatroom-media',:'object_path',:'a','{"size":12,"mimetype":"audio/webm"}');
SELECT public.chatroom_send_media_v2(:'w',:'g','82000000-0000-4000-8000-000000000002','@Bravo','voice','voice.webm','audio/webm',12,:'one') AS media \gset
SELECT public.chatroom_test_assert(:'media'::jsonb->'message'->'media'->>'kind'='voice' AND jsonb_array_length(:'media'::jsonb->'message'->'mentions')=1,'voice caption and mention atomic');
SELECT public.chatroom_test_assert((public.chatroom_send_media_v2(:'w',:'g','82000000-0000-4000-8000-000000000002','@Bravo','voice','voice.webm','audio/webm',12,:'one')->>'replayed')::boolean,'media retry');
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_message_mentions','SELECT'),'private mention relationships');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_send_message_v2(uuid,uuid,uuid,text,jsonb)','EXECUTE'),'anonymous cannot send mentions');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_mentions WHERE message_id=(:'media'::jsonb->'message'->>'id')::uuid)=1,'media recipient relationship');
SELECT 'CP_CHATROOM_02A_MENTION_FOUNDATION_PASS' AS result;

-- Same-name accounts must remain distinct and historical names survive renames.
UPDATE public.profiles SET display_name='Bravo' WHERE id=:'c';
INSERT INTO public.profiles VALUES ('20000000-0000-4000-8000-000000000006','Late fixture','active') ON CONFLICT DO NOTHING;
INSERT INTO public.workspace_members VALUES (:'w','20000000-0000-4000-8000-000000000006',true) ON CONFLICT DO NOTHING;
SET ROLE authenticated;
SELECT jsonb_build_array(
  jsonb_build_object('userId',:'b','displayName','Bravo','start',0,'length',6),
  jsonb_build_object('userId',:'c','displayName','Bravo','start',7,'length',6)
) AS twins \gset
SELECT public.chatroom_send_message_v2(:'w',:'g',gen_random_uuid(),'@Bravo @Bravo',:'twins')->'message' AS same_name \gset
SELECT :'same_name'::jsonb->>'id' AS same_id \gset
SELECT set_config('app.mention_same',:'same_id',false);
SELECT public.chatroom_test_assert(jsonb_array_length(:'same_name'::jsonb->'mentions')=2
  AND :'same_name'::jsonb->'mentions'->0->>'userId'<>:'same_name'::jsonb->'mentions'->1->>'userId','duplicate names use distinct UUIDs');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_edit_message_v2(current_setting('app.test_workspace')::uuid,current_setting('app.mention_group')::uuid,
      current_setting('app.mention_same')::uuid,9,'@Bravo','[]');
    RAISE EXCEPTION 'stale edit accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
END $$;
SELECT public.chatroom_add_group_members_v1(:'w',:'g',ARRAY['20000000-0000-4000-8000-000000000006']::uuid[]);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_edit_message_v2(current_setting('app.test_workspace')::uuid,current_setting('app.mention_group')::uuid,
      current_setting('app.mention_same')::uuid,0,'@Late fixture',
      '[{"userId":"20000000-0000-4000-8000-000000000006","displayName":"Late fixture","start":0,"length":13}]');
    RAISE EXCEPTION 'mention outside original recipient snapshot accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert((public.chatroom_list_messages_v1(:'w',:'g')->'messages'->3->>'revision')::int=0,'invalid edit rolls back revision');
SELECT public.chatroom_change_group_member_v1(:'w',:'g',:'b',false);
SELECT set_config('app.test_actor',:'b',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_list_mentions_v1(current_setting('app.test_workspace')::uuid,current_setting('app.mention_group')::uuid);
    RAISE EXCEPTION 'removed member could list mentions';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_change_group_member_v1(:'w',:'g',:'b',true);
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=0,'rejoining member has no old mention visibility');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_send_message_v2(:'w',:'g',gen_random_uuid(),'@Bravo',:'one');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_mentions_v1(:'w',:'g')->'mentions')=1,'new mention after rejoin');
SELECT set_config('app.test_actor',:'a',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_list_mentions_v1('00000000-0000-4000-8000-000000000002',current_setting('app.mention_group')::uuid);
    RAISE EXCEPTION 'cross-workspace access succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_mentions WHERE message_id=:'same_id')=2,'duplicate-name relationship identities preserved');
SELECT 'CP_CHATROOM_02A_MENTION_LIFECYCLE_PASS' AS result;
