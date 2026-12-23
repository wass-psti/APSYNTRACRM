-- Inactive B3 candidate. No production data writes at installation.
BEGIN;
CREATE FUNCTION project_leads.boq_commercial_registry() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object(
 'baseCurrency',coalesce((SELECT value#>>'{}' FROM project_leads.settings WHERE key='base_currency' AND "archivedAt" IS NULL AND "effectiveFrom"<=statement_timestamp() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1),'PHP'),
 'rates',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r."effectiveDate" DESC,r.id DESC),'[]'::jsonb) FROM
  (SELECT id,"fromCurrencyCode","toCurrencyCode",trim_scale(rate)::text AS rate,"effectiveDate",source FROM project_leads.fx_rates WHERE "archivedAt" IS NULL ORDER BY "effectiveDate" DESC,id DESC LIMIT 25) r),
 'settings',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s."effectiveFrom" DESC,s.id DESC),'[]'::jsonb) FROM
  (SELECT id,key,value#>>'{}' AS value,"effectiveFrom" FROM project_leads.settings WHERE key IN ('markup_pct','boq_stale_price_days') AND "archivedAt" IS NULL ORDER BY "effectiveFrom" DESC,id DESC LIMIT 25) s))
$pl$;

-- Add bounded admin-only metadata, retaining all existing read fields and public RPC definitions.
CREATE OR REPLACE FUNCTION project_leads.read_boq(w uuid,k uuid,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE result jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN RAISE EXCEPTION 'Invalid BOQ page' USING ERRCODE='22023'; END IF;
 result:=project_leads.boq_workspace_internal(w,k,n,o,false,NULL)||jsonb_build_object(
 'units',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'label',label) ORDER BY code),'[]'::jsonb) FROM project_leads.units WHERE "isActive" AND "archivedAt" IS NULL),
 'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) ORDER BY code),'[]'::jsonb) FROM project_leads.currencies WHERE "isActive" AND "archivedAt" IS NULL));
 IF result->'actor'->>'role'='admin' THEN result:=result||jsonb_build_object('commercialRegistry',project_leads.boq_commercial_registry()); END IF;
 RETURN result;
END $pl$;

CREATE FUNCTION project_leads.write_boq_commercial(w uuid,k uuid,expected integer,op text,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); role_key text:=c->'actor'->>'role'; actor_id uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; h project_leads.handovers%ROWTYPE; stamp timestamptz; audit_stamp timestamptz;
 latest jsonb; dates jsonb; snapshot jsonb; receipt uuid:=gen_random_uuid(); changed integer;
 from_code text; to_code text; value_text text; source_text text; effective_text text; effective_day date; effective_at timestamptz; setting_key text;
 numeric_value numeric; fx_row project_leads.fx_rates%ROWTYPE; setting_row project_leads.settings%ROWTYPE;
