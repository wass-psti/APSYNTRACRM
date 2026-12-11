-- CP-TL-QUOTATION-APPROVAL-01B.2: signed review/validation dispatch candidate.
-- Requires the inactive 01B.1 core. Not a production migration.
BEGIN;

-- The signed dispatcher calls this only for a captured quotation plan.
-- The record helper retains the existing signed session, scope, and row locks.
CREATE FUNCTION private.tl03_record_quotation_approval(p_board_id uuid,p_document_id uuid,p_revision bigint,p_stage text)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE receipt jsonb; d public.tradelink_documents%rowtype;
 policy text; target_state text; modified_at timestamptz; actor uuid:=auth.uid();
BEGIN
 receipt:=private.tl03_record_quotation_assignment(p_board_id,p_document_id,p_revision,p_stage);
 SELECT * INTO STRICT d FROM public.tradelink_documents WHERE id=p_document_id;
 SELECT p.policy INTO STRICT policy FROM private.tradelink_quotation_review_plans p
 WHERE p.document_id=d.id AND p.revision=d.revision;
 IF (receipt->>'idempotent')::boolean THEN
  target_state:=d.workflow_state;
 ELSE
  target_state:=CASE WHEN (receipt->>'complete')::boolean THEN 'approved' ELSE 'for-approval' END;
  modified_at:=pg_catalog.clock_timestamp();
  UPDATE public.tradelink_documents SET workflow_state=target_state,updated_by=actor,updated_at=modified_at
   WHERE id=d.id AND revision=p_revision;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation revision changed' USING ERRCODE='PT409'; END IF;
  UPDATE public.work_board_items SET updated_by=actor,updated_at=modified_at
   WHERE id=d.board_item_id AND board_id=p_board_id AND title=d.document_number AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation board projection changed' USING ERRCODE='PT409'; END IF;
  PERFORM public.work_board_log(p_board_id,
   CASE WHEN target_state='approved' THEN 'tradelink.document.approved' ELSE 'tradelink.document.reviewed.'||p_stage END,
   CASE WHEN target_state='approved' THEN 'TradeLink quotation approved by all required reviewers'
   ELSE 'TradeLink assigned quotation reviewer validated document' END,
   'tradelink-document',d.id::text,
   jsonb_build_object('revision',d.revision,'stage',p_stage,'workflowState',target_state,'approvalPolicy',policy,
    'recordedAt',receipt->'recordedAt'));
 END IF;
 RETURN receipt||jsonb_build_object('boardItemId',d.board_item_id,'state',target_state,
 'approvalPolicy',policy,'primaryAt',NULL,'secondaryAt',NULL);
END $$;
REVOKE ALL ON FUNCTION private.tl03_record_quotation_approval(uuid,uuid,bigint,text) FROM PUBLIC,anon,authenticated;

-- Modify in place to preserve current ownership, grants, wrappers and legacy
-- behavior. A unique source anchor is mandatory; fail the transaction on drift.
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_record_review_stage(uuid,uuid,bigint,text)'::regprocedure);
 anchor:='BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE';
 replacement:='BEGIN
 IF EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p
  WHERE p.document_id=p_document_id AND p.revision=p_expected_revision) THEN
  RETURN private.tl03_record_quotation_approval(p_board_id,p_document_id,p_expected_revision,p_stage);
 END IF;
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Review dispatch source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_approval_evidence_complete(uuid,bigint)'::regprocedure);
 anchor:='SELECT CASE WHEN private.tl03_revision_approval_policy';
 replacement:='SELECT CASE WHEN EXISTS(SELECT 1 FROM private.tradelink_quotation_review_plans p
 WHERE p.document_id=p_document_id AND p.revision=p_revision)
 THEN private.tl03_quotation_plan_complete(p_document_id,p_revision)
 WHEN private.tl03_revision_approval_policy';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Approval evidence source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_validate_review_again(uuid,uuid,bigint,text,uuid)'::regprocedure);
 anchor:='OR p_stage IS NULL OR p_stage NOT IN (''primary'',''secondary'')';
 replacement:='OR p_stage IS NULL OR p_stage NOT IN (''primary'',''secondary'',''sales-head'',''rd-head'',''ifab-head'',''gm'')';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Repeat validation source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;
COMMIT;
