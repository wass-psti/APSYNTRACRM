-- Candidate tests: disposable signed claims, actual existing import/config/create/folder functions.
DO $$
DECLARE
 actor uuid:='20000000-0000-4000-8000-000000000001';
 session uuid:='70000000-0000-4000-8000-000000000001';
 workspace uuid:='10000000-0000-4000-8000-000000000001';
 folder uuid:='99999999-0000-4000-8000-000000000001';
 request_id uuid:=gen_random_uuid();
 bid uuid; same_id uuid; gid uuid; cid uuid; revision timestamptz;
 columns jsonb:='[{"name":"Amount","data_type":"number","config":{}}]'::jsonb;
 receipt jsonb; replay jsonb; payload jsonb; initial_count bigint;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,false);
 PERFORM set_config('request.jwt.claim.session_id',session::text,false);
 INSERT INTO private.apsyntra_workspace_content_tree(workspace_id,tree,updated_by)
  VALUES(workspace,jsonb_build_array(jsonb_build_object('k','folder','id',folder::text,'name','QA','color',NULL,'children','[]'::jsonb)),actor);
 SELECT count(*) INTO initial_count FROM public.work_boards;
 bid:=public.wm_spreadsheet_board_create_once(request_id,workspace,folder,'Spreadsheet QA','Fixture','Name',columns,repeat('a',64));
 same_id:=public.wm_spreadsheet_board_create_once(request_id,workspace,folder,'Spreadsheet QA','Fixture','Name',columns,repeat('a',64));
 IF bid IS DISTINCT FROM same_id OR (SELECT count(*) FROM public.work_boards)<>initial_count+1
  OR NOT EXISTS (SELECT 1 FROM public.work_board_members WHERE board_id=bid AND user_id=actor AND role='owner')
  OR NOT EXISTS (SELECT 1 FROM private.apsyntra_workspace_content_tree WHERE workspace_id=workspace AND tree->0->'children'->0->>'id'=bid::text)
  OR (SELECT count(*) FROM public.work_board_events WHERE board_id=bid AND event_type='board.created')<>1 THEN
  RAISE EXCEPTION 'Idempotent creation/folder/ownership failed';
 END IF;
 BEGIN
  PERFORM public.wm_spreadsheet_board_create_once(request_id,workspace,folder,'Changed','Fixture','Name',columns,repeat('a',64));
  RAISE EXCEPTION 'Changed request unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN
  PERFORM public.wm_spreadsheet_board_create_once(gen_random_uuid(),workspace,gen_random_uuid(),'Missing folder','Fixture','Name',columns,repeat('a',64));
  RAISE EXCEPTION 'Missing folder created a Board';
 EXCEPTION WHEN SQLSTATE '22023' THEN NULL; END;
 IF (SELECT count(*) FROM public.work_boards)<>initial_count+1 THEN RAISE EXCEPTION 'Failed placement left partial Board'; END IF;
 SELECT id INTO gid FROM public.work_board_groups WHERE board_id=bid;
 SELECT id INTO cid FROM public.work_board_columns WHERE board_id=bid;
 SELECT updated_at INTO revision FROM public.work_boards WHERE id=bid;
 payload:=jsonb_build_object('contract','m143-v1','group',jsonb_build_object('action','existing','groupId',gid),
  'matches',jsonb_build_object('behavior','add-new','scope','board','matchColumnId',NULL),
  'mappings',jsonb_build_array(jsonb_build_object('source','Name','action','item'),jsonb_build_object('source','Amount','action','existing','columnId',cid)),
  'newColumns','[]'::jsonb,'rows',jsonb_build_array(jsonb_build_object('title','First','values',jsonb_build_object('Amount',17))));
 receipt:=public.wm_spreadsheet_board_batch_once(request_id,workspace,bid,revision,payload);
 replay:=public.wm_spreadsheet_board_batch_once(request_id,workspace,bid,revision,payload);
 IF public.wm_spreadsheet_board_progress(request_id,workspace,bid)<>1 THEN RAISE EXCEPTION 'Incorrect signed progress'; END IF;
 IF receipt IS DISTINCT FROM replay OR receipt->>'created'<>'1'
  OR (SELECT count(*) FROM public.work_board_items WHERE board_id=bid)<>1
  OR NOT EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id
   WHERE i.board_id=bid AND i.title='First' AND v.value='17'::jsonb) THEN
   RAISE EXCEPTION 'Batch replay produced incorrect records';
 END IF;
 -- Reusing the same receipt after revocation must fail, not return private information.
 PERFORM set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',false);
 PERFORM set_config('request.jwt.claim.session_id','70000000-0000-4000-8000-000000000003',false);
 BEGIN
  PERFORM public.wm_spreadsheet_board_batch_once(request_id,workspace,bid,revision,payload);
  RAISE EXCEPTION 'Viewer could access original receipt';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF has_table_privilege('authenticated','private.wm_spreadsheet_board_batches','select')
   OR has_function_privilege('anon','public.wm_spreadsheet_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text)','execute') THEN
   RAISE EXCEPTION 'New private receipts are exposed';
 END IF;
 RAISE NOTICE 'BOARD_SPREADSHEET_CREATE_ONCE_PASS exact creation, owner, folder, replay, rollback and receipt access';
END $$;
