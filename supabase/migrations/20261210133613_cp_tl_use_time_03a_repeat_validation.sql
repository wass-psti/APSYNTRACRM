-- CP-TL-USE-TIME-03A: disposable-qualified migration candidate.
-- Keep each original signed review immutable; append intentional validation commands.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $preflight$
BEGIN
 IF to_regclass('private.tradelink_document_reviews') IS NULL
 OR to_regprocedure('private.tl03_record_review_stage(uuid,uuid,bigint,text)') IS NULL
 OR to_regprocedure('private.tl03_document_review_stages(uuid,uuid)') IS NULL
 OR to_regprocedure('public.tl03_document_revision_bundle(uuid,uuid,bigint)') IS NULL
 OR to_regprocedure('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='private.tradelink_document_reviews'::regclass
    AND tgname='tl03_document_reviews_append_only' AND tgenabled='O')
 THEN RAISE EXCEPTION 'Repeat validation baseline is unavailable'; END IF;
END $preflight$;

CREATE TABLE private.tradelink_review_validations(
 request_id uuid PRIMARY KEY,
 review_id uuid NOT NULL REFERENCES private.tradelink_document_reviews(review_id) ON DELETE RESTRICT,
 recorded_at timestamptz NOT NULL,
 initial_command boolean NOT NULL
);
CREATE INDEX tl03_review_validations_latest
 ON private.tradelink_review_validations(review_id,recorded_at DESC,request_id DESC);
ALTER TABLE private.tradelink_review_validations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.tradelink_review_validations FROM PUBLIC,anon,authenticated;
CREATE TRIGGER tl03_review_validations_append_only
 BEFORE UPDATE OR DELETE ON private.tradelink_review_validations
 FOR EACH ROW EXECUTE FUNCTION private.tl03_deny_event_change();

-- A private projection only: callers already enforce their existing read scope.
CREATE FUNCTION private.tl03_latest_validation(p_document_id uuid,p_revision bigint,p_stage text)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $latest$
 SELECT pg_catalog.jsonb_build_object('requestId',v.request_id,'recordedAt',v.recorded_at)
 FROM private.tradelink_document_reviews r
 JOIN private.tradelink_review_validations v ON v.review_id=r.review_id
 WHERE r.document_id=p_document_id AND r.document_revision=p_revision AND r.stage=p_stage
 ORDER BY v.recorded_at DESC,v.request_id DESC LIMIT 1;
