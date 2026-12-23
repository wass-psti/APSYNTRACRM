-- Inactive B2 candidate. Reuses the certified B1 calculation body.
BEGIN;
CREATE FUNCTION project_leads.boq_workspace_internal(w uuid,k uuid,n integer,o integer,force_commercial boolean,override_dates jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); commercial boolean:=force_commercial OR (c->'actor'->>'commercial')::boolean;
 l project_leads.leads%ROWTYPE; row_data record; latest jsonb; price_dates jsonb; price_date text;
 base_code text; quote_code text; minor integer; markup_text text; markup numeric; stale_text text; stale_days integer;
 as_of timestamptz:=statement_timestamp(); day date:=(as_of AT TIME ZONE 'UTC')::date;
 price_state text; converted numeric; sell_unit numeric; cost_line numeric; sell_line numeric; margin_line numeric; margin_pct numeric;
 cost_sum numeric:=0; sell_sum numeric:=0; margin_sum numeric; pending integer:=0; missing integer:=0; priced integer:=0;
 count_lines integer:=0; lines jsonb:='[]'::jsonb; line jsonb; totals jsonb; sections jsonb; locked boolean;
BEGIN
 IF n IS NULL OR n<1 OR (NOT force_commercial AND n>100) OR o IS NULL OR o<0 THEN
  RAISE EXCEPTION 'Invalid BOQ page' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT value#>>'{}' INTO base_code FROM project_leads.settings WHERE key='base_currency' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=as_of ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 base_code:=coalesce(base_code,'PHP'); quote_code:=coalesce(l."quoteCurrencyCode",base_code);
 SELECT "minorUnit" INTO minor FROM project_leads.currencies WHERE code=quote_code AND "isActive" AND "archivedAt" IS NULL;
 IF NOT FOUND OR minor NOT BETWEEN 0 AND 4 THEN RAISE EXCEPTION 'Choose an active quote currency' USING ERRCODE='22023'; END IF;
 SELECT value#>>'{}' INTO markup_text FROM project_leads.settings WHERE key='markup_pct' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=as_of ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 markup_text:=coalesce(markup_text,'35');
 IF markup_text !~ '^[0-9]{1,3}(\.[0-9]{1,4})?$' THEN RAISE EXCEPTION 'Invalid global markup' USING ERRCODE='22023'; END IF;
 markup:=markup_text::numeric;
 SELECT value#>>'{}' INTO stale_text FROM project_leads.settings WHERE key='boq_stale_price_days' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=as_of ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 stale_text:=coalesce(stale_text,'90');
 IF stale_text !~ '^[0-9]{1,4}$' OR stale_text::integer NOT BETWEEN 1 AND 3650 THEN
  RAISE EXCEPTION 'Invalid global price-age setting' USING ERRCODE='22023'; END IF;
 stale_days:=stale_text::integer;
 SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision'
 AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO price_dates
 FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
 IF override_dates IS NOT NULL THEN price_dates:=override_dates; END IF;
 FOR row_data IN SELECT b.*,u.code unit_code,u.label unit_label FROM project_leads.boq_lines b
 JOIN project_leads.units u ON u.id=b."unitId"
 WHERE b."leadId"=k AND b."archivedAt" IS NULL ORDER BY b.position,b.id LOOP
  count_lines:=count_lines+1;
  converted:=NULL; sell_unit:=NULL; cost_line:=NULL; sell_line:=NULL; margin_line:=NULL; margin_pct:=NULL;
  IF row_data."buyingPrice" IS NULL OR row_data."buyingCurrencyCode" IS NULL THEN
   price_state:='PENDING_PRICE'; pending:=pending+1;
  ELSE
   IF row_data.quantity<=0 OR row_data."buyingPrice"<0 THEN RAISE EXCEPTION 'Invalid BOQ quantity or price' USING ERRCODE='22023'; END IF;
   converted:=project_leads.boq_convert(row_data."buyingPrice",row_data."buyingCurrencyCode",quote_code,base_code,day);
   IF converted IS NULL THEN price_state:='MISSING_FX'; missing:=missing+1;
   ELSE
    price_state:='PRICED'; priced:=priced+1;
    sell_unit:=project_leads.boq_decimal(converted*project_leads.boq_decimal(1+markup/100));
    cost_line:=project_leads.boq_convert(project_leads.boq_decimal(row_data."buyingPrice"*row_data.quantity),row_data."buyingCurrencyCode",quote_code,base_code,day);
    sell_line:=round(project_leads.boq_decimal(sell_unit*row_data.quantity),minor);
    margin_line:=project_leads.boq_decimal(sell_line-cost_line);
    margin_pct:=CASE WHEN sell_line=0 THEN 0 ELSE project_leads.boq_decimal(project_leads.boq_decimal(round(margin_line,80)/sell_line)*100) END;
    cost_sum:=project_leads.boq_decimal(cost_sum+cost_line);
    sell_sum:=project_leads.boq_decimal(sell_sum+sell_line);
   END IF;
  END IF;
  IF count_lines>o AND count_lines::bigint<=o::bigint+n THEN
   price_date:=price_dates->>row_data.id::text;
   line:=jsonb_build_object('id',row_data.id,'version',row_data.version,'position',row_data.position,'section',row_data.section,
    'description',row_data.description,'modelPartNo',row_data."modelPartNo",'quantity',trim_scale(row_data.quantity)::text,
    'unit',jsonb_build_object('id',row_data."unitId",'code',row_data.unit_code,'label',row_data.unit_label),
    'note',row_data.note,'noteFlag',row_data."noteFlag",'buyingPrice',trim_scale(row_data."buyingPrice")::text,
    'buyingCurrencyCode',row_data."buyingCurrencyCode",'priceRecordedAt',price_date,
    'stalePrice',row_data."buyingPrice" IS NOT NULL AND (price_date IS NULL OR as_of-price_date::timestamptz>stale_days*interval '1 day'),
    'pricingState',price_state,'sellingUnitPrice',trim_scale(sell_unit)::text,'sellingTotal',sell_line::text,
    'costTotal',trim_scale(cost_line)::text,'marginTotal',trim_scale(margin_line)::text,'marginPct',trim_scale(margin_pct)::text);
   lines:=lines||jsonb_build_array(project_leads.boq_line_projection(line,commercial));
  END IF;
 END LOOP;
 margin_sum:=project_leads.boq_decimal(sell_sum-cost_sum);
 totals:=jsonb_build_object('sellingTotal',round(sell_sum,minor)::text,'costTotal',round(cost_sum,minor)::text,
 'marginTotal',round(margin_sum,minor)::text,'marginPct',CASE WHEN sell_sum=0 THEN '0.00' ELSE
 round(project_leads.boq_decimal(project_leads.boq_decimal(round(margin_sum,80)/sell_sum)*100),2)::text END,
 'pending',pending,'missingFx',missing,'priced',priced,'ready',count_lines>0 AND pending=0 AND missing=0);
 SELECT "defaultSections" INTO sections FROM project_leads.discipline_templates WHERE id=l."disciplineTemplateId";
 SELECT EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over')
 OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) INTO locked;
 RETURN c||jsonb_build_object('contract','project-leads-boq-v1','leadId',k,'version',l.version,
 'overview',project_leads.read_lead_overview(w,k)->'lead','commercial',commercial,'admin',c->'actor'->>'role'='admin',
 'locked',locked,'currencyCode',quote_code,'calculatedAt',as_of,'staleDays',stale_days,'lines',lines,'lineCount',count_lines,'offset',o,'limit',n,
 'totals',project_leads.boq_totals_projection(totals,commercial),'suggestedSections',coalesce(sections,'[]'::jsonb),
 'issuedQuotes',(SELECT count(*) FROM project_leads.quotes WHERE "leadId"=k AND "archivedAt" IS NULL AND "sentAt" IS NOT NULL))
 ||CASE WHEN commercial THEN jsonb_build_object('markupPct',trim_scale(markup)::text) ELSE '{}'::jsonb END;
