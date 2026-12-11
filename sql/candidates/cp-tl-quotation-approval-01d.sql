-- CP-TL-QUOTATION-APPROVAL-01D.1: signed configuration discovery and save receipts.
-- Inactive candidate only; no account configuration or production migration.
BEGIN;
CREATE FUNCTION private.tl03_quotation_configuration(p_board_id uuid,p_document_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); creator uuid:=actor; accounts jsonb; d public.tradelink_documents%rowtype;
BEGIN
 IF actor IS NULL OR private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed TradeLink document read denied' USING ERRCODE='42501';
 END IF;
 IF p_document_id IS NOT NULL THEN
  SELECT * INTO d FROM public.tradelink_documents WHERE id=p_document_id AND board_id=p_board_id
   AND workspace_id=public.current_workspace_id(actor) AND deleted_at IS NULL AND archived_at IS NULL;
  IF d.id IS NULL OR d.document_type<>'quotation' OR
   (d.hidden_at IS NOT NULL AND private.tl03_can_manage(p_board_id) IS DISTINCT FROM TRUE) THEN
   RAISE EXCEPTION 'Quotation configuration document unavailable' USING ERRCODE='PT404';
  END IF;
  creator:=d.created_by;
 END IF;
 accounts:=private.tl03_quotation_approver_map(p_board_id);
 RETURN jsonb_build_object('enabled',accounts IS NOT NULL,'documentId',p_document_id,
  'creatorIsGm',coalesce(creator=(accounts->>'gm')::uuid,false));
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_configuration(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_quotation_configuration(uuid,uuid) TO authenticated;
CREATE FUNCTION public.tl03_quotation_configuration(p_board_id uuid,p_document_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT private.tl03_quotation_configuration(p_board_id,p_document_id)
$$;
REVOKE ALL ON FUNCTION public.tl03_quotation_configuration(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_quotation_configuration(uuid,uuid) TO authenticated;

-- Called only inside already-authorized signed transactions, including retries.
-- Legacy and draft receipts remain byte-for-byte compatible at the JSON level.
CREATE FUNCTION private.tl03_quotation_enrich_receipt(p_receipt jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE plan jsonb;
BEGIN
 plan:=private.tl03_quotation_approval_projection((p_receipt->>'documentId')::uuid,(p_receipt->>'revision')::bigint,true);
 IF plan IS NULL THEN RETURN p_receipt; END IF;
 RETURN p_receipt||jsonb_build_object('approvalPolicy',plan->>'policy','quotationApproval',plan);
END $$;
REVOKE ALL ON FUNCTION private.tl03_quotation_enrich_receipt(jsonb) FROM PUBLIC,anon,authenticated;
DO $patch$
DECLARE definition text; anchor text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure);
 anchor:='RETURN pg_catalog.jsonb_build_object(''documentId'',';
 IF length(definition)-length(replace(definition,anchor,''))<>5*length(anchor) THEN RAISE EXCEPTION 'Save receipt source drift'; END IF;
 definition:=replace(definition,anchor,'RETURN private.tl03_quotation_enrich_receipt(pg_catalog.jsonb_build_object(''documentId'',');
 anchor:='''operation'',''create'',''idempotent'',TRUE);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Create replay receipt drift'; END IF;
 definition:=replace(definition,anchor,'''operation'',''create'',''idempotent'',TRUE));');
 anchor:='''operation'',''create'',''idempotent'',FALSE);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Create receipt drift'; END IF;
 definition:=replace(definition,anchor,'''operation'',''create'',''idempotent'',FALSE));');
 anchor:='''operation'',''update'',''idempotent'',TRUE);';
 IF length(definition)-length(replace(definition,anchor,''))<>2*length(anchor) THEN RAISE EXCEPTION 'Update replay receipt drift'; END IF;
 definition:=replace(definition,anchor,'''operation'',''update'',''idempotent'',TRUE));');
 anchor:='''operation'',''update'',''idempotent'',FALSE);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Update receipt drift'; END IF;
 EXECUTE replace(definition,anchor,'''operation'',''update'',''idempotent'',FALSE));');
 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:='RETURN pg_catalog.jsonb_build_object(';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit receipt source drift'; END IF;
 definition:=replace(definition,anchor,'RETURN private.tl03_quotation_enrich_receipt(pg_catalog.jsonb_build_object(');
 anchor:='''state'',target,''operation'',''submit'',''from'',d.workflow_state);';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit receipt end drift'; END IF;
 EXECUTE replace(definition,anchor,'''state'',target,''operation'',''submit'',''from'',d.workflow_state));');
END $patch$;
COMMIT;
