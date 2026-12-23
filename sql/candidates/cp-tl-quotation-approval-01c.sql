-- CP-TL-QUOTATION-APPROVAL-01C.1: signed negative decisions and revision evidence.
-- Disposable candidate only, after 01B.1-01B.3.
BEGIN;
CREATE TABLE private.tradelink_quotation_review_decisions(
 document_id uuid NOT NULL,revision bigint NOT NULL,stage text NOT NULL,
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 action text NOT NULL CHECK(action IN ('reject','request-revision')),
 reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 3 AND 1500),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(document_id,revision),
 FOREIGN KEY(document_id,revision,stage) REFERENCES private.tradelink_quotation_review_assignments(document_id,revision,stage) ON DELETE RESTRICT
);
CREATE TRIGGER tl03_quotation_decision_immutable BEFORE UPDATE OR DELETE ON private.tradelink_quotation_review_decisions
 FOR EACH ROW EXECUTE FUNCTION private.tl03_deny_revision_snapshot_change();
REVOKE ALL ON private.tradelink_quotation_review_decisions FROM PUBLIC,anon,authenticated;

-- The older submitted-workflow decision RPC is not activated in production.
-- Use the same signed-review access predicate and locked document/board
-- transaction as the existing approval RPC; expose only quotation decisions.
CREATE FUNCTION private.tl03_quotation_decide(p_board_id uuid,p_document_id uuid,p_expected_revision bigint,p_action text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); d public.tradelink_documents%rowtype;
 assignment private.tradelink_quotation_review_assignments%rowtype;
 decision private.tradelink_quotation_review_decisions%rowtype;
 reason_text text:=btrim(coalesce(p_reason,'')); target_state text; stamp timestamptz;
BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed TradeLink reviewer session required' USING ERRCODE='42501';
 END IF;
 IF p_document_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1
  OR p_action IS NULL OR p_action NOT IN ('reject','request-revision')
  OR char_length(reason_text) NOT BETWEEN 3 AND 1500 OR p_reason~'[[:cntrl:]]' THEN
  RAISE EXCEPTION 'Invalid quotation decision or reason' USING ERRCODE='22023';
 END IF;
 SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id AND board_id=p_board_id FOR UPDATE;
 IF d.id IS NULL OR d.document_type<>'quotation' OR d.workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
  OR d.revision IS DISTINCT FROM p_expected_revision OR d.archived_at IS NOT NULL OR d.deleted_at IS NOT NULL THEN
  RAISE EXCEPTION 'Stale or unavailable quotation decision' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO assignment FROM private.tradelink_quotation_review_assignments a
  WHERE a.document_id=d.id AND a.revision=d.revision AND a.actor_id=actor;
 IF assignment.actor_id IS DISTINCT FROM actor THEN
  RAISE EXCEPTION 'Only a signed assigned reviewer may decide' USING ERRCODE='42501';
 END IF;
 target_state:=CASE WHEN p_action='reject' THEN 'rejected' ELSE 'revision-required' END;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_items b WHERE b.id=d.board_item_id
  AND b.board_id=p_board_id AND b.title=d.document_number AND b.archived_at IS NULL FOR UPDATE) THEN
  RAISE EXCEPTION 'Quotation board projection changed' USING ERRCODE='PT409';
 END IF;
 SELECT * INTO decision FROM private.tradelink_quotation_review_decisions x
  WHERE x.document_id=d.id AND x.revision=d.revision;
 IF FOUND THEN
  IF decision.actor_id IS DISTINCT FROM actor OR decision.action IS DISTINCT FROM p_action
   OR decision.reason IS DISTINCT FROM reason_text OR d.workflow_state IS DISTINCT FROM target_state THEN
   RAISE EXCEPTION 'Quotation revision already has a different decision' USING ERRCODE='PT409';
  END IF;
  RETURN jsonb_build_object('documentId',d.id,'boardItemId',d.board_item_id,'revision',d.revision,
   'state',d.workflow_state,'stage',decision.stage,'action',decision.action,'reason',decision.reason,
   'recordedAt',decision.recorded_at,'idempotent',true);
 END IF;
 IF d.workflow_state<>'for-approval' OR private.tl03_quotation_plan_complete(d.id,d.revision) THEN
  RAISE EXCEPTION 'Quotation revision is not pending' USING ERRCODE='PT409';
 END IF;
 stamp:=clock_timestamp();
 INSERT INTO private.tradelink_quotation_review_decisions(document_id,revision,stage,actor_id,action,reason,recorded_at)
 VALUES(d.id,d.revision,assignment.stage,actor,p_action,reason_text,stamp);
 UPDATE public.tradelink_documents SET workflow_state=target_state,updated_by=actor,updated_at=stamp WHERE id=d.id;
 UPDATE public.work_board_items SET updated_by=actor,updated_at=stamp
 WHERE id=d.board_item_id AND board_id=p_board_id AND title=d.document_number AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quotation board decision projection changed' USING ERRCODE='PT409'; END IF;
 PERFORM public.work_board_log(p_board_id,'tradelink.document.'||target_state,
  CASE WHEN target_state='rejected' THEN 'TradeLink quotation rejected' ELSE 'TradeLink quotation revision requested' END,
  'tradelink-document',d.id::text,jsonb_build_object('revision',d.revision,'stage',assignment.stage,
   'action',p_action,'reason',reason_text,'workflowState',target_state,'recordedAt',stamp));
 RETURN jsonb_build_object('documentId',d.id,'boardItemId',d.board_item_id,'revision',d.revision,
  'state',target_state,'stage',assignment.stage,'action',p_action,'reason',reason_text,
  'recordedAt',stamp,'idempotent',false);
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_decide(uuid,uuid,bigint,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_quotation_decide(uuid,uuid,bigint,text,text) TO authenticated;
CREATE FUNCTION public.tl03_quotation_decide(p_board_id uuid,p_document_id uuid,p_expected_revision bigint,p_action text,p_reason text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT private.tl03_quotation_decide(p_board_id,p_document_id,p_expected_revision,p_action,p_reason)
$$;
REVOKE ALL ON FUNCTION public.tl03_quotation_decide(uuid,uuid,bigint,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_quotation_decide(uuid,uuid,bigint,text,text) TO authenticated;

-- Revision history is derived from immutable evidence rather than changing
-- the original captured document snapshot when a decision arrives.
CREATE FUNCTION private.tl03_quotation_decision_state(p_document_id uuid,p_revision bigint)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT CASE action WHEN 'reject' THEN 'rejected' ELSE 'revision-required' END
 FROM private.tradelink_quotation_review_decisions WHERE document_id=p_document_id AND revision=p_revision
$$;
REVOKE ALL ON FUNCTION private.tl03_quotation_decision_state(uuid,bigint) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('public.tl03_document_revision_bundle(uuid,uuid,bigint)'::regprocedure);
 anchor:='CASE WHEN coalesce(a.approved,FALSE) THEN ''approved'' ELSE s.workflow_state END';
 replacement:='coalesce(private.tl03_quotation_decision_state(s.document_id,s.revision),CASE WHEN coalesce(a.approved,FALSE) THEN ''approved'' ELSE s.workflow_state END)';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'History list source drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='CASE WHEN v_approved THEN ''approved'' ELSE v_snapshot.workflow_state END';
 replacement:='coalesce(private.tl03_quotation_decision_state(v_snapshot.document_id,v_snapshot.revision),CASE WHEN v_approved THEN ''approved'' ELSE v_snapshot.workflow_state END)';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'History selected source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;
COMMIT;
