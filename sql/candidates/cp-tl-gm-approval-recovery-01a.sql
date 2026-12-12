-- CP-TL-GM-APPROVAL-RECOVERY-01A: source-only qualification candidate.
-- Restore the pre-existing signed creator exemption ahead of configured quotation routing.
-- No row backfill, grants, roles, review plans, or historical snapshots are modified.
BEGIN;
DO $recovery$
DECLARE definition text; anchor text; replacement text;
BEGIN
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
