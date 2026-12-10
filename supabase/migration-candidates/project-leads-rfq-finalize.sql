-- M4.7 inactive candidate. Install after M2 and M4.1; no table or prior RPC change.
BEGIN;
CREATE FUNCTION project_leads.rfq_finalize(w uuid,lead_id uuid,k uuid,expected integer) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 r project_leads.rfqs%ROWTYPE; stamp timestamptz; valid_count integer; total_count integer;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF lead_id IS NULL OR k IS NULL OR expected IS NULL OR expected<1 THEN
  RAISE EXCEPTION 'Invalid RFQ finalization revision' USING ERRCODE='22023';END IF;
 -- Match the existing lead -> RFQ -> currency lock order. Reply mutations lock the same header.
 PERFORM id FROM project_leads.leads WHERE id=lead_id AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404';END IF;
 SELECT * INTO r FROM project_leads.rfqs WHERE id=k AND "leadId"=lead_id AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RFQ unavailable' USING ERRCODE='PT404';END IF;
 IF r.version<>expected OR r.status<>'SENT' THEN RAISE EXCEPTION 'RFQ version or lifecycle changed' USING ERRCODE='PT409';END IF;
 -- Lock the referenced active currency rows before determining finalization readiness.
 PERFORM ccy.code FROM project_leads.currencies ccy WHERE ccy."isActive" AND ccy."archivedAt" IS NULL
 AND EXISTS(SELECT 1 FROM project_leads.rfq_lines x WHERE x."rfqId"=k AND x."archivedAt" IS NULL AND x."quotedPrice">=0 AND x."quotedCurrencyCode"=ccy.code)
 ORDER BY ccy.code FOR SHARE;
 SELECT count(*) INTO total_count FROM project_leads.rfq_lines x WHERE x."rfqId"=k AND x."archivedAt" IS NULL;
 SELECT count(*) INTO valid_count FROM project_leads.rfq_lines x JOIN project_leads.currencies ccy ON ccy.code=x."quotedCurrencyCode"
 WHERE x."rfqId"=k AND x."archivedAt" IS NULL AND x."quotedPrice">=0 AND ccy."isActive" AND ccy."archivedAt" IS NULL;
 IF valid_count=0 THEN RAISE EXCEPTION 'Record at least one valid quoted price and active currency' USING ERRCODE='22023';END IF;
 stamp:=clock_timestamp();
 UPDATE project_leads.rfqs SET status='REPLIED',"replyReceivedAt"=stamp,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=k;
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
 VALUES(gen_random_uuid(),actor,'rfq.replied','rfq',k,jsonb_build_object('status','REPLIED','previousVersion',expected,'rfqVersion',expected+1,'quotedLineCount',valid_count,'lineCount',total_count,'replyReceivedAt',stamp),stamp,stamp);
 RETURN c||jsonb_build_object('contract','project-leads-rfq-finalize-v1','record',project_leads.rfq_projection(k,true));
END $pl$;
CREATE FUNCTION public.project_leads_rfq_finalize_v1(p_workspace_id uuid,p_lead_id uuid,p_id uuid,p_expected_version integer) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.rfq_finalize(p_workspace_id,p_lead_id,p_id,p_expected_version) $pl$;
REVOKE ALL ON FUNCTION project_leads.rfq_finalize(uuid,uuid,uuid,integer),public.project_leads_rfq_finalize_v1(uuid,uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.rfq_finalize(uuid,uuid,uuid,integer),public.project_leads_rfq_finalize_v1(uuid,uuid,uuid,integer) TO authenticated;
COMMIT;
