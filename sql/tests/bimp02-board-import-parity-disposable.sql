-- CP-BOARD-IMPORT-PARITY-01A. Existing isolated BIMP fixtures only.
\set ON_ERROR_STOP on
DO $test$
DECLARE
 bid uuid:='30000000-0000-4000-8000-000000000003';
 g1 uuid:='60000000-0000-4000-8000-000000000001';
 g2 uuid;
 amount uuid:='65000000-0000-4000-8000-000000000001';
 ref uuid:='65000000-0000-4000-8000-000000000002';
 status_col uuid:='65000000-0000-4000-8000-000000000003';
 owner_id uuid:='20000000-0000-4000-8000-000000000001';
 owner_session uuid:='70000000-0000-4000-8000-000000000001';
 viewer_id uuid:='20000000-0000-4000-8000-000000000003';
 viewer_session uuid:='70000000-0000-4000-8000-000000000003';
 fn text;
 contract text;
 number_value numeric;
 old_item uuid;
 added_item uuid;
 revision timestamptz;
 item_version timestamptz;
 request jsonb;
 receipt jsonb;
 previous_count bigint;
 idx int:=0;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',owner_id::text,false);
 PERFORM set_config('request.jwt.claim.session_id',owner_session::text,false);
 g2:=public.wm_add_board_group(bid,'Parity second group');
 FOREACH fn IN ARRAY ARRAY['wm_import_board_wizard_atomic','wm_import_board_wizard_extended_atomic'] LOOP
  idx:=idx+1;
  number_value:=700+idx*10;
  contract:=CASE idx WHEN 1 THEN 'm143-v1' ELSE 'm143-v2' END;
  INSERT INTO public.work_board_items(board_id,group_id,title,created_by,updated_by)
   VALUES(bid,g2,'Parity existing '||idx,owner_id,owner_id)
   RETURNING id,updated_at INTO old_item,item_version;
  PERFORM public.wm_set_board_cell(old_item,amount,to_jsonb(number_value));
  PERFORM public.wm_set_board_cell(old_item,ref,to_jsonb('Clear me'::text));
  PERFORM public.wm_set_board_cell(old_item,status_col,to_jsonb('import_open'::text));
  SELECT updated_at INTO item_version FROM public.work_board_items WHERE id=old_item;
  SELECT updated_at INTO revision FROM public.work_boards WHERE id=bid;
  request:=jsonb_build_object('contract',contract,
   'group',jsonb_build_object('action','existing','groupId',g1),
   'matches',jsonb_build_object('scope','board','behavior','update','matchColumnId',amount),
   'mappings',jsonb_build_array(
    jsonb_build_object('source','Name','action','item'),
    jsonb_build_object('source','Amount','action','existing','columnId',amount),
    jsonb_build_object('source','Ref','action','existing','columnId',ref),
    jsonb_build_object('source','Status','action','existing','columnId',status_col)),
   'newColumns','[]'::jsonb,
   'rows',jsonb_build_array(
    jsonb_build_object('title','Parity updated '||idx,'expected_item_id',old_item,
     'expected_item_updated_at',item_version,'values',
     jsonb_build_object('Amount',number_value::numeric(12,2),'Ref',NULL)),
    jsonb_build_object('title','Parity created '||idx,'expected_item_id',NULL,'values',
     jsonb_build_object('Amount',number_value+1,'Ref','new'))));
  EXECUTE format('select public.%I($1,$2,$3)',fn) INTO receipt USING bid,revision,request;
  IF receipt->>'created'<>'1' OR receipt->>'updated'<>'1' OR receipt->>'skipped'<>'0' THEN
   RAISE EXCEPTION 'Board-wide update receipt mismatch for %: %',fn,receipt;
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.work_board_items WHERE id=old_item AND group_id=g2 AND title='Parity updated '||idx)
   OR EXISTS(SELECT 1 FROM public.work_board_item_values WHERE item_id=old_item AND column_id=ref AND value IS NOT NULL)
   OR NOT EXISTS(SELECT 1 FROM public.work_board_item_values WHERE item_id=old_item AND column_id=status_col AND value='"import_open"'::jsonb) THEN
   RAISE EXCEPTION 'Cross-group update, clear or blank preservation failed: %',fn;
  END IF;
  SELECT id INTO added_item FROM public.work_board_items WHERE board_id=bid AND group_id=g1 AND title='Parity created '||idx;
  IF added_item IS NULL THEN RAISE EXCEPTION 'Unmatched item did not insert into destination'; END IF;
  -- Exact Update replay verifies the same rows and skips all item/cell writes.
  SELECT updated_at INTO item_version FROM public.work_board_items WHERE id=old_item;
  request:=jsonb_set(request,'{rows,0,expected_item_updated_at}',to_jsonb(item_version));
  request:=jsonb_set(request,'{rows,0,expected_unchanged}','true'::jsonb);
  request:=jsonb_set(request,'{rows,1,expected_item_id}',to_jsonb(added_item));
  request:=jsonb_set(request,'{rows,1,expected_item_updated_at}',to_jsonb((SELECT updated_at FROM public.work_board_items WHERE id=added_item)));
  request:=jsonb_set(request,'{rows,1,expected_unchanged}','true'::jsonb);
  SELECT updated_at INTO revision FROM public.work_boards WHERE id=bid;
  EXECUTE format('select public.%I($1,$2,$3)',fn) INTO receipt USING bid,revision,request;
  IF receipt->>'updated'<>'0' OR receipt->>'skipped'<>'2'
     OR (SELECT updated_at FROM public.work_board_items WHERE id=old_item) IS DISTINCT FROM item_version THEN
   RAISE EXCEPTION 'Exact replay rewrote an unchanged item: %',fn;
  END IF;
  -- The prior unmatched row now exists. Skip finds BOTH groups and preserves each item.
  SELECT count(*) INTO previous_count FROM public.work_board_items WHERE board_id=bid;
  request:=jsonb_set(request,'{matches,behavior}','"skip"'::jsonb);
  request:=jsonb_set(request,'{rows,1,expected_item_id}',to_jsonb(added_item));
  SELECT updated_at INTO revision FROM public.work_boards WHERE id=bid;
  EXECUTE format('select public.%I($1,$2,$3)',fn) INTO receipt USING bid,revision,request;
  IF receipt->>'skipped'<>'2' OR receipt->>'created'<>'0' OR receipt->>'updated'<>'0'
   OR (SELECT count(*) FROM public.work_board_items WHERE board_id=bid)<>previous_count THEN
   RAISE EXCEPTION 'Replay Skip duplicated a record: %',fn;
  END IF;
  -- Rejected stale identity must roll back everything.
  request:=jsonb_set(request,'{rows,0,expected_item_id}',to_jsonb(added_item));
  SELECT updated_at INTO revision FROM public.work_boards WHERE id=bid;
  BEGIN
   EXECUTE format('select public.%I($1,$2,$3)',fn) INTO receipt USING bid,revision,request;
   RAISE EXCEPTION 'Stale expected item unexpectedly succeeded';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;
  IF (SELECT updated_at FROM public.work_boards WHERE id=bid) IS DISTINCT FROM revision THEN
   RAISE EXCEPTION 'Stale preview changed the board';
  END IF;
  PERFORM set_config('request.jwt.claim.sub',viewer_id::text,false);
  PERFORM set_config('request.jwt.claim.session_id',viewer_session::text,false);
  BEGIN
   EXECUTE format('select public.%I($1,$2,$3)',fn) INTO receipt USING bid,revision,request;
   RAISE EXCEPTION 'Viewer import was allowed';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  PERFORM set_config('request.jwt.claim.sub',owner_id::text,false);
  PERFORM set_config('request.jwt.claim.session_id',owner_session::text,false);
  IF has_function_privilege('anon',format('public.%I(uuid,timestamptz,jsonb)',fn),'execute')
   OR NOT has_function_privilege('authenticated',format('public.%I(uuid,timestamptz,jsonb)',fn),'execute') THEN
   RAISE EXCEPTION 'Existing signed writer grants changed';
  END IF;
  RAISE NOTICE 'BOARD_IMPORT_PARITY_PASS % cross-group update + insert, numeric match, explicit NULL, blank, replay skip, stale identity, viewer and grants',fn;
 END LOOP;
END $test$;
