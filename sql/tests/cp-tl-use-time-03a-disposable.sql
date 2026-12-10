\set ON_ERROR_STOP on
BEGIN;
DO $test$
DECLARE
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 manager uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 primary_actor uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 doc uuid:=gen_random_uuid();
 key1 uuid:=gen_random_uuid(); key2 uuid:=gen_random_uuid(); key3 uuid:=gen_random_uuid();
 initial_receipt jsonb; second_receipt jsonb; third_receipt jsonb; duplicate_receipt jsonb;
 original_primary text; original_secondary text; bundle jsonb; page jsonb; stages jsonb; row_data jsonb;
 denied boolean:=false;
 payload jsonb:='{"documentType":"quotation","documentNumber":"","date":"2026-12-10","vendorId":"watchdog-sales","templateId":"watchdog-sales-reference-v1","customerName":"Repeat validation synthetic fixture","customerEmail":"qa@example.test","validity":"30 days","deliveryCommitment":"Within 14 days","paymentTerms":"Net 30","approvedBy":"Management","verifiedByEmail":"aacsenagan@watchdogautomation.com.ph","approvedByEmail":"asenagan@watchdogautomation.com.ph","currency":"PHP","terms":"Disposable only","items":[{"id":"qa-repeat-line","kind":"item","description":"Synthetic item","quantity":1,"unitPrice":10}]}';
BEGIN
 PERFORM set_config('request.jwt.claim.sub',creator::text,true);
 PERFORM set_config('request.jwt.claim.session_id','22222222-2222-4222-8222-222222222222',true);
 SET LOCAL ROLE authenticated;
 initial_receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
 IF initial_receipt->>'state'<>'for-approval' THEN RAISE EXCEPTION 'Expected pending standard quotation'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',primary_actor::text,true);
 PERFORM set_config('request.jwt.claim.session_id','55555555-5555-4555-8555-555555555555',true);
 SET LOCAL ROLE authenticated;
 initial_receipt:=public.tl03_validate_review_again(board,doc,1,'primary',key1);
 original_primary:=initial_receipt->>'recordedAt';
 duplicate_receipt:=public.tl03_validate_review_again(board,doc,1,'primary',key1);
 IF duplicate_receipt->>'idempotent'<>'true' OR duplicate_receipt->'latestValidation' IS DISTINCT FROM initial_receipt->'latestValidation'
 THEN RAISE EXCEPTION 'Initial command replay mismatch'; END IF;
 PERFORM pg_sleep(0.01);
 second_receipt:=public.tl03_validate_review_again(board,doc,1,'primary',key2);
 IF second_receipt->>'state'<>'for-approval' OR second_receipt->>'recordedAt'<>original_primary
 OR (second_receipt->'latestValidation'->>'recordedAt')::timestamptz<=original_primary::timestamptz
 THEN RAISE EXCEPTION 'Pending revalidation did not preserve original evidence'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',manager::text,true);
 PERFORM set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
 SET LOCAL ROLE authenticated;
 initial_receipt:=public.tl03_validate_review_again(board,doc,1,'secondary',gen_random_uuid());
 original_secondary:=initial_receipt->>'recordedAt';
 IF initial_receipt->>'state'<>'approved' THEN RAISE EXCEPTION 'Approval workflow changed'; END IF;
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',primary_actor::text,true);
 PERFORM set_config('request.jwt.claim.session_id','55555555-5555-4555-8555-555555555555',true);
 SET LOCAL ROLE authenticated;
 PERFORM pg_sleep(0.01);
 third_receipt:=public.tl03_validate_review_again(board,doc,1,'primary',key3);
 duplicate_receipt:=public.tl03_validate_review_again(board,doc,1,'primary',key3);
 IF public.tl03_validate_review_again(board,doc,1,'primary',key2)->'latestValidation'
  IS DISTINCT FROM second_receipt->'latestValidation'
 THEN RAISE EXCEPTION 'Replay of earlier request did not return its original receipt'; END IF;
 stages:=public.tl03_document_review_stages(board,doc);
 bundle:=public.tl03_document_revision_bundle(board,doc,NULL);
 page:=public.tl03_documents_query(board,'Repeat validation synthetic fixture','quotation','all','active','all',NULL,NULL,'createdAt','desc',NULL,50);
 SELECT r INTO row_data FROM jsonb_array_elements(page->'rows') r WHERE r->>'documentId'=doc::text;
 IF third_receipt->>'state'<>'approved' OR third_receipt->>'recordedAt'<>original_primary
 OR duplicate_receipt->>'idempotent'<>'true'
 OR third_receipt->'latestValidation' IS DISTINCT FROM duplicate_receipt->'latestValidation'
 OR stages->'primary'->'latestValidation' IS DISTINCT FROM third_receipt->'latestValidation'
 OR bundle->'revisions'->0->'latestPrimary' IS DISTINCT FROM third_receipt->'latestValidation'
 OR row_data->'latestPrimary' IS DISTINCT FROM third_receipt->'latestValidation'
 OR bundle->'selected'->>'primary_reviewed_at'<>original_primary
 OR bundle->'selected'->>'secondary_reviewed_at'<>original_secondary
 OR stages->'secondary'->>'recordedAt'<>original_secondary
 THEN RAISE EXCEPTION 'Approved revalidation or live projection mismatch'; END IF;
 BEGIN
  PERFORM public.tl03_validate_review_again(board,doc,1,'secondary',gen_random_uuid());
 EXCEPTION WHEN SQLSTATE '42501' OR SQLSTATE 'PT409' THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Other reviewer stage unexpectedly writable'; END IF;
 denied:=false;
 BEGIN
  PERFORM public.tl03_validate_review_again(board,doc,2,'primary',gen_random_uuid());
 EXCEPTION WHEN SQLSTATE 'PT409' THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Stale revision unexpectedly writable'; END IF;
 RESET ROLE;
 IF NOT private.tl03_approval_evidence_complete(doc,1)
 OR (SELECT count(*) FROM private.tradelink_document_reviews WHERE document_id=doc AND document_revision=1)<>2
 OR (SELECT count(*) FROM private.tradelink_review_validations v JOIN private.tradelink_document_reviews r ON r.review_id=v.review_id WHERE r.document_id=doc AND r.stage='primary')<>3
 THEN RAISE EXCEPTION 'Original or repeat evidence count mismatch'; END IF;
 IF has_table_privilege('authenticated','private.tradelink_review_validations','INSERT')
 OR has_function_privilege('anon','public.tl03_validate_review_again(uuid,uuid,bigint,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Validation grants exceed existing signed contract'; END IF;
 RAISE NOTICE 'PASS repeat validation: initial, pending repeat, approved repeat, retry, persistence, all live projections, original evidence, assignment and revision fence';
END $test$;
ROLLBACK;
