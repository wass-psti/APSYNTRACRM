-- CP-PL-PDE-COMPLETION-02 M4.1: inactive candidate; install only after M2.
BEGIN;
CREATE FUNCTION project_leads.rfq_reply(w uuid,lead_id uuid,k uuid,expected integer,patches jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor_id uuid:=(c->'actor'->>'id')::uuid;
 r project_leads.rfqs%ROWTYPE; old_line project_leads.rfq_lines%ROWTYPE; new_line project_leads.rfq_lines%ROWTYPE;
 patch jsonb; line_id uuid; line_version numeric; seen uuid[]:='{}'; changes jsonb:='[]';
 price numeric; price_text text; currency text; days numeric; reply_note text; stamp timestamptz;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF lead_id IS NULL OR k IS NULL OR expected IS NULL OR expected<1 OR jsonb_typeof(patches) IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'Invalid RFQ reply' USING ERRCODE='22023';END IF;
 IF jsonb_array_length(patches) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Select 1 to 200 reply rows' USING ERRCODE='22023';END IF;
 -- Match the M2 and BOQ lock order; only issued RFQs accept supplier replies.
 PERFORM id FROM project_leads.leads WHERE id=lead_id AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404';END IF;
 SELECT * INTO r FROM project_leads.rfqs WHERE id=k AND "leadId"=lead_id AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'RFQ unavailable' USING ERRCODE='PT404';END IF;
 IF r.version<>expected OR r.status<>'SENT' THEN RAISE EXCEPTION 'RFQ version or lifecycle changed' USING ERRCODE='PT409';END IF;
 stamp:=clock_timestamp();
 FOR patch IN SELECT value FROM jsonb_array_elements(patches) LOOP
  IF jsonb_typeof(patch) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid reply row' USING ERRCODE='22023';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(patch) AS field(name) WHERE name NOT IN ('id','version','quotedPrice','quotedCurrencyCode','quotedLeadTimeDays','supplierNote'))
     OR jsonb_typeof(patch->'id') IS DISTINCT FROM 'string' OR jsonb_typeof(patch->'version') IS DISTINCT FROM 'number' THEN
   RAISE EXCEPTION 'Invalid reply row fields' USING ERRCODE='22023';END IF;
  line_id:=(patch->>'id')::uuid;
  line_version:=(patch->>'version')::numeric;
  IF line_version<1 OR line_version>2147483647 OR line_version<>trunc(line_version) THEN RAISE EXCEPTION 'Invalid reply row version' USING ERRCODE='22023';END IF;
  IF line_id=ANY(seen) THEN RAISE EXCEPTION 'Duplicate reply rows' USING ERRCODE='22023';END IF;
  seen:=array_append(seen,line_id);
  SELECT * INTO old_line FROM project_leads.rfq_lines WHERE id=line_id AND "rfqId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND OR old_line.version<>line_version THEN RAISE EXCEPTION 'Reply row missing or changed' USING ERRCODE='PT409';END IF;
  -- Omitted fields preserve existing values; explicit null clears them.
  price:=old_line."quotedPrice";currency:=old_line."quotedCurrencyCode";days:=old_line."quotedLeadTimeDays";reply_note:=old_line."supplierNote";
  IF patch ? 'quotedPrice' THEN
   IF jsonb_typeof(patch->'quotedPrice') NOT IN ('null','string') THEN RAISE EXCEPTION 'Quoted price must be a decimal string' USING ERRCODE='22023';END IF;
   price_text:=nullif(btrim(patch->>'quotedPrice',E' \t\r\n\f'),'');
   IF price_text IS NOT NULL AND price_text !~ '^[0-9]{1,14}(\.[0-9]{1,4})?$' THEN RAISE EXCEPTION 'Invalid quoted price precision' USING ERRCODE='22023';END IF;
   price:=price_text::numeric;
  END IF;
  IF patch ? 'quotedCurrencyCode' THEN
   IF jsonb_typeof(patch->'quotedCurrencyCode') NOT IN ('null','string') THEN RAISE EXCEPTION 'Invalid quoted currency' USING ERRCODE='22023';END IF;
   currency:=nullif(upper(btrim(patch->>'quotedCurrencyCode',E' \t\r\n\f')),'');
  END IF;
  IF price IS NOT NULL AND currency IS NULL THEN RAISE EXCEPTION 'Select a currency for every quoted price' USING ERRCODE='22023';END IF;
  IF currency IS NOT NULL THEN
   PERFORM code FROM project_leads.currencies WHERE code=currency AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Unknown quoted currency' USING ERRCODE='22023';END IF;
  END IF;
  IF patch ? 'quotedLeadTimeDays' THEN
   IF jsonb_typeof(patch->'quotedLeadTimeDays') NOT IN ('null','number') THEN RAISE EXCEPTION 'Invalid quoted lead time' USING ERRCODE='22023';END IF;
   days:=(patch->>'quotedLeadTimeDays')::numeric;
   IF days IS NOT NULL AND (days<0 OR days>3650 OR days<>trunc(days)) THEN RAISE EXCEPTION 'Invalid quoted lead time' USING ERRCODE='22023';END IF;
  END IF;
  IF patch ? 'supplierNote' THEN
   IF jsonb_typeof(patch->'supplierNote') NOT IN ('null','string') THEN RAISE EXCEPTION 'Invalid supplier note' USING ERRCODE='22023';END IF;
   reply_note:=patch->>'supplierNote';
   IF length(reply_note)>2000 THEN RAISE EXCEPTION 'Supplier note exceeds 2000 characters' USING ERRCODE='22023';END IF;
  END IF;
  UPDATE project_leads.rfq_lines SET "quotedPrice"=price,"quotedCurrencyCode"=currency,"quotedLeadTimeDays"=days::integer,
   "supplierNote"=reply_note,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=line_id RETURNING * INTO new_line;
  changes:=changes||jsonb_build_array(jsonb_build_object('id',line_id,'version',new_line.version,
   'before',jsonb_build_object('version',old_line.version,'quotedPrice',trim_scale(old_line."quotedPrice")::text,'quotedCurrencyCode',old_line."quotedCurrencyCode",'quotedLeadTimeDays',old_line."quotedLeadTimeDays",'supplierNote',old_line."supplierNote"),
   'after',jsonb_build_object('version',new_line.version,'quotedPrice',trim_scale(new_line."quotedPrice")::text,'quotedCurrencyCode',new_line."quotedCurrencyCode",'quotedLeadTimeDays',new_line."quotedLeadTimeDays",'supplierNote',new_line."supplierNote")));
 END LOOP;
 UPDATE project_leads.rfqs SET version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k;
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
 VALUES(gen_random_uuid(),actor_id,'rfq.reply.saved','rfq',k,jsonb_build_object('rfqVersion',expected+1,'previousVersion',expected,'lines',changes),stamp,stamp);
 RETURN c||jsonb_build_object('contract','project-leads-rfq-reply-v1','record',project_leads.rfq_projection(k,true));
END $pl$;
CREATE FUNCTION public.project_leads_rfq_reply_v1(p_workspace_id uuid,p_lead_id uuid,p_id uuid,p_expected_version integer,p_lines jsonb) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.rfq_reply(p_workspace_id,p_lead_id,p_id,p_expected_version,p_lines) $pl$;
REVOKE ALL ON FUNCTION project_leads.rfq_reply(uuid,uuid,uuid,integer,jsonb),public.project_leads_rfq_reply_v1(uuid,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.rfq_reply(uuid,uuid,uuid,integer,jsonb),public.project_leads_rfq_reply_v1(uuid,uuid,uuid,integer,jsonb) TO authenticated;
COMMIT;
