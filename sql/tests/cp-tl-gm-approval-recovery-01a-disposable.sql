\set ON_ERROR_STOP on
BEGIN;
DO $fixture$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 ordinary uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 creator uuid; sid uuid; doc uuid; c record; receipt jsonb; payload jsonb; p jsonb;
 n integer:=0; target text;
BEGIN
 INSERT INTO private.tradelink_quotation_approver_config VALUES(board,
 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','ffffffff-ffff-4fff-8fff-ffffffffffff',
 '12121212-1212-4212-8212-121212121212',gm);
 FOR c IN SELECT * FROM (VALUES
  ('PHP',999999.99::numeric,false,'quotation-local-heads-v1',3),
  ('PHP',1000000::numeric,false,'quotation-local-high-v1',4),
  ('USD',1::numeric,false,'quotation-foreign-gm-v1',1),
  ('PHP',999999.99::numeric,true,'gm-creator-approval-free-v1',0),
  ('PHP',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('PHP',1000000.01::numeric,true,'gm-creator-approval-free-v1',0),
  ('USD',1::numeric,true,'gm-creator-approval-free-v1',0),
  ('EUR',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('GBP',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('JPY',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('CNY',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('SGD',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('AUD',1000000::numeric,true,'gm-creator-approval-free-v1',0),
  ('SAR',1000000::numeric,true,'gm-creator-approval-free-v1',0)
 ) AS cases(currency,amount,is_gm,policy,required_count) LOOP
  creator:=CASE WHEN c.is_gm THEN gm ELSE ordinary END;
  SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=creator LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub',creator::text,true);
  PERFORM set_config('request.jwt.claim.session_id',sid::text,true);
  doc:=gen_random_uuid();
  payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
    'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
    'customerName','CPGMRECOVERY synthetic quotation','customerEmail','buyer@example.test',
    'validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
    'approvedBy','Untrusted manual assignment','approvedByEmail','wrong@example.test',
    'quoteStatus','Working on it','currency',c.currency,'items',jsonb_build_array(jsonb_build_object(
    'id','cpgmrecovery-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',c.amount)));
  target:=CASE WHEN c.required_count=0 THEN 'approved' ELSE 'for-approval' END;
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
  RESET ROLE;
  IF receipt->>'state' IS DISTINCT FROM target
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
  IF receipt->>'state'<>'draft' OR EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans WHERE document_id=doc)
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
   OR private.tl03_revision_approval_policy(doc,2) IS DISTINCT FROM c.policy
   OR (SELECT count(*) FROM private.tradelink_quotation_review_assignments WHERE document_id=doc AND revision=2)<>c.required_count
   OR private.tl03_approval_evidence_complete(doc,2) IS DISTINCT FROM (c.required_count=0)
   OR EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans WHERE document_id=doc AND revision=1)
  THEN RAISE EXCEPTION 'Draft-to-approval mismatch % %',c,receipt; END IF;
  n:=n+1;
 END LOOP;
 RAISE NOTICE 'PASS % creator exemption recovery and ordinary quotation create/submission cases',n;
END $fixture$;

DO $sixmodules$
DECLARE
 board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 ordinary uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 sid uuid; doc uuid; c record; receipt jsonb; saved jsonb;
 expected_state text; n integer:=0;
BEGIN
 SELECT id INTO STRICT sid FROM auth.sessions WHERE user_id=gm LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',gm::text,true);
 PERFORM set_config('request.jwt.claim.session_id',sid::text,true);

 FOR c IN SELECT * FROM (VALUES
  ('esi',jsonb_build_object(
   'documentType','esi','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CPGMRECOVERY ESI','customerTin','CPGM-ESI-TIN',
   'verifiedBy','msenagan@watchdogautomation.com.ph',
   'approvedBy','asenagan@watchdogautomation.com.ph','currency','PHP',
   'items',jsonb_build_array(jsonb_build_object(
    'id','cpgm-esi-line','kind','item','description','Synthetic ESI item',
    'quantity',1,'unitPrice',10,'unit','pc')))),
  ('quotation',jsonb_build_object(
   'documentType','quotation','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CPGMRECOVERY Quotation','customerEmail','buyer@example.test',
   'validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
   'quoteStatus','Working on it','currency','USD',
   'items',jsonb_build_array(jsonb_build_object(
    'id','cpgm-quote-line','kind','item','description','Synthetic quotation item',
    'quantity',1,'unitPrice',1000000)))),
  ('packing',jsonb_build_object(
   'documentType','packing','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CPGMRECOVERY Consignee','referenceNumber','CPGM-SO-PL',
   'verifiedBy','packing-reviewer@example.test','approvedBy','packing-approver@example.test',
   'items',jsonb_build_array(jsonb_build_object(
    'id','cpgm-packing-line','kind','item','description','Synthetic packed goods',
    'quantity',1,'unitPrice',0,'unit','box')))),
  ('delivery',jsonb_build_object(
   'documentType','delivery','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CPGMRECOVERY Recipient','referenceNumber','CPGM-SO-DR',
   'checkedBy','dsenagan@watchdogautomation.com.ph',
   'deliveredBy','rogang@watchdogautomation.com.ph','receivedBy','Synthetic recipient',
   'items',jsonb_build_array(jsonb_build_object(
    'id','cpgm-delivery-line','kind','item','description','Synthetic delivered goods',
    'quantity',1,'unitPrice',0,'unit','pc','serialNumber','CPGM-SERIAL-001')))),
  ('payment',jsonb_build_object(
   'documentType','payment','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CPGMRECOVERY Payor','paymentParticulars','Synthetic payment',
   'receivedBy','msenagan@watchdogautomation.com.ph',
   'verifiedBy','asenagan@watchdogautomation.com.ph',
   'cashAmount',25,'chequeAmount',0)),
  ('po',jsonb_build_object(
   'documentType','po','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1',
   'customerName','CPGMRECOVERY Supplier','targetDeliveryDate','2026-12-01',
   'paymentTerms','Net 30','currency','PHP',
   'items',jsonb_build_array(jsonb_build_object(
    'id','cpgm-po-line','kind','item','description','Synthetic supplier materials',
    'quantity',1,'unitPrice',30))))
 ) AS modules(document_type,payload) LOOP
  IF private.tl03_gm_approval_policy(board,gm,c.document_type,c.payload)
      IS DISTINCT FROM 'gm-creator-approval-free-v1'
   OR private.tl03_gm_approval_policy(board,ordinary,c.document_type,c.payload)
      IS DISTINCT FROM 'standard-dual-v1'
  THEN RAISE EXCEPTION 'Six-module creator policy classification mismatch for %',c.document_type; END IF;

  -- A GM-created For Approval save is approved without reviewer events.
  doc:=gen_random_uuid();
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,c.payload,'for-approval');
  RESET ROLE;
  IF receipt->>'state' IS DISTINCT FROM 'approved'
   OR private.tl03_revision_approval_policy(doc,1) IS DISTINCT FROM 'gm-creator-approval-free-v1'
   OR private.tl03_approval_evidence_complete(doc,1) IS DISTINCT FROM TRUE
   OR (SELECT count(*) FROM private.tradelink_document_reviews
       WHERE document_id=doc AND document_revision=1)<>0
   OR (SELECT count(*) FROM private.tradelink_revision_approval_exemptions
       WHERE document_id=doc AND revision=1 AND policy='gm-creator-approval-free-v1'
        AND recorded_by=gm)<>1
  THEN RAISE EXCEPTION 'Six-module approval-free create mismatch for %: %',c.document_type,receipt; END IF;
  SELECT content INTO STRICT saved FROM public.tradelink_documents WHERE id=doc;
  IF (c.document_type='esi' AND
      (saved->>'verifiedBy'<>'msenagan@watchdogautomation.com.ph'
       OR saved->>'approvedBy'<>'asenagan@watchdogautomation.com.ph'))
   OR (c.document_type='packing' AND
      (saved->>'verifiedBy'<>'packing-reviewer@example.test'
       OR saved->>'approvedBy'<>'packing-approver@example.test'))
   OR (c.document_type='delivery' AND
      (saved->>'checkedBy'<>'dsenagan@watchdogautomation.com.ph'
       OR saved->>'deliveredBy'<>'rogang@watchdogautomation.com.ph'
       OR saved->>'receivedBy'<>'Synthetic recipient'))
   OR (c.document_type='payment' AND
      (saved->>'receivedBy'<>'msenagan@watchdogautomation.com.ph'
       OR saved->>'verifiedBy'<>'asenagan@watchdogautomation.com.ph'))
   OR (c.document_type='quotation' AND saved ?| ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'])
  THEN RAISE EXCEPTION 'Operational responsibility preservation mismatch for %: %',c.document_type,saved; END IF;
  n:=n+1;

  -- Explicit Draft stays Draft until the signed Submit command is used.
  doc:=gen_random_uuid();
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,c.payload,'draft');
  RESET ROLE;
  IF receipt->>'state' IS DISTINCT FROM 'draft'
  THEN RAISE EXCEPTION 'Explicit Draft changed state for %: %',c.document_type,receipt; END IF;

  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_submit(board,doc,1);
  RESET ROLE;
  expected_state:=CASE WHEN c.document_type='quotation' THEN 'approved'
    WHEN c.document_type='packing' THEN 'completed' ELSE 'submitted' END;
  IF receipt->>'state' IS DISTINCT FROM expected_state
   OR (receipt->>'revision')::bigint<>2
   OR private.tl03_revision_approval_policy(doc,2) IS DISTINCT FROM 'gm-creator-approval-free-v1'
   OR (SELECT count(*) FROM private.tradelink_document_reviews
       WHERE document_id=doc AND document_revision=2)<>0
  THEN RAISE EXCEPTION 'Six-module Draft submission mismatch for %: %',c.document_type,receipt; END IF;
  SELECT content INTO STRICT saved FROM public.tradelink_documents WHERE id=doc;
  IF (c.document_type='esi' AND
      (saved->>'verifiedBy'<>'msenagan@watchdogautomation.com.ph'
       OR saved->>'approvedBy'<>'asenagan@watchdogautomation.com.ph'))
   OR (c.document_type='packing' AND
      (saved->>'verifiedBy'<>'packing-reviewer@example.test'
       OR saved->>'approvedBy'<>'packing-approver@example.test'))
   OR (c.document_type='delivery' AND
      (saved->>'checkedBy'<>'dsenagan@watchdogautomation.com.ph'
       OR saved->>'deliveredBy'<>'rogang@watchdogautomation.com.ph'))
   OR (c.document_type='payment' AND
      (saved->>'receivedBy'<>'msenagan@watchdogautomation.com.ph'
       OR saved->>'verifiedBy'<>'asenagan@watchdogautomation.com.ph'))
  THEN RAISE EXCEPTION 'Draft submit responsibility preservation mismatch for %: %',c.document_type,saved; END IF;
  n:=n+1;
 END LOOP;
 RAISE NOTICE 'PASS % six-module GM creator approval, preserved responsibilities, explicit Draft and signed Submit cases',n;
END $sixmodules$;
ROLLBACK;
