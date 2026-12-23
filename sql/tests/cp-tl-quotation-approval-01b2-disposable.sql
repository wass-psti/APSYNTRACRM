\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 account_map jsonb:=jsonb_build_object('sales-head','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'rd-head','ffffffff-ffff-4fff-8fff-ffffffffffff','ifab-head','12121212-1212-4212-8212-121212121212','gm',gm);
 actor uuid; sid uuid; doc uuid; route jsonb; receipt jsonb; retry jsonb;
 original jsonb; request_id uuid; stage_name text; stages text[]; c record; i integer; n integer:=0;
 payload jsonb; expected_state text; digest text; events_before integer;
BEGIN
 FOR actor IN SELECT value::uuid FROM jsonb_each_text(account_map) LOOP
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=actor) THEN
   INSERT INTO auth.sessions(id,user_id) VALUES(gen_random_uuid(),actor);
  END IF;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,actor,'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 FOR c IN SELECT * FROM (VALUES
  ('PHP',999999.99::numeric,3),('PHP',1000000::numeric,4),('USD',1::numeric,1)
 ) AS cases(currency,amount,required_count) LOOP
  SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=creator LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub',creator::text,true);
  PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
  doc:=gen_random_uuid();
  payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
    'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
    'customerName','CP01B2 synthetic quotation','customerEmail','buyer@example.test',
    'validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
    'approvedBy','Management','verifiedByEmail','aacsenagan@watchdogautomation.com.ph',
    'approvedByEmail','asenagan@watchdogautomation.com.ph','quoteStatus','Working on it',
    'currency',c.currency,'items',jsonb_build_array(jsonb_build_object(
    'id','cp01b2-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',c.amount)));
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
  RESET ROLE;
  -- Capture manually in this test only. Automatic submission integration
  -- is a separate, not-yet-qualified dependency.
  route:=private.tl03_capture_quotation_plan(doc,1,account_map);
  SELECT array_agg(value ORDER BY ord DESC) INTO stages FROM jsonb_array_elements_text(route->'requiredRoles') WITH ORDINALITY t(value,ord);
  SET LOCAL ROLE authenticated;
  BEGIN
   PERFORM public.tl03_record_review_stage(board,doc,1,stages[1]);
   RAISE EXCEPTION 'Unassigned signed approval succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  i:=0;
  FOREACH stage_name IN ARRAY stages LOOP
   actor:=(account_map->>stage_name)::uuid;
   SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   request_id:=gen_random_uuid();
   i:=i+1;
   expected_state:=CASE WHEN i=c.required_count THEN 'approved' ELSE 'for-approval' END;
   SET LOCAL ROLE authenticated;
   BEGIN
    PERFORM public.tl03_record_review_stage(board,doc,1,'primary');
    RAISE EXCEPTION 'Legacy stage bypass succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   receipt:=public.tl03_validate_review_again(board,doc,1,stage_name,request_id);
   retry:=public.tl03_validate_review_again(board,doc,1,stage_name,request_id);
   RESET ROLE;
   IF receipt->>'state' IS DISTINCT FROM expected_state OR retry->>'state' IS DISTINCT FROM expected_state
    OR receipt->>'idempotent'<>'false' OR retry->>'idempotent'<>'true'
    OR receipt->'latestValidation' IS DISTINCT FROM retry->'latestValidation'
    OR receipt->>'approvalPolicy' IS DISTINCT FROM route->>'policy'
    OR private.tl03_approval_evidence_complete(doc,1) IS DISTINCT FROM (i=c.required_count)
    OR (SELECT workflow_state FROM public.tradelink_documents WHERE id=doc) IS DISTINCT FROM expected_state
   THEN RAISE EXCEPTION 'Signed approval completion/retry mismatch % % %',c,stage_name,receipt; END IF;
   n:=n+1;
  END LOOP;
  SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) INTO digest
   FROM private.tradelink_document_reviews r WHERE r.document_id=doc AND r.document_revision=1;
  FOREACH stage_name IN ARRAY stages LOOP
   actor:=(account_map->>stage_name)::uuid;
   SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_validate_review_again(board,doc,1,stage_name,gen_random_uuid());
   RESET ROLE;
   IF receipt->>'state'<>'approved' OR receipt->>'idempotent'<>'false' THEN RAISE EXCEPTION 'Approved repeat failed'; END IF;
  END LOOP;
  IF (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) FROM private.tradelink_document_reviews r WHERE r.document_id=doc AND r.document_revision=1) IS DISTINCT FROM digest
   OR (SELECT count(*) FROM private.tradelink_review_validations v JOIN private.tradelink_document_reviews r ON r.review_id=v.review_id WHERE r.document_id=doc)<>2*c.required_count
   OR NOT EXISTS(SELECT 1 FROM public.tradelink_documents d JOIN public.work_board_items b ON b.id=d.board_item_id
       WHERE d.id=doc AND b.updated_at=d.updated_at AND b.updated_by=d.updated_by)
  THEN RAISE EXCEPTION 'Original evidence or board synchronization mismatch'; END IF;
 END LOOP;
 RAISE NOTICE 'PASS % public signed quotation approval/retry cases and approved repeat validation',n;
END $fixture$;
ROLLBACK;
