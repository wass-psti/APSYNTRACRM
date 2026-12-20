-- Disposable PostgreSQL acceptance. All records roll back.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $fixture$
DECLARE
 b uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 w uuid:='00000000-0000-4000-8000-000000000001';
 item record;
 payload jsonb;
 receipt jsonb;
BEGIN
 INSERT INTO private.tradelink_document_sequences(board_id,workspace_id,document_type,next_number)
 VALUES(b,w,'quotation',11130) ON CONFLICT DO NOTHING;
 FOR item IN SELECT * FROM (VALUES
  ('10000000-aaaa-4000-8000-000000009981'::uuid,'Q-999981','Approved'),
  ('10000000-aaaa-4000-8000-000000009982'::uuid,'Q-999982','For Approval'),
  ('10000000-aaaa-4000-8000-000000009983'::uuid,'Q-999983',NULL::text),
  ('10000000-aaaa-4000-8000-000000009984'::uuid,'Q-999984','Unsupported')
 ) AS sample(document_id,document_number,original_status) LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended(item.document_id::text,0));
  PERFORM next_number FROM private.tradelink_document_sequences
   WHERE board_id=b AND workspace_id=w AND document_type='quotation' FOR UPDATE;
  payload:=jsonb_build_object(
   'documentType','quotation','documentNumber',item.document_number,
   'customerName','Disposable historical read fixture',
   'verifiedBy','Sales Supervisor',
   'verifiedByEmail','aacsenagan@watchdogautomation.com.ph',
   'approvedBy','Management',
   'approvedByEmail','dsenagan@watchdogautomation.com.ph',
   'items',jsonb_build_array(jsonb_build_object(
     'id','line','kind','item','description','Synthetic line',
     'quantity',1,'unitPrice',100)));
  receipt:=private.tl03_save(b,item.document_id,0,'create',payload,'draft');
  IF receipt->>'state' IS DISTINCT FROM 'draft' THEN
   RAISE EXCEPTION 'Historical fixture changed native approval state';
  END IF;
  IF item.original_status IS NOT NULL THEN
   INSERT INTO private.tradelink_historical_import_evidence(
    board_id,workspace_id,source_id,document_id,command)
   VALUES(b,w,'disposable-'||item.document_number,item.document_id,
    jsonb_build_object('evidence',jsonb_build_object(
     'originalStatus',item.original_status),'payload',payload));
  END IF;
 END LOOP;
END $fixture$;
SET LOCAL ROLE authenticated;
DO $signed$
DECLARE
 b uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 item record;
 document jsonb;
 page1 jsonb;
 page2 jsonb;
BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('10000000-aaaa-4000-8000-000000009981'::uuid,'Approved'),
  ('10000000-aaaa-4000-8000-000000009982'::uuid,'For Approval'),
  ('10000000-aaaa-4000-8000-000000009983'::uuid,NULL::text),
  ('10000000-aaaa-4000-8000-000000009984'::uuid,NULL::text)
 ) AS sample(document_id,expected_status) LOOP
  SELECT public.tl03_document_read(b,item.document_id) INTO document;
  IF document IS NULL
    OR document->>'historicalStatus' IS DISTINCT FROM item.expected_status
    OR document->>'workflow_state' IS DISTINCT FROM 'draft'
    OR document ? 'command' THEN
    RAISE EXCEPTION 'Signed historical read mismatch: % / %',
     item.document_id,document;
  END IF;
 END LOOP;
 SELECT public.tl03_documents_query(
  b,'Q-99998','quotation','all','all','all',NULL,NULL,
  'documentNumber','asc',NULL,2) INTO page1;
 IF page1->>'totalCount' IS DISTINCT FROM '4'
  OR page1->>'hasMore' IS DISTINCT FROM 'true'
  OR jsonb_array_length(page1->'rows')<>2
  OR page1#>>'{rows,0,historicalStatus}' IS DISTINCT FROM 'Approved'
  OR page1#>>'{rows,1,historicalStatus}' IS DISTINCT FROM 'For Approval'
  OR page1#>>'{rows,0,workflowState}' IS DISTINCT FROM 'draft'
  OR page1->'nextCursor' IS NULL
 THEN RAISE EXCEPTION 'Signed first page drift: %',page1; END IF;
 SELECT public.tl03_documents_query(
  b,'Q-99998','quotation','all','all','all',NULL,NULL,
  'documentNumber','asc',page1->'nextCursor',2) INTO page2;
 IF page2->>'totalCount' IS DISTINCT FROM '4'
  OR page2->>'hasMore' IS DISTINCT FROM 'false'
  OR jsonb_array_length(page2->'rows')<>2
  OR page2#>>'{rows,0,historicalStatus}' IS NOT NULL
  OR page2#>>'{rows,1,historicalStatus}' IS NOT NULL
 THEN RAISE EXCEPTION 'Signed second page drift: %',page2; END IF;
 RAISE NOTICE 'HISTORICAL_SIGNED_READ_AND_PAGINATION_PASS';
END $signed$;
RESET ROLE;
DO $native$
BEGIN
 IF (SELECT count(*) FROM public.tradelink_documents
  WHERE id IN (
   '10000000-aaaa-4000-8000-000000009981',
   '10000000-aaaa-4000-8000-000000009982',
   '10000000-aaaa-4000-8000-000000009983',
   '10000000-aaaa-4000-8000-000000009984')
   AND workflow_state='draft')<>4
 THEN RAISE EXCEPTION 'Native workflow state changed'; END IF;
 IF (SELECT count(*) FROM public.tradelink_document_events
  WHERE document_id IN (
   '10000000-aaaa-4000-8000-000000009981',
   '10000000-aaaa-4000-8000-000000009982',
   '10000000-aaaa-4000-8000-000000009983',
   '10000000-aaaa-4000-8000-000000009984'))<>4
 THEN RAISE EXCEPTION 'Native event integrity mismatch'; END IF;
 RAISE NOTICE 'HISTORICAL_NATIVE_APPROVAL_INTEGRITY_PASS';
END $native$;
ROLLBACK;
