\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 ordinary uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 creator uuid; sid uuid; doc uuid; c record; receipt jsonb; payload jsonb; p jsonb;
 n integer:=0; target text; config jsonb;
BEGIN
 INSERT INTO private.tradelink_quotation_approver_config VALUES(board,
 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','ffffffff-ffff-4fff-8fff-ffffffffffff',
 '12121212-1212-4212-8212-121212121212',gm);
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
  payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
    'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
    'customerName','CP01B3 synthetic quotation','customerEmail','buyer@example.test',
    'validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
    'approvedBy','Untrusted manual assignment','approvedByEmail','wrong@example.test',
    'quoteStatus','Working on it','currency',c.currency,'items',jsonb_build_array(jsonb_build_object(
    'id','cp01b3-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',c.amount)));
  target:=CASE WHEN c.required_count=0 THEN 'approved' ELSE 'for-approval' END;
  SET LOCAL ROLE authenticated;
  config:=public.tl03_quotation_configuration(board,NULL);
  IF config IS DISTINCT FROM jsonb_build_object('enabled',true,'documentId',NULL,'creatorIsGm',c.is_gm) THEN RAISE EXCEPTION 'Configuration mismatch %',config; END IF;
  receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
  config:=public.tl03_quotation_configuration(board,doc);
  IF config IS DISTINCT FROM jsonb_build_object('enabled',true,'documentId',doc,'creatorIsGm',c.is_gm) THEN RAISE EXCEPTION 'Bound configuration mismatch %',config; END IF;
  RESET ROLE;
  IF receipt->>'state' IS DISTINCT FROM target
   OR receipt->>'approvalPolicy' IS DISTINCT FROM c.policy
   OR receipt->'quotationApproval' IS DISTINCT FROM private.tl03_quotation_approval_projection(doc,1,true)
   OR private.tl03_revision_approval_policy(doc,1) IS DISTINCT FROM c.policy
   OR (SELECT count(*) FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=1)<>c.required_count
   OR private.tl03_approval_evidence_complete(doc,1) IS DISTINCT FROM (c.required_count=0)
   OR EXISTS(SELECT 1 FROM public.tradelink_documents d WHERE d.id=doc AND d.content ?| ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'])
  THEN RAISE EXCEPTION 'Automatic create routing mismatch % %',c,receipt; END IF;
  n:=n+1;
  -- Draft remains unassigned; the original GM signed submission creates a new plan.
  doc:=gen_random_uuid();
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payload,'draft');
  RESET ROLE;
  IF receipt->>'state'<>'draft' OR receipt ? 'quotationApproval' OR EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans WHERE document_id=doc)
  THEN RAISE EXCEPTION 'Draft unexpectedly captured approval'; END IF;
  IF c.is_gm THEN
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_document_submit(board,doc,1);
   RESET ROLE;
  ELSE
   SELECT content INTO p FROM public.tradelink_documents WHERE id=doc;
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_document_save(board,doc,1,'update',p,'for-approval');
   RESET ROLE;
  END IF;
  IF receipt->>'state' IS DISTINCT FROM target OR (receipt->>'revision')::bigint<>2
   OR receipt->>'approvalPolicy' IS DISTINCT FROM c.policy
   OR receipt->'quotationApproval' IS DISTINCT FROM private.tl03_quotation_approval_projection(doc,2,true)
   OR private.tl03_revision_approval_policy(doc,2) IS DISTINCT FROM c.policy
   OR (SELECT count(*) FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=2)<>c.required_count
   OR EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans WHERE document_id=doc AND revision=1)
  THEN RAISE EXCEPTION 'Draft-to-approval mismatch % %',c,receipt; END IF;
  n:=n+1;
 END LOOP;
 RAISE NOTICE 'PASS % signed configuration discovery and exact approval receipt cases',n;
END $fixture$;
ROLLBACK;
