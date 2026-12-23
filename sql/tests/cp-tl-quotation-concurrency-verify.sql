\set ON_ERROR_STOP on
DO $verify$
DECLARE d record; c int; validations int; decisions int; approvals int; expected_state text;
BEGIN
 FOR d IN SELECT * FROM public.tradelink_documents WHERE id::text LIKE '5c100001-0000-4000-8000-%' LOOP
  SELECT count(*) INTO c FROM private.tradelink_document_reviews WHERE document_id=d.id AND document_revision=1;
  SELECT count(*) INTO validations FROM private.tradelink_review_validations v JOIN private.tradelink_document_reviews r ON r.review_id=v.review_id WHERE r.document_id=d.id;
  SELECT count(*) INTO decisions FROM private.tradelink_quotation_review_decisions WHERE document_id=d.id AND revision=1;
  SELECT count(*) INTO approvals FROM public.work_board_events WHERE entity_id=d.id::text AND event_type='tradelink.document.approved';
  CASE right(d.id::text,1)
   WHEN '1' THEN
    expected_state:='approved';
    IF c<>4 OR validations<>4 OR decisions<>0 OR approvals<>1 THEN RAISE EXCEPTION 'Parallel approval/replay evidence mismatch'; END IF;
   WHEN '2' THEN
    expected_state:='approved';
    IF c<>4 OR validations<>1 OR decisions<>0 OR approvals<>1 THEN RAISE EXCEPTION 'Approval-first race evidence mismatch'; END IF;
   WHEN '3' THEN
    expected_state:='rejected';
    IF c<>3 OR validations<>0 OR decisions<>1 OR approvals<>0 THEN RAISE EXCEPTION 'Rejection-first race evidence mismatch'; END IF;
   WHEN '4' THEN
    expected_state:='revision-required';
    IF c<>0 OR validations<>0 OR decisions<>1 OR approvals<>0 THEN RAISE EXCEPTION 'Conflicting decisions evidence mismatch'; END IF;
   ELSE RAISE EXCEPTION 'Unexpected race document';
  END CASE;
  IF d.workflow_state IS DISTINCT FROM expected_state
   OR private.tl03_approval_evidence_complete(d.id,1) IS DISTINCT FROM (expected_state='approved')
   OR NOT EXISTS(SELECT 1 FROM public.work_board_items b WHERE b.id=d.board_item_id AND b.updated_at=d.updated_at AND b.updated_by=d.updated_by)
  THEN RAISE EXCEPTION 'Concurrent final state/board mismatch %',d.id; END IF;
 END LOOP;
 IF (SELECT count(*) FROM public.tradelink_documents WHERE id::text LIKE '5c100001-0000-4000-8000-%')<>4
 THEN RAISE EXCEPTION 'Race fixture incomplete'; END IF;
 RAISE NOTICE 'PASS 4 independent-session races: parallel approvals/replay, approval-first, rejection-first, conflicting decisions';
END $verify$;
