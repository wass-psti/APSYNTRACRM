\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 account_map jsonb:=jsonb_build_object('sales-head','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
 'rd-head','ffffffff-ffff-4fff-8fff-ffffffffffff','ifab-head','12121212-1212-4212-8212-121212121212','gm',gm);
 actor uuid; sid uuid; creator_sid uuid; doc uuid; action_name text; stage_name text; target text;
 payload jsonb; receipt jsonb; retry jsonb; original jsonb; history jsonb; digest text;
 n integer:=0;
BEGIN
 INSERT INTO private.tradelink_quotation_approver_config VALUES(board,
 (account_map->>'sales-head')::uuid,(account_map->>'rd-head')::uuid,(account_map->>'ifab-head')::uuid,gm);
 SELECT id INTO STRICT creator_sid FROM auth.sessions WHERE user_id=creator LIMIT 1;
 FOR actor IN SELECT value::uuid FROM jsonb_each_text(account_map) LOOP
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=actor) THEN
   INSERT INTO auth.sessions(id,user_id) VALUES(gen_random_uuid(),actor);
  END IF;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,actor,'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 FOREACH action_name IN ARRAY ARRAY['reject','request-revision'] LOOP
  FOREACH stage_name IN ARRAY ARRAY['sales-head','rd-head','ifab-head','gm'] LOOP
   PERFORM set_config('request.jwt.claim.sub',creator::text,true);
   PERFORM set_config('request.jwt.claim.session_id',creator_sid::text,true);
   doc:=gen_random_uuid();
   payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
    'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1','customerName','CP01C synthetic quotation',
    'customerEmail','buyer@example.test','validity','30 days','deliveryCommitment','Within 14 days',
    'paymentTerms','Net 30','quoteStatus','Working on it','currency','PHP','items',
    jsonb_build_array(jsonb_build_object('id','cp01c-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',1000000)));
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
   BEGIN
    PERFORM public.tl03_quotation_decide(board,doc,1,action_name,'Synthetic decision reason');
    RAISE EXCEPTION 'Unassigned decision succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   RESET ROLE;
   -- Record a different assigned review first; it must survive the negative decision.
   actor:=(account_map->>(CASE WHEN stage_name='gm' THEN 'sales-head' ELSE 'gm' END))::uuid;
   SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   SET LOCAL ROLE authenticated;
   original:=public.tl03_record_review_stage(board,doc,1,CASE WHEN stage_name='gm' THEN 'sales-head' ELSE 'gm' END);
   RESET ROLE;
   SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) INTO digest
    FROM private.tradelink_document_reviews r WHERE r.document_id=doc AND r.document_revision=1;
   actor:=(account_map->>stage_name)::uuid;
   SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   target:=CASE WHEN action_name='reject' THEN 'rejected' ELSE 'revision-required' END;
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_quotation_decide(board,doc,1,action_name,'Synthetic decision reason');
   retry:=public.tl03_quotation_decide(board,doc,1,action_name,'Synthetic decision reason');
   BEGIN
    PERFORM public.tl03_record_review_stage(board,doc,1,stage_name);
    RAISE EXCEPTION 'Approval after negative decision succeeded'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   BEGIN
    PERFORM public.tl03_quotation_decide(board,doc,1,action_name,'Different reason');
    RAISE EXCEPTION 'Conflicting replay succeeded'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   RESET ROLE;
   IF receipt->>'state' IS DISTINCT FROM target OR receipt->>'stage' IS DISTINCT FROM stage_name
    OR receipt->>'idempotent'<>'false' OR retry->>'idempotent'<>'true'
    OR receipt->>'recordedAt' IS DISTINCT FROM retry->>'recordedAt'
    OR (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) FROM private.tradelink_document_reviews r WHERE r.document_id=doc AND r.document_revision=1) IS DISTINCT FROM digest
    OR NOT EXISTS(SELECT 1 FROM public.tradelink_documents d JOIN public.work_board_items b ON b.id=d.board_item_id
     WHERE d.id=doc AND d.workflow_state=target AND d.updated_at=b.updated_at AND d.updated_by=b.updated_by)
   THEN RAISE EXCEPTION 'Negative decision receipt/evidence mismatch % %',action_name,stage_name; END IF;
   PERFORM set_config('request.jwt.claim.sub',creator::text,true);
   PERFORM set_config('request.jwt.claim.session_id',creator_sid::text,true);
   SET LOCAL ROLE authenticated;
   history:=public.tl03_document_revision_bundle(board,doc,1);
   RESET ROLE;
   IF history->'selected'->>'workflow_state' IS DISTINCT FROM target THEN RAISE EXCEPTION 'Historical decision missing'; END IF;
   IF action_name='request-revision' THEN
    SELECT content||jsonb_build_object('currency','USD') INTO payload FROM public.tradelink_documents WHERE id=doc;
    SET LOCAL ROLE authenticated;
    receipt:=public.tl03_document_save(board,doc,1,'update',payload,'for-approval');
    history:=public.tl03_document_revision_bundle(board,doc,1);
    RESET ROLE;
    IF receipt->>'state'<>'for-approval' OR receipt->>'revision'<>'2'
     OR private.tl03_revision_approval_policy(doc,2)<>'quotation-foreign-gm-v1'
     OR (SELECT count(*) FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=2)<>1
     OR EXISTS(SELECT 1 FROM private.tradelink_document_reviews WHERE document_id=doc AND document_revision=2)
     OR history->'selected'->>'workflow_state'<>'revision-required'
     OR (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) FROM private.tradelink_document_reviews r WHERE r.document_id=doc AND r.document_revision=1) IS DISTINCT FROM digest
    THEN RAISE EXCEPTION 'New revision did not preserve old decision/evidence'; END IF;
   END IF;
   n:=n+1;
  END LOOP;
 END LOOP;
 -- Approved supersession from an APS-exempt revision to a four-review route.
 PERFORM set_config('request.jwt.claim.sub',gm::text,true);
 SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=gm LIMIT 1;
 PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
 doc:=gen_random_uuid();
 payload:=payload-ARRAY['documentNumber']||jsonb_build_object('documentNumber','','currency','PHP',
 'items',jsonb_build_array(jsonb_build_object('id','cp01c-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',999999)));
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
 RESET ROLE;
 IF receipt->>'state'<>'approved' OR NOT private.tl03_approval_evidence_complete(doc,1) THEN RAISE EXCEPTION 'Exempt baseline missing'; END IF;
 SELECT jsonb_set(content,'{items,0,unitPrice}','1000000'::jsonb) INTO payload FROM public.tradelink_documents WHERE id=doc;
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_document_save(board,doc,1,'revise-approved',payload,'for-approval');
 history:=public.tl03_document_revision_bundle(board,doc,1);
 RESET ROLE;
 IF receipt->>'revision'<>'2' OR receipt->>'state'<>'for-approval'
  OR NOT private.tl03_approval_evidence_complete(doc,1)
  OR private.tl03_approval_evidence_complete(doc,2)
  OR history->'selected'->>'workflow_state'<>'approved'
  OR (SELECT count(*) FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=2)<>4
 THEN RAISE EXCEPTION 'Approved supersession mismatch'; END IF;
 RAISE NOTICE 'PASS % signed negative-decision scenarios, revision-required recapture and approved supersession',n;
END $fixture$;
ROLLBACK;