BEGIN
 IF op IS NULL OR op NOT IN ('currency','fx','configuration') THEN RAISE EXCEPTION 'Invalid commercial operation' USING ERRCODE='22023'; END IF;
 IF (op='currency' AND role_key NOT IN ('admin','sales_estimator')) OR (op<>'currency' AND role_key<>'admin') THEN RAISE EXCEPTION 'Commercial operation unavailable for this role' USING ERRCODE='42501'; END IF;
 IF fields IS NULL OR jsonb_typeof(fields)<>'object' THEN RAISE EXCEPTION 'Invalid commercial fields' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(fields) f WHERE jsonb_typeof(f.value)<>'string' OR NOT(CASE op WHEN 'currency' THEN f.key='currencyCode' WHEN 'fx' THEN f.key IN ('fromCurrencyCode','toCurrencyCode','rate','effectiveDate','source') ELSE f.key IN ('key','value','effectiveDate') END)) THEN
  RAISE EXCEPTION 'Invalid commercial field' USING ERRCODE='22023';
 END IF;
 stamp:=clock_timestamp();
 IF op='currency' THEN
  SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
  IF expected IS NULL OR l.version<>expected THEN RAISE EXCEPTION 'The BOQ or lead changed. Reload before saving.' USING ERRCODE='PT409'; END IF;
  IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN
   RAISE EXCEPTION 'Handover is completed. Reopen it before changing BOQ.' USING ERRCODE='PT409';
  END IF;
  to_code:=upper(btrim(fields->>'currencyCode'));
  IF NOT EXISTS(SELECT 1 FROM project_leads.currencies WHERE code=to_code AND "isActive" AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Choose an active quote currency' USING ERRCODE='22023'; END IF;
  SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
  SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO dates FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
  UPDATE project_leads.leads SET "quoteCurrencyCode"=to_code,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k;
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
 VALUES(receipt,actor_id,'boq.revision','boq_revision',k,jsonb_build_object('version',snapshot->'version','currencyCode',snapshot->'currencyCode','markupPct',snapshot->'markupPct','calculatedAt',snapshot->'calculatedAt','staleDays',snapshot->'staleDays','lines',snapshot->'lines','totals',snapshot->'totals','operation',op),audit_stamp,audit_stamp);

  RETURN project_leads.read_boq(w,k,25,0)||jsonb_build_object('commercialMutation',jsonb_build_object('operation',op,'id',receipt,'leadId',k,'version',expected+1));
 END IF;
 -- Global rate and setting records are append-only, exactly as in the original contracts.
 -- No lead revision or procurement state is changed by these global operations.
 PERFORM 1 FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 effective_text:=fields->>'effectiveDate';
 IF effective_text IS NULL OR effective_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}($|T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,3})?(Z|[+-][0-9]{2}:[0-9]{2})$)' THEN RAISE EXCEPTION 'Enter a valid effective date (ISO with timezone)' USING ERRCODE='22023'; END IF;
 effective_day:=left(effective_text,10)::date;
 -- Validate a supplied timestamp in full, even for the FX day-granularity contract.
 effective_at:=CASE WHEN length(effective_text)=10 THEN (effective_day::timestamp AT TIME ZONE 'UTC') ELSE effective_text::timestamptz END;
 IF op='fx' THEN
  from_code:=upper(btrim(fields->>'fromCurrencyCode'));to_code:=upper(btrim(fields->>'toCurrencyCode'));
  IF from_code=to_code OR (SELECT count(*) FROM project_leads.currencies WHERE code IN (from_code,to_code) AND "isActive" AND "archivedAt" IS NULL)<>2 THEN RAISE EXCEPTION 'Select two different active currencies' USING ERRCODE='22023'; END IF;
  value_text:=btrim(fields->>'rate');source_text:=btrim(fields->>'source');
  IF value_text IS NULL OR value_text !~ '^[0-9]{1,10}(\.[0-9]{1,10})?$' THEN RAISE EXCEPTION 'Enter a valid positive FX decimal' USING ERRCODE='22023'; END IF;
  numeric_value:=value_text::numeric;
  IF numeric_value<=0 OR source_text IS NULL OR length(source_text) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Enter a positive rate and source' USING ERRCODE='22023'; END IF;
  INSERT INTO project_leads.fx_rates(id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate",source,"enteredById","createdById","updatedById","updatedAt")
  VALUES(receipt,from_code,to_code,numeric_value,effective_day,source_text,actor_id,actor_id,actor_id,stamp)
  ON CONFLICT("fromCurrencyCode","toCurrencyCode","effectiveDate") DO NOTHING RETURNING * INTO fx_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'A rate already exists for this pair and date.' USING ERRCODE='PT409'; END IF;
  INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"updatedAt")
  VALUES(gen_random_uuid(),actor_id,'boq.fx.created','fx_rate',receipt,to_jsonb(fx_row),stamp);
 ELSE
  setting_key:=fields->>'key';value_text:=btrim(fields->>'value');
  IF setting_key='markup_pct' THEN
   IF value_text IS NULL OR value_text !~ '^[0-9]{1,3}(\.[0-9]{1,4})?$' THEN RAISE EXCEPTION 'Enter a valid nonnegative markup' USING ERRCODE='22023'; END IF;
  ELSIF setting_key='boq_stale_price_days' THEN
   IF value_text IS NULL OR value_text !~ '^[0-9]{1,4}(\.[0-9])?$' THEN RAISE EXCEPTION 'Price age must be 1 to 3650 days' USING ERRCODE='22023'; END IF;
   IF value_text::numeric<>trunc(value_text::numeric) OR value_text::numeric NOT BETWEEN 1 AND 3650 THEN RAISE EXCEPTION 'Price age must be 1 to 3650 days' USING ERRCODE='22023'; END IF;
  ELSE RAISE EXCEPTION 'Unknown BOQ setting' USING ERRCODE='22023'; END IF;
  numeric_value:=trim_scale(value_text::numeric);
  INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","createdById","updatedById","updatedAt")
  VALUES(receipt,setting_key,to_jsonb(numeric_value),effective_at,actor_id,actor_id,stamp)
  ON CONFLICT(key,"effectiveFrom") DO NOTHING RETURNING * INTO setting_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'A setting already exists at that effective time.' USING ERRCODE='PT409'; END IF;
  INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"updatedAt")
  VALUES(gen_random_uuid(),actor_id,'boq.configuration.created','setting',receipt,to_jsonb(setting_row),stamp);
 END IF;
 snapshot:=project_leads.read_boq(w,k,25,0);
 RETURN snapshot||jsonb_build_object('commercialMutation',jsonb_build_object('operation',op,'id',receipt,'leadId',k,'version',snapshot->'version'));
END $pl$;

CREATE FUNCTION public.project_leads_write_boq_commercial_v1(p_workspace_id uuid,p_lead_id uuid,p_operation text,p_fields jsonb,p_expected_version integer DEFAULT NULL) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_boq_commercial(p_workspace_id,p_lead_id,p_expected_version,p_operation,p_fields) $pl$;
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true,'engineeringLifecycle',true,'boqWorkspace',true,'boqLineLifecycle',true,'boqCommercialConfiguration',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.boq_commercial_registry(),project_leads.write_boq_commercial(uuid,uuid,integer,text,jsonb),public.project_leads_write_boq_commercial_v1(uuid,uuid,text,jsonb,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.write_boq_commercial(uuid,uuid,integer,text,jsonb),public.project_leads_write_boq_commercial_v1(uuid,uuid,text,jsonb,integer) TO authenticated;
COMMIT;
