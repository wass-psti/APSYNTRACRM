-- Inactive candidate. Reuses the original handover tables and signed lead context.
-- No production activation, purchase-order creation or project conversion.
BEGIN;
CREATE FUNCTION project_leads.read_handover_preparation(w uuid,k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); l jsonb; h project_leads.handovers%ROWTYPE;
 commercial boolean:=(c->'actor'->>'commercial')::boolean; locked boolean; editable boolean;
 checklist jsonb; quotes jsonb; orders jsonb; managers jsonb; blockers text[]:=ARRAY[]::text[];
 project jsonb; manager_name text; manager_valid boolean;
BEGIN
 l:=project_leads.read_lead_overview(w,k)->'lead';
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL;
 locked:=l->'stage'->>'key'='handed_over' OR h."completedAt" IS NOT NULL;
 editable:=commercial AND l->'stage'->>'key'='po_received' AND NOT locked;
 SELECT name INTO manager_name FROM project_leads.users WHERE id=h."projectManagerId" AND status='ACTIVE' AND "archivedAt" IS NULL;
 manager_valid:=FOUND;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'reference',q."quoteNo"||'-R'||q.revision) ORDER BY q."createdAt" DESC,q.id),'[]'::jsonb) INTO quotes
 FROM project_leads.quotes q WHERE q."leadId"=k AND q.status='ACCEPTED' AND q."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',o.id,'poNo',o."poNo",'verifiedAt',o."verifiedAt",
 'reconciled',o."varianceVsQuote" IS NOT NULL AND (o."varianceVsQuote"=0 OR coalesce(btrim(o.note),'')<>'') AND EXISTS(SELECT 1 FROM project_leads.quotes q WHERE q.id=o."quoteId" AND q."leadId"=k AND q.status='ACCEPTED' AND q."archivedAt" IS NULL),
 'documentAssociated',EXISTS(SELECT 1 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND f.id=o."receivedFileId" AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NOT NULL AND f."mimeType" IN ('application/pdf','image/png','image/jpeg'))) ORDER BY o."createdAt",o.id),'[]'::jsonb) INTO orders
 FROM project_leads.purchase_orders o WHERE o."leadId"=k AND o."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'key',d.key,'label',d.label,'required',d."isRequired",'autoCheckRule',d."autoCheckRule",
 'complete',coalesce(i."isComplete",false) AND (d."autoCheckRule" IS NULL OR locked),
 'completedAt',CASE WHEN i."isComplete" AND (d."autoCheckRule" IS NULL OR locked) THEN i."completedAt" END,
 'completedByName',CASE WHEN i."isComplete" AND (d."autoCheckRule" IS NULL OR locked) THEN u.name END,'notes',i.notes) ORDER BY d."sortOrder",d.id),'[]'::jsonb) INTO checklist
 FROM project_leads.checklist_item_defs d LEFT JOIN project_leads.handover_checklist_items i ON i."definitionId"=d.id AND i."handoverId"=h.id AND i."archivedAt" IS NULL
 LEFT JOIN project_leads.users u ON u.id=i."completedById" WHERE d."isActive" AND d."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) ORDER BY u.name,u.id),'[]'::jsonb) INTO managers FROM project_leads.users u WHERE commercial AND u.status='ACTIVE' AND u."archivedAt" IS NULL;
 SELECT jsonb_build_object('id',p.id,'code',p."projectCode",'status',p.status) INTO project FROM project_leads.projects p WHERE p."leadId"=k AND p."archivedAt" IS NULL;
 IF NOT locked THEN
  IF l->'stage'->>'key'<>'po_received' THEN blockers:=array_append(blockers,'Lead must be at PO received.'); END IF;
  IF jsonb_array_length(quotes)=0 THEN blockers:=array_append(blockers,'Record an accepted quotation.'); END IF;
  IF jsonb_array_length(orders)<>1 THEN blockers:=array_append(blockers,'Exactly one active purchase order is required.');
  ELSE
   IF orders->0->>'reconciled'<>'true' THEN blockers:=array_append(blockers,'Reconcile the purchase order against an accepted quotation.'); END IF;
   IF orders->0->>'verifiedAt' IS NULL THEN blockers:=array_append(blockers,'Verify the purchase order.'); END IF;
   IF orders->0->>'documentAssociated'<>'true' THEN blockers:=array_append(blockers,'Associate an eligible scanned purchase order document.'); END IF;
  END IF;
  IF NOT manager_valid THEN blockers:=array_append(blockers,'Assign an active project manager.'); END IF;
  IF jsonb_array_length(checklist)=0 THEN blockers:=array_append(blockers,'Handover checklist definitions are unavailable.'); END IF;
  blockers:=blockers||ARRAY(SELECT value->>'label' FROM jsonb_array_elements(checklist) WHERE value->>'required'='true' AND value->>'complete'='false');
  blockers:=array_append(blockers,'Verified procurement generation and final conversion remain unavailable.');
 END IF;
 RETURN c||jsonb_build_object('contract','project-leads-handover-v1','lead',l,'editable',editable,'locked',locked,
 'handover',CASE WHEN h.id IS NULL THEN NULL ELSE jsonb_build_object('id',h.id,'version',h.version,'managerId',h."projectManagerId",'managerName',manager_name,'completedAt',h."completedAt",'projectCode',h."projectCode") END,
 'quotes',quotes,'orders',orders,'checklist',checklist,'managers',managers,'project',project,'blockers',to_jsonb(blockers));
