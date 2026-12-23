\set ON_ERROR_STOP on
BEGIN;
DO $matrix$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 manager uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 actor uuid; sid uuid; doc uuid; key uuid; expected_state text; policy text;
 i integer; stage_name text; saved jsonb; receipt jsonb; repeated jsonb;
 history_before jsonb; history_after jsonb; original_time text; original_digest text;
 policy_row record; denied boolean;
 payloads jsonb[]:=ARRAY[
  pg_catalog.jsonb_build_object(
   'documentType','esi','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP02 ESI QA','customerTin','CP02-TIN-ESI',
   'verifiedBy','msenagan@watchdogautomation.com.ph',
   'approvedBy','asenagan@watchdogautomation.com.ph',
   'currency','PHP','terms','CP02 ESI terms','remarks','Initial ESI',
   'items',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'id','cp02-esi-line','kind','item','description','CP02 ESI item',
    'quantity',1,'unitPrice',10))),
  pg_catalog.jsonb_build_object(
   'documentType','quotation','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP02 Quotation QA','customerEmail','buyer@example.test',
   'validity','30 days','deliveryCommitment','Within 14 days',
   'paymentTerms','Net 30','approvedBy','Management',
   'verifiedByEmail','aacsenagan@watchdogautomation.com.ph',
   'approvedByEmail','asenagan@watchdogautomation.com.ph',
   'quoteStatus','Working on it','currency','PHP','terms','CP02 Quotation terms',
   'remarks','Initial Quotation',
   'items',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'id','cp02-quotation-line','kind','item','description','CP02 quotation item',
    'quantity',1,'unitPrice',20))),
  pg_catalog.jsonb_build_object(
   'documentType','packing','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP02 Packing QA','referenceNumber','CP02-SO-PL',
   'verifiedBy','msenagan@watchdogautomation.com.ph',
   'approvedBy','asenagan@watchdogautomation.com.ph',
   'terms','CP02 Packing terms','remarks','Initial Packing',
   'items',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'id','cp02-packing-line','kind','item','description','CP02 packed goods',
    'quantity',1,'unitPrice',0,'unit','box'))),
  pg_catalog.jsonb_build_object(
   'documentType','delivery','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP02 Delivery QA','referenceNumber','CP02-SO-DR',
   'checkedBy','dsenagan@watchdogautomation.com.ph',
   'deliveredBy','rogang@watchdogautomation.com.ph',
   'terms','CP02 Delivery terms','remarks','Initial Delivery',
   'items',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'id','cp02-delivery-line','kind','item','description','CP02 delivered goods',
    'quantity',1,'unitPrice',0,'unit','pc','serialNumber','CP02-SERIAL-001'))),
  pg_catalog.jsonb_build_object(
   'documentType','payment','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP02 Payment QA','paymentParticulars','CP02 test receipt',
   'receivedBy','msenagan@watchdogautomation.com.ph',
   'verifiedBy','asenagan@watchdogautomation.com.ph',
   'cashAmount',25,'chequeAmount',0,'terms','CP02 Payment terms',
   'remarks','Initial Payment'),
  pg_catalog.jsonb_build_object(
   'documentType','po','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CP02 Supplier QA','targetDeliveryDate','2026-12-01',
   'paymentTerms','Net 30','verifiedBy','ppajulas@watchdogautomation.com.ph',
   'approvedBy','asenagan@watchdogautomation.com.ph',
   'currency','PHP','terms','CP02 PO terms','remarks','Initial PO',
   'items',pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
    'id','cp02-po-line','kind','item','description','CP02 supplier materials',
    'quantity',1,'unitPrice',30)))
 ];