$latest$;
REVOKE ALL ON FUNCTION private.tl03_latest_validation(uuid,bigint,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.tl03_validate_review_again(
 p_board_id uuid,p_document_id uuid,p_expected_revision bigint,p_stage text,p_request_id uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $validate$
DECLARE
 actor uuid:=auth.uid();
 d public.tradelink_documents%rowtype;
 original private.tradelink_document_reviews%rowtype;
 command private.tradelink_review_validations%rowtype;
 receipt jsonb;
 stamp timestamptz;
 initial boolean;
 duplicate boolean:=false;
BEGIN
 IF actor IS NULL OR private.tl03_can_review(p_board_id) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Signed TradeLink reviewer session required' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR p_document_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision<1
 OR p_stage IS NULL OR p_stage NOT IN ('primary','secondary')
 THEN RAISE EXCEPTION 'Invalid TradeLink validation command' USING ERRCODE='22023'; END IF;
 -- Serialize commands per document, and reject stale/deleted records before any write.
 SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id AND board_id=p_board_id FOR UPDATE;
 IF d.id IS NULL OR d.deleted_at IS NOT NULL OR d.workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
 OR d.revision IS DISTINCT FROM p_expected_revision OR d.archived_at IS NOT NULL
 OR d.workflow_state NOT IN ('for-approval','approved')
 THEN RAISE EXCEPTION 'Stale or unavailable TradeLink validation' USING ERRCODE='PT409'; END IF;
 IF d.workflow_state='approved' AND NOT private.tl03_approval_evidence_complete(d.id,d.revision)
 THEN RAISE EXCEPTION 'Approved revision lacks original approval evidence' USING ERRCODE='PT409'; END IF;

 -- Reuse the complete existing signed assignment/policy/Board checks and first approval.
 -- The original RPC is idempotent once its immutable record exists.
 receipt:=private.tl03_record_review_stage(p_board_id,p_document_id,p_expected_revision,p_stage);
 SELECT * INTO STRICT original FROM private.tradelink_document_reviews
 WHERE document_id=d.id AND document_revision=d.revision AND stage=p_stage;
 IF original.actor_id IS DISTINCT FROM actor THEN
  RAISE EXCEPTION 'Assigned reviewer identity mismatch' USING ERRCODE='42501'; END IF;

 SELECT * INTO command FROM private.tradelink_review_validations WHERE request_id=p_request_id;
 IF FOUND THEN
  IF command.review_id IS DISTINCT FROM original.review_id THEN
   RAISE EXCEPTION 'Validation request identity conflict' USING ERRCODE='PT409'; END IF;
  duplicate:=true;
 ELSE
  initial:=(receipt->>'idempotent')::boolean IS FALSE;
  stamp:=CASE WHEN initial THEN original.recorded_at ELSE pg_catalog.clock_timestamp() END;
  INSERT INTO private.tradelink_review_validations(request_id,review_id,recorded_at,initial_command)
  VALUES(p_request_id,original.review_id,stamp,initial) RETURNING * INTO command;
  IF NOT initial THEN
   -- Update only live synchronization metadata, never workflow/content/revision.
   UPDATE public.tradelink_documents SET updated_at=stamp,updated_by=actor WHERE id=d.id;
   UPDATE public.work_board_items SET updated_at=stamp,updated_by=actor
    WHERE id=d.board_item_id AND board_id=p_board_id AND title=d.document_number AND archived_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'TradeLink Board projection changed' USING ERRCODE='PT409'; END IF;
   PERFORM public.work_board_log(p_board_id,'tradelink.document.revalidated.'||p_stage,
    'Assigned reviewer updated validation time','tradelink-document',d.id::text,
    pg_catalog.jsonb_build_object('revision',d.revision,'stage',p_stage,'requestId',p_request_id,
      'originalRecordedAt',original.recorded_at,'recordedAt',stamp,'workflowState',d.workflow_state));
  END IF;
 END IF;
 RETURN receipt||pg_catalog.jsonb_build_object('idempotent',duplicate,
  'latestValidation',pg_catalog.jsonb_build_object('requestId',command.request_id,'recordedAt',command.recorded_at));
END $validate$;
REVOKE ALL ON FUNCTION private.tl03_validate_review_again(uuid,uuid,bigint,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_validate_review_again(uuid,uuid,bigint,text,uuid) TO authenticated;

CREATE FUNCTION public.tl03_validate_review_again(
 p_board_id uuid,p_document_id uuid,p_expected_revision bigint,p_stage text,p_request_id uuid
) RETURNS jsonb LANGUAGE sql SET search_path='' AS $rpc$
 SELECT private.tl03_validate_review_again(p_board_id,p_document_id,p_expected_revision,p_stage,p_request_id);
$rpc$;
REVOKE ALL ON FUNCTION public.tl03_validate_review_again(uuid,uuid,bigint,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_validate_review_again(uuid,uuid,bigint,text,uuid) TO authenticated;

-- Add fields to existing signed read projections only. Original recordedAt,
-- primaryAt, secondaryAt and selected historical snapshot fields stay unchanged.
-- Exact single-anchor transformations fail atomically on baseline drift.
DO $projections$
DECLARE
 definition text; anchor text; replacement text; signature regprocedure;
BEGIN
 signature:='private.tl03_document_review_stages(uuid,uuid)'::regprocedure;
 definition:=pg_get_functiondef(signature);
 anchor:='''recordedAt'',primary_row.recorded_at) END';
 replacement:='''recordedAt'',primary_row.recorded_at,''latestValidation'',private.tl03_latest_validation(d.id,d.revision,''primary'')) END';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Primary review projection drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='''recordedAt'',secondary_row.recorded_at) END';
 replacement:='''recordedAt'',secondary_row.recorded_at,''latestValidation'',private.tl03_latest_validation(d.id,d.revision,''secondary'')) END';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Secondary review projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 signature:='public.tl03_document_revision_bundle(uuid,uuid,bigint)'::regprocedure;
 definition:=pg_get_functiondef(signature);
 anchor:='''current'',s.revision=d.revision';
 replacement:='''repeatValidation'',p_revision IS NULL AND s.revision=d.revision,
   ''latestPrimary'',CASE WHEN p_revision IS NULL AND s.revision=d.revision THEN private.tl03_latest_validation(s.document_id,s.revision,''primary'') ELSE NULL END,
   ''latestSecondary'',CASE WHEN p_revision IS NULL AND s.revision=d.revision THEN private.tl03_latest_validation(s.document_id,s.revision,''secondary'') ELSE NULL END,
   ''current'',s.revision=d.revision';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Revision projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 signature:='private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure;
 definition:=pg_get_functiondef(signature);
 anchor:='''primaryAt'',CASE WHEN v_can_review AND v_actor_email IN';
 replacement:='''repeatValidation'',true,
   ''latestPrimary'',CASE WHEN v_can_review AND v_actor_email IN (r.primary_email,r.secondary_email) THEN private.tl03_latest_validation(r.id,r.revision,''primary'') ELSE NULL END,
   ''latestSecondary'',CASE WHEN v_can_review AND v_actor_email IN (r.primary_email,r.secondary_email) THEN private.tl03_latest_validation(r.id,r.revision,''secondary'') ELSE NULL END,
   ''primaryAt'',CASE WHEN v_can_review AND v_actor_email IN';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Repository projection drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $projections$;
NOTIFY pgrst,'reload schema';
COMMIT;
