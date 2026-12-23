\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 ordinary uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 actors uuid[]:=ARRAY['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,'ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid,'12121212-1212-4212-8212-121212121212'::uuid,gm];
 stages text[]:=ARRAY['sales-head','rd-head','ifab-head','gm']; sid uuid; actor uuid;
 docs uuid[]:=ARRAY[]::uuid[]; doc uuid; c record; payload jsonb; receipt jsonb; inbox jsonb; i int; expected int; phase int;
BEGIN
 SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=ordinary LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',ordinary::text,true);
 PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
 SET LOCAL ROLE authenticated;
 inbox:=public.tl03_quotation_pending_approvals(board,50);
 RESET ROLE;
 IF inbox IS DISTINCT FROM jsonb_build_object('enabled',false,'pendingCount',0,'items','[]'::jsonb) THEN RAISE EXCEPTION 'Inactive notification source not skipped'; END IF;
 INSERT INTO private.tradelink_quotation_approver_config VALUES(board,actors[1],actors[2],actors[3],gm);
 FOREACH actor IN ARRAY actors LOOP
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=actor) THEN INSERT INTO auth.sessions(id,user_id) VALUES(gen_random_uuid(),actor); END IF;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,actor,'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 FOR c IN SELECT * FROM (VALUES (1,'PHP',999999::numeric,false),(2,'PHP',1000000::numeric,false),
  (3,'USD',1::numeric,false),(4,'PHP',999999::numeric,true),(5,'PHP',1000000::numeric,true),(6,'USD',1::numeric,true))
 AS cases(n,currency,amount,is_gm) ORDER BY n LOOP
  actor:=CASE WHEN c.is_gm THEN gm ELSE ordinary END;
  SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub',actor::text,true);
  PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
  doc:=gen_random_uuid(); docs:=array_append(docs,doc);
  payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1','customerName','CP01D notification QA',
   'customerEmail','buyer@example.test','validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
   'quoteStatus','Working on it','currency',c.currency,'items',jsonb_build_array(jsonb_build_object(
   'id','cp01d-notice','kind','item','description','Synthetic item','quantity',1,'unitPrice',c.amount)));
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
  RESET ROLE;
 END LOOP;
 FOR phase IN 1..2 LOOP
  FOR i IN 1..4 LOOP
   actor:=actors[i]; SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   expected:=CASE WHEN phase=1 THEN CASE WHEN i=4 THEN 4 ELSE 3 END ELSE CASE WHEN i=4 THEN 2 ELSE 1 END END;
   SET LOCAL ROLE authenticated;
   inbox:=public.tl03_quotation_pending_approvals(board,50);
   IF inbox->>'enabled'<>'true' OR (inbox->>'pendingCount')::int<>expected OR jsonb_array_length(inbox->'items')<>expected
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(inbox->'items') x WHERE x->>'stage'<>stages[i] OR (x->>'documentId')::uuid=docs[4])
   THEN RAISE EXCEPTION 'Incorrect notification recipients % phase % %',stages[i],phase,inbox; END IF;
   inbox:=public.tl03_quotation_pending_approvals(board,1);
   IF (inbox->>'pendingCount')::int<>expected OR jsonb_array_length(inbox->'items')<>1 THEN RAISE EXCEPTION 'Bounded count mismatch'; END IF;
   RESET ROLE;
  END LOOP;
  IF phase=1 THEN
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_record_review_stage(board,docs[3],1,'gm');
   RESET ROLE;
   actor:=actors[1]; SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_quotation_decide(board,docs[2],1,'reject','Synthetic rejection');
   RESET ROLE;
   actor:=actors[2]; SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_quotation_decide(board,docs[1],1,'request-revision','Synthetic revision request');
   RESET ROLE;
  END IF;
 END LOOP;
 PERFORM set_config('request.jwt.claim.sub',ordinary::text,true);
 SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=ordinary LIMIT 1;
 PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
 SET LOCAL ROLE authenticated;
 inbox:=public.tl03_quotation_pending_approvals(board,50);
 RESET ROLE;
 IF (inbox->>'pendingCount')::int<>0 OR jsonb_array_length(inbox->'items')<>0 THEN RAISE EXCEPTION 'Unassigned account received notification'; END IF;
 RAISE NOTICE 'PASS 8 reviewer notification recipient/count scenarios across six quotation routes and three resolved actions';
END $fixture$;
ROLLBACK;
