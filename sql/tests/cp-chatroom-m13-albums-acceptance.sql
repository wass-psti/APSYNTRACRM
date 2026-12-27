\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
\set client1 '50000000-0000-4000-8000-000000000001'
\set client2 '50000000-0000-4000-8000-000000000002'
\set client3 '50000000-0000-4000-8000-000000000003'
\set album '50000000-0000-4000-8000-000000000010'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Album fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS cid \gset
SELECT concat_ws('/',:'w',:'cid',:'a',:'client1') AS path1,concat_ws('/',:'w',:'cid',:'a',:'client2') AS path2,concat_ws('/',:'w',:'cid',:'a',:'client3') AS path3 \gset
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('chatroom-media',:'path1',:'a','{"size":64,"mimetype":"image/png"}'),
 ('chatroom-media',:'path2',:'a','{"size":120,"mimetype":"video/webm"}'),
 ('chatroom-media',:'path3',:'a','{"size":19,"mimetype":"application/pdf"}');
SELECT public.chatroom_send_media_v1(:'w',:'cid',:'client1','','image','fixture.png','image/png',64)->'message'->>'id' AS mid1 \gset
SELECT public.chatroom_send_media_v1(:'w',:'cid',:'client2','','file','fixture.webm','video/webm',120)->'message'->>'id' AS mid2 \gset
SELECT public.chatroom_send_media_v1(:'w',:'cid',:'client3','','file','fixture.pdf','application/pdf',19)->'message'->>'id' AS mid3 \gset
SELECT public.chatroom_list_messages_v1(:'w',:'cid') AS history \gset
SELECT public.chatroom_test_assert((public.chatroom_change_album_v1(:'w',:'cid',:'album','create','Site pictures',ARRAY[:'mid1',:'mid1']::uuid[])->>'changed')::boolean,'create deduplicates input');
SELECT public.chatroom_test_assert(NOT (public.chatroom_change_album_v1(:'w',:'cid',:'album','create','Site pictures',ARRAY[:'mid1']::uuid[])->>'changed')::boolean,'lost create response replays without write');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(public.chatroom_list_albums_v1(:'w',:'cid')->'albums'->0->>'name'='Site pictures','peer sees album');
SELECT public.chatroom_test_assert(public.chatroom_get_album_v1(:'w',:'cid',:'album')->'items'->0->'media'->>'objectPath'=:'path1','original signed media reference');
SELECT public.chatroom_test_assert((public.chatroom_change_album_v1(:'w',:'cid',:'album','add',NULL,ARRAY[:'mid2']::uuid[],1)->>'changed')::boolean,'peer adds video');
SELECT public.chatroom_test_assert(NOT (public.chatroom_change_album_v1(:'w',:'cid',:'album','add',NULL,ARRAY[:'mid2']::uuid[],1)->>'changed')::boolean,'stale same desired add is no-op');
SELECT set_config('app.album_id',:'album',false),set_config('app.album_cid',:'cid',false),set_config('app.album_pdf',:'mid3',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.chatroom_change_album_v1(current_setting('app.test_workspace')::uuid,current_setting('app.album_cid')::uuid,current_setting('app.album_id')::uuid,'rename','Stale name',NULL,1);
  RAISE EXCEPTION 'stale rename succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.chatroom_change_album_v1(current_setting('app.test_workspace')::uuid,current_setting('app.album_cid')::uuid,current_setting('app.album_id')::uuid,'add',NULL,ARRAY[current_setting('app.album_pdf')::uuid],2);
  RAISE EXCEPTION 'document accepted as album media';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.chatroom_change_album_v1(:'w',:'cid',:'album','rename','Inspection album',NULL,2);
SELECT public.chatroom_test_assert((public.chatroom_get_album_v1(:'w',:'cid',:'album')->'album'->>'count')::int=2,'photo and video exact count');
SELECT public.chatroom_change_album_v1(:'w',:'cid',:'album','remove',NULL,ARRAY[:'mid1']::uuid[],3);
SELECT public.chatroom_test_assert(NOT (public.chatroom_change_album_v1(:'w',:'cid',:'album','remove',NULL,ARRAY[:'mid1']::uuid[],3)->>'changed')::boolean,'repeat remove no-op');
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'path1')=1,'remove leaves original storage readable');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')=:'history'::jsonb,'album changes leave original messages and receipts exact');
SELECT public.chatroom_change_group_member_v1(:'w',:'cid',:'c',false);
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.chatroom_list_albums_v1(current_setting('app.test_workspace')::uuid,current_setting('app.album_cid')::uuid);
  RAISE EXCEPTION 'removed member can list albums';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_add_group_members_v1(:'w',:'cid',ARRAY[:'c']::uuid[]);
SELECT set_config('app.test_actor',:'c',false);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_list_albums_v1(:'w',:'cid')->'albums')=0,'rejoined history floor hides old album');
DO $$ BEGIN
 BEGIN
  PERFORM public.chatroom_get_album_v1(current_setting('app.test_workspace')::uuid,current_setting('app.album_cid')::uuid,current_setting('app.album_id')::uuid);
  RAISE EXCEPTION 'rejoined member sees old album';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name IN (:'path1',:'path2'))=0,'rejoined cannot access old files');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_delete_message_v1(:'w',:'cid',:'mid2',0);
SELECT public.chatroom_test_assert(jsonb_array_length(public.chatroom_get_album_v1(:'w',:'cid',:'album')->'items')=0,'deleted source excluded from album');
RESET ROLE;
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_message_media)=3,'original registered attachments preserved');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_album_items)=1,'one album reference to deleted source retained but hidden');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_list_albums_v1(uuid,uuid,uuid)','EXECUTE') AND NOT has_table_privilege('authenticated','private.chatroom_album_items','SELECT'),'private tables and signed-only APIs');
\echo CP_CHATROOM_M13_ALBUMS_SQL_PASS
