-- CP-TL-QUOTATION-APPROVAL-01D.2: action-required notifications.
-- Source-only candidate; pending assignments are not unread message records.
BEGIN;
CREATE INDEX tradelink_quotation_assignments_actor_idx
 ON private.tradelink_quotation_review_assignments(actor_id,document_id,revision);
CREATE FUNCTION private.tl03_quotation_pending_approvals(p_board_id uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
  RAISE EXCEPTION 'Invalid signed quotation notification request' USING ERRCODE='22023';
 END IF;
 IF private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE
  OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE
  OR private.tl03_quotation_approver_map(p_board_id) IS NULL THEN
  RETURN jsonb_build_object('enabled',false,'pendingCount',0,'items','[]'::jsonb);
 END IF;
 WITH pending AS MATERIALIZED (
  SELECT d.id,d.document_number,d.revision,a.stage,s.captured_at
  FROM private.tradelink_quotation_review_assignments a
  JOIN public.tradelink_documents d ON d.id=a.document_id AND d.revision=a.revision
  JOIN private.tradelink_document_revision_snapshots s ON s.document_id=d.id AND s.revision=d.revision
  WHERE a.actor_id=actor AND d.board_id=p_board_id AND d.workspace_id=public.current_workspace_id(actor)
   AND d.document_type='quotation' AND d.workflow_state='for-approval'
   AND d.archived_at IS NULL AND d.deleted_at IS NULL
   AND (d.hidden_at IS NULL OR private.tl03_can_manage(p_board_id))
   AND NOT EXISTS(SELECT 1 FROM private.tradelink_document_reviews r WHERE r.document_id=d.id
    AND r.document_revision=d.revision AND r.stage=a.stage)
 ), page AS (
  SELECT * FROM pending ORDER BY captured_at DESC,id DESC LIMIT p_limit
 )
 SELECT jsonb_build_object('enabled',true,'pendingCount',(SELECT count(*) FROM pending),
  'items',coalesce(jsonb_agg(jsonb_build_object('documentId',id,'documentNumber',document_number,
   'revision',revision,'stage',stage,'createdAt',captured_at) ORDER BY captured_at DESC,id DESC),'[]'::jsonb))
 INTO result FROM page;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_pending_approvals(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_quotation_pending_approvals(uuid,integer) TO authenticated;
CREATE FUNCTION public.tl03_quotation_pending_approvals(p_board_id uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT private.tl03_quotation_pending_approvals(p_board_id,p_limit)
$$;
REVOKE ALL ON FUNCTION public.tl03_quotation_pending_approvals(uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_quotation_pending_approvals(uuid,integer) TO authenticated;
COMMIT;
