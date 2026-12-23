-- M6.1 inactive candidate. Preview and commit share authoritative validation.
-- No production registration, catalog mutation, new tables or existing RPC replacements.
BEGIN;
CREATE FUNCTION project_leads.rfq_apply(w uuid,k uuid,expected integer,op text,selection jsonb,preview_fingerprint text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor_id uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; h project_leads.handovers%ROWTYPE; pick record; target project_leads.boq_lines%ROWTYPE;
 comparison jsonb; quote_data jsonb; offer jsonb; proposed jsonb:='[]'::jsonb; preview jsonb; fingerprint text;
 rfq_ids uuid[]; line_ids uuid[]; selected_count integer; changed integer; stamp timestamptz; audit_stamp timestamptz;
 latest jsonb; dates jsonb; snapshot jsonb; receipt uuid:=gen_random_uuid();
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR expected IS NULL OR expected<1 OR op IS NULL OR op NOT IN ('preview','apply') OR selection IS NULL OR jsonb_typeof(selection)<>'array'
 OR (op='preview' AND preview_fingerprint IS NOT NULL) OR (op='apply' AND (preview_fingerprint IS NULL OR preview_fingerprint !~ '^[0-9a-f]{32}$')) THEN
  RAISE EXCEPTION 'Invalid RFQ application request' USING ERRCODE='22023'; END IF;
 selected_count:=jsonb_array_length(selection);
 IF selected_count NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Select 1 to 200 offers' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(selection) e WHERE jsonb_typeof(e)<>'object') THEN
  RAISE EXCEPTION 'Invalid selected offer' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(selection) e WHERE
  NOT (e ?& ARRAY['rfqId','rfqVersion','quotationLineId','quotationLineVersion','boqLineId','boqVersion'])
  OR (SELECT count(*) FROM jsonb_object_keys(e))<>6
  OR EXISTS(SELECT 1 FROM jsonb_each(e) f WHERE
   (f.key IN ('rfqId','quotationLineId','boqLineId') AND (jsonb_typeof(f.value)<>'string' OR f.value#>>'{}' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
   OR (f.key IN ('rfqVersion','quotationLineVersion','boqVersion') AND (jsonb_typeof(f.value)<>'number' OR f.value#>>'{}' !~ '^[1-9][0-9]{0,9}$')))) THEN
  RAISE EXCEPTION 'Invalid selected offer identity or revision' USING ERRCODE='22023'; END IF;
 SELECT array_agg(DISTINCT (e->>'rfqId')::uuid ORDER BY (e->>'rfqId')::uuid),array_agg(DISTINCT (e->>'boqLineId')::uuid ORDER BY (e->>'boqLineId')::uuid)
 INTO rfq_ids,line_ids FROM jsonb_array_elements(selection) e;
 IF cardinality(line_ids)<>selected_count OR cardinality(rfq_ids)>50 OR
  (SELECT count(DISTINCT (e->>'quotationLineId')::uuid) FROM jsonb_array_elements(selection) e)<>selected_count THEN
  RAISE EXCEPTION 'Select one distinct offer per BOQ item and at most 50 RFQs' USING ERRCODE='22023'; END IF;
 -- All existing BOQ/RFQ writers lock the lead first. The preview itself performs no writes.
 IF op='apply' THEN
  SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 ELSE
  SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF l.version<>expected THEN RAISE EXCEPTION 'The BOQ or lead changed. Reload before applying.' USING ERRCODE='PT409'; END IF;
 IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Handover is completed. Reopen it before changing BOQ.' USING ERRCODE='PT409'; END IF;
 IF op='apply' THEN
  PERFORM r.id FROM project_leads.rfqs r WHERE r.id=ANY(rfq_ids) AND r."leadId"=k ORDER BY r.id FOR UPDATE;
  PERFORM b.id FROM project_leads.boq_lines b WHERE b.id=ANY(line_ids) AND b."leadId"=k ORDER BY b.id FOR UPDATE;
  PERFORM ccy.code FROM project_leads.currencies ccy WHERE EXISTS(SELECT 1 FROM project_leads.rfq_lines x WHERE x."rfqId"=ANY(rfq_ids) AND x."boqLineId"=ANY(line_ids) AND x."quotedCurrencyCode"=ccy.code AND x."archivedAt" IS NULL) ORDER BY ccy.code FOR SHARE;
 END IF;
 comparison:=project_leads.rfq_compare(w,k,rfq_ids,line_ids);
 FOR pick IN SELECT * FROM jsonb_to_recordset(selection) AS x("rfqId" uuid,"rfqVersion" integer,"quotationLineId" uuid,"quotationLineVersion" integer,"boqLineId" uuid,"boqVersion" integer) ORDER BY x."boqLineId" LOOP
  SELECT q INTO quote_data FROM jsonb_array_elements(comparison->'quotations') q WHERE (q->>'rfqId')::uuid=pick."rfqId";
  SELECT o INTO offer FROM jsonb_array_elements(quote_data->'lines') o WHERE (o->>'boqLineId')::uuid=pick."boqLineId";
  IF quote_data IS NULL OR offer IS NULL OR offer->>'state' IS DISTINCT FROM 'READY'
   OR (quote_data->>'rfqVersion')::integer IS DISTINCT FROM pick."rfqVersion"
   OR (offer->>'quotationLineId')::uuid IS DISTINCT FROM pick."quotationLineId"
   OR (offer->>'quotationLineVersion')::integer IS DISTINCT FROM pick."quotationLineVersion"
   OR (offer->>'boqVersion')::integer IS DISTINCT FROM pick."boqVersion" THEN
   RAISE EXCEPTION 'Selected quotation is incomplete, non-comparable or changed. Refresh comparison.' USING ERRCODE='PT409'; END IF;
  SELECT * INTO target FROM project_leads.boq_lines WHERE id=pick."boqLineId" AND "leadId"=k AND "archivedAt" IS NULL;
  IF NOT FOUND OR target.version<>pick."boqVersion" THEN RAISE EXCEPTION 'Selected BOQ item changed' USING ERRCODE='PT409'; END IF;
  proposed:=proposed||jsonb_build_array(offer||jsonb_build_object('rfqId',pick."rfqId",'rfqVersion',pick."rfqVersion",'rfqNo',quote_data->'rfqNo',
   'supplierId',quote_data->'supplierId','supplier',quote_data->'supplier','currentBuyingPrice',trim_scale(target."buyingPrice")::text,
   'currentBuyingCurrencyCode',target."buyingCurrencyCode",'currentSupplierId',target."supplierId"));
 END LOOP;
 preview:=jsonb_build_object('leadId',k,'leadVersion',expected,'currencyCode',comparison->'currencyCode','calculationDate',comparison->'calculationDate','offers',proposed,'syncCatalog',false);
 fingerprint:=md5(preview::text);
 IF op='preview' THEN RETURN c||preview||jsonb_build_object('contract','project-leads-rfq-apply-v1','operation','preview','fingerprint',fingerprint); END IF;
 IF fingerprint<>preview_fingerprint THEN RAISE EXCEPTION 'Quotation application preview changed. Review again.' USING ERRCODE='PT409'; END IF;
 stamp:=clock_timestamp();
 SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO dates FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
 FOR offer IN SELECT value FROM jsonb_array_elements(proposed) LOOP
  UPDATE project_leads.boq_lines SET "buyingPrice"=(offer->>'quotedPrice')::numeric,"buyingCurrencyCode"=offer->>'quotedCurrencyCode',
   "supplierId"=(offer->>'supplierId')::uuid,"priceStatus"='PRICED',version=version+1,"updatedAt"=stamp,"updatedById"=actor_id
   WHERE id=(offer->>'boqLineId')::uuid AND "leadId"=k AND version=(offer->>'boqVersion')::integer AND "archivedAt" IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selected BOQ item changed' USING ERRCODE='PT409'; END IF;
  dates:=dates||jsonb_build_object(offer->>'boqLineId',coalesce((SELECT "replyReceivedAt" FROM project_leads.rfqs WHERE id=(offer->>'rfqId')::uuid),stamp));
 END LOOP;
 -- APPLIED indicates at least one offer used, not all offers used. Remaining unchanged source lines remain eligible.
 UPDATE project_leads.rfqs SET status='APPLIED',version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=ANY(rfq_ids);
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
 SELECT gen_random_uuid(),actor_id,'rfq.applied','rfq',r.id,jsonb_build_object('revisionId',receipt,'rfqVersion',r.version,'syncCatalog',false,
  'offers',(SELECT jsonb_agg(value ORDER BY value->>'boqLineId') FROM jsonb_array_elements(proposed) WHERE (value->>'rfqId')::uuid=r.id)),stamp,stamp
 FROM project_leads.rfqs r WHERE r.id=ANY(rfq_ids);
 UPDATE project_leads.leads SET version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k AND version=expected;
 IF NOT FOUND THEN RAISE EXCEPTION 'The lead changed' USING ERRCODE='PT409'; END IF;
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL AND "completedAt" IS NULL FOR UPDATE;
 IF FOUND THEN
  UPDATE project_leads.handover_checklist_items i SET "isComplete"=false,"completedAt"=NULL,"completedById"=NULL,"updatedAt"=stamp,"updatedById"=actor_id,version=i.version+1
  FROM project_leads.checklist_item_defs d WHERE i."handoverId"=h.id AND i."definitionId"=d.id AND i."archivedAt" IS NULL AND i."isComplete" AND (d."autoCheckRule"='procurement_list_generated' OR d.key='scope_boq_approved');
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed>0 OR h."procurementListGeneratedAt" IS NOT NULL THEN
   UPDATE project_leads.handovers SET "procurementListGeneratedAt"=NULL,"updatedAt"=stamp,"updatedById"=actor_id,version=version+1 WHERE id=h.id;
   INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"updatedAt") VALUES(gen_random_uuid(),actor_id,'handover.procurement.invalidated','handover',h.id,jsonb_build_object('reason','BOQ changed','scopeChanged',true,'previousGeneration',h."procurementListGeneratedAt"),stamp);
  END IF;
 END IF;
 snapshot:=project_leads.boq_workspace_internal(w,k,2147483647,0,true,dates);
 SELECT greatest(clock_timestamp(),coalesce(max("createdAt")+interval '1 millisecond',stamp)) INTO audit_stamp FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision';
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
 VALUES(receipt,actor_id,'boq.revision','boq_revision',k,jsonb_build_object('version',snapshot->'version','currencyCode',snapshot->'currencyCode','markupPct',snapshot->'markupPct','calculatedAt',snapshot->'calculatedAt','staleDays',snapshot->'staleDays','lines',snapshot->'lines','totals',snapshot->'totals','operation','rfq.apply','offers',proposed),audit_stamp,audit_stamp);
 RETURN c||preview||jsonb_build_object('contract','project-leads-rfq-apply-v1','operation','apply','fingerprint',fingerprint,'revisionId',receipt,'version',expected+1,'updatedCount',selected_count,'totals',snapshot->'totals');
END $pl$;
CREATE FUNCTION public.project_leads_rfq_apply_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_operation text,p_selection jsonb,p_preview_fingerprint text DEFAULT NULL) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.rfq_apply(p_workspace_id,p_lead_id,p_expected_version,p_operation,p_selection,p_preview_fingerprint) $pl$;
REVOKE ALL ON FUNCTION project_leads.rfq_apply(uuid,uuid,integer,text,jsonb,text),public.project_leads_rfq_apply_v1(uuid,uuid,integer,text,jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.rfq_apply(uuid,uuid,integer,text,jsonb,text),public.project_leads_rfq_apply_v1(uuid,uuid,integer,text,jsonb,text) TO authenticated;
COMMIT;
