-- Disposable PostgreSQL 17 only; requires the M1–M9 replay.
\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
\set photo1 '72000000-0000-4000-8000-000000000001'
\set photo2 '72000000-0000-4000-8000-000000000002'
\set fileid '72000000-0000-4000-8000-000000000003'

SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_create_group_v1(:'w','Identity fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS gid \gset
SELECT set_config('app.identity_gid',:'gid',false);
SELECT concat_ws('/',:'w',:'gid',:'a','avatar',:'photo1') AS p1,
       concat_ws('/',:'w',:'gid',:'b','avatar',:'photo2') AS p2,
       concat_ws('/',:'w',:'gid',:'a',:'fileid') AS file_path \gset
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
  ('chatroom-media',:'file_path',:'a','{"size":12,"mimetype":"text/plain"}'),
  ('chatroom-media',:'p1',:'a','{"size":23,"mimetype":"image/png"}');
SELECT public.chatroom_send_media_v1(:'w',:'gid',:'fileid','Identity original file','file','fixture.txt','text/plain',12);
SELECT public.chatroom_list_messages_v1(:'w',:'gid') AS history \gset
SELECT (c->'participants') AS participants FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'gid' \gset
SELECT public.chatroom_test_assert((SELECT (c->>'groupIdentityVersion')::bigint=0 AND c->'groupAvatar'='null' FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'gid'),'initial sparse group identity');
SELECT public.chatroom_test_assert((SELECT (c->>'pollSupported')::boolean FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'gid'),'M11 poll capability remains enabled in identity projection');
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'p1')=1,'pending owner may read');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'p1')=0,'peer may not read pending avatar');
-- Ordinary active member, not creator, can rename the existing group.
SELECT public.chatroom_set_group_identity_v1(:'w',:'gid',0,'rename','Renamed by member') AS named \gset
SELECT public.chatroom_test_assert((:'named'::jsonb->>'changed')::boolean AND (:'named'::jsonb->>'groupIdentityVersion')::bigint=1,'member rename persisted');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_group_identity_v1(:'w',:'gid',0,'rename','Renamed by member')->>'changed')::boolean,'lost confirmation rename no-op');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_test_assert((SELECT c->>'title'='Renamed by member' AND c->'participants'=:'participants'::jsonb FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'gid'),'same conversation and identical membership');
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_group_identity_v1(current_setting('app.test_workspace')::uuid,current_setting('app.identity_gid')::uuid,0,'rename','Stale overwrite');
    RAISE EXCEPTION 'stale rename succeeded';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
  BEGIN
    PERFORM public.chatroom_set_group_identity_v1(current_setting('app.test_workspace')::uuid,current_setting('app.identity_gid')::uuid,1,'avatar',NULL,'72000000-0000-4000-8000-000000000001','image/png',24);
    RAISE EXCEPTION 'wrong verified size succeeded';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
SELECT public.chatroom_set_group_identity_v1(:'w',:'gid',1,'avatar',NULL,:'photo1','image/png',23) AS avatar1 \gset
SELECT public.chatroom_test_assert(:'avatar1'::jsonb->'groupAvatar'->>'objectPath'=:'p1' AND (:'avatar1'::jsonb->>'groupIdentityVersion')::bigint=2,'verified avatar registered');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_group_identity_v1(:'w',:'gid',1,'avatar',NULL,:'photo1','image/png',23)->>'changed')::boolean,'identical avatar replay no-op');
SELECT public.chatroom_test_assert(NOT public.chatroom_media_storage_allowed(:'p1','discard'),'registered current avatar cannot discard');
SELECT public.chatroom_test_assert(NOT public.chatroom_media_storage_allowed(:'p1','upload'),'registered current avatar immutable');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'p1')=1,'peer authenticated current avatar GET');
SELECT set_config('app.storage_operation','object.sign',false);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'p1')=0,'no signed URL operation');
SELECT set_config('app.storage_operation','object.get_authenticated',false);
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES ('chatroom-media',:'p2',:'b','{"size":31,"mimetype":"image/webp"}');
SELECT public.chatroom_set_group_identity_v1(:'w',:'gid',2,'avatar',NULL,:'photo2','image/webp',31);
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'p1')=0,'superseded avatar invisible to peer');
SELECT public.chatroom_test_assert((SELECT count(*) FROM storage.objects WHERE name=:'file_path')=1,'original message media unchanged');
SELECT public.chatroom_test_assert((SELECT c->'groupAvatar'->>'objectPath'=:'p2' AND (c->>'groupIdentityVersion')::bigint=3 FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'gid'),'shared replacement metadata');
SELECT public.chatroom_set_group_identity_v1(:'w',:'gid',3,'remove-avatar');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_group_identity_v1(:'w',:'gid',3,'remove-avatar')->>'changed')::boolean,'remove replay no-op');
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'gid')=:'history'::jsonb,'identity changed no message/receipt/sequence data');
SELECT public.chatroom_test_assert((SELECT c->>'title'='Renamed by member' AND c->'groupAvatar'='null' AND (c->>'groupIdentityVersion')::bigint=4 AND c->'participants'=:'participants'::jsonb FROM jsonb_array_elements(public.chatroom_list_conversations_v1(:'w')->'conversations') c WHERE c->>'id'=:'gid'),'identity reset retains group and members');
SELECT public.chatroom_change_group_member_v1(:'w',:'gid',:'c',false);
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.chatroom_set_group_identity_v1(current_setting('app.test_workspace')::uuid,current_setting('app.identity_gid')::uuid,4,'rename','Removed member');
    RAISE EXCEPTION 'removed member rename succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert(NOT public.chatroom_media_storage_allowed(:'p2','read'),'removed member avatar read denied');
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_set_group_identity_v1(uuid,uuid,bigint,text,text,uuid,text,bigint)','EXECUTE'),'anonymous mutation denied');
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_group_identity','SELECT'),'no direct identity table access');
SELECT public.chatroom_test_assert((SELECT count(*) FROM private.chatroom_group_identity WHERE conversation_id=:'gid')=1,'exact one sparse record');
\echo CP_CHATROOM_M12_GROUP_IDENTITY_SQL_PASS
