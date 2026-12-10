-- CP-PL-PDE-COMPLETION-02 M2. Inactive candidate; existing RFQ tables only.
BEGIN;
-- Private projection: callers must establish the existing signed commercial context.
CREATE FUNCTION project_leads.rfq_projection(k uuid,detail boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT to_jsonb(r)||jsonb_build_object(
 'lead',jsonb_build_object('id',l.id,'name',l.name,'leadNo',l."leadNo",'version',l.version),
 'supplier',jsonb_build_object('id',s.id,'name',s.name,'status',s.status),
 'lineCount',(SELECT count(*) FROM project_leads.rfq_lines x WHERE x."rfqId"=r.id AND x."archivedAt" IS NULL),
 'overdue',coalesce(r.status='SENT' AND r."replyDueDate"<current_date,false)
 )||CASE WHEN detail THEN jsonb_build_object(
 'lines',(SELECT coalesce(jsonb_agg((to_jsonb(x)-'quantity'-'quotedPrice')||jsonb_build_object('quantity',trim_scale(x.quantity)::text,'quotedPrice',trim_scale(x."quotedPrice")::text) ORDER BY x."createdAt",x.id),'[]') FROM project_leads.rfq_lines x WHERE x."rfqId"=r.id AND x."archivedAt" IS NULL),
 'sourceVersions',coalesce((SELECT a.diff->'sourceVersions' FROM project_leads.audit_logs a WHERE a."entityType"='rfq' AND a."entityId"=r.id AND a.action='rfq.draft.saved' AND a."archivedAt" IS NULL ORDER BY (a.diff->>'rfqVersion')::integer DESC NULLS LAST,a."createdAt" DESC,a.id DESC LIMIT 1),'{}'),
 'history',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'action',a.action,'actorId',a."actorId",'createdAt',a."createdAt",'diff',a.diff) ORDER BY a."createdAt",a.id),'[]') FROM project_leads.audit_logs a WHERE a."entityType"='rfq' AND a."entityId"=r.id AND a."archivedAt" IS NULL)
 ) ELSE '{}'::jsonb END
 FROM project_leads.rfqs r JOIN project_leads.leads l ON l.id=r."leadId" JOIN project_leads.suppliers s ON s.id=r."supplierId"
 WHERE r.id=k AND r."archivedAt" IS NULL AND l."archivedAt" IS NULL
$pl$;

CREATE FUNCTION project_leads.rfq_read(w uuid,k uuid,lead_id uuid,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); result jsonb; items jsonb; total integer;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN RAISE EXCEPTION 'Invalid RFQ page' USING ERRCODE='22023';END IF;
 IF k IS NOT NULL THEN
  result:=project_leads.rfq_projection(k,true);
  IF result IS NULL OR (lead_id IS NOT NULL AND result->>'leadId'<>lead_id::text) THEN RAISE EXCEPTION 'RFQ unavailable' USING ERRCODE='PT404';END IF;
  RETURN c||jsonb_build_object('contract','project-leads-rfq-v1','record',result);
 END IF;
 SELECT count(*) INTO total FROM project_leads.rfqs r JOIN project_leads.leads l ON l.id=r."leadId" WHERE r."archivedAt" IS NULL AND l."archivedAt" IS NULL AND (lead_id IS NULL OR r."leadId"=lead_id);
 SELECT coalesce(jsonb_agg(project_leads.rfq_projection(p.id,false) ORDER BY p."createdAt" DESC,p.id),'[]') INTO items
 FROM (SELECT r.id,r."createdAt" FROM project_leads.rfqs r JOIN project_leads.leads l ON l.id=r."leadId" WHERE r."archivedAt" IS NULL AND l."archivedAt" IS NULL AND (lead_id IS NULL OR r."leadId"=lead_id) ORDER BY r."createdAt" DESC,r.id LIMIT n OFFSET o) p;
 RETURN c||jsonb_build_object('contract','project-leads-rfq-v1','items',items,'count',total,'limit',n,'offset',o);
END $pl$;

