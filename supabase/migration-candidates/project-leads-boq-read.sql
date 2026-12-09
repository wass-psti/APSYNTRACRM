-- Inactive R8 B1 candidate, after Engineering lifecycle.
-- Source: standalone 0bddf9e00b3038f471d5ad5f09d8a466973957fb,
-- commercial/boq.service.ts and domain/{boq-pricing,pricing}.ts.
-- Only signed reads; no line writes, settings changes, or history generation.
BEGIN;
-- decimal.js uses 20 significant digits, ROUND_HALF_UP. Keep the original
-- operation order, including independent converted extended cost.
CREATE FUNCTION project_leads.boq_decimal(v numeric) RETURNS numeric
LANGUAGE sql IMMUTABLE STRICT SECURITY INVOKER SET search_path='' AS $pl$
 SELECT CASE WHEN v=0 THEN 0::numeric
 WHEN abs(v)>=1 THEN trim_scale(round(v,20-length(trunc(abs(v))::text)))
 ELSE trim_scale(round(v,18+length(substring(abs(v)::text from '\.0*[1-9]')))) END
$pl$;

CREATE FUNCTION project_leads.boq_pair_rate(source_code text,target_code text,as_of date) RETURNS numeric
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE v numeric;
BEGIN
 SELECT rate INTO v FROM project_leads.fx_rates
 WHERE "fromCurrencyCode"=source_code AND "toCurrencyCode"=target_code
 AND "effectiveDate"<=as_of AND "archivedAt" IS NULL ORDER BY "effectiveDate" DESC,id DESC LIMIT 1;
 IF FOUND THEN
  IF v<=0 THEN RAISE EXCEPTION 'FX rate must be positive' USING ERRCODE='22023'; END IF;
  RETURN v;
 END IF;
 SELECT rate INTO v FROM project_leads.fx_rates
 WHERE "fromCurrencyCode"=target_code AND "toCurrencyCode"=source_code
 AND "effectiveDate"<=as_of AND "archivedAt" IS NULL ORDER BY "effectiveDate" DESC,id DESC LIMIT 1;
 IF FOUND THEN
  IF v<=0 THEN RAISE EXCEPTION 'FX rate must be positive' USING ERRCODE='22023'; END IF;
  RETURN project_leads.boq_decimal(1::numeric(90,80)/v);
 END IF;
 RETURN NULL;
END $pl$;

CREATE FUNCTION project_leads.boq_convert(amount numeric,source_code text,target_code text,base_code text,as_of date) RETURNS numeric
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE direct_rate numeric; first_rate numeric; second_rate numeric;
BEGIN
 IF source_code=target_code THEN RETURN amount; END IF;
 direct_rate:=project_leads.boq_pair_rate(source_code,target_code,as_of);
 IF direct_rate IS NOT NULL THEN RETURN project_leads.boq_decimal(amount*direct_rate); END IF;
 IF base_code<>source_code AND base_code<>target_code THEN
  first_rate:=project_leads.boq_pair_rate(source_code,base_code,as_of);
  second_rate:=project_leads.boq_pair_rate(base_code,target_code,as_of);
  IF first_rate IS NOT NULL AND second_rate IS NOT NULL THEN
   RETURN project_leads.boq_decimal(project_leads.boq_decimal(amount*first_rate)*second_rate);
  END IF;
 END IF;
 RETURN NULL;
END $pl$;

CREATE FUNCTION project_leads.boq_line_projection(line jsonb,commercial boolean) RETURNS jsonb
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('id',line->'id','version',line->'version','position',line->'position',
 'section',line->'section','description',line->'description','modelPartNo',line->'modelPartNo',
 'quantity',line->'quantity','unit',jsonb_build_object('id',line->'unit'->'id','code',line->'unit'->'code','label',line->'unit'->'label'),
 'note',line->'note','noteFlag',line->'noteFlag','pricingState',line->'pricingState',
 'sellingUnitPrice',line->'sellingUnitPrice','sellingTotal',line->'sellingTotal')
 || CASE WHEN commercial THEN jsonb_build_object('buyingPrice',line->'buyingPrice','buyingCurrencyCode',line->'buyingCurrencyCode',
 'priceRecordedAt',line->'priceRecordedAt','stalePrice',line->'stalePrice','costTotal',line->'costTotal',
 'marginTotal',line->'marginTotal','marginPct',line->'marginPct') ELSE '{}'::jsonb END
$pl$;

CREATE FUNCTION project_leads.boq_totals_projection(t jsonb,commercial boolean) RETURNS jsonb
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('sellingTotal',t->'sellingTotal','pending',t->'pending',
 'missingFx',t->'missingFx','priced',t->'priced','ready',t->'ready')
 || CASE WHEN commercial THEN jsonb_build_object('costTotal',t->'costTotal','marginTotal',t->'marginTotal',
 'marginPct',t->'marginPct') ELSE '{}'::jsonb END
$pl$;

