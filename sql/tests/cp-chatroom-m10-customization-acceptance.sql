\set ON_ERROR_STOP on
\set w '00000000-0000-4000-8000-000000000001'
\set a '20000000-0000-4000-8000-000000000001'
\set b '20000000-0000-4000-8000-000000000002'
\set c '20000000-0000-4000-8000-000000000003'
SELECT set_config('app.test_workspace',:'w',false),set_config('app.test_actor',:'a',false);
SET ROLE authenticated;
SELECT public.chatroom_open_direct_v1(:'w',:'b')->>'id' AS cid \gset
SELECT public.chatroom_send_message_v1(:'w',:'cid',gen_random_uuid(),'Original M10 history')->'message'->>'id' AS mid \gset
SELECT public.chatroom_list_messages_v1(:'w',:'cid') AS history \gset
SELECT public.chatroom_test_assert(public.chatroom_get_customization_v1(:'w',:'cid')->>'theme'='default','default theme');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_customization_v1(:'w',:'cid','theme','"default"',0)->>'changed')::boolean,'initial no-op');
SELECT public.chatroom_test_assert((public.chatroom_set_customization_v1(:'w',:'cid','theme','"violet"',0)->>'changed')::boolean,'theme change');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_customization_v1(:'w',:'cid','theme','"violet"',0)->>'changed')::boolean,'same desired retry no-op');
SELECT public.chatroom_set_customization_v1(:'w',:'cid','emoji','"celebrate"',1);
SELECT public.chatroom_set_customization_v1(:'w',:'cid','nickname',jsonb_build_object('id',:'b','nickname','Project lead'),2);
SELECT public.chatroom_set_customization_v1(:'w',:'cid','shortcuts','["celebrate","laugh","wow","sad","angry","like"]',0);
SELECT public.chatroom_test_assert(public.chatroom_list_messages_v1(:'w',:'cid')=:'history'::jsonb,'exact history and receipts unchanged');
SELECT set_config('app.test_actor',:'b',false);
SELECT public.chatroom_test_assert(public.chatroom_get_customization_v1(:'w',:'cid')->>'theme'='violet','shared theme');
SELECT public.chatroom_test_assert(public.chatroom_get_customization_v1(:'w',:'cid')->>'quickEmoji'='celebrate','shared emoji');
SELECT public.chatroom_test_assert(public.chatroom_get_customization_v1(:'w',:'cid')->'nicknames'->>:'b'='Project lead','shared alias');
SELECT public.chatroom_test_assert(public.chatroom_get_customization_v1(:'w',:'cid')->'shortcuts'->>0='love','private shortcuts');
SELECT set_config('app.m10_cid',:'cid',false),set_config('app.m10_target',:'c',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.chatroom_set_customization_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid,'theme','"rose"',0);
  RAISE EXCEPTION 'stale change accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.chatroom_set_customization_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid,'shortcuts','["like","like","love","wow","sad","laugh"]',0);
  RAISE EXCEPTION 'duplicate shortcuts accepted';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 BEGIN
  PERFORM public.chatroom_set_customization_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid,'nickname',jsonb_build_object('id',current_setting('app.m10_target'),'nickname','Foreign'),3);
  RAISE EXCEPTION 'foreign alias accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END $$;
SELECT public.chatroom_test_assert((public.chatroom_set_reaction_v1(:'w',:'cid',:'mid','celebrate',NULL)->>'changed')::boolean,'new validated reaction');
SELECT public.chatroom_test_assert(NOT (public.chatroom_set_reaction_v1(:'w',:'cid',:'mid','celebrate',NULL)->>'changed')::boolean,'reaction retry no-op');
SELECT set_config('app.m10_mid',:'mid',false);
DO $$ DECLARE k text; old text:='celebrate'; state jsonb;
BEGIN
 FOREACH k IN ARRAY ARRAY['thanks','check','clap','fire','think','love','laugh','wow','sad','angry','like'] LOOP
  state:=public.chatroom_set_reaction_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid,current_setting('app.m10_mid')::uuid,k,old);
  IF NOT (state->>'changed')::boolean OR state->'reactionState'->'entries'->0->>'reaction' IS DISTINCT FROM k THEN RAISE EXCEPTION 'reaction projection % mismatch',k; END IF;
  old:=k;
 END LOOP;
END $$;
SELECT set_config('app.test_actor',:'c',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.chatroom_get_customization_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid);
  RAISE EXCEPTION 'nonparticipant read accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
 BEGIN
  PERFORM public.chatroom_set_customization_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid,'theme','"rose"',3);
  RAISE EXCEPTION 'nonparticipant write accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END $$;
SELECT set_config('app.test_actor',:'a',false);
SELECT public.chatroom_create_group_v1(:'w','M10 membership fixture',ARRAY[:'b',:'c']::uuid[])->>'id' AS gid \gset
SELECT public.chatroom_set_customization_v1(:'w',:'gid','nickname',jsonb_build_object('id',:'c','nickname','Temporary alias'),0);
SELECT public.chatroom_change_group_member_v1(:'w',:'gid',:'c',false);
SELECT public.chatroom_test_assert(NOT (public.chatroom_get_customization_v1(:'w',:'gid')->'nicknames' ? :'c'),'inactive alias not projected');
SELECT set_config('app.m10_cid',:'gid',false),set_config('app.test_actor',:'c',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.chatroom_get_customization_v1(current_setting('app.test_workspace')::uuid,current_setting('app.m10_cid')::uuid);
  RAISE EXCEPTION 'removed member read accepted';
 EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
END $$;
RESET ROLE;
SELECT public.chatroom_test_assert(NOT has_table_privilege('authenticated','private.chatroom_customizations','SELECT'),'private state ACL');
SELECT public.chatroom_test_assert(NOT has_function_privilege('anon','public.chatroom_get_customization_v1(uuid,uuid)','EXECUTE'),'anonymous denied');
SELECT 'CP_CHATROOM_M10_CUSTOMIZATION_SQL_PASS';
