\set ON_ERROR_STOP on
-- CP-TL-ACCOUNT-APPROVAL-01 disposable PostgreSQL 17 acceptance.
-- Synthetic records only; the transaction is always rolled back.
BEGIN;
DO $test$
DECLARE
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 manager uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 aac uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 doc uuid:=pg_catalog.gen_random_uuid();
 payload jsonb:=pg_catalog.jsonb_build_object(
  'documentType','quotation','documentNumber','','date','2026-12-02',
  'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
  'customerName','CP-TL-ACCOUNT-APPROVAL-01 synthetic client',
  'customerEmail','synthetic@example.test','customerPhone','09170000001',
  'targetDeliveryDate','2026-12-16','validity','30 days',
  'deliveryCommitment','Within 14 days','paymentTerms','Net 30',
  'approvedBy','Management',
  'approvedByEmail','asenagan@watchdogautomation.com.ph',
  'currency','PHP','vatType','12','terms','Disposable approval test',
  'items',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
   'id','cp-tl-account-approval-line','kind','item',
   'description','Synthetic quotation item','quantity',1,'unit','pc','unitPrice',10)));
 receipt jsonb; denied boolean:=false;
BEGIN
 UPDATE auth.users SET email='dsenagan-fixture-original@example.test'
  WHERE id='ffffffff-ffff-4fff-8fff-ffffffffffff';
 UPDATE auth.users SET email='dsenagan@watchdogautomation.com.ph'
  WHERE id=creator;
 IF private.tl03_gm_approval_policy(board,creator,'quotation',payload)
   IS DISTINCT FROM 'dsenagan-management-single-v1'
 THEN RAISE EXCEPTION 'dsenagan quotation did not resolve to the dedicated policy'; END IF;
 IF private.tl03_gm_approval_policy(board,creator,'po',payload)
   IS DISTINCT FROM 'standard-dual-v1'
 THEN RAISE EXCEPTION 'dsenagan policy leaked into Supplier PO'; END IF;
 IF private.tl03_gm_approval_policy(board,'ffffffff-ffff-4fff-8fff-ffffffffffff','quotation',payload)
   IS DISTINCT FROM 'standard-dual-v1'
 THEN RAISE EXCEPTION 'Other creator lost standard dual review'; END IF;
 IF private.tl03_review_assignee('quotation',payload,'primary')<>''
  OR private.tl03_review_assignee('quotation',payload,'secondary')
   <>'asenagan@watchdogautomation.com.ph'
 THEN RAISE EXCEPTION 'Single reviewer assignment is not canonical'; END IF;

 PERFORM pg_catalog.set_config('request.jwt.claim.sub',creator::text,true);
 PERFORM pg_catalog.set_config('request.jwt.claim.session_id',
  '22222222-2222-4222-8222-222222222222',true);
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
 IF receipt->>'state'<>'for-approval' OR receipt->>'revision'<>'1'
  OR receipt->>'documentId'<>doc::text OR receipt->>'boardItemId' IS NULL
 THEN RAISE EXCEPTION 'Single-review quotation was not saved pending approval: %',receipt; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_items i
  JOIN public.tradelink_documents d ON d.board_item_id=i.id
  WHERE d.id=doc AND i.id=(receipt->>'boardItemId')::uuid
   AND i.board_id=board AND i.title=d.document_number AND i.archived_at IS NULL)
 THEN RAISE EXCEPTION 'Current shared-save Board projection was not preserved'; END IF;
 RESET ROLE;

 -- The excluded aacsenagan account cannot record either stage.
 PERFORM pg_catalog.set_config('request.jwt.claim.sub',aac::text,true);
 PERFORM pg_catalog.set_config('request.jwt.claim.session_id',
  '33333333-3333-4333-8333-333333333333',true);
 SET LOCAL ROLE authenticated;
 BEGIN
  PERFORM public.tl03_record_review_stage(board,doc,1,'primary');
 EXCEPTION WHEN SQLSTATE 'PT409' OR SQLSTATE '42501' THEN denied:=true;
 END;
 RESET ROLE;
 IF NOT denied THEN RAISE EXCEPTION 'aacsenagan unexpectedly recorded an approval'; END IF;
 IF EXISTS(SELECT 1 FROM private.tradelink_document_reviews
  WHERE document_id=doc AND actor_id=aac)
 THEN RAISE EXCEPTION 'Excluded account created review evidence'; END IF;

 -- The sole assigned Management reviewer records the actual secondary event.
 PERFORM pg_catalog.set_config('request.jwt.claim.sub',manager::text,true);
 PERFORM pg_catalog.set_config('request.jwt.claim.session_id',
  '11111111-1111-4111-8111-111111111111',true);
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_record_review_stage(board,doc,1,'secondary');
 IF receipt->>'state'<>'approved' OR receipt->>'stage'<>'secondary'
  OR receipt->'primaryAt'<>'null'::jsonb
  OR receipt->>'secondaryAt' IS NULL
  OR receipt->>'approvalPolicy'<>'dsenagan-management-single-v1'
 THEN RAISE EXCEPTION 'One genuine Management approval did not approve the quotation: %',receipt; END IF;
 receipt:=public.tl03_record_review_stage(board,doc,1,'secondary');
 IF receipt->>'idempotent'<>'true' THEN
  RAISE EXCEPTION 'Duplicate Management approval was not idempotent'; END IF;
 RESET ROLE;
 IF NOT private.tl03_approval_evidence_complete(doc,1)
 THEN RAISE EXCEPTION 'Single-stage evidence was not complete'; END IF;
 IF (SELECT count(*) FROM private.tradelink_document_reviews
   WHERE document_id=doc AND document_revision=1)<>1
 THEN RAISE EXCEPTION 'Expected exactly one review event'; END IF;
 IF (SELECT count(*) FROM private.tradelink_document_reviews
   WHERE document_id=doc AND document_revision=1 AND stage='primary')<>0
 THEN RAISE EXCEPTION 'Synthetic primary approval was recorded'; END IF;
 RAISE NOTICE 'PASS: dsenagan quotation requires one real asenagan Management approval; aacsenagan excluded; PO and other creators unchanged';
END $test$;
ROLLBACK;
