-- Disposable PostgreSQL only; run after 01B/01C/01D and media migration.
\set ON_ERROR_STOP on
\set wid '00000000-0000-4000-8000-000000000001'
\set actor '20000000-0000-4000-8000-000000000001'
\set peer '20000000-0000-4000-8000-000000000002'
\set third '20000000-0000-4000-8000-000000000003'
\set late '20000000-0000-4000-8000-000000000006'
\set fileid '40000000-0000-4000-8000-000000000001'
\set imageid '40000000-0000-4000-8000-000000000002'
\set voiceid '40000000-0000-4000-8000-000000000003'
\set missingid '40000000-0000-4000-8000-000000000004'
\set discardid '40000000-0000-4000-8000-000000000005'

INSERT INTO public.profiles VALUES (:'late','Late fixture','active') ON CONFLICT DO NOTHING;
INSERT INTO public.workspace_members VALUES (:'wid',:'late',true) ON CONFLICT DO NOTHING;
SELECT set_config('app.test_workspace',:'wid',false);
SELECT set_config('app.test_actor',:'actor',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'wid','Media fixture',ARRAY[:'peer',:'third']::uuid[])->>'id' AS gid \gset
SELECT set_config('app.test_group',:'gid',false);
SELECT concat_ws('/',:'wid',:'gid',:'actor',:'fileid') AS file_path,
       concat_ws('/',:'wid',:'gid',:'actor',:'imageid') AS image_path,
       concat_ws('/',:'wid',:'gid',:'actor',:'voiceid') AS voice_path,
       concat_ws('/',:'wid',:'gid',:'actor',:'discardid') AS discard_path \gset
SELECT public.chatroom_send_message_v1(:'wid',:'gid','40000000-0000-4000-8000-000000000010','Existing text') AS old_message \gset
SELECT public.chatroom_test_assert((:'old_message'::jsonb->'message'->'media')='null'::jsonb,'legacy text unchanged');
SELECT public.chatroom_test_assert((SELECT (c->>'mediaSupported')::boolean FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'wid')->'conversations') c WHERE c->>'id'=:'gid'),'media capability');
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
  ('chatroom-media',:'file_path',:'actor','{"size":12,"mimetype":"application/pdf"}'),
  ('chatroom-media',:'image_path',:'actor','{"size":34,"mimetype":"image/png"}'),
  ('chatroom-media',:'voice_path',:'actor','{"size":56,"mimetype":"audio/webm;codecs=opus"}'),
  ('chatroom-media',:'discard_path',:'actor','{"size":1,"mimetype":"text/plain"}');
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media' AND name=:'file_path')=1,'owner pending download');
SELECT set_config('app.test_actor',:'peer',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media' AND name=:'file_path')=0,'peer cannot see pending object');
SELECT set_config('app.test_actor',:'actor',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_media_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_group')::uuid,
      '40000000-0000-4000-8000-000000000004','', 'file','missing.pdf','application/pdf',12);
    RAISE EXCEPTION 'missing upload succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_send_media_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_group')::uuid,
      '40000000-0000-4000-8000-000000000001','', 'file','document.pdf','application/pdf',13);
    RAISE EXCEPTION 'wrong upload size succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=1,'invalid media leaves sequence unchanged');
SELECT public.chatroom_send_media_v1(:'wid',:'gid',:'fileid','', 'file','document.pdf','application/pdf',12) AS file_result \gset
SELECT public.chatroom_send_media_v1(:'wid',:'gid',:'imageid','Caption', 'image','image.png','image/png',34) AS image_result \gset
SELECT public.chatroom_send_media_v1(:'wid',:'gid',:'voiceid','', 'voice','voice.webm','audio/webm',56) AS voice_result \gset
SELECT public.chatroom_test_assert(:'file_result'::jsonb->'message'->>'body'='Attachment: document.pdf' AND :'file_result'::jsonb->'message'->'media'->>'kind'='file','file fallback and metadata');
SELECT public.chatroom_test_assert(:'image_result'::jsonb->'message'->>'body'='Caption' AND :'image_result'::jsonb->'message'->'media'->>'kind'='image','image caption and metadata');
SELECT public.chatroom_test_assert(:'voice_result'::jsonb->'message'->>'body'='Voice message' AND :'voice_result'::jsonb->'message'->'media'->>'kind'='voice','voice fallback and metadata');
SELECT public.chatroom_test_assert((:'voice_result'::jsonb->'message'->>'recipientCount')::int=2 AND (:'voice_result'::jsonb->'message'->>'sequence')::int=4,'existing sequence and receipt allocation');
SELECT public.chatroom_test_assert((public.chatroom_send_media_v1(:'wid',:'gid',:'fileid','', 'file','document.pdf','application/pdf',12)->>'replayed')::boolean,'idempotent media retry');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_send_media_v1(current_setting('app.test_workspace')::uuid,current_setting('app.test_group')::uuid,
      '40000000-0000-4000-8000-000000000001','', 'file','different.pdf','application/pdf',12);
    RAISE EXCEPTION 'different manifest accepted';
  EXCEPTION WHEN unique_violation THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_messages_v1(:'wid',:'gid')->'messages')=4,'no duplicate message');