END $pl$;


CREATE OR REPLACE FUNCTION project_leads.read_boq(w uuid,k uuid,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN RAISE EXCEPTION 'Invalid BOQ page' USING ERRCODE='22023'; END IF;
 RETURN project_leads.boq_workspace_internal(w,k,n,o,false,NULL)||jsonb_build_object(
 'units',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'label',label) ORDER BY code),'[]'::jsonb) FROM project_leads.units WHERE "isActive" AND "archivedAt" IS NULL),
 'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) ORDER BY code),'[]'::jsonb) FROM project_leads.currencies WHERE "isActive" AND "archivedAt" IS NULL));
END $pl$;

CREATE FUNCTION project_leads.boq_input_decimal(v text,allow_zero boolean) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
BEGIN
 IF v IS NULL OR btrim(v) !~ '^[0-9]{1,14}(\.[0-9]{1,4})?$' THEN RAISE EXCEPTION 'Enter a valid BOQ decimal' USING ERRCODE='22023'; END IF;
 IF NOT allow_zero AND btrim(v)::numeric=0 THEN RAISE EXCEPTION 'Quantity must be positive' USING ERRCODE='22023'; END IF;
 RETURN btrim(v)::numeric;
END $pl$;

CREATE FUNCTION project_leads.write_boq_line(w uuid,k uuid,expected integer,op text,line_id uuid,line_version integer,fields jsonb,ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); role_key text:=c->'actor'->>'role'; actor_id uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE; old_line project_leads.boq_lines%ROWTYPE; h project_leads.handovers%ROWTYPE;
 stamp timestamptz; audit_stamp timestamptz; latest jsonb; dates jsonb; snapshot jsonb; receipt uuid:=gen_random_uuid();
 descr text; sec text; model text; note_text text; unit_text text; unit_id uuid; qty numeric; buy numeric; currency text;
 flag project_leads.boq_note_flag; price_status project_leads.boq_price_status; max_pos integer; slots integer[]; count_lines integer; changed integer; idx integer;
