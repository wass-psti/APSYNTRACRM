-- Inactive overlay after native lead library and handover preparation candidates.
-- User approved native integrity and documented human PO review; no malware scan claim.
BEGIN;
CREATE FUNCTION project_leads.native_po_file(k uuid,fid uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $pl$
 SELECT jsonb_build_object('fileId',f.id,'objectPath',f."storageKey",'checksum',f.checksum,'sizeBytes',f."sizeBytes",'mimeType',f."mimeType")
 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId"
 JOIN storage.objects o ON o.bucket_id='project-leads-lead-documents' AND o.name=f."storageKey"
 WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND a."archivedAt" IS NULL AND f.id=fid AND f."archivedAt" IS NULL AND f.status='READY'
 AND starts_with(f."storageKey",'native_library_lead/00000000-0000-4000-8000-000000000001/'||k::text||'/')
 AND f.checksum~'^[0-9a-f]{64}$' AND f."sizeBytes" BETWEEN 12 AND 5242880 AND o.metadata->>'size'=f."sizeBytes"::text
 AND f."mimeType" IN ('application/pdf','image/png','image/jpeg') AND lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=f."mimeType"
 ORDER BY a.id LIMIT 1
$pl$;
REVOKE ALL ON FUNCTION project_leads.native_po_file(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;


CREATE OR REPLACE FUNCTION project_leads.handover_procurement_source(k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $pl$
DECLARE h project_leads.handovers%ROWTYPE; p project_leads.purchase_orders%ROWTYPE; q project_leads.quotes%ROWTYPE; model jsonb; scope_at timestamptz; review_at timestamptz; po_checksum text; po_file jsonb; source jsonb;
BEGIN
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL;
 IF h.id IS NULL OR (SELECT count(*) FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL)<>1 THEN RETURN NULL; END IF;
 SELECT * INTO p FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL;
 SELECT * INTO q FROM project_leads.quotes WHERE id=p."quoteId" AND "leadId"=k AND status='ACCEPTED' AND "sentAt" IS NOT NULL AND "archivedAt" IS NULL;
 IF q.id IS NULL OR nullif(btrim(p."poNo"),'') IS NULL OR p."poDate" IS NULL OR p."verifiedAt" IS NULL OR p."verifiedById" IS NULL
 OR p."varianceVsQuote" IS NULL OR (p."varianceVsQuote"<>0 AND nullif(btrim(p.note),'') IS NULL) THEN RETURN NULL; END IF;
 IF project_leads.handover_po_variance(p.amount,q."grandTotal",p."currencyCode",q."currencyCode",q."fxSnapshot") IS DISTINCT FROM p."varianceVsQuote" THEN RETURN NULL; END IF;
 po_file:=project_leads.native_po_file(k,p."receivedFileId");
 po_checksum:=po_file->>'checksum';
 SELECT i."completedAt" INTO scope_at FROM project_leads.handover_checklist_items i JOIN project_leads.checklist_item_defs d ON d.id=i."definitionId"
 WHERE i."handoverId"=h.id AND i."archivedAt" IS NULL AND i."isComplete" AND d.key='scope_boq_approved' AND d."isActive" AND d."archivedAt" IS NULL;
 SELECT i."completedAt" INTO review_at FROM project_leads.handover_checklist_items i JOIN project_leads.checklist_item_defs d ON d.id=i."definitionId"
 WHERE i."handoverId"=h.id AND i."archivedAt" IS NULL AND i."isComplete" AND d.key='po_checked' AND d."isActive" AND d."archivedAt" IS NULL;
 IF po_checksum IS NULL OR scope_at IS NULL OR review_at IS NULL THEN RETURN NULL; END IF;
 model:=project_leads.handover_procurement_model(k)->'preview';
 IF model IS NULL OR model='null'::jsonb THEN RETURN NULL; END IF;
 source:=jsonb_build_object('model',model,'quoteVersion',q.version,'fx',q."fxSnapshot",'po',jsonb_build_object('id',p.id,'version',p.version,'no',p."poNo",'date',p."poDate",'amount',p.amount::text,'currency',p."currencyCode",'file',p."receivedFileId",'checksum',po_checksum,'objectPath',po_file->'objectPath','sizeBytes',po_file->'sizeBytes','note',p.note,'variance',p."varianceVsQuote"::text),'scopeCompletedAt',extract(epoch FROM scope_at),'reviewCompletedAt',extract(epoch FROM review_at),'reviewedAt',extract(epoch FROM p."verifiedAt"));
 RETURN jsonb_build_object('sourceHash',encode(sha256(convert_to(source::text,'UTF8')),'hex'),'model',model,'quoteId',q.id,'poId',p.id,'handoverId',h.id,'po',po_file);
EXCEPTION WHEN invalid_parameter_value OR invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.handover_verified_artifacts(hid uuid,files jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $pl$
DECLARE entry jsonb; artifact record; result jsonb:='[]'::jsonb; variant text; format text;
BEGIN
 IF jsonb_typeof(files) IS DISTINCT FROM 'array' OR jsonb_array_length(files)<>4 THEN RETURN NULL; END IF;
 IF (SELECT count(DISTINCT concat(value->>'variant',':',value->>'format')) FROM jsonb_array_elements(files))<>4
 OR (SELECT count(DISTINCT value->>'fileId') FROM jsonb_array_elements(files))<>4 THEN RETURN NULL; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(files) LOOP
  variant:=entry->>'variant';format:=entry->>'format';
  IF variant IS NULL OR variant NOT IN ('public','commercial') OR format IS NULL OR format NOT IN ('pdf','xlsx') OR coalesce(entry->>'checksum','')!~'^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT f.id,f."originalName",f.checksum,f."sizeBytes",f."mimeType",f."storageKey" INTO artifact FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" JOIN storage.objects o ON o.bucket_id='project-leads-lead-documents' AND o.name=f."storageKey"
  WHERE a."ownerId"=hid AND a."ownerType"='procurement_'||variant AND a."archivedAt" IS NULL
   AND f.id=(entry->>'fileId')::uuid AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NULL AND f.checksum=entry->>'checksum'
   AND f."sizeBytes" BETWEEN 12 AND 5242880 AND f."storageKey"=concat_ws('/','native_procurement','00000000-0000-4000-8000-000000000001',hid,f.id::text||'.'||format)
   AND o.metadata->>'size'=f."sizeBytes"::text AND lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=f."mimeType"
   AND f."mimeType"=CASE WHEN format='pdf' THEN 'application/pdf' ELSE 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' END
   AND right(lower(f."originalName"),length(format)+1)='.'||format ORDER BY a.id LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  result:=result||jsonb_build_array(jsonb_build_object('fileId',artifact.id,'variant',variant,'format',format,'checksum',artifact.checksum,'filename',artifact."originalName",'sizeBytes',artifact."sizeBytes",'objectPath',artifact."storageKey",'mimeType',artifact."mimeType"));
 END LOOP;
 RETURN result;
EXCEPTION WHEN invalid_text_representation THEN RETURN NULL;
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.handover_current_procurement(k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $pl$
DECLARE h project_leads.handovers%ROWTYPE; source jsonb; manifest jsonb; verified jsonb;
BEGIN
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL;
 IF h."procurementListGeneratedAt" IS NULL THEN RETURN NULL; END IF;
 SELECT diff INTO manifest FROM project_leads.audit_logs WHERE "entityType"='handover' AND "entityId"=h.id AND action='handover.procurement.generated' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 IF manifest->>'schemaVersion' IS DISTINCT FROM '2' OR manifest->>'evidenceContract' IS DISTINCT FROM 'native-integrity-procurement-v1' OR manifest->'malwareScanPerformed' IS DISTINCT FROM 'false'::jsonb
 OR manifest->>'generatedEpoch' IS DISTINCT FROM extract(epoch FROM h."procurementListGeneratedAt")::text THEN RETURN NULL; END IF;
 IF h."completedAt" IS NULL THEN
  source:=project_leads.handover_procurement_source(k);
  IF source IS NULL OR manifest->>'sourceHash' IS DISTINCT FROM source->>'sourceHash' OR manifest->>'poId' IS DISTINCT FROM source->>'poId' OR manifest->>'quoteId' IS DISTINCT FROM source->>'quoteId' THEN RETURN NULL; END IF;
 END IF;
 verified:=project_leads.handover_verified_artifacts(h.id,manifest->'files');
 IF verified IS NULL THEN RETURN NULL; END IF;
 RETURN manifest||jsonb_build_object('files',verified,'generatedAt',h."procurementListGeneratedAt");
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.handover_record_procurement(w uuid,k uuid,expected integer,confirmed boolean,source_hash text,files jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; h project_leads.handovers%ROWTYPE; source jsonb; verified jsonb; stamp timestamptz(3):=clock_timestamp(); receipt jsonb;
BEGIN
 IF confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirm current suppliers before official generation' USING ERRCODE='22023'; END IF;
 l:=project_leads.lock_lead(k,expected);
 IF NOT EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='po_received') THEN RAISE EXCEPTION 'Lead stage changed' USING ERRCODE='PT409'; END IF;
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
 IF h.id IS NULL OR h."completedAt" IS NOT NULL THEN RAISE EXCEPTION 'Handover unavailable' USING ERRCODE='PT409'; END IF;
 PERFORM project_leads.handover_lock_procurement_inputs(k);
 source:=project_leads.handover_procurement_source(k);
 IF source IS NULL OR source_hash IS DISTINCT FROM source->>'sourceHash' THEN RAISE EXCEPTION 'Procurement source changed or prerequisites incomplete' USING ERRCODE='PT409'; END IF;
 IF project_leads.handover_current_procurement(k) IS NOT NULL THEN RAISE EXCEPTION 'Procurement documents are already current' USING ERRCODE='PT409'; END IF;
 verified:=project_leads.handover_verified_artifacts(h.id,files);
 IF verified IS NULL THEN RAISE EXCEPTION 'Four distinct verified native procurement artifacts required' USING ERRCODE='22023'; END IF;
 receipt:=jsonb_build_object('schemaVersion',2,'evidenceContract','native-integrity-procurement-v1','malwareScanPerformed',false,'poEvidence',source->'po','sourceHash',source_hash,'quoteId',source->'quoteId','poId',source->'poId','model',source->'model','files',verified,'generatedEpoch',extract(epoch FROM stamp)::text,'currentSuppliersConfirmed',true);
 PERFORM project_leads.client_audit(actor,'handover.procurement.generated','handover',h.id,receipt);
 UPDATE project_leads.handovers SET "procurementListGeneratedAt"=stamp,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=h.id;
 UPDATE project_leads.handover_checklist_items i SET "isComplete"=true,"completedAt"=stamp,"completedById"=actor,notes='Four PDF/XLSX artifacts generated and byte-verified by the trusted server. Malware scan not performed.',version=i.version+1,"updatedAt"=stamp,"updatedById"=actor
 FROM project_leads.checklist_item_defs d WHERE i."handoverId"=h.id AND i."definitionId"=d.id AND i."archivedAt" IS NULL AND d."isActive" AND d."archivedAt" IS NULL AND d."autoCheckRule"='procurement_list_generated';
 IF NOT FOUND THEN RAISE EXCEPTION 'Procurement checklist item unavailable' USING ERRCODE='PT409'; END IF;
 UPDATE project_leads.leads SET version=expected+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=k;
 RETURN jsonb_build_object('generatedAt',stamp,'leadVersion',expected+1);
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.read_handover_preparation(w uuid,k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); l jsonb; h project_leads.handovers%ROWTYPE;
 commercial boolean:=(c->'actor'->>'commercial')::boolean; locked boolean; editable boolean;
 checklist jsonb; quotes jsonb; orders jsonb; managers jsonb; blockers text[]:=ARRAY[]::text[];
 project jsonb; manager_name text; manager_valid boolean; currencies jsonb; attachments jsonb; generation jsonb; procurement_state jsonb; visible_files jsonb;
BEGIN
 l:=project_leads.read_lead_overview(w,k)->'lead';
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL;
 locked:=l->'stage'->>'key'='handed_over' OR h."completedAt" IS NOT NULL;
 editable:=commercial AND l->'stage'->>'key'='po_received' AND NOT locked;
 SELECT name INTO manager_name FROM project_leads.users WHERE id=h."projectManagerId" AND status='ACTIVE' AND "archivedAt" IS NULL;
 manager_valid:=FOUND;
 generation:=project_leads.handover_current_procurement(k);
 procurement_state:=project_leads.handover_procurement_projection(k,commercial);
 SELECT coalesce(jsonb_agg(jsonb_build_object('format',value->'format','filename',value->'filename','checksum',value->'checksum') ORDER BY value->>'format'),'[]'::jsonb) INTO visible_files
 FROM jsonb_array_elements(coalesce(generation->'files','[]'::jsonb)) WHERE value->>'variant'=CASE WHEN commercial THEN 'commercial' ELSE 'public' END;
 procurement_state:=procurement_state||jsonb_build_object('canGenerate',editable AND generation IS NULL AND project_leads.handover_procurement_source(k) IS NOT NULL,'generation',CASE WHEN generation IS NULL THEN NULL ELSE jsonb_build_object('generatedAt',generation->'generatedAt','documents',visible_files,'malwareScanPerformed',false) END);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id,'reference',q."quoteNo"||'-R'||q.revision,'currencyCode',q."currencyCode",'grandTotal',q."grandTotal"::text) ORDER BY q."createdAt" DESC,q.id),'[]'::jsonb) INTO quotes
 FROM project_leads.quotes q WHERE q."leadId"=k AND q.status='ACCEPTED' AND q."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',o.id,'poNo',o."poNo",'verifiedAt',o."verifiedAt",'quoteId',o."quoteId",'version',o.version,'poDate',o."poDate",'amount',o.amount::text,'currencyCode',o."currencyCode",'varianceVsQuote',o."varianceVsQuote"::text,'note',o.note,
 'attachmentId',(SELECT a.id FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND f.id=o."receivedFileId" AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND project_leads.native_po_file(k,f.id) IS NOT NULL ORDER BY a.id LIMIT 1),
 'reconciled',o."varianceVsQuote" IS NOT NULL AND (o."varianceVsQuote"=0 OR coalesce(btrim(o.note),'')<>'') AND EXISTS(SELECT 1 FROM project_leads.quotes q WHERE q.id=o."quoteId" AND q."leadId"=k AND q.status='ACCEPTED' AND q."archivedAt" IS NULL),
 'documentAssociated',EXISTS(SELECT 1 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND f.id=o."receivedFileId" AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND project_leads.native_po_file(k,f.id) IS NOT NULL)) ORDER BY o."createdAt",o.id),'[]'::jsonb) INTO orders
 FROM project_leads.purchase_orders o WHERE o."leadId"=k AND o."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'key',d.key,'label',d.label,'required',d."isRequired",'autoCheckRule',d."autoCheckRule",
 'complete',coalesce(i."isComplete",false) AND (d."autoCheckRule" IS NULL OR (d."autoCheckRule"='procurement_list_generated' AND generation IS NOT NULL)),
 'completedAt',CASE WHEN i."isComplete" AND (d."autoCheckRule" IS NULL OR (d."autoCheckRule"='procurement_list_generated' AND generation IS NOT NULL)) THEN i."completedAt" END,
 'completedByName',CASE WHEN i."isComplete" AND (d."autoCheckRule" IS NULL OR (d."autoCheckRule"='procurement_list_generated' AND generation IS NOT NULL)) THEN u.name END,'notes',i.notes) ORDER BY d."sortOrder",d.id),'[]'::jsonb) INTO checklist
 FROM project_leads.checklist_item_defs d LEFT JOIN project_leads.handover_checklist_items i ON i."definitionId"=d.id AND i."handoverId"=h.id AND i."archivedAt" IS NULL
 LEFT JOIN project_leads.users u ON u.id=i."completedById" WHERE d."isActive" AND d."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) ORDER BY u.name,u.id),'[]'::jsonb) INTO managers FROM project_leads.users u WHERE commercial AND u.status='ACTIVE' AND u."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('code',x.code,'name',x.name) ORDER BY x.code),'[]'::jsonb) INTO currencies FROM project_leads.currencies x WHERE x."isActive" AND x."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'filename',f."originalName",'fileVersion',a."fileVersion") ORDER BY a."createdAt" DESC,a.id),'[]'::jsonb) INTO attachments
 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE commercial AND a."ownerType"='library_lead' AND a."ownerId"=k AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND project_leads.native_po_file(k,f.id) IS NOT NULL;
 SELECT jsonb_build_object('id',p.id,'code',p."projectCode",'status',p.status) INTO project FROM project_leads.projects p WHERE p."leadId"=k AND p."archivedAt" IS NULL;
 IF NOT locked THEN
  IF l->'stage'->>'key'<>'po_received' THEN blockers:=array_append(blockers,'Lead must be at PO received.'); END IF;
  IF jsonb_array_length(quotes)=0 THEN blockers:=array_append(blockers,'Record an accepted quotation.'); END IF;
  IF jsonb_array_length(orders)<>1 THEN blockers:=array_append(blockers,'Exactly one active purchase order is required.');
  ELSE
   IF orders->0->>'reconciled'<>'true' THEN blockers:=array_append(blockers,'Reconcile the purchase order against an accepted quotation.'); END IF;
   IF orders->0->>'verifiedAt' IS NULL THEN blockers:=array_append(blockers,'Verify the purchase order.'); END IF;
   IF orders->0->>'documentAssociated'<>'true' THEN blockers:=array_append(blockers,'Associate an eligible native purchase order document.'); END IF;
  END IF;
  IF NOT manager_valid THEN blockers:=array_append(blockers,'Assign an active project manager.'); END IF;
  IF jsonb_array_length(checklist)=0 THEN blockers:=array_append(blockers,'Handover checklist definitions are unavailable.'); END IF;
  blockers:=blockers||ARRAY(SELECT value->>'label' FROM jsonb_array_elements(checklist) WHERE value->>'required'='true' AND value->>'complete'='false');
  IF generation IS NULL THEN blockers:=array_append(blockers,'Generate current verified procurement documents.'); END IF;
  IF (SELECT count(*) FROM project_leads.checklist_item_defs WHERE "isActive" AND "archivedAt" IS NULL AND key IN ('scope_boq_approved','po_checked','documents_transferred','procurement_list_issued','kickoff_scheduled','client_informed'))<>6 THEN blockers:=array_append(blockers,'Original six checklist definitions are unavailable.'); END IF;
  IF jsonb_array_length(orders)=1 AND (nullif(btrim(orders->0->>'poNo'),'') IS NULL OR orders->0->>'poDate' IS NULL) THEN blockers:=array_append(blockers,'Enter purchase order number and date.'); END IF;
 END IF;
 RETURN c||jsonb_build_object('contract','project-leads-handover-v1','lead',l,'editable',editable,'locked',locked,
 'handover',CASE WHEN h.id IS NULL THEN NULL ELSE jsonb_build_object('id',h.id,'version',h.version,'managerId',h."projectManagerId",'managerName',manager_name,'completedAt',h."completedAt",'projectCode',h."projectCode") END,
 'quotes',quotes,'orders',orders,'checklist',checklist,'managers',managers,'project',project,'currencies',currencies,'attachments',attachments,'procurement',procurement_state,'canComplete',editable AND cardinality(blockers)=0,'canReopen',locked AND project IS NOT NULL AND c->'actor'->>'role'='admin','blockers',to_jsonb(blockers));
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.write_handover_preparation(w uuid,k uuid,expected integer,op text,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; h project_leads.handovers%ROWTYPE; d project_leads.checklist_item_defs%ROWTYPE;
 p project_leads.purchase_orders%ROWTYPE; q project_leads.quotes%ROWTYPE; project_row project_leads.projects%ROWTYPE; target_stage uuid;
 manager_id uuid; complete boolean; item_notes text; stamp timestamptz:=clock_timestamp(); po_id uuid; file_id uuid; po_number text; po_date date; po_amount numeric; po_currency text; variance numeric; po_note text; quote_changed boolean; reopen_reason text; readiness jsonb; evidence jsonb; source jsonb; assigned_project_code text; documents jsonb; completed_items jsonb; was_existing boolean;
BEGIN
 IF op IS NULL OR op NOT IN ('manager','checklist','order','reopen','complete') OR jsonb_typeof(fields) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid handover operation' USING ERRCODE='22023'; END IF;
 l:=project_leads.lock_lead(k,expected);
 IF op='reopen' THEN
  IF c->'actor'->>'role'<>'admin' THEN RAISE EXCEPTION 'Administrative reopening requires the existing Admin context.' USING ERRCODE='42501'; END IF;
  reopen_reason:=nullif(btrim(fields->>'reason'),'');
  IF fields-ARRAY['reason']<>'{}'::jsonb OR jsonb_typeof(fields->'reason') IS DISTINCT FROM 'string' OR reopen_reason IS NULL OR length(reopen_reason)>2000 THEN RAISE EXCEPTION 'Enter the reason for reopening.' USING ERRCODE='22023'; END IF;
  IF NOT EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') THEN RAISE EXCEPTION 'Handover state changed' USING ERRCODE='PT409'; END IF;
  SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL AND "completedAt" IS NOT NULL FOR UPDATE;
  SELECT * INTO project_row FROM project_leads.projects WHERE "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF h.id IS NULL OR project_row.id IS NULL OR project_row."handoverId" IS DISTINCT FROM h.id OR h."projectCode" IS DISTINCT FROM project_row."projectCode" OR h."projectManagerId" IS NULL THEN RAISE EXCEPTION 'Completed project association unavailable' USING ERRCODE='PT409'; END IF;
  SELECT id INTO target_stage FROM project_leads.stage_definitions WHERE key='po_received' AND "isActive" AND "archivedAt" IS NULL;
  IF target_stage IS NULL THEN RAISE EXCEPTION 'PO received stage unavailable' USING ERRCODE='PT409'; END IF;
  UPDATE project_leads.handovers SET "completedAt"=NULL,"completedById"=NULL,"updatedById"=actor,"updatedAt"=stamp,version=version+1 WHERE id=h.id;
  UPDATE project_leads.leads SET "stageId"=target_stage,version=expected+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=k;
  INSERT INTO project_leads.stage_history(id,"leadId","fromStageId","toStageId","changedById",reason,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,l."stageId",target_stage,actor,'Admin reopened handover: '||reopen_reason,actor,actor,stamp);
  PERFORM project_leads.client_audit(actor,'lead.stage.changed','lead',k,jsonb_build_object('from','handed_over','to','po_received','reason','Admin reopened handover: '||reopen_reason));
  PERFORM project_leads.client_audit(actor,'handover.reopened','handover',h.id,jsonb_build_object('projectId',project_row.id,'projectCode',project_row."projectCode",'reason',reopen_reason,'previousCompletedAt',h."completedAt"));
  INSERT INTO project_leads.notifications(id,"userId",type,"entityType","entityId",channel,payload,"createdById","updatedById","updatedAt")
  SELECT gen_random_uuid(),u.id,'stage','lead',k,'in_app',jsonb_build_object('leadId',k,'projectId',project_row.id,'projectCode',project_row."projectCode",'stage','po_received','event','handover.reopened'),actor,actor,stamp FROM project_leads.users u WHERE u.id=h."projectManagerId" AND u.status='ACTIVE' AND u."archivedAt" IS NULL;
  RETURN project_leads.read_handover_preparation(w,k);
 END IF;
 IF NOT EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='po_received') THEN RAISE EXCEPTION 'Move the lead to PO received before preparing handover.' USING ERRCODE='PT409'; END IF;
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k FOR UPDATE;
 IF FOUND AND (h."archivedAt" IS NOT NULL OR h."completedAt" IS NOT NULL) THEN RAISE EXCEPTION 'Handover is archived or completed.' USING ERRCODE='PT409'; END IF;
 IF op='complete' THEN
  IF fields<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid completion request' USING ERRCODE='22023'; END IF;
  IF h.id IS NULL THEN RAISE EXCEPTION 'Handover is not ready' USING ERRCODE='PT409'; END IF;
  PERFORM project_leads.handover_lock_procurement_inputs(k);
  PERFORM 1 FROM project_leads.users WHERE id=h."projectManagerId" AND status='ACTIVE' AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Assign an active project manager' USING ERRCODE='PT409'; END IF;
  readiness:=project_leads.read_handover_preparation(w,k);
  evidence:=project_leads.handover_current_procurement(k);
  source:=project_leads.handover_procurement_source(k);
  IF readiness->>'canComplete' IS DISTINCT FROM 'true' OR evidence IS NULL OR source IS NULL OR evidence->>'sourceHash' IS DISTINCT FROM source->>'sourceHash' THEN RAISE EXCEPTION 'Handover is not ready: %',readiness->'blockers' USING ERRCODE='PT409'; END IF;
  SELECT * INTO p FROM project_leads.purchase_orders WHERE id=(source->>'poId')::uuid AND "leadId"=k AND "archivedAt" IS NULL;
  SELECT * INTO q FROM project_leads.quotes WHERE id=(source->>'quoteId')::uuid AND "leadId"=k AND status='ACCEPTED' AND "archivedAt" IS NULL;
  IF p.id IS NULL OR q.id IS NULL OR p."quoteId" IS DISTINCT FROM q.id THEN RAISE EXCEPTION 'Procurement source changed' USING ERRCODE='PT409'; END IF;
  SELECT id INTO target_stage FROM project_leads.stage_definitions WHERE key='handed_over' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
  IF target_stage IS NULL THEN RAISE EXCEPTION 'Handed over stage unavailable' USING ERRCODE='PT409'; END IF;
  SELECT * INTO project_row FROM project_leads.projects WHERE "leadId"=k FOR UPDATE;
  was_existing:=FOUND;
  IF was_existing THEN
   IF project_row."archivedAt" IS NOT NULL OR project_row."handoverId" IS DISTINCT FROM h.id OR project_row."projectCode" IS DISTINCT FROM h."projectCode" THEN RAISE EXCEPTION 'Existing project identity requires reconciliation' USING ERRCODE='PT409'; END IF;
   assigned_project_code:=project_row."projectCode";
   UPDATE project_leads.projects SET "purchaseOrderId"=p.id,"projectManagerId"=h."projectManagerId",version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=project_row.id RETURNING * INTO project_row;
  ELSE
   assigned_project_code:=project_leads.handover_next_project_code(stamp);
   IF h."projectCode" IS NOT NULL AND h."projectCode"<>assigned_project_code THEN RAISE EXCEPTION 'Existing handover project code requires reconciliation' USING ERRCODE='PT409'; END IF;
   INSERT INTO project_leads.projects(id,"projectCode","leadId","purchaseOrderId","handoverId","projectManagerId","createdById","updatedById","updatedAt")
   VALUES(gen_random_uuid(),assigned_project_code,k,p.id,h.id,h."projectManagerId",actor,actor,stamp) RETURNING * INTO project_row;
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('attachmentId',a.id,'fileId',f.id,'ownerType',a."ownerType",'checksum',f.checksum) ORDER BY a.id),'[]'::jsonb) INTO documents
  FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND ((a."ownerType"='quote' AND a."ownerId"=q.id AND f."scannedAt" IS NOT NULL) OR (a."ownerType"='library_lead' AND a."ownerId"=k AND f.id=p."receivedFileId" AND project_leads.native_po_file(k,f.id) IS NOT NULL));
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',definition.id,'key',definition.key,'completedAt',i."completedAt",'completedById',i."completedById") ORDER BY definition."sortOrder",definition.id),'[]'::jsonb) INTO completed_items
  FROM project_leads.handover_checklist_items i JOIN project_leads.checklist_item_defs definition ON definition.id=i."definitionId" WHERE i."handoverId"=h.id AND i."archivedAt" IS NULL AND i."isComplete" AND definition."isActive" AND definition."archivedAt" IS NULL;
  UPDATE project_leads.handovers SET "projectCode"=assigned_project_code,"completedAt"=stamp,"completedById"=actor,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=h.id;
  UPDATE project_leads.leads SET "stageId"=target_stage,"projectManagerId"=h."projectManagerId",version=expected+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=k;
  INSERT INTO project_leads.stage_history(id,"leadId","fromStageId","toStageId","changedById",reason,"createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),k,l."stageId",target_stage,actor,'Hand over to execution',actor,actor,stamp);
  PERFORM project_leads.client_audit(actor,'lead.stage.changed','lead',k,jsonb_build_object('from','po_received','to','handed_over','reason','Hand over to execution'));
  PERFORM project_leads.client_audit(actor,'handover.completed','handover',h.id,jsonb_build_object('projectId',project_row.id,'projectCode',assigned_project_code,'leadId',k,'quoteId',q.id,'quoteRevision',q.revision,'quoteVersion',q.version,'poId',p.id,'poVersion',p.version,'poFileId',p."receivedFileId",'projectManagerId',h."projectManagerId",'procurement',jsonb_build_object('quoteId',q.id,'poId',p.id,'sourceHash',source->'sourceHash','generatedAt',evidence->'generatedAt','boq',source->'model'->'rows','documents',evidence->'files'),'documents',documents,'checklist',completed_items,'completedAt',stamp,'recompletion',was_existing));
  INSERT INTO project_leads.notifications(id,"userId",type,"entityType","entityId",channel,payload,"createdById","updatedById","updatedAt")
  SELECT gen_random_uuid(),u.id,'stage','lead',k,'in_app',jsonb_build_object('leadId',k,'projectId',project_row.id,'projectCode',assigned_project_code,'stage','handed_over','event','handover.completed'),actor,actor,stamp
  FROM project_leads.users u WHERE u.status='ACTIVE' AND u."archivedAt" IS NULL AND (u.id=h."projectManagerId" OR EXISTS(SELECT 1 FROM project_leads.lead_assignees a WHERE a."leadId"=k AND a."userId"=u.id AND a."archivedAt" IS NULL));
  RETURN project_leads.read_handover_preparation(w,k);
 END IF;
 IF h.id IS NULL THEN
  INSERT INTO project_leads.handovers(id,"leadId","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,actor,actor,stamp) RETURNING * INTO h;
 END IF;
 INSERT INTO project_leads.handover_checklist_items(id,"handoverId","definitionId","createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),h.id,id,actor,actor,stamp FROM project_leads.checklist_item_defs WHERE "isActive" AND "archivedAt" IS NULL ON CONFLICT("handoverId","definitionId") DO NOTHING;
 IF op='order' THEN
  IF fields-ARRAY['id','version','quoteId','poNo','poDate','amount','currencyCode','attachmentId','note']<>'{}'::jsonb
  OR EXISTS(SELECT 1 FROM jsonb_each(fields) f WHERE f.key<>'version' AND jsonb_typeof(f.value) NOT IN ('string','null'))
  OR coalesce(fields->>'amount','')!~'^[0-9]{1,14}(\.[0-9]{1,4})?$'
  OR coalesce(fields->>'poDate','')!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid purchase order fields' USING ERRCODE='22023'; END IF;
  po_id:=nullif(fields->>'id','')::uuid;po_number:=nullif(btrim(fields->>'poNo'),'');po_date:=(fields->>'poDate')::date;
  po_amount:=(fields->>'amount')::numeric;po_currency:=fields->>'currencyCode';po_note:=nullif(btrim(fields->>'note'),'');
  IF po_number IS NULL OR length(po_number)>100 OR length(po_note)>4000 OR to_char(po_date,'YYYY-MM-DD')<>fields->>'poDate'
   OR NOT EXISTS(SELECT 1 FROM project_leads.currencies currency WHERE currency.code=po_currency AND currency."isActive" AND currency."archivedAt" IS NULL) THEN RAISE EXCEPTION 'Valid PO number, date and active currency required' USING ERRCODE='22023'; END IF;
  SELECT * INTO q FROM project_leads.quotes WHERE id=(fields->>'quoteId')::uuid AND "leadId"=k AND status='ACCEPTED' AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Select an accepted quotation for this lead' USING ERRCODE='22023'; END IF;
  variance:=project_leads.handover_po_variance(po_amount,q."grandTotal",po_currency,q."currencyCode",q."fxSnapshot");
  IF variance<>0 AND po_note IS NULL THEN RAISE EXCEPTION 'A variance note is required for a nonzero difference' USING ERRCODE='22023'; END IF;
  IF nullif(fields->>'attachmentId','') IS NOT NULL THEN
   SELECT f.id INTO file_id FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a.id=(fields->>'attachmentId')::uuid AND a."ownerType"='library_lead' AND a."ownerId"=k AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND project_leads.native_po_file(k,f.id) IS NOT NULL FOR SHARE OF a,f;
   IF NOT FOUND THEN RAISE EXCEPTION 'Select a native purchase order document from this lead' USING ERRCODE='22023'; END IF;
  END IF;
  IF po_id IS NULL THEN
   IF fields->>'version' IS NOT NULL OR EXISTS(SELECT 1 FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'An active purchase order already exists or version is invalid' USING ERRCODE='PT409'; END IF;
   po_id:=gen_random_uuid();quote_changed:=false;
   INSERT INTO project_leads.purchase_orders(id,"leadId","quoteId","poNo","poDate",amount,"currencyCode","receivedFileId","varianceVsQuote",note,"createdById","updatedById","updatedAt")
   VALUES(po_id,k,q.id,po_number,po_date,po_amount,po_currency,file_id,variance,po_note,actor,actor,stamp);
  ELSE
   IF jsonb_typeof(fields->'version') IS DISTINCT FROM 'number' OR coalesce(fields->>'version','')!~'^[1-9][0-9]{0,9}$' THEN RAISE EXCEPTION 'Purchase order version required' USING ERRCODE='22023'; END IF;
   SELECT * INTO p FROM project_leads.purchase_orders WHERE id=po_id AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
   IF NOT FOUND OR p.version IS DISTINCT FROM (fields->>'version')::integer THEN RAISE EXCEPTION 'Purchase order changed. Reload.' USING ERRCODE='PT409'; END IF;
   quote_changed:=p."quoteId" IS DISTINCT FROM q.id;
   UPDATE project_leads.purchase_orders SET "quoteId"=q.id,"poNo"=po_number,"poDate"=po_date,amount=po_amount,"currencyCode"=po_currency,"receivedFileId"=file_id,"varianceVsQuote"=variance,note=po_note,"verifiedAt"=NULL,"verifiedById"=NULL,version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=po_id;
  END IF;
  PERFORM project_leads.handover_invalidate(h.id,actor,'purchase order saved',quote_changed,stamp);
  UPDATE project_leads.handover_checklist_items i SET "isComplete"=false,"completedById"=NULL,"completedAt"=NULL,version=i.version+1,"updatedById"=actor,"updatedAt"=stamp
  FROM project_leads.checklist_item_defs definition WHERE i."handoverId"=h.id AND i."definitionId"=definition.id AND i."archivedAt" IS NULL AND i."isComplete" AND definition.key IN ('po_checked','documents_transferred','procurement_list_issued');
  UPDATE project_leads.handovers SET "procurementListGeneratedAt"=NULL,version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=h.id;
  PERFORM project_leads.client_audit(actor,CASE WHEN p.id IS NULL THEN 'handover.po.created' ELSE 'handover.po.updated' END,'purchase_order',po_id,jsonb_build_object('leadId',k,'quoteId',q.id,'poNo',po_number,'amount',po_amount::text,'currencyCode',po_currency,'convertedAmount',(q."grandTotal"+variance)::text,'variance',variance::text,'receivedFileId',file_id,'note',po_note));
 ELSIF op='manager' THEN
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
  IF NOT complete AND d.key IN ('scope_boq_approved','po_checked') THEN PERFORM project_leads.handover_invalidate(h.id,actor,'approval or review withdrawn',false,stamp); END IF;
  IF d.key='po_checked' THEN
   IF (SELECT count(*) FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL)<>1 THEN RAISE EXCEPTION 'Record exactly one reconciled purchase order first.' USING ERRCODE='22023'; END IF;
   SELECT * INTO p FROM project_leads.purchase_orders WHERE "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
   IF p."varianceVsQuote" IS NULL OR p."receivedFileId" IS NULL OR (complete AND ((p."varianceVsQuote"<>0 AND coalesce(btrim(p.note),'')='') OR NOT EXISTS(SELECT 1 FROM project_leads.quotes accepted_quote WHERE accepted_quote.id=p."quoteId" AND accepted_quote."leadId"=k AND accepted_quote.status='ACCEPTED' AND accepted_quote."archivedAt" IS NULL) OR NOT EXISTS(SELECT 1 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND f.id=p."receivedFileId" AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND project_leads.native_po_file(k,f.id) IS NOT NULL))) THEN RAISE EXCEPTION 'Record and reconcile an eligible purchase order document first.' USING ERRCODE='22023'; END IF;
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


-- Only trusted server DB connections may call these functions. The verified
-- JWT identity is bound by the server in transaction-local request.jwt.claims.
CREATE FUNCTION project_leads.native_procurement_prepare(w uuid,k uuid,expected integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); source jsonb;
BEGIN
 IF expected IS NULL OR expected<1 OR NOT EXISTS(SELECT 1 FROM project_leads.leads l JOIN project_leads.stage_definitions s ON s.id=l."stageId" WHERE l.id=k AND l.version=expected AND l."archivedAt" IS NULL AND s.key='po_received') THEN RAISE EXCEPTION 'Lead changed or not ready' USING ERRCODE='PT409'; END IF;
 IF project_leads.handover_current_procurement(k) IS NOT NULL THEN RAISE EXCEPTION 'Procurement documents already current' USING ERRCODE='PT409'; END IF;
 source:=project_leads.handover_procurement_source(k);
 IF source IS NULL THEN RAISE EXCEPTION 'Approved procurement source unavailable' USING ERRCODE='PT409'; END IF;
 RETURN source;
END $pl$;

CREATE FUNCTION project_leads.native_procurement_register(w uuid,k uuid,expected integer,receipt jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid; source jsonb; hid uuid; entry jsonb; fid uuid; path text; mime text; bytes bigint; version_no integer; files jsonb:='[]'; stamp timestamptz:=clock_timestamp();
BEGIN
 IF jsonb_typeof(receipt) IS DISTINCT FROM 'object' OR receipt-ARRAY['sourceHash','po','artifacts','malwareScanPerformed']<>'{}'::jsonb OR receipt->'malwareScanPerformed' IS DISTINCT FROM 'false'::jsonb OR jsonb_typeof(receipt->'artifacts') IS DISTINCT FROM 'array' OR jsonb_array_length(receipt->'artifacts')<>4 THEN RAISE EXCEPTION 'Invalid native generation receipt' USING ERRCODE='22023'; END IF;
 PERFORM project_leads.lock_lead(k,expected);
 PERFORM project_leads.handover_lock_procurement_inputs(k);
 source:=project_leads.native_procurement_prepare(w,k,expected);hid:=(source->>'handoverId')::uuid;
 IF receipt->>'sourceHash' IS DISTINCT FROM source->>'sourceHash' OR receipt->'po' IS DISTINCT FROM jsonb_build_object('fileId',source->'po'->'fileId','checksum',source->'po'->'checksum','sizeBytes',source->'po'->'sizeBytes') THEN RAISE EXCEPTION 'Verified PO or procurement source changed' USING ERRCODE='PT409'; END IF;
 FOR entry IN SELECT value FROM jsonb_array_elements(receipt->'artifacts') LOOP
  IF entry->>'variant' NOT IN ('public','commercial') OR entry->>'format' NOT IN ('pdf','xlsx') OR coalesce(entry->>'checksum','')!~'^[0-9a-f]{64}$' OR coalesce(entry->>'sizeBytes','')!~'^[0-9]{2,7}$' OR coalesce(entry->>'filename','')!~'^[a-zA-Z0-9._-]+$' OR length(entry->>'filename')>255 THEN RAISE EXCEPTION 'Invalid artifact metadata' USING ERRCODE='22023'; END IF;
  fid:=(entry->>'fileId')::uuid;bytes:=(entry->>'sizeBytes')::bigint;path:=concat_ws('/','native_procurement',w,hid,fid::text||'.'||(entry->>'format'));
  mime:=CASE WHEN entry->>'format'='pdf' THEN 'application/pdf' ELSE 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' END;
  IF fid IS NULL OR bytes NOT BETWEEN 12 AND 5242880 OR path IS DISTINCT FROM entry->>'objectPath' OR mime IS DISTINCT FROM entry->>'mimeType'
   OR NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='project-leads-lead-documents' AND o.name=path AND o.metadata->>'size'=bytes::text AND lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=mime) THEN RAISE EXCEPTION 'Persisted native artifact required' USING ERRCODE='22023'; END IF;
  SELECT coalesce(max(a."fileVersion"),0)+1 INTO version_no FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='procurement_'||(entry->>'variant') AND a."ownerId"=hid AND f."originalName"=entry->>'filename';
  INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,status,"scannedAt","uploadedById","createdById","updatedById","updatedAt")
  VALUES(fid,path,entry->>'filename',mime,bytes,entry->>'checksum','READY',NULL,actor,actor,actor,stamp);
  INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId","fileVersion","uploadedById","createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),'procurement_'||(entry->>'variant'),hid,fid,version_no,actor,actor,actor,stamp);
  files:=files||jsonb_build_array(jsonb_build_object('fileId',fid,'variant',entry->>'variant','format',entry->>'format','checksum',entry->>'checksum'));
 END LOOP;
 PERFORM project_leads.handover_record_procurement(w,k,expected,true,source->>'sourceHash',files);
 RETURN project_leads.read_handover_preparation(w,k);
END $pl$;

CREATE FUNCTION project_leads.native_procurement_download(w uuid,k uuid,format text) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); manifest jsonb; artifact jsonb;
BEGIN
 IF format IS NULL OR format NOT IN ('pdf','xlsx') THEN RAISE EXCEPTION 'Invalid artifact format' USING ERRCODE='22023'; END IF;
 manifest:=project_leads.handover_current_procurement(k);
 SELECT value INTO artifact FROM jsonb_array_elements(manifest->'files') WHERE value->>'format'=format AND value->>'variant'=CASE WHEN (c->'actor'->>'commercial')::boolean THEN 'commercial' ELSE 'public' END;
 IF artifact IS NULL THEN RAISE EXCEPTION 'Current procurement artifact unavailable' USING ERRCODE='PT404'; END IF;
 RETURN artifact;
END $pl$;
REVOKE ALL ON FUNCTION project_leads.native_procurement_prepare(uuid,uuid,integer),project_leads.native_procurement_register(uuid,uuid,integer,jsonb),project_leads.native_procurement_download(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
