-- CP-PL-PDE-ACT-03: inactive native quotation candidate.
-- Reuses existing BOQ calculation, quotation tables and signed context.
BEGIN;
CREATE FUNCTION project_leads.quote_customer_projection(s jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT CASE WHEN s IS NULL OR jsonb_typeof(s)<>'object' THEN NULL ELSE jsonb_build_object(
 'schemaVersion',s->'schemaVersion','leadName',s->'leadName','clientName',s->'clientName','clientAddress',s->'clientAddress',
 'contactName',s->'contactName','letterheadName',s->'letterheadName','letterheadAddress',s->'letterheadAddress',
 'designObjectives',s->'designObjectives','scopeIn',s->'scopeIn','scopeOut',s->'scopeOut','currencyCode',s->'currencyCode',
 'minorUnit',s->'minorUnit','taxName',s->'taxName','taxRate',s->'taxRate','validityDate',s->'validityDate',
 'showNotes',s->'showNotes','paymentTerms',s->'paymentTerms','deliveryTerms',s->'deliveryTerms','exclusions',s->'exclusions',
 'lines',(SELECT coalesce(jsonb_agg(jsonb_build_object('boqLineId',x->'boqLineId','position',x->'position','section',x->'section',
 'description',x->'description','partNo',x->'partNo','quantity',x->'quantity','unit',x->'unit','note',CASE WHEN s->>'showNotes'='true' THEN x->'note' END,
 'sellingUnitPrice',x->'sellingUnitPrice','lineTotal',x->'lineTotal') ORDER BY n),'[]'::jsonb)
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s->'lines')='array' THEN s->'lines' ELSE '[]'::jsonb END) WITH ORDINALITY a(x,n)),
 'totals',CASE WHEN jsonb_typeof(s->'totals')='object' THEN jsonb_build_object('subtotal',s->'totals'->'subtotal','taxTotal',s->'totals'->'taxTotal','grandTotal',s->'totals'->'grandTotal') END)
 END
