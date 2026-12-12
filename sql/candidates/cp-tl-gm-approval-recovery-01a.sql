-- CP-TL-GM-APPROVAL-RECOVERY-01A: qualified candidate / registered migration source.
-- Restore the pre-existing signed creator exemption across all six modules, ahead of quotation routing.
-- No row backfill, grants, roles, review plans, or historical snapshots are modified.
BEGIN;
DO $recovery$
DECLARE definition text; anchor text; replacement text;
BEGIN
 definition:=pg_get_functiondef('private.tl03_gm_approval_policy(uuid,uuid,text,jsonb)'::regprocedure);
 anchor:=$a$ AND p_document_type IN ('quotation','po')$a$;
 replacement:=$b$ AND p_document_type IN ('esi','quotation','packing','delivery','payment','po')$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink creator policy source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_approval_evidence_complete(uuid,bigint)'::regprocedure);
 anchor:=$a$ AND s.document_type IN ('quotation','po')$a$;
 replacement:=$b$ AND s.document_type IN ('esi','quotation','packing','delivery','payment','po')$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink approval evidence source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_save(uuid,uuid,bigint,text,jsonb,text)'::regprocedure);
 anchor:=$a$ IF quotation_accounts IS NOT NULL THEN
  payload:=payload-ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'];$a$;
 replacement:=$b$ -- The named, signed original creator's exemption precedes quotation thresholds.
 IF quotation_accounts IS NOT NULL AND p_initial_state='for-approval'
  AND private.tl03_gm_approval_policy(p_board_id,document_creator,payload->>'documentType',payload)='gm-creator-approval-free-v1' THEN
  quotation_accounts:=NULL;
  payload:=payload-ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'];
 END IF;
 IF quotation_accounts IS NOT NULL THEN
  payload:=payload-ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'];$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink save source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_capture_revision_approval_exemption()'::regprocedure);
 anchor:=$a$ IF NEW.document_type='quotation' AND private.tl03_quotation_approver_map(NEW.board_id) IS NOT NULL THEN
  RETURN NEW;
 END IF;
 selected_policy:=private.tl03_gm_approval_policy(NEW.board_id,NEW.created_by,NEW.document_type,NEW.content);$a$;
 replacement:=$b$ selected_policy:=private.tl03_gm_approval_policy(NEW.board_id,NEW.created_by,NEW.document_type,NEW.content);
 IF NEW.document_type='quotation' AND private.tl03_quotation_approver_map(NEW.board_id) IS NOT NULL
  AND (NEW.workflow_state<>'approved' OR selected_policy<>'gm-creator-approval-free-v1') THEN
  RETURN NEW;
 END IF;$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink snapshot exemption source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=$a$ c jsonb; items jsonb; total numeric; quotation_accounts jsonb; quotation_route jsonb;$a$;
 replacement:=$b$ c jsonb; items jsonb; total numeric; quotation_accounts jsonb; quotation_route jsonb; approval_policy text;$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink submit declaration source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=$a$ c:=private.tl03_validate_draft(d.content);
 IF d.document_type='quotation' THEN quotation_accounts:=private.tl03_quotation_approver_map(p_board_id); END IF;$a$;
 replacement:=$b$ c:=private.tl03_validate_draft(d.content);
 IF d.document_type='quotation' THEN quotation_accounts:=private.tl03_quotation_approver_map(p_board_id); END IF;
 approval_policy:=private.tl03_gm_approval_policy(p_board_id,d.created_by,d.document_type,c);$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink submit policy source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=$a$     (quotation_accounts IS NULL AND pg_catalog.btrim(coalesce(c->>'approvedBy',''))='')) THEN$a$;
 replacement:=$b$     (quotation_accounts IS NULL AND approval_policy<>'gm-creator-approval-free-v1'
      AND pg_catalog.btrim(coalesce(c->>'approvedBy',''))='')) THEN$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink quotation submit readiness source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=$a$     pg_catalog.btrim(coalesce(c->>'paymentTerms',''))='' OR
     pg_catalog.btrim(coalesce(c->>'verifiedBy',''))='' OR
     pg_catalog.btrim(coalesce(c->>'approvedBy',''))='') THEN$a$;
 replacement:=$b$     pg_catalog.btrim(coalesce(c->>'paymentTerms',''))='' OR
     (approval_policy<>'gm-creator-approval-free-v1' AND
      (pg_catalog.btrim(coalesce(c->>'verifiedBy',''))='' OR
       pg_catalog.btrim(coalesce(c->>'approvedBy',''))=''))) THEN$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink PO submit readiness source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 definition:=pg_get_functiondef('private.tl03_submit(uuid,uuid,bigint)'::regprocedure);
 anchor:=$a$ target:=CASE WHEN d.document_type='packing' THEN 'completed' ELSE 'submitted' END;
 IF quotation_accounts IS NOT NULL THEN$a$;
 replacement:=$b$ target:=CASE WHEN d.document_type='packing' THEN 'completed' ELSE 'submitted' END;
 IF quotation_accounts IS NULL AND d.document_type='quotation'
  AND approval_policy='gm-creator-approval-free-v1' THEN target:='approved'; END IF;
 IF quotation_accounts IS NOT NULL THEN$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink submit target source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);

 anchor:=$a$ IF quotation_accounts IS NOT NULL THEN
  quotation_route:=private.tl03_quotation_route(c,d.created_by=(quotation_accounts->>'gm')::uuid);$a$;
 replacement:=$b$ IF quotation_accounts IS NOT NULL
  AND private.tl03_gm_approval_policy(p_board_id,d.created_by,d.document_type,c)='gm-creator-approval-free-v1' THEN
  c:=c-ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'];
  target:='approved';
 ELSIF quotation_accounts IS NOT NULL THEN
  quotation_route:=private.tl03_quotation_route(c,d.created_by=(quotation_accounts->>'gm')::uuid);$b$;
 IF length(definition)-length(replace(definition,anchor,''))<>length(anchor) THEN
  RAISE EXCEPTION 'TradeLink submit source drift'; END IF;
 EXECUTE replace(definition,anchor,replacement);
END $recovery$;
COMMIT;