-- Keep the original one-supplier-per-RFQ design. Only RFQ rows and their audit history change.
CREATE FUNCTION project_leads.rfq_write(w uuid,op text,lead_id uuid,lead_version integer,k uuid,expected integer,supplier_ids uuid[],line_ids uuid[],due date,currency text,notes text,request_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor_id uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; r project_leads.rfqs%ROWTYPE; supplier_id uuid; rfq_id uuid;
 created_ids uuid[]:='{}'; source_versions jsonb; snapshots jsonb:='[]'; stamp timestamptz;
 action_key text; audit_data jsonb; line_count integer; supplier_count integer; result jsonb;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF op IS NULL OR op NOT IN ('create','update','issue','cancel') OR lead_id IS NULL THEN RAISE EXCEPTION 'Invalid RFQ operation' USING ERRCODE='22023';END IF;
 -- Same lead lock order as native BOQ mutations; lock RFQ only after its lead.
 SELECT * INTO l FROM project_leads.leads WHERE id=lead_id AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404';END IF;
 IF op='create' THEN
  IF k IS NOT NULL OR expected IS NOT NULL OR request_id IS NULL THEN RAISE EXCEPTION 'Invalid RFQ creation identity' USING ERRCODE='22023';END IF;
 ELSE
  IF k IS NULL OR expected IS NULL OR expected<1 OR request_id IS NOT NULL THEN RAISE EXCEPTION 'Invalid RFQ revision' USING ERRCODE='22023';END IF;
  SELECT * INTO r FROM project_leads.rfqs WHERE id=k AND "leadId"=lead_id AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RFQ unavailable' USING ERRCODE='PT404';END IF;
  IF r.version<>expected OR (op IN ('update','issue') AND r.status<>'DRAFT') OR (op='cancel' AND r.status NOT IN ('DRAFT','SENT','REPLIED')) THEN RAISE EXCEPTION 'RFQ version or lifecycle changed' USING ERRCODE='PT409';END IF;
 END IF;
 stamp:=clock_timestamp();
 IF op IN ('create','update') THEN
  IF lead_version IS NULL OR lead_version<>l.version THEN RAISE EXCEPTION 'BOQ changed. Reload source items.' USING ERRCODE='PT409';END IF;
  IF coalesce(cardinality(supplier_ids),0) NOT BETWEEN 1 AND 100 OR array_position(supplier_ids,NULL) IS NOT NULL OR (op='update' AND cardinality(supplier_ids)<>1)
  OR coalesce(cardinality(line_ids),0) NOT BETWEEN 1 AND 200 OR array_position(line_ids,NULL) IS NOT NULL
  OR (SELECT count(DISTINCT x) FROM unnest(supplier_ids) x)<>cardinality(supplier_ids)
  OR (SELECT count(DISTINCT x) FROM unnest(line_ids) x)<>cardinality(line_ids)
  OR length(coalesce(notes,''))>10000 THEN RAISE EXCEPTION 'Select distinct suppliers and 1 to 200 distinct BOQ items' USING ERRCODE='22023';END IF;
  currency:=nullif(upper(btrim(currency)),'');
  IF currency IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.currencies WHERE code=currency AND "isActive" AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Unknown currency' USING ERRCODE='22023';END IF;
  -- Lock selected suppliers in a deterministic order; archive/status changes cannot race a draft.
  PERFORM id FROM project_leads.suppliers WHERE id=ANY(supplier_ids) AND status='active' AND "archivedAt" IS NULL ORDER BY id FOR SHARE;
  GET DIAGNOSTICS supplier_count=ROW_COUNT;
  IF supplier_count<>cardinality(supplier_ids) THEN RAISE EXCEPTION 'Supplier unavailable' USING ERRCODE='22023';END IF;
  SELECT count(*),jsonb_object_agg(b.id::text,b.version) INTO line_count,source_versions FROM project_leads.boq_lines b WHERE b.id=ANY(line_ids) AND b."leadId"=lead_id AND b."archivedAt" IS NULL;
  IF line_count<>cardinality(line_ids) THEN RAISE EXCEPTION 'Selected BOQ item unavailable' USING ERRCODE='22023';END IF;
  IF op='create' THEN
   -- Request identity prevents duplicate retries, including concurrent repeats.
   INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
   VALUES(request_id,actor_id,'rfq.batch.created','lead',lead_id,'{}',stamp,stamp) ON CONFLICT(id) DO NOTHING;
   IF NOT FOUND THEN RAISE EXCEPTION 'RFQ request already used. Reload registry.' USING ERRCODE='PT409';END IF;
  END IF;
  FOREACH supplier_id IN ARRAY supplier_ids LOOP
   IF op='create' THEN
    rfq_id:=gen_random_uuid();
    INSERT INTO project_leads.rfqs(id,"leadId","supplierId","rfqNo","replyDueDate","currencyRequestedCode",notes,"createdById","updatedById","createdAt","updatedAt")
    VALUES(rfq_id,lead_id,supplier_id,'RFQ-'||rfq_id::text,due,currency,notes,actor_id,actor_id,stamp,stamp);
   ELSE
    rfq_id:=k;
    UPDATE project_leads.rfqs SET "supplierId"=supplier_id,"replyDueDate"=due,"currencyRequestedCode"=currency,notes=rfq_write.notes,version=version+1,"updatedById"=actor_id,"updatedAt"=stamp WHERE id=k;
    UPDATE project_leads.rfq_lines SET "archivedAt"=stamp,version=version+1,"updatedById"=actor_id,"updatedAt"=stamp WHERE "rfqId"=k AND "archivedAt" IS NULL;
   END IF;
   INSERT INTO project_leads.rfq_lines(id,"rfqId","boqLineId",description,quantity,unit,note,"createdById","updatedById","createdAt","updatedAt")
   SELECT gen_random_uuid(),rfq_id,b.id,b.description,b.quantity,u.code,b.note,actor_id,actor_id,stamp,stamp
   FROM project_leads.boq_lines b JOIN project_leads.units u ON u.id=b."unitId" WHERE b.id=ANY(line_ids) ORDER BY b.position,b.id;
   INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
   VALUES(gen_random_uuid(),actor_id,'rfq.draft.saved','rfq',rfq_id,jsonb_build_object('rfqVersion',CASE WHEN op='create' THEN 1 ELSE expected+1 END,'leadVersion',lead_version,'supplierId',supplier_id,'sourceVersions',source_versions,'replyDueDate',due,'currencyRequestedCode',currency,'notes',notes),stamp,stamp);
   created_ids:=array_append(created_ids,rfq_id);
  END LOOP;
  IF op='create' THEN
   UPDATE project_leads.audit_logs SET diff=jsonb_build_object('rfqIds',created_ids,'supplierIds',supplier_ids,'lineIds',line_ids,'leadVersion',lead_version) WHERE id=request_id;
  END IF;
 ELSE
  IF lead_version IS NOT NULL OR supplier_ids IS NOT NULL OR line_ids IS NOT NULL OR due IS NOT NULL OR currency IS NOT NULL OR notes IS NOT NULL THEN RAISE EXCEPTION 'Unexpected lifecycle fields' USING ERRCODE='22023';END IF;
  IF op='issue' THEN
   IF r."replyDueDate" IS NULL THEN RAISE EXCEPTION 'Record the reply due date before issuance' USING ERRCODE='22023';END IF;
   PERFORM id FROM project_leads.suppliers WHERE id=r."supplierId" AND status='active' AND "archivedAt" IS NULL FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Supplier unavailable' USING ERRCODE='22023';END IF;
   UPDATE project_leads.rfqs SET status='SENT',"sentAt"=stamp,"sentById"=actor_id,version=version+1,"updatedById"=actor_id,"updatedAt"=stamp WHERE id=k;
   action_key:='rfq.sent.manual';audit_data:=jsonb_build_object('status','SENT','transport','manual','rfqVersion',expected+1);
  ELSE
   UPDATE project_leads.rfqs SET status='CANCELLED',version=version+1,"updatedById"=actor_id,"updatedAt"=stamp WHERE id=k;
   action_key:='rfq.cancelled';audit_data:=jsonb_build_object('status','CANCELLED','previousStatus',r.status,'rfqVersion',expected+1);
  END IF;
  INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
  VALUES(gen_random_uuid(),actor_id,action_key,'rfq',k,audit_data,stamp,stamp);
  created_ids:=ARRAY[k];
 END IF;
 FOREACH rfq_id IN ARRAY created_ids LOOP
  result:=project_leads.rfq_projection(rfq_id,true);
  snapshots:=snapshots||jsonb_build_array(result);
 END LOOP;
 RETURN c||jsonb_build_object('contract','project-leads-rfq-write-v1','operation',op,'records',snapshots,'requestId',request_id);
END $pl$;

CREATE FUNCTION public.project_leads_rfq_v1(p_workspace_id uuid,p_id uuid DEFAULT NULL,p_lead_id uuid DEFAULT NULL,p_limit integer DEFAULT 25,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.rfq_read(p_workspace_id,p_id,p_lead_id,p_limit,p_offset) $pl$;
CREATE FUNCTION public.project_leads_rfq_write_v1(p_workspace_id uuid,p_operation text,p_lead_id uuid,p_lead_version integer DEFAULT NULL,p_id uuid DEFAULT NULL,p_expected_version integer DEFAULT NULL,p_supplier_ids uuid[] DEFAULT NULL,p_line_ids uuid[] DEFAULT NULL,p_reply_due_date date DEFAULT NULL,p_currency text DEFAULT NULL,p_notes text DEFAULT NULL,p_request_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.rfq_write(p_workspace_id,p_operation,p_lead_id,p_lead_version,p_id,p_expected_version,p_supplier_ids,p_line_ids,p_reply_due_date,p_currency,p_notes,p_request_id) $pl$;
REVOKE ALL ON FUNCTION project_leads.rfq_projection(uuid,boolean),project_leads.rfq_read(uuid,uuid,uuid,integer,integer),project_leads.rfq_write(uuid,text,uuid,integer,uuid,integer,uuid[],uuid[],date,text,text,uuid),public.project_leads_rfq_v1(uuid,uuid,uuid,integer,integer),public.project_leads_rfq_write_v1(uuid,text,uuid,integer,uuid,integer,uuid[],uuid[],date,text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.rfq_read(uuid,uuid,uuid,integer,integer),project_leads.rfq_write(uuid,text,uuid,integer,uuid,integer,uuid[],uuid[],date,text,text,uuid),public.project_leads_rfq_v1(uuid,uuid,uuid,integer,integer),public.project_leads_rfq_write_v1(uuid,text,uuid,integer,uuid,integer,uuid[],uuid[],date,text,text,uuid) TO authenticated;
COMMIT;
