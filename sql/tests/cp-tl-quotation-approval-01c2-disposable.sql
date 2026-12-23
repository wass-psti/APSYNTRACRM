\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 account_map jsonb:=jsonb_build_object('sales-head','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
 'rd-head','ffffffff-ffff-4fff-8fff-ffffffffffff','ifab-head','12121212-1212-4212-8212-121212121212','gm',gm);
 actor uuid; sid uuid; creator_sid uuid; doc uuid:=gen_random_uuid(); stage_name text;
 payload jsonb; receipt jsonb; list_result jsonb; item jsonb; stages jsonb; history jsonb; selected jsonb; n int:=0;
BEGIN
 INSERT INTO private.tradelink_quotation_approver_config VALUES(board,
 (account_map->>'sales-head')::uuid,(account_map->>'rd-head')::uuid,(account_map->>'ifab-head')::uuid,gm);
 SELECT id INTO STRICT creator_sid FROM auth.sessions WHERE user_id=creator LIMIT 1;
 FOR actor IN SELECT value::uuid FROM jsonb_each_text(account_map) LOOP
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=actor) THEN INSERT INTO auth.sessions(id,user_id) VALUES(gen_random_uuid(),actor); END IF;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,actor,'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 UPDATE public.profiles SET display_name='Synthetic sales head' WHERE id=(account_map->>'sales-head')::uuid;
 PERFORM set_config('request.jwt.claim.sub',creator::text,true);
 PERFORM set_config('request.jwt.claim.session_id',creator_sid::text,true);
 payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
 'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1','customerName','CP01C2 synthetic quotation',
 'customerEmail','buyer@example.test','validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
 'quoteStatus','Working on it','currency','PHP','items',jsonb_build_array(jsonb_build_object(
 'id','cp01c2-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',1000000)));
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
 list_result:=public.tl03_assigned_documents(board,100);
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(list_result) x WHERE x->>'documentId'=doc::text) THEN RAISE EXCEPTION 'Nonassigned creator received approval assignment'; END IF;
 BEGIN
  PERFORM public.tl03_document_read_assigned(board,doc);
  RAISE EXCEPTION 'Nonassigned detail succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RESET ROLE;
 UPDATE public.profiles SET display_name='Changed synthetic name' WHERE id=(account_map->>'sales-head')::uuid;
 FOREACH stage_name IN ARRAY ARRAY['sales-head','rd-head','ifab-head','gm'] LOOP
  actor:=(account_map->>stage_name)::uuid;
  SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
  SET LOCAL ROLE authenticated;
  list_result:=public.tl03_assigned_documents(board,100);
  SELECT value INTO STRICT item FROM jsonb_array_elements(list_result) WHERE value->>'documentId'=doc::text;
  stages:=public.tl03_document_review_stages(board,doc);
  selected:=public.tl03_document_read_assigned(board,doc);
  IF item->>'assignedStage' IS DISTINCT FROM stage_name
   OR item->'quotationApproval' IS DISTINCT FROM stages->'quotationApproval'
   OR selected->'quotationApproval' IS DISTINCT FROM stages->'quotationApproval'
   OR jsonb_array_length(stages->'quotationApproval'->'assignments')<>4
   OR stages->'quotationApproval'->'assignments'->0->>'assignedName'<>'Synthetic sales head'
   OR stages->'quotationApproval'->>'phpTotalCentavos'<>'100000000'
  THEN RAISE EXCEPTION 'Assignment projection mismatch %',stage_name; END IF;
  receipt:=public.tl03_validate_review_again(board,doc,1,stage_name,gen_random_uuid());
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(receipt->'quotationApproval'->'assignments') a
    WHERE a->>'stage'=stage_name AND a->>'recordedAt' IS NOT NULL AND a->'latestValidation'->>'requestId' IS NOT NULL)
  THEN RAISE EXCEPTION 'Validation receipt missing new evidence'; END IF;
  RESET ROLE;
  n:=n+1;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub',creator::text,true);
 PERFORM set_config('request.jwt.claim.session_id',creator_sid::text,true);
 SET LOCAL ROLE authenticated;
 history:=public.tl03_document_revision_bundle(board,doc,1);
 IF history->'selected'->'quotationApproval'->>'complete'<>'true'
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(history->'selected'->'quotationApproval'->'assignments') a
   WHERE a->>'recordedAt' IS NULL OR a->'latestValidation'<>'null'::jsonb)
 THEN RAISE EXCEPTION 'Historical approval evidence is incomplete or contains live validation'; END IF;
 RESET ROLE;
 RAISE NOTICE 'PASS % signed assigned list/detail/stage/receipt projections and frozen historical approval evidence',n;
END $fixture$;
ROLLBACK;
