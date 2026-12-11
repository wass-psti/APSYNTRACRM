-- CP-TL-QUOTATION-APPROVAL-01B.3: inactive automatic capture candidate.
-- Requires 01B.1 and 01B.2. No production identities/configuration inserted.
BEGIN;
CREATE TABLE private.tradelink_quotation_approver_config(
 board_id uuid PRIMARY KEY REFERENCES public.work_boards(id),
 sales_head uuid NOT NULL REFERENCES auth.users(id),
 rd_head uuid NOT NULL REFERENCES auth.users(id),
 ifab_head uuid NOT NULL REFERENCES auth.users(id),
 gm uuid NOT NULL REFERENCES auth.users(id),
 CHECK(sales_head<>rd_head AND sales_head<>ifab_head AND sales_head<>gm
 AND rd_head<>ifab_head AND rd_head<>gm AND ifab_head<>gm)
);
REVOKE ALL ON private.tradelink_quotation_approver_config FROM PUBLIC,anon,authenticated;
CREATE FUNCTION private.tl03_quotation_approver_map(p_board_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('sales-head',sales_head,'rd-head',rd_head,'ifab-head',ifab_head,'gm',gm)
 FROM private.tradelink_quotation_approver_config WHERE board_id=p_board_id
$$;
REVOKE ALL ON FUNCTION private.tl03_quotation_approver_map(uuid) FROM PUBLIC,anon,authenticated;

-- Configured quotations replace legacy reviewer metadata; legacy document
-- types and already-captured historical revisions are not reclassified.
CREATE OR REPLACE FUNCTION private.tl03_revision_approval_policy(p_document_id uuid,p_revision bigint)
RETURNS text LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce((SELECT p.policy FROM private.tradelink_quotation_review_plans p
 WHERE p.document_id=p_document_id AND p.revision=p_revision),
 (SELECT e.policy FROM private.tradelink_revision_approval_exemptions e
 WHERE e.document_id=p_document_id AND e.revision=p_revision),'standard-dual-v1')
$$;
DO $patch$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_capture_revision_approval_exemption()'::regprocedure);
 anchor:=' selected_policy:=private.tl03_gm_approval_policy(NEW.board_id,NEW.created_by,NEW.document_type,NEW.content);';
 replacement:=' IF NEW.document_type=''quotation'' AND private.tl03_quotation_approver_map(NEW.board_id) IS NOT NULL THEN
  RETURN NEW;
 END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Snapshot exemption source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure);
 anchor:='approval_policy text; document_creator uuid; policy_transition boolean:=false;';
 replacement:=anchor||' quotation_accounts jsonb; quotation_route jsonb;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Save declaration drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' approval_policy:=private.tl03_gm_approval_policy(p_board_id,document_creator,payload->>''documentType'',payload);';
 replacement:=' IF payload->>''documentType''=''quotation'' THEN
  quotation_accounts:=private.tl03_quotation_approver_map(p_board_id);
 END IF;
 IF quotation_accounts IS NOT NULL THEN
  payload:=payload-ARRAY[''verifiedBy'',''verifiedByEmail'',''approvedBy'',''approvedByEmail''];
  approval_policy:=''standard-dual-v1'';
  IF p_initial_state=''for-approval'' THEN
   quotation_route:=private.tl03_quotation_route(payload,document_creator=(quotation_accounts->>''gm'')::uuid);
   approval_policy:=quotation_route->>''policy'';
   IF jsonb_array_length(quotation_route->''requiredRoles'')=0 THEN target_state:=''approved''; END IF;
  END IF;
 ELSE
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Save policy drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  USING ERRCODE=''22023''; END IF;
 END IF;
 IF p_operation=''create'' THEN';
 replacement:='  USING ERRCODE=''22023''; END IF;
 END IF;
 END IF; -- configured quotation versus legacy reviewer validation
 IF p_operation=''create'' THEN';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Save validation drift'; END IF;
 definition:=replace(definition,anchor,replacement);

 anchor:='  IF private.tl03_revision_approval_policy(p_document_id,rev) IS DISTINCT FROM approval_policy';
 replacement:='  IF quotation_route IS NOT NULL THEN
   PERFORM private.tl03_capture_quotation_plan(p_document_id,rev,quotation_accounts);
  END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Create capture anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' IF private.tl03_revision_approval_policy(d.id,rev) IS DISTINCT FROM approval_policy';
 replacement:=' IF quotation_route IS NOT NULL THEN
  PERFORM private.tl03_capture_quotation_plan(d.id,rev,quotation_accounts);
 END IF;