$pl$;
CREATE FUNCTION project_leads.quote_record(q project_leads.quotes,commercial boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('id',q.id,'leadId',q."leadId",'quoteNo',q."quoteNo",'revision',q.revision,'version',q.version,'status',q.status,
 'currencyCode',q."currencyCode",'subtotal',trim_scale(q.subtotal)::text,'taxTotal',trim_scale(q."taxTotal")::text,'grandTotal',trim_scale(q."grandTotal")::text,
 'taxRate',trim_scale(q."taxRateSnapshot")::text,'validityDate',q."validityDate",'showNotes',q."showNotes",'sentAt',q."sentAt",'acceptedAt',q."acceptedAt",
 'customerSnapshot',project_leads.quote_customer_projection(q."customerSnapshot"))
 || CASE WHEN commercial THEN jsonb_build_object('costTotal',trim_scale(q."costTotal")::text,'marginTotal',trim_scale(q."marginTotal")::text,
 'marginPct',trim_scale(q."marginPct")::text,'markupPct',trim_scale(q."markupPctSnapshot")::text) ELSE '{}'::jsonb END
$pl$;
CREATE FUNCTION project_leads.quote_calculate(w uuid,k uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE l project_leads.leads%ROWTYPE; c project_leads.clients%ROWTYPE; b jsonb; page_data jsonb; row_data jsonb;
 customer jsonb; lines jsonb:='[]'; money jsonb; rule jsonb; fx jsonb; policy jsonb; policy_id uuid;
 blockers text[]:=ARRAY[]::text[]; o integer:=0; n integer; minor integer; tax_rate numeric; subtotal numeric; tax_total numeric;
 base_total numeric; approval_required boolean:=false; base_code text; quote_code text; validity date; date_text text;
 today date:=(statement_timestamp() AT TIME ZONE 'Asia/Manila')::date; fx_day date:=(statement_timestamp() AT TIME ZONE 'UTC')::date;
 notes boolean; contact_name text; line_unit_cost numeric; buying project_leads.boq_lines%ROWTYPE;
 cost_sum numeric:=0; margin_sum numeric; margin_pct numeric; markup_text text; raw_cost numeric;
BEGIN
 IF f IS NULL OR jsonb_typeof(f)<>'object' OR f-ARRAY['showNotes','validityDate','paymentTerms','deliveryTerms','exclusions','letterheadName','letterheadAddress']<>'{}'::jsonb
 OR jsonb_typeof(f->'showNotes') IS DISTINCT FROM 'boolean'
 OR EXISTS(SELECT 1 FROM jsonb_each(f) x WHERE x.key<>'showNotes' AND jsonb_typeof(x.value) NOT IN ('string','null'))
 OR length(coalesce(f->>'paymentTerms',''))>4000 OR length(coalesce(f->>'deliveryTerms',''))>4000 OR length(coalesce(f->>'exclusions',''))>10000
 OR length(coalesce(f->>'letterheadName',''))>200 OR length(coalesce(f->>'letterheadAddress',''))>1000
 THEN RAISE EXCEPTION 'Invalid quotation fields' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF expected IS NULL OR expected<>l.version THEN RAISE EXCEPTION 'Lead or BOQ changed. Reload before preparing quotation.' USING ERRCODE='PT409'; END IF;
 b:=project_leads.read_boq(w,k,100,0);
 -- Private computation only. Public preview and mutation retain their existing commercial capabilities.
 SELECT coalesce((SELECT value#>>'{}' FROM project_leads.settings WHERE key='markup_pct' AND "archivedAt" IS NULL AND "effectiveFrom"<=statement_timestamp() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1),'35') INTO markup_text;
 SELECT * INTO c FROM project_leads.clients WHERE id=l."clientId" AND "archivedAt" IS NULL;
 IF NOT FOUND THEN blockers:=array_append(blockers,'Select an active client.'); END IF;
 SELECT name INTO contact_name FROM project_leads.contacts WHERE id=l."contactId" AND "clientId"=l."clientId" AND "archivedAt" IS NULL;
 quote_code:=b->>'currencyCode'; SELECT "minorUnit" INTO minor FROM project_leads.currencies WHERE currencies.code=quote_code AND "isActive" AND "archivedAt" IS NULL;
 SELECT coalesce((SELECT value#>>'{}' FROM project_leads.settings WHERE key='base_currency' AND "archivedAt" IS NULL AND "effectiveFrom"<=statement_timestamp() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1),'PHP') INTO base_code;
 -- The same effective-rate ordering as the native BOQ calculation; do not expose this internal snapshot.
 SELECT jsonb_build_object('baseCurrencyCode',base_code,'quoteCurrencyCode',quote_code,'calculationDate',fx_day,'rates',
  coalesce(jsonb_agg(jsonb_build_object('fromCurrencyCode',x."fromCurrencyCode",'toCurrencyCode',x."toCurrencyCode",'rate',trim_scale(x.rate)::text,'effectiveDate',x."effectiveDate",'id',x.id) ORDER BY x."fromCurrencyCode",x."toCurrencyCode"),'[]'::jsonb))
 INTO fx FROM (SELECT DISTINCT ON ("fromCurrencyCode","toCurrencyCode") id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate" FROM project_leads.fx_rates
 WHERE "archivedAt" IS NULL AND "effectiveDate"<=fx_day ORDER BY "fromCurrencyCode","toCurrencyCode","effectiveDate" DESC,id DESC) x;
 SELECT jsonb_build_object('id',t.id,'name',t.name,'ratePct',trim_scale(t."ratePct")::text,'effectiveFrom',t."effectiveFrom",'effectiveTo',t."effectiveTo")
 INTO rule FROM project_leads.tax_rules t WHERE t."currencyCode"=quote_code AND t."archivedAt" IS NULL AND t."effectiveFrom"<=today AND (t."effectiveTo" IS NULL OR t."effectiveTo">=today)
 AND (t."clientId"=l."clientId" OR (t."clientId" IS NULL AND t."isDefault")) ORDER BY (t."clientId" IS NOT NULL) DESC,t."effectiveFrom" DESC,t."ruleKey" DESC LIMIT 1;
 IF rule IS NULL AND quote_code='PHP' THEN rule:=jsonb_build_object('id',NULL,'name','PHP VAT (default)','ratePct','12','effectiveFrom',NULL,'effectiveTo',NULL); END IF;
 IF rule IS NULL THEN blockers:=array_append(blockers,'Configure a tax rule for '||quote_code||'.'); ELSE tax_rate:=(rule->>'ratePct')::numeric; IF tax_rate NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Invalid tax rate' USING ERRCODE='22023'; END IF; END IF;
 n:=(b->>'lineCount')::integer;
 IF n=0 THEN blockers:=array_append(blockers,'Add at least one BOQ line.'); END IF;
 IF (b->'totals'->>'pending')::integer>0 THEN blockers:=array_append(blockers,(b->'totals'->>'pending')||' BOQ line(s) need a buying price.'); END IF;
 IF (b->'totals'->>'missingFx')::integer>0 THEN blockers:=array_append(blockers,(b->'totals'->>'missingFx')||' BOQ line(s) need an effective FX rate.'); END IF;
 date_text:=nullif(f->>'validityDate','');
 IF date_text IS NOT NULL AND date_text!~'^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Use ISO quotation validity date' USING ERRCODE='22023'; END IF;
 validity:=coalesce(date_text::date,today+30); IF validity<today THEN blockers:=array_append(blockers,'Validity date must not be in the past.'); END IF;
 notes:=(f->>'showNotes')::boolean;
 WHILE o<n LOOP
  page_data:=CASE WHEN o=0 THEN b ELSE project_leads.read_boq(w,k,100,o) END;
  FOR row_data IN SELECT value FROM jsonb_array_elements(page_data->'lines') LOOP
   SELECT * INTO STRICT buying FROM project_leads.boq_lines WHERE id=(row_data->>'id')::uuid AND "leadId"=k AND "archivedAt" IS NULL;
   line_unit_cost:=project_leads.boq_convert(buying."buyingPrice",buying."buyingCurrencyCode",quote_code,base_code,fx_day);
   IF row_data->>'pricingState'='PRICED' THEN
    raw_cost:=project_leads.boq_convert(project_leads.boq_decimal(buying."buyingPrice"*buying.quantity),buying."buyingCurrencyCode",quote_code,base_code,fx_day);
    cost_sum:=project_leads.boq_decimal(cost_sum+raw_cost);
   END IF;
   lines:=lines||jsonb_build_array(jsonb_build_object('boqLineId',row_data->'id','sourceVersion',row_data->'version','position',row_data->'position',
    'section',row_data->'section','description',row_data->'description','partNo',row_data->'modelPartNo','quantity',row_data->'quantity',
    'unit',row_data->'unit'->'code','note',row_data->'note','sellingUnitPrice',row_data->'sellingUnitPrice','lineTotal',row_data->'sellingTotal','unitCost',trim_scale(line_unit_cost)::text));
  END LOOP;
  o:=o+100;
 END LOOP;
 margin_sum:=project_leads.boq_decimal((b->'totals'->>'sellingTotal')::numeric-cost_sum);
 margin_pct:=CASE WHEN (b->'totals'->>'sellingTotal')::numeric=0 THEN 0 ELSE round(project_leads.boq_decimal(project_leads.boq_decimal(round(margin_sum,80)/(b->'totals'->>'sellingTotal')::numeric)*100),2) END;
 IF cardinality(blockers)=0 THEN
  subtotal:=(b->'totals'->>'sellingTotal')::numeric;
  tax_total:=round(project_leads.boq_decimal(project_leads.boq_decimal(subtotal*tax_rate)/100),minor);
  money:=jsonb_build_object('subtotal',round(subtotal,minor)::text,'taxTotal',tax_total::text,'grandTotal',round(subtotal+tax_total,minor)::text);
 END IF;
 customer:=project_leads.quote_customer_projection(jsonb_build_object('schemaVersion',1,'leadName',l.name,'clientName',coalesce(c.name,''),'clientAddress',coalesce(c.address,''),'contactName',contact_name,
 'letterheadName',btrim(coalesce(f->>'letterheadName','')),'letterheadAddress',coalesce(f->>'letterheadAddress',''),'designObjectives',l."designObjectives",'scopeIn',l."scopeIn",'scopeOut',l."scopeOut",
 'currencyCode',quote_code,'minorUnit',minor,'taxName',rule->>'name','taxRate',rule->>'ratePct','validityDate',validity,'showNotes',notes,'paymentTerms',f->>'paymentTerms',
 'deliveryTerms',f->>'deliveryTerms','exclusions',f->>'exclusions','lines',lines,'totals',money));
 SELECT id,value INTO policy_id,policy FROM project_leads.settings WHERE key='quote_policy' AND "archivedAt" IS NULL AND "effectiveFrom"<=statement_timestamp() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 IF money IS NOT NULL AND policy->>'approvalThreshold' IS NOT NULL THEN
  base_total:=project_leads.boq_convert((money->>'grandTotal')::numeric,quote_code,base_code,base_code,fx_day);
  IF base_total IS NOT NULL THEN approval_required:=base_total>(policy->>'approvalThreshold')::numeric; END IF;
 END IF;
 RETURN jsonb_build_object('ready',cardinality(blockers)=0,'blockers',to_jsonb(blockers),'locked',b->'locked','customerSnapshot',customer,
 'lines',lines,'taxRule',rule,'fxSnapshot',fx,'commercial',jsonb_build_object('costTotal',coalesce(b->'totals'->'costTotal',to_jsonb(round(cost_sum,minor)::text)),'marginTotal',coalesce(b->'totals'->'marginTotal',to_jsonb(round(margin_sum,minor)::text)),
 'marginPct',coalesce(b->'totals'->'marginPct',to_jsonb(round(margin_pct,2)::text)),'markupPct',coalesce(b->'markupPct',to_jsonb(trim_scale(markup_text::numeric)::text)),'marginFloorPct',coalesce(policy->>'marginFloorPct','20'),'marginWarning',subtotal>0 AND coalesce((b->'totals'->>'marginPct')::numeric,margin_pct)<coalesce(policy->>'marginFloorPct','20')::numeric,
 'approvalRequired',approval_required,'approvalFxMissing',money IS NOT NULL AND policy->>'approvalThreshold' IS NOT NULL AND base_total IS NULL,'policyId',policy_id,'baseTotal',trim_scale(base_total)::text));
END $pl$;
CREATE FUNCTION project_leads.read_quotes(w uuid,k uuid,qid uuid,n integer,o integer,search_query text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); commercial boolean:=(c->'actor'->>'commercial')::boolean;
 search_text text:=lower(btrim(coalesce(search_query,''))); total integer; items jsonb; followups jsonb; lead_data jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 50 OR o IS NULL OR o<0 OR length(search_text)>120 THEN RAISE EXCEPTION 'Invalid quotation page' USING ERRCODE='22023'; END IF;
 IF k IS NOT NULL THEN lead_data:=project_leads.read_lead_overview(w,k)->'lead'; END IF;
 WITH matching AS (SELECT q AS row_data,l.name lead_name,l."leadNo" lead_no FROM project_leads.quotes q JOIN project_leads.leads l ON l.id=q."leadId"
 WHERE q."archivedAt" IS NULL AND l."archivedAt" IS NULL AND (k IS NULL OR q."leadId"=k) AND (qid IS NULL OR q.id=qid)
 AND (search_text='' OR position(search_text IN lower(concat_ws(' ',q."quoteNo",l.name,l."leadNo",q.status::text)))>0))
 SELECT (SELECT count(*) FROM matching),coalesce((SELECT jsonb_agg(project_leads.quote_record(x.row_data,commercial)||jsonb_build_object('leadName',x.lead_name,'leadNo',x.lead_no) ORDER BY (x.row_data)."quoteNo" DESC,(x.row_data).revision DESC,(x.row_data).id)
 FROM (SELECT * FROM matching ORDER BY (row_data)."quoteNo" DESC,(row_data).revision DESC,(row_data).id LIMIT n OFFSET o) x),'[]'::jsonb) INTO total,items;
 IF qid IS NOT NULL AND total=0 THEN RAISE EXCEPTION 'Quotation unavailable' USING ERRCODE='PT404'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'quoteId',f."quoteId",'version',f.version,'status',f.status,'scheduledAt',f."scheduledAt",'completedAt',f."completedAt",'notes',f.notes,'assigneeName',u.name) ORDER BY f."scheduledAt",f.id),'[]'::jsonb)
 INTO followups FROM project_leads.quote_follow_ups f LEFT JOIN project_leads.users u ON u.id=f."assignedToId" WHERE k IS NOT NULL AND f."leadId"=k AND f."archivedAt" IS NULL;
 RETURN c||jsonb_build_object('contract','project-leads-quotes-v1','lead',lead_data,'count',total,'offset',o,'limit',n,'items',items,'followUps',followups);
END $pl$;
CREATE FUNCTION project_leads.preview_quote(w uuid,k uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); p jsonb;
BEGIN
 IF c->'actor'->>'commercial' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Commercial quotation capability required' USING ERRCODE='42501'; END IF;
 p:=project_leads.quote_calculate(w,k,expected,f);
 RETURN c||jsonb_build_object('contract','project-leads-quote-preview-v1','leadId',k,'leadVersion',expected)|| (p-ARRAY['lines','fxSnapshot','taxRule']);
END $pl$;
-- Shared draft revalidation. The internal result is never granted to client roles.
CREATE FUNCTION project_leads.quote_current_draft(w uuid,q project_leads.quotes,expected integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE p jsonb; customer jsonb:=q."customerSnapshot"; internal jsonb;
BEGIN
 IF customer IS NULL OR q."sentAt" IS NOT NULL OR q.status NOT IN ('DRAFT','PENDING_APPROVAL') THEN RAISE EXCEPTION 'Original editable quotation unavailable' USING ERRCODE='PT409'; END IF;
 p:=project_leads.quote_calculate(w,q."leadId",expected,jsonb_build_object('showNotes',q."showNotes",'validityDate',q."validityDate",'paymentTerms',q."paymentTerms",'deliveryTerms',q."deliveryTerms",'exclusions',q.exclusions,'letterheadName',customer->>'letterheadName','letterheadAddress',customer->>'letterheadAddress'));
 internal:=p->'commercial';
 IF p->>'ready' IS DISTINCT FROM 'true' OR p->'customerSnapshot' IS DISTINCT FROM customer
 OR (internal->>'markupPct')::numeric IS DISTINCT FROM q."markupPctSnapshot"
 OR (internal->>'costTotal')::numeric IS DISTINCT FROM q."costTotal"
 OR (internal->>'marginTotal')::numeric IS DISTINCT FROM q."marginTotal"
 OR p->'taxRule' IS DISTINCT FROM q."taxRuleSnapshot"
 OR (SELECT count(*) FROM project_leads.quote_lines WHERE "quoteId"=q.id AND "archivedAt" IS NULL)<>jsonb_array_length(p->'lines')
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p->'lines') x WHERE NOT EXISTS(SELECT 1 FROM project_leads.quote_lines y WHERE y."quoteId"=q.id AND y."archivedAt" IS NULL AND y."boqLineId"=(x->>'boqLineId')::uuid AND y.note IS NOT DISTINCT FROM x->>'note' AND y.quantity=(x->>'quantity')::numeric AND y."unitPrice"=round((x->>'sellingUnitPrice')::numeric,4) AND y."lineTotal"=round((x->>'lineTotal')::numeric,4) AND y."unitCost" IS NOT DISTINCT FROM round((x->>'unitCost')::numeric,4)))
 THEN RAISE EXCEPTION 'BOQ, client or pricing changed. Refresh the draft.' USING ERRCODE='PT409'; END IF;
 RETURN p;
END $pl$;
CREATE FUNCTION project_leads.quote_draft_document(w uuid,k uuid,qid uuid,qversion integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); q project_leads.quotes%ROWTYPE; expected integer;
BEGIN
 SELECT l.version INTO expected FROM project_leads.leads l WHERE l.id=k AND l."archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT * INTO q FROM project_leads.quotes WHERE id=qid AND "leadId"=k AND "archivedAt" IS NULL;
 IF NOT FOUND OR q."customerSnapshot" IS NULL THEN RAISE EXCEPTION 'Original quotation unavailable' USING ERRCODE='PT404'; END IF;
 IF q.version IS DISTINCT FROM qversion THEN RAISE EXCEPTION 'Quotation changed. Reload.' USING ERRCODE='PT409'; END IF;
 IF q."sentAt" IS NOT NULL THEN RAISE EXCEPTION 'Issued document must be retrieved from original storage' USING ERRCODE='PT409'; END IF;
 PERFORM project_leads.quote_current_draft(w,q,expected);
 RETURN c||jsonb_build_object('contract','project-leads-quote-draft-document-v1','leadId',k,'quote',project_leads.quote_record(q,false));
END $pl$;
CREATE FUNCTION public.project_leads_quote_draft_document_v1(p_workspace_id uuid,p_lead_id uuid,p_quote_id uuid,p_quote_version integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.quote_draft_document(p_workspace_id,p_lead_id,p_quote_id,p_quote_version) $pl$;
REVOKE ALL ON FUNCTION project_leads.quote_current_draft(uuid,project_leads.quotes,integer),project_leads.quote_draft_document(uuid,uuid,uuid,integer),public.project_leads_quote_draft_document_v1(uuid,uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.quote_draft_document(uuid,uuid,uuid,integer),public.project_leads_quote_draft_document_v1(uuid,uuid,uuid,integer) TO authenticated;
CREATE FUNCTION project_leads.write_quote(w uuid,k uuid,expected integer,op text,qid uuid,qversion integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid; l project_leads.leads%ROWTYPE;
 q project_leads.quotes%ROWTYPE; p jsonb; customer jsonb; internal jsonb; rule jsonb; money jsonb; item jsonb; rid uuid; number_text text; rev integer; max_no bigint;
 stamp timestamptz:=clock_timestamp(); today date:=(stamp AT TIME ZONE 'Asia/Manila')::date; policy_evidence jsonb; note_text text; followup project_leads.quote_follow_ups%ROWTYPE;
BEGIN
 IF op IS NULL OR op NOT IN ('create','update','revise','request_approval','approve','return_draft','decide','complete_followup') OR f IS NULL OR jsonb_typeof(f)<>'object' THEN RAISE EXCEPTION 'Invalid quotation operation' USING ERRCODE='22023'; END IF;
 l:=project_leads.lock_lead(k,expected);
 IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Handover is completed. Reopen before changing quotation.' USING ERRCODE='PT409'; END IF;
 IF op='complete_followup' THEN
  IF f-ARRAY['notes']<>'{}'::jsonb OR jsonb_typeof(f->'notes') IS DISTINCT FROM 'string' OR length(btrim(f->>'notes')) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Record the customer contact outcome' USING ERRCODE='22023'; END IF;
  UPDATE project_leads.quote_follow_ups x SET status='COMPLETED',"completedAt"=stamp,notes=btrim(f->>'notes'),version=x.version+1,"updatedAt"=stamp,"updatedById"=actor
  WHERE x.id=qid AND x."leadId"=k AND x.version=qversion AND x.status='SCHEDULED' AND x."archivedAt" IS NULL AND EXISTS(SELECT 1 FROM project_leads.quotes y WHERE y.id=x."quoteId" AND y.status='SENT' AND y."archivedAt" IS NULL) RETURNING * INTO followup;
  IF NOT FOUND THEN RAISE EXCEPTION 'Follow-up changed or unavailable' USING ERRCODE='PT409'; END IF;
  SELECT * INTO q FROM project_leads.quotes WHERE id=followup."quoteId";
  INSERT INTO project_leads.posts(id,"leadId","authorId",kind,body,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,actor,'SYSTEM','Customer contact recorded for quotation '||q."quoteNo"||'-R'||q.revision||'.',actor,actor,stamp);
  PERFORM project_leads.client_audit(actor,'quote.followup.completed','quote_follow_up',qid,jsonb_build_object('quoteId',q.id,'notes',followup.notes));
  RETURN c||jsonb_build_object('contract','project-leads-quote-write-v1','operation',op,'recordId',qid,'lead',project_leads.read_lead_overview(w,k)->'lead','quote',project_leads.quote_record(q,true));
 END IF;
 IF op='create' THEN
  IF qid IS NOT NULL OR qversion IS NOT NULL THEN RAISE EXCEPTION 'New quotation cannot specify identity' USING ERRCODE='22023'; END IF;
 ELSE
  SELECT * INTO q FROM project_leads.quotes WHERE id=qid AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Quotation unavailable' USING ERRCODE='PT404'; END IF;
  IF qversion IS DISTINCT FROM q.version THEN RAISE EXCEPTION 'Quotation changed. Reload.' USING ERRCODE='PT409'; END IF;
 END IF;
 IF op IN ('create','update','revise') THEN
  IF op='update' AND (q.status<>'DRAFT' OR q."sentAt" IS NOT NULL) THEN RAISE EXCEPTION 'Only an unsent draft can be edited' USING ERRCODE='PT409'; END IF;
  IF op='revise' AND (q."sentAt" IS NULL OR q.status NOT IN ('SENT','ACCEPTED','REJECTED','EXPIRED','SUPERSEDED') OR EXISTS(SELECT 1 FROM project_leads.quotes y WHERE y."quoteNo"=q."quoteNo" AND y.revision>q.revision)) THEN RAISE EXCEPTION 'Revise the latest issued quotation' USING ERRCODE='PT409'; END IF;
  p:=project_leads.quote_calculate(w,k,expected,f);
  IF p->>'ready'<>'true' THEN RAISE EXCEPTION 'Quotation not ready: %',p->'blockers' USING ERRCODE='22023'; END IF;
  customer:=p->'customerSnapshot';internal:=p->'commercial';rule:=p->'taxRule';money:=customer->'totals';
  IF op='create' THEN
   PERFORM pg_advisory_xact_lock(710601);
   number_text:='QT-'||extract(year from today)::integer||'-';
   SELECT coalesce(max(substring("quoteNo" from length(number_text)+1)::bigint),0) INTO max_no FROM project_leads.quotes WHERE "quoteNo" LIKE number_text||'%' AND substring("quoteNo" from length(number_text)+1)~'^[0-9]{1,9}$';
   IF max_no>=999999999 THEN RAISE EXCEPTION 'Quotation numbering exhausted' USING ERRCODE='PT409'; END IF;
   number_text:=number_text||lpad((max_no+1)::text,greatest(4,length((max_no+1)::text)),'0');rev:=1;rid:=gen_random_uuid();
  ELSIF op='revise' THEN number_text:=q."quoteNo";rev:=q.revision+1;rid:=gen_random_uuid();
  ELSE number_text:=q."quoteNo";rev:=q.revision;rid:=q.id; END IF;
  IF op='update' THEN
   UPDATE project_leads.quotes SET "currencyCode"=customer->>'currencyCode',"taxRuleId"=(rule->>'id')::uuid,"markupPctSnapshot"=(internal->>'markupPct')::numeric,"fxSnapshot"=p->'fxSnapshot',"taxRuleSnapshot"=rule,"taxRateSnapshot"=(rule->>'ratePct')::numeric,
   subtotal=(money->>'subtotal')::numeric,"taxTotal"=(money->>'taxTotal')::numeric,"grandTotal"=(money->>'grandTotal')::numeric,"costTotal"=(internal->>'costTotal')::numeric,"marginTotal"=(internal->>'marginTotal')::numeric,"marginPct"=(internal->>'marginPct')::numeric,
   "showNotes"=(customer->>'showNotes')::boolean,"validityDate"=(customer->>'validityDate')::date,"paymentTerms"=customer->>'paymentTerms',"deliveryTerms"=customer->>'deliveryTerms',exclusions=customer->>'exclusions',
   "customerSnapshot"=customer,version=q.version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=rid;
   UPDATE project_leads.quote_lines SET "archivedAt"=stamp,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE "quoteId"=rid AND "archivedAt" IS NULL;
  ELSE
   INSERT INTO project_leads.quotes(id,"leadId","quoteNo",revision,"currencyCode","taxRuleId","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot",subtotal,"taxTotal","grandTotal","costTotal","marginTotal","marginPct","showNotes","validityDate","paymentTerms","deliveryTerms",exclusions,"customerSnapshot","createdById","updatedById","updatedAt")
   VALUES(rid,k,number_text,rev,customer->>'currencyCode',(rule->>'id')::uuid,(internal->>'markupPct')::numeric,p->'fxSnapshot',rule,(rule->>'ratePct')::numeric,(money->>'subtotal')::numeric,(money->>'taxTotal')::numeric,(money->>'grandTotal')::numeric,(internal->>'costTotal')::numeric,(internal->>'marginTotal')::numeric,(internal->>'marginPct')::numeric,(customer->>'showNotes')::boolean,(customer->>'validityDate')::date,customer->>'paymentTerms',customer->>'deliveryTerms',customer->>'exclusions',customer,actor,actor,stamp);
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p->'lines') LOOP
   INSERT INTO project_leads.quote_lines(id,"quoteId","boqLineId",description,note,quantity,unit,"unitPrice","lineTotal","unitCost","createdById","updatedById","updatedAt")
   VALUES(gen_random_uuid(),rid,(item->>'boqLineId')::uuid,item->>'description',item->>'note',(item->>'quantity')::numeric,item->>'unit',(item->>'sellingUnitPrice')::numeric,(item->>'lineTotal')::numeric,(item->>'unitCost')::numeric,actor,actor,stamp);
  END LOOP;
  PERFORM project_leads.client_audit(actor,CASE WHEN op='update' THEN 'quote.draft.updated' ELSE 'quote.draft.created' END,'quote',rid,jsonb_build_object('quoteNo',number_text,'revision',rev,'sourceId',CASE WHEN op='revise' THEN qid END,'leadVersion',expected+1));
 ELSIF op IN ('request_approval','approve','return_draft') THEN
  IF f<>'{}'::jsonb OR q."sentAt" IS NOT NULL OR (op='request_approval' AND q.status<>'DRAFT') OR (op<>'request_approval' AND q.status<>'PENDING_APPROVAL') THEN RAISE EXCEPTION 'Quotation approval state changed' USING ERRCODE='PT409'; END IF;
  IF op='approve' AND c->'actor'->>'role'<>'admin' THEN RAISE EXCEPTION 'Existing Admin approval capability required' USING ERRCODE='42501'; END IF;
  policy_evidence:='{}';
  IF op<>'return_draft' THEN
   p:=project_leads.quote_current_draft(w,q,expected);
   internal:=p->'commercial';
   IF internal->>'approvalFxMissing'='true' THEN RAISE EXCEPTION 'Approval threshold requires an effective base-currency FX rate' USING ERRCODE='22023'; END IF;
   IF op='request_approval' AND internal->>'approvalRequired'<>'true' THEN RAISE EXCEPTION 'Quotation below configured approval threshold' USING ERRCODE='22023'; END IF;
   policy_evidence:=jsonb_build_object('approvedVersion',q.version+1,'policyId',internal->'policyId','baseTotal',internal->'baseTotal');
  END IF;
  rid:=q.id;
  UPDATE project_leads.quotes SET status=CASE WHEN op='request_approval' THEN 'PENDING_APPROVAL'::project_leads.quote_status ELSE 'DRAFT'::project_leads.quote_status END,version=q.version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=rid;
  PERFORM project_leads.client_audit(actor,CASE op WHEN 'request_approval' THEN 'quote.approval.requested' WHEN 'approve' THEN 'quote.approved' ELSE 'quote.approval.returned' END,'quote',rid,policy_evidence);
 ELSE
  IF f-ARRAY['status','note']<>'{}'::jsonb OR f->>'status' IS NULL OR f->>'status' NOT IN ('ACCEPTED','REJECTED') OR length(coalesce(f->>'note',''))>2000 THEN RAISE EXCEPTION 'Invalid quotation decision' USING ERRCODE='22023'; END IF;
  IF q.status<>'SENT' OR q."sentAt" IS NULL OR q."validityDate" IS NULL OR q."validityDate"<today THEN RAISE EXCEPTION 'Only a current valid sent quotation can be accepted or rejected' USING ERRCODE='PT409'; END IF;
  rid:=q.id;
  UPDATE project_leads.quotes SET status=(f->>'status')::project_leads.quote_status,"acceptedAt"=CASE WHEN f->>'status'='ACCEPTED' THEN stamp END,version=q.version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=rid;
  UPDATE project_leads.quote_follow_ups SET status='CANCELLED',version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE "quoteId"=rid AND status='SCHEDULED' AND "archivedAt" IS NULL;
  INSERT INTO project_leads.posts(id,"leadId","authorId",kind,body,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,actor,'SYSTEM','Quotation '||q."quoteNo"||'-R'||q.revision||' '||lower(f->>'status')||'.',actor,actor,stamp);
  PERFORM project_leads.client_audit(actor,'quote.'||lower(f->>'status'),'quote',rid,f);
  IF f->>'status'='ACCEPTED' THEN PERFORM project_leads.change_lead_stage(w,k,expected,jsonb_build_object('stageKey','po_received','reason','Customer accepted quotation '||q."quoteNo"||'-R'||q.revision)); END IF;
 END IF;
 UPDATE project_leads.leads SET version=expected+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=k AND version=expected;
 SELECT * INTO q FROM project_leads.quotes WHERE id=rid;
 RETURN c||jsonb_build_object('contract','project-leads-quote-write-v1','operation',op,'recordId',rid,'lead',project_leads.read_lead_overview(w,k)->'lead','quote',project_leads.quote_record(q,true));
END $pl$;
CREATE FUNCTION public.project_leads_quotes_v1(p_workspace_id uuid,p_lead_id uuid DEFAULT NULL,p_quote_id uuid DEFAULT NULL,p_limit integer DEFAULT 25,p_offset integer DEFAULT 0,p_query text DEFAULT '') RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_quotes(p_workspace_id,p_lead_id,p_quote_id,p_limit,p_offset,p_query) $pl$;
CREATE FUNCTION public.project_leads_quote_preview_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.preview_quote(p_workspace_id,p_lead_id,p_expected_version,p_fields) $pl$;
CREATE FUNCTION public.project_leads_quote_write_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_operation text,p_quote_id uuid,p_quote_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_quote(p_workspace_id,p_lead_id,p_expected_version,p_operation,p_quote_id,p_quote_version,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.quote_customer_projection(jsonb),project_leads.quote_record(project_leads.quotes,boolean),project_leads.quote_calculate(uuid,uuid,integer,jsonb),project_leads.read_quotes(uuid,uuid,uuid,integer,integer,text),project_leads.preview_quote(uuid,uuid,integer,jsonb),project_leads.write_quote(uuid,uuid,integer,text,uuid,integer,jsonb),public.project_leads_quotes_v1(uuid,uuid,uuid,integer,integer,text),public.project_leads_quote_preview_v1(uuid,uuid,integer,jsonb),public.project_leads_quote_write_v1(uuid,uuid,integer,text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_quotes(uuid,uuid,uuid,integer,integer,text),project_leads.preview_quote(uuid,uuid,integer,jsonb),project_leads.write_quote(uuid,uuid,integer,text,uuid,integer,jsonb),public.project_leads_quotes_v1(uuid,uuid,uuid,integer,integer,text),public.project_leads_quote_preview_v1(uuid,uuid,integer,jsonb),public.project_leads_quote_write_v1(uuid,uuid,integer,text,uuid,integer,jsonb) TO authenticated;
CREATE FUNCTION project_leads.quote_configuration(w uuid,k uuid,op text,f jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor uuid:=(c->'actor'->>'id')::uuid; l project_leads.leads%ROWTYPE;
 rule_code text; rule_client uuid; rule_name text; rule_rate numeric; rule_date date; rule_key text; threshold_text text; margin_text text; days jsonb;
 rid uuid; rule_rows jsonb; currencies jsonb; policy jsonb; stamp timestamptz:=clock_timestamp()::timestamptz(3);
BEGIN
 IF c->'actor'->>'commercial' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Commercial quotation capability required' USING ERRCODE='42501'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF op IS NULL OR op NOT IN ('read','tax','policy') OR f IS NULL OR jsonb_typeof(f)<>'object' THEN RAISE EXCEPTION 'Invalid quotation configuration operation' USING ERRCODE='22023'; END IF;
 IF op<>'read' AND c->'actor'->>'role'<>'admin' THEN RAISE EXCEPTION 'Existing Admin configuration capability required' USING ERRCODE='42501'; END IF;
 IF op='read' THEN
  IF f<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid configuration read' USING ERRCODE='22023'; END IF;
 ELSIF op='tax' THEN
  IF f-ARRAY['currencyCode','clientId','name','ratePct','effectiveFrom']<>'{}'::jsonb OR EXISTS(SELECT 1 FROM jsonb_each(f) x WHERE jsonb_typeof(x.value) NOT IN ('string','null')) THEN RAISE EXCEPTION 'Invalid tax fields' USING ERRCODE='22023'; END IF;
  rule_code:=upper(btrim(f->>'currencyCode'));rule_client:=nullif(f->>'clientId','')::uuid;rule_name:=btrim(f->>'name');
  IF rule_name IS NULL OR length(rule_name) NOT BETWEEN 1 AND 120 OR coalesce(f->>'ratePct','') !~ '^\d{1,3}(\.\d{1,4})?$' OR coalesce(f->>'effectiveFrom','') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION 'Enter a tax name, rate and ISO effective date' USING ERRCODE='22023'; END IF;
  rule_rate:=(f->>'ratePct')::numeric;rule_date:=(f->>'effectiveFrom')::date;
  IF rule_rate NOT BETWEEN 0 AND 100 OR NOT EXISTS(SELECT 1 FROM project_leads.currencies x WHERE x.code=rule_code AND "isActive" AND "archivedAt" IS NULL) OR (rule_client IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.clients WHERE id=rule_client AND "archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Invalid tax rule currency, client or rate' USING ERRCODE='22023'; END IF;
  rule_key:='quote:'||rule_code||':'||coalesce(rule_client::text,'default')||':'||rule_date::text;
  INSERT INTO project_leads.tax_rules(id,"ruleKey",name,"currencyCode","clientId","ratePct","effectiveFrom","isDefault","createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),rule_key,rule_name,rule_code,rule_client,rule_rate,rule_date,rule_client IS NULL,actor,actor,stamp) ON CONFLICT("ruleKey") DO NOTHING RETURNING id INTO rid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tax rule already exists for client, currency and date' USING ERRCODE='PT409'; END IF;
  PERFORM project_leads.client_audit(actor,'quote.tax.created','tax_rule',rid,jsonb_build_object('ruleKey',rule_key,'ratePct',rule_rate));
 ELSE
  IF f-ARRAY['approvalThreshold','marginFloorPct','followUpDays']<>'{}'::jsonb OR jsonb_typeof(f->'marginFloorPct') IS DISTINCT FROM 'string' OR jsonb_typeof(f->'followUpDays') IS DISTINCT FROM 'array' OR (f ? 'approvalThreshold' AND jsonb_typeof(f->'approvalThreshold') NOT IN ('null','string')) THEN RAISE EXCEPTION 'Invalid quote policy fields' USING ERRCODE='22023'; END IF;
  threshold_text:=nullif(btrim(f->>'approvalThreshold'),'');margin_text:=btrim(f->>'marginFloorPct');
  IF (threshold_text IS NOT NULL AND threshold_text !~ '^\d{1,18}(\.\d{1,4})?$') OR margin_text !~ '^\d{1,3}(\.\d{1,4})?$' OR margin_text::numeric>100 OR jsonb_array_length(f->'followUpDays')>12 THEN RAISE EXCEPTION 'Invalid quote policy values' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(f->'followUpDays') x WHERE jsonb_typeof(x)<>'number' OR (x#>>'{}') !~ '^\d{1,3}$') THEN RAISE EXCEPTION 'Use whole follow-up days' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(f->'followUpDays') x WHERE (x#>>'{}')::integer NOT BETWEEN 1 AND 365) OR (SELECT count(DISTINCT x) FROM jsonb_array_elements(f->'followUpDays') x)<>jsonb_array_length(f->'followUpDays') THEN RAISE EXCEPTION 'Use distinct follow-up days from 1 to 365' USING ERRCODE='22023'; END IF;
  SELECT coalesce(jsonb_agg((x#>>'{}')::integer ORDER BY (x#>>'{}')::integer),'[]'::jsonb) INTO days FROM jsonb_array_elements(f->'followUpDays') x;
  policy:=jsonb_build_object('approvalThreshold',threshold_text,'marginFloorPct',margin_text,'followUpDays',days);
  INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),'quote_policy',policy,stamp,actor,actor,stamp) ON CONFLICT DO NOTHING RETURNING id INTO rid;
  IF NOT FOUND THEN RAISE EXCEPTION 'A quotation policy was saved at the same instant. Retry.' USING ERRCODE='PT409'; END IF;
  PERFORM project_leads.client_audit(actor,'quote.policy.updated','lead',k,policy);
 END IF;
 SELECT value||jsonb_build_object('policyId',id) INTO policy FROM project_leads.settings WHERE key='quote_policy' AND "archivedAt" IS NULL AND "effectiveFrom"<=clock_timestamp()::timestamptz(3) ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 policy:=coalesce(policy,'{"approvalThreshold":null,"marginFloorPct":"20","followUpDays":[3,7,14],"policyId":null}'::jsonb);
 SELECT coalesce(jsonb_agg(jsonb_build_object('code',x.code,'name',x.name) ORDER BY x.code),'[]'::jsonb) INTO currencies FROM project_leads.currencies x WHERE x."isActive" AND x."archivedAt" IS NULL;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'currencyCode',x."currencyCode",'clientId',x."clientId",'name',x.name,'ratePct',trim_scale(x."ratePct")::text,'effectiveFrom',x."effectiveFrom",'effectiveTo',x."effectiveTo") ORDER BY x."currencyCode",x."effectiveFrom" DESC,x.id),'[]'::jsonb)
 INTO rule_rows FROM project_leads.tax_rules x WHERE x."archivedAt" IS NULL AND (x."clientId" IS NULL OR x."clientId"=l."clientId");
 RETURN c||jsonb_build_object('contract','project-leads-quote-config-v1','leadId',k,'operation',op,'recordId',rid,'clientId',l."clientId",'currencies',currencies,'taxRules',rule_rows,'policy',policy);
END $pl$;
CREATE FUNCTION public.project_leads_quote_config_v1(p_workspace_id uuid,p_lead_id uuid,p_operation text DEFAULT 'read',p_fields jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.quote_configuration(p_workspace_id,p_lead_id,p_operation,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.quote_configuration(uuid,uuid,text,jsonb),public.project_leads_quote_config_v1(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.quote_configuration(uuid,uuid,text,jsonb),public.project_leads_quote_config_v1(uuid,uuid,text,jsonb) TO authenticated;
COMMIT;
