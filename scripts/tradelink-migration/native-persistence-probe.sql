-- Disposable PostgreSQL only. Reuses signed fixture identity.
\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
SELECT set_config('request.jwt.claim.session_id','11111111-1111-4111-8111-111111111111',true);
DO $test$
DECLARE
 b uuid := '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 w uuid := '00000000-0000-4000-8000-000000000001';
 d uuid := '10000000-aaaa-4000-8000-000000009991';
 p jsonb := '{"documentType":"quotation","documentNumber":"Q-999991","customerName":"Synthetic historical customer","verifiedBy":"Sales Supervisor","verifiedByEmail":"aacsenagan@watchdogautomation.com.ph","approvedBy":"Management","approvedByEmail":"dsenagan@watchdogautomation.com.ph","items":[{"id":"synthetic","kind":"item","description":"Synthetic line","quantity":2,"unitPrice":50}]}';
 r jsonb;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(d::text,0));
 INSERT INTO private.tradelink_document_sequences(board_id,workspace_id,document_type,next_number)
 VALUES(b,w,'quotation',11130) ON CONFLICT DO NOTHING;
 PERFORM next_number FROM private.tradelink_document_sequences WHERE board_id=b AND workspace_id=w AND document_type='quotation' FOR UPDATE;
 IF private.tl03_validate_draft(p) IS DISTINCT FROM p THEN RAISE EXCEPTION 'Validator changed payload'; END IF;
 r := private.tl03_save(b,d,0,'create',p,'draft');
 IF r->>'documentId' IS DISTINCT FROM d::text OR r->>'state' IS DISTINCT FROM 'draft' THEN RAISE EXCEPTION 'Unexpected receipt: %',r; END IF;
 INSERT INTO private.tradelink_historical_import_evidence(board_id,workspace_id,source_id,document_id,command)
 VALUES(b,w,'synthetic-999991',d,jsonb_build_object('payload',p,'evidence',jsonb_build_object('originalStatus','Approved')));
 IF NOT EXISTS(SELECT 1 FROM public.tradelink_documents x JOIN public.work_board_items i ON i.id=x.board_item_id WHERE x.id=d AND x.content=p AND x.document_number='Q-999991') THEN RAISE EXCEPTION 'Native projection missing'; END IF;
 IF NOT EXISTS(SELECT 1 FROM private.tradelink_historical_import_evidence WHERE document_id=d AND command#>>'{evidence,originalStatus}'='Approved') THEN RAISE EXCEPTION 'Historical evidence missing'; END IF;
 RAISE NOTICE 'HISTORICAL_NATIVE_SQL_PROBE_PASS';
END $test$;
ROLLBACK;