CREATE FUNCTION project_leads.boq_history_projection(s jsonb,commercial boolean,n integer,o integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('version',s->'version','currencyCode',s->'currencyCode','calculatedAt',s->'calculatedAt',
 'staleDays',s->'staleDays','operation',s->'operation','lineCount',jsonb_array_length(s->'lines'),
 'offset',o,'limit',n,'totals',project_leads.boq_totals_projection(s->'totals',commercial),
 'lines',(SELECT coalesce(jsonb_agg(project_leads.boq_line_projection(t.value,commercial) ORDER BY t.ordinality),'[]'::jsonb)
 FROM (SELECT value,ordinality FROM jsonb_array_elements(s->'lines') WITH ORDINALITY ORDER BY ordinality LIMIT n OFFSET o) t))
 || CASE WHEN commercial THEN jsonb_build_object('markupPct',s->'markupPct') ELSE '{}'::jsonb END
$pl$;

CREATE FUNCTION project_leads.read_boq(w uuid,k uuid,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); commercial boolean:=(c->'actor'->>'commercial')::boolean;
 l project_leads.leads%ROWTYPE; row_data record; latest jsonb; price_dates jsonb; price_date text;
 base_code text; quote_code text; minor integer; markup_text text; markup numeric; stale_text text; stale_days integer;
 as_of timestamptz:=statement_timestamp(); day date:=(as_of AT TIME ZONE 'UTC')::date;
 price_state text; converted numeric; sell_unit numeric; cost_line numeric; sell_line numeric; margin_line numeric; margin_pct numeric;
 cost_sum numeric:=0; sell_sum numeric:=0; margin_sum numeric; pending integer:=0; missing integer:=0; priced integer:=0;
 count_lines integer:=0; lines jsonb:='[]'::jsonb; line jsonb; totals jsonb; sections jsonb; locked boolean;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN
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
 FOR row_data IN SELECT b.*,u.code unit_code,u.label unit_label FROM project_leads.boq_lines b
 JOIN project_leads.units u ON u.id=b."unitId"
 WHERE b."leadId"=k AND b."archivedAt" IS NULL ORDER BY b.position,b.id LOOP
  count_lines:=count_lines+1;
  converted:=NULL; sell_unit:=NULL; cost_line:=NULL; sell_line:=NULL; margin_line:=NULL; margin_pct:=NULL;
  IF row_data.quantity<=0 THEN RAISE EXCEPTION 'Invalid BOQ quantity' USING ERRCODE='22023'; END IF;
  IF row_data."buyingPrice" IS NULL OR row_data."buyingCurrencyCode" IS NULL THEN
   price_state:='PENDING_PRICE'; pending:=pending+1;
  ELSE
   IF row_data."buyingPrice"<0 THEN RAISE EXCEPTION 'Invalid BOQ quantity or price' USING ERRCODE='22023'; END IF;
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

CREATE FUNCTION project_leads.read_boq_history(w uuid,k uuid,n integer,o integer,revision_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); commercial boolean:=(c->'actor'->>'commercial')::boolean;
 count_revisions integer; items jsonb:='[]'::jsonb; selected jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN
  RAISE EXCEPTION 'Invalid BOQ history page' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT count(*) INTO count_revisions FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision'
 AND action='boq.revision' AND "archivedAt" IS NULL;
 IF revision_id IS NULL THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'createdAt',a."createdAt",'actor',u.name,
   'snapshot',project_leads.boq_history_projection(a.diff,commercial,0,0)) ORDER BY a."createdAt" DESC,a.id DESC),'[]'::jsonb)
  INTO items FROM (SELECT id,"createdAt","actorId",diff FROM project_leads.audit_logs
   WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL
   ORDER BY "createdAt" DESC,id DESC LIMIT n OFFSET o) a LEFT JOIN project_leads.users u ON u.id=a."actorId";
 ELSE
  SELECT jsonb_build_object('id',a.id,'createdAt',a."createdAt",'actor',u.name,
   'snapshot',project_leads.boq_history_projection(a.diff,commercial,n,o))
  INTO selected FROM project_leads.audit_logs a LEFT JOIN project_leads.users u ON u.id=a."actorId"
  WHERE a.id=revision_id AND a."entityId"=k AND a."entityType"='boq_revision' AND a.action='boq.revision' AND a."archivedAt" IS NULL;
  IF selected IS NULL THEN RAISE EXCEPTION 'BOQ revision unavailable' USING ERRCODE='PT404'; END IF;
 END IF;
 RETURN c||jsonb_build_object('contract','project-leads-boq-history-v1','leadId',k,'revisionId',revision_id,
 'count',count_revisions,'offset',o,'limit',n,'items',items,'selected',selected);
END $pl$;

CREATE FUNCTION public.project_leads_boq_v1(p_workspace_id uuid,p_lead_id uuid,p_limit integer DEFAULT 25,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_boq(p_workspace_id,p_lead_id,p_limit,p_offset) $pl$;
CREATE FUNCTION public.project_leads_boq_history_v1(p_workspace_id uuid,p_lead_id uuid,p_limit integer DEFAULT 25,p_offset integer DEFAULT 0,p_revision_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_boq_history(p_workspace_id,p_lead_id,p_limit,p_offset,p_revision_id) $pl$;
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true,'engineeringLifecycle',true,'boqWorkspace',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.boq_decimal(numeric),project_leads.boq_pair_rate(text,text,date),project_leads.boq_convert(numeric,text,text,text,date),
 project_leads.boq_line_projection(jsonb,boolean),project_leads.boq_totals_projection(jsonb,boolean),project_leads.boq_history_projection(jsonb,boolean,integer,integer),
 project_leads.read_boq(uuid,uuid,integer,integer),project_leads.read_boq_history(uuid,uuid,integer,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_boq(uuid,uuid,integer,integer),project_leads.read_boq_history(uuid,uuid,integer,integer,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_boq_v1(uuid,uuid,integer,integer),public.project_leads_boq_history_v1(uuid,uuid,integer,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_boq_v1(uuid,uuid,integer,integer),public.project_leads_boq_history_v1(uuid,uuid,integer,integer,uuid) TO authenticated;
COMMIT;
