\set ON_ERROR_STOP on
BEGIN;
DO $test$
DECLARE p jsonb; r jsonb; currency text; aps boolean; amount numeric; expected text; n int:=0;
BEGIN
 FOREACH aps IN ARRAY ARRAY[false,true] LOOP
  FOREACH amount IN ARRAY ARRAY[0::numeric,999999.99,1000000,1000000.01,999999999999999999::numeric] LOOP
   p:=jsonb_build_object('documentType','quotation','currency','PHP','items',jsonb_build_array(
    jsonb_build_object('kind','item','quantity',CASE WHEN amount>1000000000 THEN 1000000000 ELSE 1 END,
    'unitPrice',CASE WHEN amount>1000000000 THEN amount*0.000000001::numeric ELSE amount END)));
   r:=private.tl03_quotation_route(p,aps);
   expected:=CASE WHEN amount>=1000000 THEN 'quotation-local-high-v1'
    WHEN aps THEN 'quotation-local-gm-exempt-v1' ELSE 'quotation-local-heads-v1' END;
   IF r->>'policy' IS DISTINCT FROM expected OR (r->>'phpTotalCentavos')::numeric IS DISTINCT FROM amount*100
    OR jsonb_array_length(r->'requiredRoles')<>(CASE WHEN amount>=1000000 THEN 4 WHEN aps THEN 0 ELSE 3 END)
   THEN RAISE EXCEPTION 'Local matrix failure % % %',amount,aps,r; END IF;
   n:=n+1;
  END LOOP;
  FOREACH currency IN ARRAY ARRAY['USD','EUR','GBP','JPY','CNY','SGD','AUD','SAR'] LOOP
   r:=private.tl03_quotation_route(jsonb_build_object('documentType','quotation','currency',currency,'exchangeRate',999999),aps);
   IF r->>'policy'<>'quotation-foreign-gm-v1' OR r->'requiredRoles'<>'["gm"]'::jsonb OR r->'phpTotalCentavos'<>'null'::jsonb THEN
    RAISE EXCEPTION 'Foreign matrix failure'; END IF;
   n:=n+1;
  END LOOP;
 END LOOP;
 p:='{"documentType":"quotation","currency":"PHP","items":[{"kind":"item","quantity":1,"unitPrice":1000000},{"kind":"note"}],"discountType":"percentage","discountValue":10,"vatType":"12"}';
 r:=private.tl03_quotation_route(p,false);
 IF (r->>'phpTotalCentavos')::numeric<>100800000 OR r->>'policy'<>'quotation-local-high-v1' THEN RAISE EXCEPTION 'Discount/VAT mismatch'; END IF;
 n:=n+1;
 p:='{"documentType":"quotation","currency":"PHP","items":[{"kind":"item","quantity":1,"unitPrice":999999.995}]}';
 IF private.tl03_quotation_route(p,false)->>'policy'<>'quotation-local-high-v1' THEN RAISE EXCEPTION 'Centavo boundary mismatch'; END IF;
 n:=n+1;
 IF private.tl03_quotation_route('{"documentType":"po"}',false) IS NOT NULL THEN RAISE EXCEPTION 'Scope mismatch'; END IF;
 n:=n+1;
 BEGIN PERFORM private.tl03_quotation_route('{"documentType":"quotation","currency":"ZZZ"}',false);
  RAISE EXCEPTION 'Expected invalid currency'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 n:=n+1;
 BEGIN PERFORM private.tl03_quotation_route('{"documentType":"quotation","currency":"PHP","items":[{"kind":"item","quantity":-1,"unitPrice":1}]}',false);
  RAISE EXCEPTION 'Expected invalid amount'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 n:=n+1;
 IF private.tl03_quotation_plan_complete(gen_random_uuid(),1) THEN RAISE EXCEPTION 'Unknown plan falsely complete'; END IF;
 n:=n+1;
 IF has_function_privilege('authenticated','private.tl03_record_quotation_assignment(uuid,uuid,bigint,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Unintegrated helper exposed'; END IF;
 n:=n+1;
 RAISE NOTICE 'PASS % quotation route and candidate contract assertions',n;
END $test$;
ROLLBACK;

\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 ordinary uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 account_map jsonb:=jsonb_build_object('sales-head','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  'rd-head','ffffffff-ffff-4fff-8fff-ffffffffffff','ifab-head','12121212-1212-4212-8212-121212121212','gm',gm);
 creator uuid; actor uuid; sid uuid; doc uuid; route jsonb; receipt jsonb; repeat_receipt jsonb;
 stage_name text; stages text[]; c record; n integer:=0; i integer; payload jsonb;
BEGIN
 -- The existing fixture accounts represent synthetic identities only.
 FOR actor IN SELECT value::uuid FROM jsonb_each_text(account_map) LOOP
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=actor) THEN
   INSERT INTO auth.sessions(id,user_id) VALUES(gen_random_uuid(),actor);
  END IF;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,actor,'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 FOR c IN SELECT * FROM (VALUES
  ('PHP',999999.99::numeric,false,'quotation-local-heads-v1',3),
  ('PHP',1000000::numeric,false,'quotation-local-high-v1',4),
  ('USD',1::numeric,false,'quotation-foreign-gm-v1',1),
  ('PHP',999999.99::numeric,true,'quotation-local-gm-exempt-v1',0),
  ('PHP',1000000::numeric,true,'quotation-local-high-v1',4),
  ('USD',1::numeric,true,'quotation-foreign-gm-v1',1)
 ) AS cases(currency,amount,is_gm,policy,required_count) LOOP
  creator:=CASE WHEN c.is_gm THEN gm ELSE ordinary END;
  SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=creator LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub',creator::text,true);
  PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
  doc:=gen_random_uuid();
  payload:=jsonb_build_object(
    'documentType','quotation','documentNumber','','date','2026-11-19',
    'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
    'customerName','CP01B synthetic quotation','customerEmail','buyer@example.test',
    'validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
    'approvedBy','Management','verifiedByEmail','aacsenagan@watchdogautomation.com.ph',
    'approvedByEmail','asenagan@watchdogautomation.com.ph','quoteStatus','Working on it',
    'currency',c.currency,'items',jsonb_build_array(jsonb_build_object(
    'id','cp01b-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',c.amount)));
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payload,CASE WHEN c.is_gm THEN 'draft' ELSE 'for-approval' END);
  RESET ROLE;
  IF receipt->>'state' IS DISTINCT FROM (CASE WHEN c.is_gm THEN 'draft' ELSE 'for-approval' END) THEN
   RAISE EXCEPTION 'Unexpected legacy fixture state: %',receipt;
  END IF;
  -- The new helper is private; tests invoke it under the fixture owner with
  -- valid session claims, NOT as a new public production RPC.
  BEGIN
   PERFORM private.tl03_capture_quotation_plan(doc,1,account_map||jsonb_build_object('rd-head',account_map->>'sales-head'));
   RAISE EXCEPTION 'Duplicate account map was accepted';
  EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
  route:=private.tl03_capture_quotation_plan(doc,1,account_map);
  IF route->>'policy' IS DISTINCT FROM c.policy OR jsonb_array_length(route->'requiredRoles')<>c.required_count
   OR (SELECT count(*) FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=1)<>c.required_count
   OR private.tl03_quotation_plan_complete(doc,1) IS DISTINCT FROM (c.required_count=0)
  THEN RAISE EXCEPTION 'Plan capture mismatch % %',c,route; END IF;
  n:=n+1;
  BEGIN
   UPDATE private.tradelink_quotation_review_plans SET policy=policy WHERE document_id=doc AND revision=1;
   RAISE EXCEPTION 'Plan mutation succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  IF c.required_count>0 THEN
   BEGIN
    DELETE FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=1;
    RAISE EXCEPTION 'Assignment mutation succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
  IF c.is_gm THEN CONTINUE; END IF;
  SELECT array_agg(value ORDER BY ord DESC) INTO stages FROM jsonb_array_elements_text(route->'requiredRoles') WITH ORDINALITY t(value,ord);
  -- Non-assigned creator cannot approve even with a valid signed session.
  BEGIN
   PERFORM private.tl03_record_quotation_assignment(board,doc,1,stages[1]);
   RAISE EXCEPTION 'Unassigned approval succeeded'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  i:=0;
  FOREACH stage_name IN ARRAY stages LOOP
   actor:=(account_map->>stage_name)::uuid;
   SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=actor LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   BEGIN
    PERFORM private.tl03_record_quotation_assignment(board,doc,2,stage_name);
    RAISE EXCEPTION 'Wrong revision accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
   i:=i+1;
   receipt:=private.tl03_record_quotation_assignment(board,doc,1,stage_name);
   repeat_receipt:=private.tl03_record_quotation_assignment(board,doc,1,stage_name);
   IF receipt->>'idempotent'<>'false' OR repeat_receipt->>'idempotent'<>'true'
    OR receipt->>'reviewId' IS DISTINCT FROM repeat_receipt->>'reviewId'
    OR receipt->>'recordedAt' IS DISTINCT FROM repeat_receipt->>'recordedAt'
    OR (receipt->>'complete')::boolean IS DISTINCT FROM (i=c.required_count)
    OR private.tl03_quotation_plan_complete(doc,1) IS DISTINCT FROM (i=c.required_count)
   THEN RAISE EXCEPTION 'Record/retry/completion mismatch % %',c,stage_name; END IF;
   n:=n+1;
  END LOOP;
  IF (SELECT count(*) FROM private.tradelink_document_reviews WHERE document_id=doc AND document_revision=1)<>c.required_count
   THEN RAISE EXCEPTION 'Duplicate or missing review evidence'; END IF;
  IF (SELECT workflow_state FROM public.tradelink_documents WHERE id=doc)<>'for-approval'
   THEN RAISE EXCEPTION 'Private kernel changed state independently of outer transaction'; END IF;
 END LOOP;
 RAISE NOTICE 'PASS % revision plan and private signed review fixture cases; 6 route captures and 8 independent assigned reviews',n;
END $fixture$;
ROLLBACK;