BEGIN
 -- Expand disposable fixture only to provide authentic signed sessions for all
 -- pre-existing assigned test accounts. These additions roll back.
 UPDATE auth.users SET email='msenagan@watchdogautomation.com.ph' WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 FOR actor IN SELECT id FROM auth.users WHERE id IN
 ('ffffffff-ffff-4fff-8fff-ffffffffffff','12121212-1212-4212-8212-121212121212','13131313-1313-4313-8313-131313131313') LOOP
  IF NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id=actor) THEN
   INSERT INTO auth.sessions(id,user_id) VALUES(gen_random_uuid(),actor);
  END IF;
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,actor,'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 FOR i IN 1..array_length(payloads,1) LOOP
  doc:=gen_random_uuid();
  PERFORM set_config('request.jwt.claim.sub',creator::text,true);
  PERFORM set_config('request.jwt.claim.session_id','22222222-2222-4222-8222-222222222222',true);
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payloads[i],'for-approval');
  IF receipt->>'state'<>'for-approval' THEN RAISE EXCEPTION 'Unexpected initial state for %',payloads[i]->>'documentType'; END IF;
  saved:=public.tl03_document_read(board,doc);
  RESET ROLE;
  FOREACH stage_name IN ARRAY ARRAY['primary','secondary'] LOOP
   SELECT u.id,s.id INTO STRICT actor,sid FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id
    WHERE lower(u.email)=private.tl03_review_assignee(saved->>'document_type',saved->'content',stage_name) LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   SET LOCAL ROLE authenticated;
   receipt:=public.tl03_validate_review_again(board,doc,1,stage_name,gen_random_uuid());
   expected_state:=CASE WHEN stage_name='secondary' THEN 'approved' ELSE 'for-approval' END;
   IF receipt->>'state' IS DISTINCT FROM expected_state OR receipt->>'approvalPolicy'<>'standard-dual-v1'
    THEN RAISE EXCEPTION 'First approval failed for %/%',saved->>'document_type',stage_name; END IF;
   RESET ROLE;
  END LOOP;
  SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) INTO original_digest
   FROM private.tradelink_document_reviews r WHERE document_id=doc AND document_revision=1;
  FOREACH stage_name IN ARRAY ARRAY['primary','secondary'] LOOP
   SELECT u.id,s.id INTO STRICT actor,sid FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id
    WHERE lower(u.email)=private.tl03_review_assignee(saved->>'document_type',saved->'content',stage_name) LIMIT 1;
   PERFORM set_config('request.jwt.claim.sub',actor::text,true);
   PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
   key:=gen_random_uuid();
   SET LOCAL ROLE authenticated;
   history_before:=public.tl03_document_revision_bundle(board,doc,1)->'selected';
   PERFORM pg_sleep(0.002);
   receipt:=public.tl03_validate_review_again(board,doc,1,stage_name,key);
   repeated:=public.tl03_validate_review_again(board,doc,1,stage_name,key);
   history_after:=public.tl03_document_revision_bundle(board,doc,1)->'selected';
   IF receipt->>'state'<>'approved' OR repeated->>'idempotent'<>'true'
    OR (receipt->'latestValidation'->>'recordedAt')::timestamptz<=(receipt->>'recordedAt')::timestamptz
    OR repeated->'latestValidation' IS DISTINCT FROM receipt->'latestValidation'
    OR history_before IS DISTINCT FROM history_after
   THEN RAISE EXCEPTION 'Approved repeat, retry or immutable snapshot mismatch for %/%',saved->>'document_type',stage_name; END IF;
   RESET ROLE;
  END LOOP;
  IF NOT private.tl03_approval_evidence_complete(doc,1) OR
   (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY r.stage)::text) FROM private.tradelink_document_reviews r WHERE document_id=doc AND document_revision=1) IS DISTINCT FROM original_digest
   OR (SELECT count(*) FROM private.tradelink_review_validations v JOIN private.tradelink_document_reviews r ON r.review_id=v.review_id WHERE r.document_id=doc)<>4
  THEN RAISE EXCEPTION 'Original approval or command count changed for %',saved->>'document_type'; END IF;
  RAISE NOTICE 'PASS repeat validation module % both assigned stages',saved->>'document_type';
 END LOOP;
 -- Restore the established legacy account identity before testing historical policies.
 UPDATE auth.users SET email='other-manager@example.test' WHERE id='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
 PERFORM set_config('request.jwt.claim.sub',manager::text,true);
 PERFORM set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
 SELECT d.id,d.revision INTO STRICT policy_row FROM public.tradelink_documents d
  WHERE d.workflow_state='approved' AND d.archived_at IS NULL AND d.deleted_at IS NULL
  AND private.tl03_revision_approval_policy(d.id,d.revision)='gm-sales-supervisor-exempt-v1'
  AND private.tl03_approval_evidence_complete(d.id,d.revision) LIMIT 1;
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_validate_review_again(board,policy_row.id,policy_row.revision,'secondary',gen_random_uuid());
 IF receipt->>'state'<>'approved' OR receipt->>'approvalPolicy'<>'gm-sales-supervisor-exempt-v1'
 THEN RAISE EXCEPTION 'Legacy exempt repeat failed'; END IF;
 denied:=false;
 BEGIN
  PERFORM public.tl03_validate_review_again(board,policy_row.id,policy_row.revision,'primary',gen_random_uuid());
 EXCEPTION WHEN SQLSTATE 'PT409' OR SQLSTATE '42501' THEN denied:=true;
 END;
 IF NOT denied THEN RAISE EXCEPTION 'Exempt stage accepted'; END IF;
 RESET ROLE;
 SELECT d.id,d.revision INTO STRICT policy_row FROM public.tradelink_documents d
  WHERE d.workflow_state='approved' AND d.archived_at IS NULL AND d.deleted_at IS NULL
  AND private.tl03_revision_approval_policy(d.id,d.revision)='gm-creator-approval-free-v1' LIMIT 1;
 SET LOCAL ROLE authenticated;
 FOREACH stage_name IN ARRAY ARRAY['primary','secondary'] LOOP
  denied:=false;
  BEGIN
   PERFORM public.tl03_validate_review_again(board,policy_row.id,policy_row.revision,stage_name,gen_random_uuid());
  EXCEPTION WHEN SQLSTATE 'PT409' OR SQLSTATE '42501' THEN denied:=true;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'Approval-free stage accepted'; END IF;
 END LOOP;
 RESET ROLE;
 -- Single-management policy uses the same synthetic creator mapping as the
 -- established account-approval test; no user identity outside this rollback.
 UPDATE auth.users SET email='dsenagan-fixture-original@example.test' WHERE id='ffffffff-ffff-4fff-8fff-ffffffffffff';
 UPDATE auth.users SET email='dsenagan@watchdogautomation.com.ph' WHERE id=creator;
 doc:=gen_random_uuid();
 PERFORM set_config('request.jwt.claim.sub',creator::text,true);
 PERFORM set_config('request.jwt.claim.session_id','22222222-2222-4222-8222-222222222222',true);
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_document_create(board,doc,payloads[2]-'verifiedByEmail','for-approval');
 RESET ROLE;
 PERFORM set_config('request.jwt.claim.sub',manager::text,true);
 PERFORM set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
 SET LOCAL ROLE authenticated;
 receipt:=public.tl03_validate_review_again(board,doc,1,'secondary',gen_random_uuid());
 original_time:=receipt->>'recordedAt';
 receipt:=public.tl03_validate_review_again(board,doc,1,'secondary',gen_random_uuid());
 IF receipt->>'approvalPolicy'<>'dsenagan-management-single-v1' OR receipt->>'state'<>'approved'
 OR receipt->>'recordedAt'<>original_time OR receipt->'primaryAt'<>'null'::jsonb
 THEN RAISE EXCEPTION 'Single management repeat failed'; END IF;
 RESET ROLE;
 IF NOT private.tl03_approval_evidence_complete(doc,1) THEN RAISE EXCEPTION 'Single management evidence changed'; END IF;
 RAISE NOTICE 'PASS repeat validation all six modules and four policies';
END $matrix$;
ROLLBACK;