'||anchor;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Update capture anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);

 -- A new quotation plan is derived from the new revision rather than the
 -- manually selected reviewer fields of its historical predecessor.
 anchor:='    NOT (private.tl03_revision_approval_policy(d.id,d.revision)=''gm-creator-approval-free-v1''';
 replacement:='    quotation_accounts IS NULL AND NOT (private.tl03_revision_approval_policy(d.id,d.revision)=''gm-creator-approval-free-v1''';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Historical revise anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  AND approval_policy=''gm-creator-approval-free-v1''
  AND private.tl03_revision_approval_policy(d.id,d.revision)<>approval_policy;';
 replacement:='  AND (approval_policy=''gm-creator-approval-free-v1'' OR quotation_route IS NOT NULL)
  AND private.tl03_revision_approval_policy(d.id,d.revision)<>approval_policy;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Policy transition anchor drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='    WHEN policy_transition THEN ''gm-sales-supervisor-exemption'' ELSE NULL END));';
 replacement:='    WHEN policy_transition AND quotation_route IS NOT NULL THEN ''quotation-approval-policy-transition''
    WHEN policy_transition THEN ''gm-sales-supervisor-exemption'' ELSE NULL END));';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Policy audit anchor drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 -- Preserve the original submit access and all commercial readiness checks.
 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=' c jsonb; items jsonb; total numeric;';
 replacement:=anchor||' quotation_accounts jsonb; quotation_route jsonb;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit declaration drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' c:=private.tl03_validate_draft(d.content);';
 replacement:=anchor||'
 IF d.document_type=''quotation'' THEN quotation_accounts:=private.tl03_quotation_approver_map(p_board_id); END IF;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit validation drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='     pg_catalog.btrim(coalesce(c->>''paymentTerms'',''''))='''' OR
     pg_catalog.btrim(coalesce(c->>''approvedBy'',''''))='''') THEN
  RAISE EXCEPTION ''Quotation source readiness incomplete''';
 replacement:='     pg_catalog.btrim(coalesce(c->>''paymentTerms'',''''))='''' OR
     (quotation_accounts IS NULL AND pg_catalog.btrim(coalesce(c->>''approvedBy'',''''))='''')) THEN
  RAISE EXCEPTION ''Quotation source readiness incomplete''';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit reviewer readiness drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:=' target:=CASE WHEN d.document_type=''packing'' THEN ''completed'' ELSE ''submitted'' END;';
 replacement:=anchor||'
 IF quotation_accounts IS NOT NULL THEN
  quotation_route:=private.tl03_quotation_route(c,d.created_by=(quotation_accounts->>''gm'')::uuid);
  c:=c-ARRAY[''verifiedBy'',''verifiedByEmail'',''approvedBy'',''approvedByEmail''];
  target:=CASE WHEN jsonb_array_length(quotation_route->''requiredRoles'')=0 THEN ''approved'' ELSE ''for-approval'' END;
 END IF;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit route drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  SET workflow_state=target,revision=revision+1,updated_by=actor,';
 replacement:='  SET workflow_state=target,content=c,revision=revision+1,updated_by=actor,';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit update drift'; END IF;
 definition:=replace(definition,anchor,replacement);
 anchor:='  WHERE id=d.id RETURNING revision,updated_at INTO rev,modified_at;';
 replacement:=anchor||'
 IF quotation_route IS NOT NULL THEN
  PERFORM private.tl03_capture_quotation_plan(d.id,rev,quotation_accounts);
 END IF;';
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN RAISE EXCEPTION 'Submit capture drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $patch$;
COMMIT;
