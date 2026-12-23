-- M5.1 inactive read-only candidate. No table, record, or previous RPC changes.
BEGIN;
CREATE FUNCTION project_leads.rfq_compare(w uuid,lead_key uuid,rfq_ids uuid[],line_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); l project_leads.leads%ROWTYPE;
 base_code text; quote_code text; minor integer; day date:=(statement_timestamp() AT TIME ZONE 'UTC')::date;
 comparison jsonb;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501'; END IF;
 IF lead_key IS NULL OR rfq_ids IS NULL OR cardinality(rfq_ids) NOT BETWEEN 1 AND 50 OR line_ids IS NULL OR cardinality(line_ids) NOT BETWEEN 1 AND 200
 OR (SELECT count(DISTINCT x) FROM unnest(rfq_ids) x)<>cardinality(rfq_ids)
 OR (SELECT count(DISTINCT x) FROM unnest(line_ids) x)<>cardinality(line_ids) THEN
  RAISE EXCEPTION 'Select distinct RFQs and BOQ lines' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=lead_key AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF (SELECT count(*) FROM project_leads.boq_lines b WHERE b.id=ANY(line_ids) AND b."leadId"=lead_key AND b."archivedAt" IS NULL)<>cardinality(line_ids)
 OR (SELECT count(*) FROM project_leads.rfqs r WHERE r.id=ANY(rfq_ids) AND r."leadId"=lead_key AND r."archivedAt" IS NULL AND r.status IN ('REPLIED','APPLIED'))<>cardinality(rfq_ids) THEN
  RAISE EXCEPTION 'Selected RFQ or BOQ line is unavailable or not finalized' USING ERRCODE='PT409'; END IF;
 SELECT value#>>'{}' INTO base_code FROM project_leads.settings WHERE key='base_currency' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=statement_timestamp() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 base_code:=coalesce(base_code,'PHP'); quote_code:=coalesce(l."quoteCurrencyCode",base_code);
 SELECT "minorUnit" INTO minor FROM project_leads.currencies WHERE code=quote_code AND "isActive" AND "archivedAt" IS NULL;
 IF NOT FOUND OR minor NOT BETWEEN 0 AND 4 THEN RAISE EXCEPTION 'Choose an active quote currency' USING ERRCODE='22023'; END IF;
 -- A duplicate live source-line reference is ambiguous; never silently double count it.
 IF EXISTS(SELECT 1 FROM project_leads.rfq_lines x WHERE x."rfqId"=ANY(rfq_ids) AND x."boqLineId"=ANY(line_ids) AND x."archivedAt" IS NULL GROUP BY x."rfqId",x."boqLineId" HAVING count(*)>1) THEN
  RAISE EXCEPTION 'Ambiguous RFQ source line' USING ERRCODE='PT409'; END IF;
 WITH selected_rfqs AS (
  SELECT r.id,r."rfqNo",r.version,r.status,r."supplierId",s.name AS supplier,
   coalesce((SELECT a.diff->'sourceVersions' FROM project_leads.audit_logs a WHERE a."entityType"='rfq' AND a."entityId"=r.id AND a.action='rfq.draft.saved' AND a."archivedAt" IS NULL
    ORDER BY (a.diff->>'rfqVersion')::integer DESC NULLS LAST,a."createdAt" DESC,a.id DESC LIMIT 1),'{}'::jsonb) AS source_versions
  FROM project_leads.rfqs r JOIN project_leads.suppliers s ON s.id=r."supplierId" WHERE r.id=ANY(rfq_ids)
 ), source_lines AS (
  SELECT b.id,b.version,b.position,b.description,b.quantity FROM project_leads.boq_lines b WHERE b.id=ANY(line_ids)
 ), offers AS (
  SELECT r.id AS rfq_id,b.id AS boq_id,b.version AS boq_version,b.position,b.description,b.quantity,
   x.id AS quote_id,x.version AS quote_version,(r.source_versions->>b.id::text)::integer AS source_version,
   x.quantity AS quoted_quantity,x."quotedPrice" AS price,x."quotedCurrencyCode" AS currency,x."quotedLeadTimeDays" AS lead_time,
   CASE WHEN x.id IS NULL OR x."quotedPrice" IS NULL OR x."quotedCurrencyCode" IS NULL THEN 'INCOMPLETE'
    WHEN (r.source_versions->>b.id::text)::integer IS DISTINCT FROM b.version OR x.quantity IS DISTINCT FROM b.quantity THEN 'STALE_SOURCE'
    WHEN cc.code IS NULL THEN 'INACTIVE_CURRENCY' ELSE 'READY' END AS initial_state
  FROM selected_rfqs r CROSS JOIN source_lines b
  LEFT JOIN project_leads.rfq_lines x ON x."rfqId"=r.id AND x."boqLineId"=b.id AND x."archivedAt" IS NULL
  LEFT JOIN project_leads.currencies cc ON cc.code=x."quotedCurrencyCode" AND cc."isActive" AND cc."archivedAt" IS NULL
 ), converted AS (
  SELECT *,CASE WHEN initial_state='READY' THEN project_leads.boq_convert(price,currency,quote_code,base_code,day) END AS unit_value,
   CASE WHEN initial_state='READY' THEN project_leads.boq_convert(project_leads.boq_decimal(price*quantity),currency,quote_code,base_code,day) END AS extended_value
  FROM offers
 ), classified AS (
  SELECT *,CASE WHEN initial_state='READY' AND (unit_value IS NULL OR extended_value IS NULL) THEN 'MISSING_FX' ELSE initial_state END AS state,
   round(unit_value,minor) AS normalized_unit,round(extended_value,minor) AS normalized_total FROM converted
 ), ranked AS (
  SELECT *,min(unit_value) FILTER(WHERE state='READY') OVER(PARTITION BY boq_id) AS min_unit FROM classified
 ), totals AS (
  SELECT rfq_id,count(*) FILTER(WHERE state='READY')::integer AS comparable_count,
   CASE WHEN bool_and(state='READY') THEN sum(extended_value) END AS complete_total,
   jsonb_agg(jsonb_build_object('boqLineId',boq_id,'boqVersion',boq_version,'description',description,
    'quantity',trim_scale(quantity)::text,'quotationLineId',quote_id,'quotationLineVersion',quote_version,
    'sourceVersion',source_version,'quotedQuantity',trim_scale(quoted_quantity)::text,'quotedPrice',trim_scale(price)::text,'quotedCurrencyCode',currency,
    'leadTimeDays',lead_time,'state',state,'normalizedUnitPrice',normalized_unit::text,'normalizedTotal',normalized_total::text,
    'exactNormalizedUnitPrice',trim_scale(unit_value)::text,'exactNormalizedTotal',trim_scale(extended_value)::text,
    'lowest',coalesce(state='READY' AND unit_value=min_unit,false)) ORDER BY position,boq_id) AS lines
  FROM ranked GROUP BY rfq_id
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('rfqId',r.id,'rfqNo',r."rfqNo",'rfqVersion',r.version,'status',r.status,
  'supplierId',r."supplierId",'supplier',r.supplier,'comparableCount',t.comparable_count,'completeTotal',round(t.complete_total,minor)::text,'exactCompleteTotal',trim_scale(t.complete_total)::text,
  'lowestComplete',coalesce(t.complete_total=ranked_total.min_total,false),'lines',t.lines) ORDER BY r.id),'[]'::jsonb) INTO comparison
 FROM selected_rfqs r JOIN totals t ON t.rfq_id=r.id CROSS JOIN (SELECT min(complete_total) AS min_total FROM totals) ranked_total;
 RETURN c||jsonb_build_object('contract','project-leads-rfq-compare-v1','leadId',lead_key,'leadVersion',l.version,
  'currencyCode',quote_code,'minorUnit',minor,'calculationDate',day,'lineIds',to_jsonb(line_ids),'quotations',comparison);
END $pl$;
CREATE FUNCTION public.project_leads_rfq_compare_v1(p_workspace_id uuid,p_lead_id uuid,p_rfq_ids uuid[],p_line_ids uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.rfq_compare(p_workspace_id,p_lead_id,p_rfq_ids,p_line_ids) $pl$;
REVOKE ALL ON FUNCTION project_leads.rfq_compare(uuid,uuid,uuid[],uuid[]),public.project_leads_rfq_compare_v1(uuid,uuid,uuid[],uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.rfq_compare(uuid,uuid,uuid[],uuid[]),public.project_leads_rfq_compare_v1(uuid,uuid,uuid[],uuid[]) TO authenticated;
COMMIT;