BEGIN
 IF op IS NULL OR op NOT IN ('create','update','archive','reorder') OR expected IS NULL OR expected<1 THEN RAISE EXCEPTION 'Invalid BOQ operation' USING ERRCODE='22023'; END IF;
 IF role_key NOT IN ('admin','sales_estimator') AND NOT(role_key='engineer' AND op='update') THEN RAISE EXCEPTION 'BOQ operation unavailable for this role' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF l.version<>expected THEN RAISE EXCEPTION 'The BOQ or lead changed. Reload before saving.' USING ERRCODE='PT409'; END IF;
 stamp:=clock_timestamp();
 IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Handover is completed. Reopen it before changing BOQ.' USING ERRCODE='PT409';
 END IF;
 SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO dates FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
 IF op IN ('update','archive') THEN
  SELECT * INTO old_line FROM project_leads.boq_lines WHERE id=line_id AND "leadId"=k AND "archivedAt" IS NULL;
  IF NOT FOUND OR line_version IS NULL OR old_line.version<>line_version THEN RAISE EXCEPTION 'The BOQ line is missing or changed.' USING ERRCODE='PT409'; END IF;
 END IF;
 IF op IN ('create','update') THEN
  IF fields IS NULL OR jsonb_typeof(fields)<>'object' THEN RAISE EXCEPTION 'Invalid BOQ fields' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_object_keys(fields) f WHERE f NOT IN ('description','section','modelPartNo','quantity','unit','note','buyingPrice','buyingCurrencyCode','refreshPrice')) OR
   EXISTS(SELECT 1 FROM jsonb_each(fields) f WHERE (f.key='refreshPrice' AND jsonb_typeof(f.value) NOT IN ('boolean','null')) OR (f.key<>'refreshPrice' AND jsonb_typeof(f.value) NOT IN ('string','null'))) THEN RAISE EXCEPTION 'Invalid BOQ field type' USING ERRCODE='22023'; END IF;
  descr:=btrim(fields->>'description'); sec:=nullif(btrim(fields->>'section'),''); model:=nullif(btrim(fields->>'modelPartNo'),''); note_text:=fields->>'note'; unit_text:=lower(btrim(fields->>'unit'));
  IF descr IS NULL OR descr='' OR length(descr)>10000 OR coalesce(length(fields->>'section'),0)>120 OR coalesce(length(fields->>'modelPartNo'),0)>120 OR coalesce(length(note_text),0)>2000 OR unit_text IS NULL OR length(unit_text)>80 THEN RAISE EXCEPTION 'Enter a valid description and field lengths' USING ERRCODE='22023'; END IF;
  qty:=project_leads.boq_input_decimal(fields->>'quantity',false);
  SELECT u.id INTO unit_id FROM project_leads.units u WHERE u."isActive" AND u."archivedAt" IS NULL AND
   (lower(u.code)=unit_text OR lower(u.label)=unit_text OR EXISTS(SELECT 1 FROM project_leads.unit_aliases a WHERE a."unitId"=u.id AND a."normalizedAlias"=unit_text AND a."archivedAt" IS NULL))
   ORDER BY CASE WHEN lower(u.code)=unit_text THEN 0 WHEN lower(u.label)=unit_text THEN 1 ELSE 2 END,u.id LIMIT 1;
  IF unit_id IS NULL THEN RAISE EXCEPTION 'Unknown unit' USING ERRCODE='22023'; END IF;
  flag:=CASE WHEN length(btrim(note_text))=1 THEN 'LOW_INFORMATION'::project_leads.boq_note_flag ELSE 'NORMAL'::project_leads.boq_note_flag END;
  IF role_key='engineer' THEN
   IF fields ? 'buyingPrice' OR fields ? 'buyingCurrencyCode' OR coalesce((fields->>'refreshPrice')::boolean,false) OR descr IS DISTINCT FROM old_line.description OR sec IS DISTINCT FROM old_line.section OR model IS DISTINCT FROM old_line."modelPartNo" OR qty IS DISTINCT FROM old_line.quantity OR unit_id IS DISTINCT FROM old_line."unitId" THEN RAISE EXCEPTION 'Engineers may edit BOQ notes only.' USING ERRCODE='42501'; END IF;
   UPDATE project_leads.boq_lines SET note=note_text,"noteFlag"=flag,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=line_id;
  ELSE
   buy:=old_line."buyingPrice"; currency:=old_line."buyingCurrencyCode";
   IF fields ? 'buyingPrice' THEN buy:=CASE WHEN nullif(btrim(fields->>'buyingPrice'),'') IS NULL THEN NULL ELSE project_leads.boq_input_decimal(fields->>'buyingPrice',true) END; END IF;
   IF fields ? 'buyingCurrencyCode' THEN currency:=nullif(upper(btrim(fields->>'buyingCurrencyCode')),''); END IF;
   IF (buy IS NOT NULL AND currency IS NULL) OR (currency IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.currencies WHERE code=currency AND "isActive" AND "archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Select an active buying currency' USING ERRCODE='22023'; END IF;
   price_status:=CASE WHEN buy IS NOT NULL THEN 'PRICED'::project_leads.boq_price_status WHEN old_line."priceStatus"='RFQ_SENT' THEN 'RFQ_SENT'::project_leads.boq_price_status ELSE 'PENDING'::project_leads.boq_price_status END;
   IF op='create' THEN
    SELECT coalesce(max(position),0) INTO max_pos FROM project_leads.boq_lines WHERE "leadId"=k;
    line_id:=gen_random_uuid();
    INSERT INTO project_leads.boq_lines(id,"leadId",position,description,section,"modelPartNo",quantity,"unitId",note,"noteFlag","buyingPrice","buyingCurrencyCode","priceStatus","createdById","updatedAt","updatedById")
    VALUES(line_id,k,max_pos+1,descr,sec,model,qty,unit_id,note_text,flag,buy,currency,price_status,actor_id,stamp,actor_id);
   ELSE
    UPDATE project_leads.boq_lines SET description=descr,section=sec,"modelPartNo"=model,quantity=qty,"unitId"=unit_id,note=note_text,"noteFlag"=flag,"buyingPrice"=buy,"buyingCurrencyCode"=currency,"priceStatus"=price_status,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=line_id;
   END IF;
   IF buy IS NULL THEN dates:=dates||jsonb_build_object(line_id::text,NULL);
   ELSIF op='create' OR buy IS DISTINCT FROM old_line."buyingPrice" OR currency IS DISTINCT FROM old_line."buyingCurrencyCode" OR coalesce((fields->>'refreshPrice')::boolean,false) THEN dates:=dates||jsonb_build_object(line_id::text,stamp); END IF;
  END IF;
 ELSIF op='archive' THEN
  UPDATE project_leads.boq_lines SET "archivedAt"=stamp,"updatedAt"=stamp,"updatedById"=actor_id,version=version+1 WHERE id=line_id;
 ELSE
  SELECT coalesce(array_agg(position ORDER BY position),'{}'::integer[]),count(*) INTO slots,count_lines FROM project_leads.boq_lines WHERE "leadId"=k AND "archivedAt" IS NULL;
  IF ids IS NULL OR cardinality(ids)>2000 OR cardinality(ids)<>count_lines OR (SELECT count(DISTINCT x) FROM unnest(ids) x)<>count_lines OR EXISTS(SELECT 1 FROM unnest(ids) x WHERE NOT EXISTS(SELECT 1 FROM project_leads.boq_lines b WHERE b.id=x AND b."leadId"=k AND b."archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Supply every active BOQ line exactly once.' USING ERRCODE='22023'; END IF;
  SELECT coalesce(max(position),0) INTO max_pos FROM project_leads.boq_lines WHERE "leadId"=k;
  FOR idx IN 1..count_lines LOOP UPDATE project_leads.boq_lines SET position=max_pos+idx WHERE id=ids[idx]; END LOOP;
  FOR idx IN 1..count_lines LOOP UPDATE project_leads.boq_lines SET position=slots[idx],version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=ids[idx]; END LOOP;
 END IF;
 UPDATE project_leads.leads SET version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k;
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
 RETURN project_leads.read_boq(w,k,25,0)||jsonb_build_object('mutation',jsonb_build_object('operation',op,'leadId',k,'version',expected+1,'revisionId',receipt,'lineId',CASE WHEN op='reorder' THEN NULL ELSE line_id END));
END $pl$;

CREATE FUNCTION public.project_leads_write_boq_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_operation text,p_line_id uuid DEFAULT NULL,p_line_version integer DEFAULT NULL,p_fields jsonb DEFAULT NULL,p_line_ids uuid[] DEFAULT NULL) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_boq_line(p_workspace_id,p_lead_id,p_expected_version,p_operation,p_line_id,p_line_version,p_fields,p_line_ids) $pl$;
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true,'engineeringLifecycle',true,'boqWorkspace',true,'boqLineLifecycle',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.boq_workspace_internal(uuid,uuid,integer,integer,boolean,jsonb),project_leads.boq_input_decimal(text,boolean),project_leads.write_boq_line(uuid,uuid,integer,text,uuid,integer,jsonb,uuid[]),public.project_leads_write_boq_v1(uuid,uuid,integer,text,uuid,integer,jsonb,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.write_boq_line(uuid,uuid,integer,text,uuid,integer,jsonb,uuid[]),public.project_leads_write_boq_v1(uuid,uuid,integer,text,uuid,integer,jsonb,uuid[]) TO authenticated;
COMMIT;