SELECT set_config('app.test_actor',:'peer',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media')=3,'peer sees three committed objects only');
SELECT set_config('app.storage_operation','object.sign',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media')=0,'no transferable signed links');
SELECT set_config('app.storage_operation','object.get_authenticated',false);
SELECT set_config('app.test_actor',:'late',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media')=0,'nonmember denied');
SELECT set_config('app.test_actor',:'actor',false);
SELECT public.chatroom_add_group_members_v1(:'wid',:'gid',ARRAY[:'late']::uuid[]);
SELECT set_config('app.test_actor',:'late',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media')=0,'join-forward media denied');
SELECT set_config('app.test_actor',:'actor',false);
SELECT set_config('app.storage_operation','object.delete',false);
DELETE FROM storage.objects WHERE bucket_id='chatroom-media' AND name=:'discard_path';
DELETE FROM storage.objects WHERE bucket_id='chatroom-media' AND name=:'file_path';
UPDATE storage.objects SET metadata='{}' WHERE bucket_id='chatroom-media' AND name=:'image_path';
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media')=3,'pending discarded, committed delete denied');
SELECT public.chatroom_test_assert((SELECT metadata->>'size' FROM storage.objects WHERE name=:'image_path')='34','committed update denied');
SET ROLE authenticated;
SELECT set_config('app.storage_operation','object.get_authenticated',false);
SELECT public.chatroom_delete_message_v1(:'wid',:'gid',(:'image_result'::jsonb->'message'->>'id')::uuid,0) AS deleted \gset
SELECT public.chatroom_test_assert(:'deleted'::jsonb->'message'->'media'='null'::jsonb,'deleted media projection hidden');
SELECT set_config('app.test_actor',:'peer',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'image_path')=0,'deleted download denied');
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES ('unrelated-fixture','other',:'peer','{}');
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='unrelated-fixture')=1,'unrelated bucket unchanged');
RESET ROLE;
SET ROLE anon;
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE bucket_id='chatroom-media')=0,'anonymous denied despite broad policy');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_media)=3,'three registered objects');
-- Direct conversation parity and cross-conversation isolation.
SELECT set_config('app.test_actor',:'actor',false);
SET ROLE authenticated;
SELECT public.chatroom_open_direct_v1(:'wid',:'peer')->>'id' AS direct_id \gset
SELECT concat_ws('/',:'wid',:'direct_id',:'actor','40000000-0000-4000-8000-000000000011') AS direct_path \gset
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('chatroom-media',:'direct_path',:'actor','{"size":8,"mimetype":"text/plain"}');
SELECT public.chatroom_send_media_v1(:'wid',:'direct_id','40000000-0000-4000-8000-000000000011','Direct caption','file','direct.txt','text/plain',8) AS direct_result \gset
SELECT public.chatroom_test_assert((:'direct_result'::jsonb->'message'->>'sequence')::int=1 AND (:'direct_result'::jsonb->'message'->>'recipientCount')::int=1,'direct media sequence and receipt');
SELECT set_config('app.test_actor',:'peer',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'direct_path')=1,'direct recipient download');
SELECT set_config('app.test_actor',:'third',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'direct_path')=0,'other group participant cannot read direct media');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_media)=4,'four committed media objects across conversations');
SELECT 'CP_CHATROOM_01E_MEDIA_SQL_PASS' AS result;