END $pl$;

CREATE FUNCTION project_leads.write_handover_preparation(w uuid,k uuid,expected integer,op text,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; h project_leads.handovers%ROWTYPE; d project_leads.checklist_item_defs%ROWTYPE;
 p project_leads.purchase_orders%ROWTYPE; manager_id uuid; complete boolean; item_notes text; stamp timestamptz:=clock_timestamp();
BEGIN
 IF op IS NULL OR op NOT IN ('manager','checklist') OR jsonb_typeof(fields) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid handover operation' USING ERRCODE='22023'; END IF;
 l:=project_leads.lock_lead(k,expected);
 IF NOT EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='po_received') THEN RAISE EXCEPTION 'Move the lead to PO received before preparing handover.' USING ERRCODE='PT409'; END IF;
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k FOR UPDATE;
 IF FOUND AND (h."archivedAt" IS NOT NULL OR h."completedAt" IS NOT NULL) THEN RAISE EXCEPTION 'Handover is archived or completed.' USING ERRCODE='PT409'; END IF;
 IF h.id IS NULL THEN
  INSERT INTO project_leads.handovers(id,"leadId","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,actor,actor,stamp) RETURNING * INTO h;
 END IF;
 INSERT INTO project_leads.handover_checklist_items(id,"handoverId","definitionId","createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),h.id,id,actor,actor,stamp FROM project_leads.checklist_item_defs WHERE "isActive" AND "archivedAt" IS NULL ON CONFLICT("handoverId","definitionId") DO NOTHING;
 IF op='manager' THEN
  IF fields-ARRAY['managerId']<>'{}'::jsonb OR jsonb_typeof(fields->'managerId') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Choose an active project manager' USING ERRCODE='22023'; END IF;
  manager_id:=(fields->>'managerId')::uuid;
  PERFORM 1 FROM project_leads.users WHERE id=manager_id AND status='ACTIVE' AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active project manager' USING ERRCODE='22023'; END IF;
  UPDATE project_leads.handovers SET "projectManagerId"=manager_id,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=h.id;
  PERFORM project_leads.client_audit(actor,'handover.manager.assigned','handover',h.id,jsonb_build_object('previous',h."projectManagerId",'projectManagerId',manager_id));
 ELSE
  IF fields-ARRAY['definitionId','complete','notes']<>'{}'::jsonb OR jsonb_typeof(fields->'definitionId') IS DISTINCT FROM 'string' OR jsonb_typeof(fields->'complete') IS DISTINCT FROM 'boolean' OR coalesce(jsonb_typeof(fields->'notes'),'null') NOT IN ('string','null') THEN RAISE EXCEPTION 'Invalid checklist update' USING ERRCODE='22023'; END IF;
  complete:=(fields->>'complete')::boolean;item_notes:=nullif(btrim(fields->>'notes'),'');
  IF length(item_notes)>4000 THEN RAISE EXCEPTION 'Checklist notes exceed 4000 characters' USING ERRCODE='22023'; END IF;
  SELECT * INTO d FROM project_leads.checklist_item_defs WHERE id=(fields->>'definitionId')::uuid AND "isActive" AND "archivedAt" IS NULL;
  IF NOT FOUND OR d."autoCheckRule" IS NOT NULL THEN RAISE EXCEPTION 'Checklist item unavailable or requires system evidence' USING ERRCODE='22023'; END IF;
  -- Do not make existing generated evidence invalid through a partial native port.
  IF NOT complete AND d.key IN ('scope_boq_approved','po_checked') AND h."procurementListGeneratedAt" IS NOT NULL THEN RAISE EXCEPTION 'Reconcile existing procurement evidence before withdrawing approval.' USING ERRCODE='PT409'; END IF;
  IF d.key='po_checked' THEN
   IF (SELECT count(*) FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL)<>1 THEN RAISE EXCEPTION 'Record exactly one reconciled purchase order first.' USING ERRCODE='22023'; END IF;
   SELECT * INTO p FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
   IF p."varianceVsQuote" IS NULL OR p."receivedFileId" IS NULL OR (complete AND ((p."varianceVsQuote"<>0 AND coalesce(btrim(p.note),'')='') OR NOT EXISTS(SELECT 1 FROM project_leads.quotes q WHERE q.id=p."quoteId" AND q."leadId"=k AND q.status='ACCEPTED' AND q."archivedAt" IS NULL) OR NOT EXISTS(SELECT 1 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND f.id=p."receivedFileId" AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NOT NULL AND f."mimeType" IN ('application/pdf','image/png','image/jpeg')))) THEN RAISE EXCEPTION 'Record and reconcile an eligible purchase order document first.' USING ERRCODE='22023'; END IF;
   UPDATE project_leads.purchase_orders SET "verifiedById"=CASE WHEN complete THEN actor END,"verifiedAt"=CASE WHEN complete THEN stamp END,version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=p.id;
  END IF;
  UPDATE project_leads.handover_checklist_items SET "isComplete"=complete,"completedById"=CASE WHEN complete THEN actor END,"completedAt"=CASE WHEN complete THEN stamp END,notes=item_notes,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE "handoverId"=h.id AND "definitionId"=d.id AND "archivedAt" IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Checklist item unavailable' USING ERRCODE='PT409'; END IF;
  UPDATE project_leads.handovers SET version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=h.id;
  PERFORM project_leads.client_audit(actor,'handover.checklist.changed','handover',h.id,jsonb_build_object('definitionId',d.id,'isComplete',complete,'notes',item_notes));
 END IF;
 UPDATE project_leads.leads SET version=expected+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=k;
 RETURN project_leads.read_handover_preparation(w,k);
END $pl$;
CREATE FUNCTION public.project_leads_handover_v1(p_workspace_id uuid,p_lead_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_handover_preparation(p_workspace_id,p_lead_id) $pl$;
CREATE FUNCTION public.project_leads_handover_write_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_operation text,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_handover_preparation(p_workspace_id,p_lead_id,p_expected_version,p_operation,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.read_handover_preparation(uuid,uuid),project_leads.write_handover_preparation(uuid,uuid,integer,text,jsonb),public.project_leads_handover_v1(uuid,uuid),public.project_leads_handover_write_v1(uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_handover_preparation(uuid,uuid),project_leads.write_handover_preparation(uuid,uuid,integer,text,jsonb),public.project_leads_handover_v1(uuid,uuid),public.project_leads_handover_write_v1(uuid,uuid,integer,text,jsonb) TO authenticated;
COMMIT;
