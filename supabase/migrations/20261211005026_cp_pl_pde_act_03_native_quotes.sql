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
DECLARE l project_leads.leads%ROWTYPE; c project_leads.clients%ROWTYPE; b jsonb; row_data jsonb;
 customer jsonb; lines jsonb:='[]'; money jsonb; rule jsonb; fx jsonb; policy jsonb; policy_id uuid;
 blockers text[]:=ARRAY[]::text[]; n integer; minor integer; tax_rate numeric; subtotal numeric; tax_total numeric;
 base_total numeric; approval_required boolean:=false; base_code text; quote_code text; validity date; date_text text;
 today date:=(statement_timestamp() AT TIME ZONE 'Asia/Manila')::date; fx_day date:=(statement_timestamp() AT TIME ZONE 'UTC')::date;
 notes boolean; contact_name text; line_unit_cost numeric;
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
 -- Use the existing ungranted native calculation kernel. Only customer fields leave the document RPC.
 b:=project_leads.boq_workspace_internal(w,k,2147483647,0,true,NULL);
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
  FOR row_data IN SELECT value FROM jsonb_array_elements(b->'lines') LOOP
   line_unit_cost:=project_leads.boq_convert((row_data->>'buyingPrice')::numeric,row_data->>'buyingCurrencyCode',quote_code,base_code,fx_day);
   lines:=lines||jsonb_build_array(jsonb_build_object('boqLineId',row_data->'id','sourceVersion',row_data->'version','position',row_data->'position',
    'section',row_data->'section','description',row_data->'description','partNo',row_data->'modelPartNo','quantity',row_data->'quantity',
    'unit',row_data->'unit'->'code','note',row_data->'note','sellingUnitPrice',row_data->'sellingUnitPrice','lineTotal',row_data->'sellingTotal','unitCost',trim_scale(line_unit_cost)::text));
  END LOOP;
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
 'lines',lines,'taxRule',rule,'fxSnapshot',fx,'commercial',jsonb_build_object('costTotal',b->'totals'->'costTotal','marginTotal',b->'totals'->'marginTotal',
 'marginPct',b->'totals'->'marginPct','markupPct',b->'markupPct','marginFloorPct',coalesce(policy->>'marginFloorPct','20'),'marginWarning',subtotal>0 AND (b->'totals'->>'marginPct')::numeric<coalesce(policy->>'marginFloorPct','20')::numeric,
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

-- Private document gateway only. No public issuance function or customer delivery is enabled.
CREATE FUNCTION project_leads.quote_prepare_issue(w uuid,k uuid,qid uuid,expected integer,qversion integer,contact_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); l project_leads.leads%ROWTYPE; q project_leads.quotes%ROWTYPE;
 p jsonb; commercial_data jsonb; approval jsonb; recipient text; policy jsonb;
BEGIN
 l:=project_leads.lock_lead(k,expected);
 IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Handover is completed' USING ERRCODE='PT409'; END IF;
 SELECT * INTO q FROM project_leads.quotes WHERE id=qid AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Quotation unavailable' USING ERRCODE='PT404'; END IF;
 IF q.version IS DISTINCT FROM qversion OR q.status<>'DRAFT' OR q."sentAt" IS NOT NULL THEN RAISE EXCEPTION 'Only the current approved draft can issue' USING ERRCODE='PT409'; END IF;
 IF EXISTS(SELECT 1 FROM project_leads.quotes x WHERE x."quoteNo"=q."quoteNo" AND x.revision>q.revision AND x."archivedAt" IS NULL) THEN RAISE EXCEPTION 'Only the latest quotation revision can issue' USING ERRCODE='PT409'; END IF;
 p:=project_leads.quote_current_draft(w,q,expected);commercial_data:=p->'commercial';
 IF coalesce(btrim(q."customerSnapshot"->>'letterheadName'),'')='' THEN RAISE EXCEPTION 'Configure a quotation letterhead name' USING ERRCODE='22023'; END IF;
 SELECT email INTO recipient FROM project_leads.contacts WHERE id=contact_id AND "clientId"=l."clientId" AND "archivedAt" IS NULL FOR SHARE;
 IF recipient IS NULL OR recipient!~'^[^[:space:]@]+@([a-zA-Z0-9-]+\.)*example\.test$' THEN RAISE EXCEPTION 'Disposable delivery requires an example.test contact belonging to the client' USING ERRCODE='22023'; END IF;
 IF commercial_data->>'approvalFxMissing'='true' THEN RAISE EXCEPTION 'Approval threshold requires an effective base-currency FX rate' USING ERRCODE='22023'; END IF;
 IF commercial_data->>'approvalRequired'='true' THEN
  SELECT diff INTO approval FROM project_leads.audit_logs WHERE "entityType"='quote' AND "entityId"=qid AND action='quote.approved' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
  IF approval->>'approvedVersion' IS DISTINCT FROM q.version::text OR approval->'policyId' IS DISTINCT FROM commercial_data->'policyId' OR approval->>'baseTotal' IS DISTINCT FROM commercial_data->>'baseTotal' THEN RAISE EXCEPTION 'Record current quotation approval before issue' USING ERRCODE='PT409'; END IF;
 END IF;
 SELECT value INTO policy FROM project_leads.settings WHERE key='quote_policy' AND "archivedAt" IS NULL AND "effectiveFrom"<=statement_timestamp() ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 RETURN c||jsonb_build_object('contract','project-leads-quote-issue-prepare-v1','leadId',k,'leadVersion',expected,'recipient',recipient,'quote',project_leads.quote_record(q,false),
 'followUpDays',coalesce(policy->'followUpDays','[3,7,14]'::jsonb),'fxSnapshot',p->'fxSnapshot');
END $pl$;

CREATE FUNCTION project_leads.quote_commit_issue(w uuid,k uuid,qid uuid,expected integer,qversion integer,contact_id uuid,files jsonb,delivery jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE prep jsonb:=project_leads.quote_prepare_issue(w,k,qid,expected,qversion,contact_id);
 actor uuid:=(prep->'actor'->>'id')::uuid; q project_leads.quotes%ROWTYPE; item jsonb; file_id uuid; pdf_id uuid; pdf_checksum text; pdf_filename text; format text; reference text;
 stamp timestamptz:=clock_timestamp(); previous project_leads.quotes%ROWTYPE; accepted_replaced boolean:=false; h project_leads.handovers%ROWTYPE; changed integer;
BEGIN
 SELECT * INTO q FROM project_leads.quotes WHERE id=qid;
 reference:=q."quoteNo"||'-R'||q.revision;
 IF files IS NULL OR jsonb_typeof(files)<>'array' OR jsonb_array_length(files)<>2 OR delivery IS NULL OR jsonb_typeof(delivery)<>'object'
 OR delivery->>'delivery' IS DISTINCT FROM 'CAPTURED_BY_DISPOSABLE_MAILBOX' OR delivery->>'recipient' IS DISTINCT FROM prep->>'recipient'
 OR coalesce(length(delivery->>'messageId'),0) NOT BETWEEN 1 AND 200
 THEN RAISE EXCEPTION 'Verified disposable delivery receipt and both original documents required' USING ERRCODE='22023'; END IF;
 IF (SELECT count(DISTINCT x->>'mimeType') FROM jsonb_array_elements(files) x)<>2 THEN RAISE EXCEPTION 'PDF and DOCX required' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(files) LOOP
  format:=CASE item->>'mimeType' WHEN 'application/pdf' THEN 'pdf' WHEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' THEN 'docx' END;
  IF format IS NULL OR item->>'filename' IS DISTINCT FROM reference||'.'||format OR coalesce(item->>'checksum','')!~'^[0-9a-f]{64}$'
  OR coalesce(item->>'storageKey','')!~('^quote/'||qid::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
  OR coalesce(item->>'sizeBytes','')!~'^[0-9]{1,7}$' OR (item->>'sizeBytes')::bigint NOT BETWEEN 8 AND 5242880
  THEN RAISE EXCEPTION 'Invalid original quotation document metadata' USING ERRCODE='22023'; END IF;
  file_id:=gen_random_uuid();
  INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,status,"scannedAt","uploadedById","createdById","updatedById","updatedAt")
  VALUES(file_id,item->>'storageKey',item->>'filename',item->>'mimeType',(item->>'sizeBytes')::bigint,item->>'checksum','READY',stamp,actor,actor,actor,stamp);
  INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId",kind,"fileVersion","uploadedById","createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),'quote',qid,file_id,'QUOTATION',1,actor,actor,actor,stamp);
  IF format='pdf' THEN pdf_id:=file_id;pdf_checksum:=item->>'checksum';pdf_filename:=item->>'filename'; END IF;
 END LOOP;
 IF pdf_id IS NULL OR delivery->>'checksum' IS DISTINCT FROM pdf_checksum OR delivery->>'filename' IS DISTINCT FROM pdf_filename THEN RAISE EXCEPTION 'Mailbox attachment checksum does not match the original PDF' USING ERRCODE='22023'; END IF;
 FOR previous IN SELECT * FROM project_leads.quotes WHERE "quoteNo"=q."quoteNo" AND "leadId"=k AND revision<q.revision AND "sentAt" IS NOT NULL AND status<>'SUPERSEDED' AND "archivedAt" IS NULL ORDER BY revision FOR UPDATE LOOP
  accepted_replaced:=accepted_replaced OR previous.status='ACCEPTED';
  UPDATE project_leads.quotes SET status='SUPERSEDED',version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=previous.id;
  UPDATE project_leads.quote_follow_ups SET status='CANCELLED',version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE "quoteId"=previous.id AND status='SCHEDULED' AND "archivedAt" IS NULL;
  PERFORM project_leads.client_audit(actor,'quote.superseded','quote',previous.id,jsonb_build_object('replacementId',qid));
 END LOOP;
 IF accepted_replaced THEN
  SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL AND "completedAt" IS NULL FOR UPDATE;
  IF FOUND THEN
   UPDATE project_leads.handover_checklist_items i SET "isComplete"=false,"completedAt"=NULL,"completedById"=NULL,"updatedAt"=stamp,"updatedById"=actor,version=i.version+1
   FROM project_leads.checklist_item_defs d WHERE i."handoverId"=h.id AND i."definitionId"=d.id AND i."archivedAt" IS NULL AND i."isComplete" AND (d."autoCheckRule"='procurement_list_generated' OR d.key='scope_boq_approved');
   GET DIAGNOSTICS changed=ROW_COUNT;
   IF changed>0 OR h."procurementListGeneratedAt" IS NOT NULL THEN
    UPDATE project_leads.handovers SET "procurementListGeneratedAt"=NULL,"updatedAt"=stamp,"updatedById"=actor,version=version+1 WHERE id=h.id;
    PERFORM project_leads.client_audit(actor,'handover.procurement.invalidated','handover',h.id,jsonb_build_object('reason','accepted quotation superseded','scopeChanged',true,'previousGeneration',h."procurementListGeneratedAt"));
   END IF;
  END IF;
 END IF;
 UPDATE project_leads.quotes SET status='SENT',"sentAt"=stamp,"sentById"=actor,"documentFileId"=pdf_id,"fxSnapshot"=prep->'fxSnapshot',version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=qid RETURNING * INTO q;
 UPDATE project_leads.leads SET version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=k;
 INSERT INTO project_leads.quote_follow_ups(id,"leadId","quoteId","assignedToId","scheduledAt","createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),k,qid,actor,stamp+((x#>>'{}')::integer*interval '24 hours'),actor,actor,stamp FROM jsonb_array_elements(prep->'followUpDays') x;
 INSERT INTO project_leads.posts(id,"leadId","authorId",kind,body,"createdById","updatedById","updatedAt")
 VALUES(gen_random_uuid(),k,actor,'SYSTEM','Quotation '||reference||' sent to disposable mailbox.',actor,actor,stamp);
 PERFORM project_leads.client_audit(actor,'quote.sent.synthetic','quote',qid,jsonb_build_object('messageId',delivery->>'messageId','recipient',delivery->>'recipient','checksum',pdf_checksum,'filename',pdf_filename,'delivery','CAPTURED_BY_DISPOSABLE_MAILBOX'));
 RETURN (prep-ARRAY['recipient','fxSnapshot','followUpDays','quote','leadVersion'])||jsonb_build_object('contract','project-leads-quote-issue-v1','quoteId',qid,'lead',project_leads.read_lead_overview(w,k)->'lead','quote',project_leads.quote_record(q,true),'delivery',delivery);
END $pl$;

CREATE FUNCTION project_leads.quote_issued_object(w uuid,qid uuid,format text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); f record; mime text;
BEGIN
 mime:=CASE format WHEN 'pdf' THEN 'application/pdf' WHEN 'docx' THEN 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' END;
 IF mime IS NULL THEN RAISE EXCEPTION 'Select PDF or DOCX' USING ERRCODE='22023'; END IF;
 SELECT sf."storageKey",sf."originalName",sf."mimeType",sf.checksum,sf."sizeBytes",a.id AS attachment_id INTO f
 FROM project_leads.quotes q JOIN project_leads.leads l ON l.id=q."leadId" JOIN project_leads.attachments a ON a."ownerType"='quote' AND a."ownerId"=q.id
 JOIN project_leads.stored_files sf ON sf.id=a."fileId"
 WHERE q.id=qid AND q."sentAt" IS NOT NULL AND q."archivedAt" IS NULL AND l."archivedAt" IS NULL AND a.kind='QUOTATION' AND a."archivedAt" IS NULL
 AND sf.status='READY' AND sf."scannedAt" IS NOT NULL AND sf."archivedAt" IS NULL AND sf."mimeType"=mime
 ORDER BY a."fileVersion",a."createdAt",a.id LIMIT 1;
 IF NOT FOUND THEN RAISE EXCEPTION 'Original issued quotation document unavailable' USING ERRCODE='PT404'; END IF;
 RETURN c||jsonb_build_object('contract','project-leads-quote-issued-object-v1','quoteId',qid,'attachmentId',f.attachment_id,'filename',f."originalName",'mimeType',f."mimeType",'checksum',f.checksum,'sizeBytes',f."sizeBytes",'storageKey',f."storageKey");
END $pl$;

-- Callable only by the existing private processing connection, never by CRM clients.
-- No new cron job or production scheduler is installed by this candidate.
CREATE FUNCTION project_leads.quote_run_due(at_time timestamptz) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE today date:=(at_time AT TIME ZONE 'Asia/Manila')::date; item record; q project_leads.quotes%ROWTYPE; followup project_leads.quote_follow_ups%ROWTYPE; lead_row project_leads.leads%ROWTYPE; actor uuid; expired integer:=0; reminders integer:=0;
BEGIN
 IF at_time IS NULL THEN RAISE EXCEPTION 'Processing time required' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT DISTINCT l.id FROM project_leads.leads l JOIN project_leads.quotes x ON x."leadId"=l.id WHERE l."archivedAt" IS NULL AND x.status='SENT' AND x."archivedAt" IS NULL
 AND (x."validityDate"<today OR EXISTS(SELECT 1 FROM project_leads.quote_follow_ups f WHERE f."quoteId"=x.id AND f.status='SCHEDULED' AND f."scheduledAt"<=at_time AND f."archivedAt" IS NULL)) ORDER BY l.id LOOP
  SELECT * INTO lead_row FROM project_leads.leads WHERE id=item.id AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND OR EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=lead_row."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=item.id AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN CONTINUE; END IF;
  FOR q IN SELECT * FROM project_leads.quotes WHERE "leadId"=item.id AND status='SENT' AND "validityDate"<today AND "archivedAt" IS NULL ORDER BY id FOR UPDATE LOOP
   UPDATE project_leads.quotes SET status='EXPIRED',version=version+1,"updatedAt"=at_time WHERE id=q.id;
   UPDATE project_leads.leads SET version=version+1,"updatedAt"=at_time WHERE id=item.id;
   UPDATE project_leads.quote_follow_ups SET status='CANCELLED',version=version+1,"updatedAt"=at_time WHERE "quoteId"=q.id AND status='SCHEDULED' AND "archivedAt" IS NULL;
   PERFORM project_leads.client_audit(NULL,'quote.expired','quote',q.id,jsonb_build_object('processedAt',at_time,'validityCutoff',today));
   expired:=expired+1;
  END LOOP;
  FOR followup IN SELECT f.* FROM project_leads.quote_follow_ups f JOIN project_leads.quotes x ON x.id=f."quoteId" WHERE f."leadId"=item.id AND f.status='SCHEDULED' AND f."scheduledAt"<=at_time AND f."archivedAt" IS NULL AND x.status='SENT' AND x."archivedAt" IS NULL ORDER BY f.id FOR UPDATE OF f LOOP
   IF EXISTS(SELECT 1 FROM project_leads.audit_logs WHERE "entityType"='quote_follow_up' AND "entityId"=followup.id AND action='quote.followup.reminded' AND "archivedAt" IS NULL) THEN CONTINUE; END IF;
   SELECT * INTO q FROM project_leads.quotes WHERE id=followup."quoteId";actor:=coalesce(followup."assignedToId",q."sentById");
   IF actor IS NULL THEN CONTINUE; END IF;
   UPDATE project_leads.quote_follow_ups SET version=version+1,"updatedAt"=at_time WHERE id=followup.id;
   INSERT INTO project_leads.posts(id,"leadId","authorId",kind,body,"updatedAt") VALUES(gen_random_uuid(),item.id,actor,'SYSTEM','Scheduled follow-up due for quotation '||q."quoteNo"||'-R'||q.revision||'.',at_time);
   PERFORM project_leads.client_audit(NULL,'quote.followup.reminded','quote_follow_up',followup.id,jsonb_build_object('processedAt',at_time,'quoteId',q.id));
   reminders:=reminders+1;
  END LOOP;
 END LOOP;
 RETURN jsonb_build_object('expired',expired,'reminders',reminders);
END $pl$;

REVOKE ALL ON FUNCTION project_leads.quote_prepare_issue(uuid,uuid,uuid,integer,integer,uuid),project_leads.quote_commit_issue(uuid,uuid,uuid,integer,integer,uuid,jsonb,jsonb),project_leads.quote_issued_object(uuid,uuid,text),project_leads.quote_run_due(timestamptz) FROM PUBLIC,anon,authenticated,service_role;

-- FR-G9: existing pre_bid_submissions and original pre_bid attachment owner.
CREATE FUNCTION project_leads.tender_record(t project_leads.pre_bid_submissions) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('id',t.id,'leadId',t."leadId",'version',t.version,'deadline',t.deadline,'status',t.status,'bidBondStatus',t."bidBondStatus",'notes',t.notes,'submittedAt',t."submittedAt",'overdue',t.status='PREPARING' AND coalesce(t.deadline<statement_timestamp(),false),
 'documents',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'fileId',f.id,'filename',f."originalName",'mimeType',f."mimeType",'sizeBytes',f."sizeBytes",'checksum',f.checksum,'scannedAt',f."scannedAt",'fileVersion',a."fileVersion",'current',f.id IS NOT DISTINCT FROM t."documentFileId") ORDER BY a."fileVersion" DESC,a.id),'[]'::jsonb)
 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='pre_bid' AND a."ownerId"=t.id AND a.kind='OTHER' AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NOT NULL))
$pl$;
CREATE FUNCTION project_leads.read_tenders(w uuid,k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF NOT EXISTS(SELECT 1 FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 RETURN c||jsonb_build_object('contract','project-leads-tenders-v1','leadId',k,'items',(SELECT coalesce(jsonb_agg(project_leads.tender_record(t) ORDER BY t.deadline NULLS LAST,t."createdAt" DESC,t.id),'[]'::jsonb) FROM project_leads.pre_bid_submissions t WHERE t."leadId"=k AND t."archivedAt" IS NULL));
END $pl$;
CREATE FUNCTION project_leads.write_tender(w uuid,k uuid,tid uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid; t project_leads.pre_bid_submissions%ROWTYPE;
 due timestamptz; submitted timestamptz; state project_leads.pre_bid_status; bond text; tender_notes text; stamp timestamptz:=clock_timestamp();
BEGIN
 IF f IS NULL OR jsonb_typeof(f)<>'object' OR f-ARRAY['deadline','submittedAt','status','bidBondStatus','notes']<>'{}'::jsonb OR EXISTS(SELECT 1 FROM jsonb_each(f) e WHERE jsonb_typeof(e.value) NOT IN ('string','null')) OR coalesce(f->>'status','') NOT IN ('PREPARING','SUBMITTED','WON','LOST') OR length(coalesce(f->>'bidBondStatus',''))>40 OR length(coalesce(f->>'notes',''))>10000 THEN RAISE EXCEPTION 'Invalid tender fields' USING ERRCODE='22023'; END IF;
 IF (tid IS NULL AND expected IS NOT NULL) OR (tid IS NOT NULL AND (expected IS NULL OR expected<1)) THEN RAISE EXCEPTION 'Invalid tender version' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF tid IS NOT NULL THEN
  SELECT * INTO t FROM project_leads.pre_bid_submissions WHERE id=tid AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tender unavailable' USING ERRCODE='PT404'; END IF;
  IF t.version<>expected THEN RAISE EXCEPTION 'Tender changed' USING ERRCODE='PT409'; END IF;
 END IF;
 due:=nullif(f->>'deadline','')::timestamptz;
 submitted:=CASE WHEN f?'submittedAt' THEN nullif(f->>'submittedAt','')::timestamptz ELSE t."submittedAt" END;
 state:=(f->>'status')::project_leads.pre_bid_status; bond:=nullif(btrim(f->>'bidBondStatus'),''); tender_notes:=f->>'notes';
 IF state<>'PREPARING' AND submitted IS NULL THEN RAISE EXCEPTION 'Record actual submission time' USING ERRCODE='22023'; END IF;
 IF tid IS NULL THEN
  INSERT INTO project_leads.pre_bid_submissions(id,"leadId",deadline,status,"bidBondStatus",notes,"submittedAt","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,due,state,bond,tender_notes,submitted,actor,actor,stamp) RETURNING * INTO t;
 ELSE
  UPDATE project_leads.pre_bid_submissions SET deadline=due,status=state,"bidBondStatus"=bond,notes=tender_notes,"submittedAt"=submitted,version=version+1,"updatedById"=actor,"updatedAt"=stamp WHERE id=tid RETURNING * INTO t;
 END IF;
 PERFORM project_leads.client_audit(actor,CASE WHEN tid IS NULL THEN 'tender.created' ELSE 'tender.updated' END,'pre_bid',t.id,jsonb_build_object('leadId',k,'status',state,'deadline',due,'bidBondStatus',bond,'submittedAt',submitted));
 RETURN c||jsonb_build_object('contract','project-leads-tender-write-v1','leadId',k,'tender',project_leads.tender_record(t));
END $pl$;
CREATE FUNCTION public.project_leads_tenders_v1(p_workspace_id uuid,p_lead_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_tenders(p_workspace_id,p_lead_id) $pl$;
CREATE FUNCTION public.project_leads_tender_write_v1(p_workspace_id uuid,p_lead_id uuid,p_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_tender(p_workspace_id,p_lead_id,p_id,p_expected_version,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.tender_record(project_leads.pre_bid_submissions),project_leads.read_tenders(uuid,uuid),project_leads.write_tender(uuid,uuid,uuid,integer,jsonb),public.project_leads_tenders_v1(uuid,uuid),public.project_leads_tender_write_v1(uuid,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_tenders(uuid,uuid),project_leads.write_tender(uuid,uuid,uuid,integer,jsonb),public.project_leads_tenders_v1(uuid,uuid),public.project_leads_tender_write_v1(uuid,uuid,uuid,integer,jsonb) TO authenticated;

-- Reuse the existing trusted document processor and retain every prior version.
CREATE FUNCTION project_leads.tender_document_context(w uuid,k uuid,writing boolean,expected integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); t project_leads.pre_bid_submissions%ROWTYPE;
BEGIN
 IF writing THEN c:=project_leads.require_lead_write(w); END IF;
 SELECT b.* INTO t FROM project_leads.pre_bid_submissions b JOIN project_leads.leads l ON l.id=b."leadId" WHERE b.id=k AND b."archivedAt" IS NULL AND l."archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tender unavailable' USING ERRCODE='PT404'; END IF;
 IF writing AND expected IS DISTINCT FROM t.version THEN RAISE EXCEPTION 'Tender changed' USING ERRCODE='PT409'; END IF;
 RETURN c;
END $pl$;
CREATE FUNCTION project_leads.commit_tender_document(w uuid,k uuid,expected integer,filename text,mime text,bytes bigint,checksum_value text,storage_key text,extracted text) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.tender_document_context(w,k,true,expected); actor uuid:=(c->'actor'->>'id')::uuid; t project_leads.pre_bid_submissions%ROWTYPE;
 file_id uuid:=gen_random_uuid(); attachment_id uuid:=gen_random_uuid(); latest integer; stamp timestamptz:=clock_timestamp();
BEGIN
 IF filename IS NULL OR filename<>btrim(filename) OR length(filename) NOT BETWEEN 1 AND 255 OR filename~'[[:cntrl:]]' OR strpos(filename,'/')>0 OR strpos(filename,chr(92))>0
 OR mime IS NULL OR NOT ((mime='application/pdf' AND filename~*'\.pdf$') OR (mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document' AND filename~*'\.docx$') OR (mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' AND filename~*'\.xlsx$'))
 OR bytes IS NULL OR bytes NOT BETWEEN 12 AND 5242880 OR checksum_value IS NULL OR checksum_value!~'^[0-9a-f]{64}$' OR storage_key IS NULL OR storage_key!~('^pre_bid/'||k::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$') OR length(extracted)>200000 THEN RAISE EXCEPTION 'Invalid tender document' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM project_leads.leads l JOIN project_leads.pre_bid_submissions b ON b."leadId"=l.id WHERE b.id=k AND l."archivedAt" IS NULL FOR SHARE OF l;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tender lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT * INTO t FROM project_leads.pre_bid_submissions WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND OR t.version IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Tender changed' USING ERRCODE='PT409'; END IF;
 SELECT coalesce(max("fileVersion"),0)+1 INTO latest FROM project_leads.attachments WHERE "ownerType"='pre_bid' AND "ownerId"=k AND kind='OTHER';
 INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,"extractedText",status,"scannedAt","uploadedById","createdById","updatedById","updatedAt") VALUES(file_id,storage_key,filename,mime,bytes,checksum_value,extracted,'READY',stamp,actor,actor,actor,stamp);
 INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId",kind,"fileVersion","uploadedById","createdById","updatedById","updatedAt") VALUES(attachment_id,'pre_bid',k,file_id,'OTHER',latest,actor,actor,actor,stamp);
 UPDATE project_leads.pre_bid_submissions SET "documentFileId"=file_id,version=version+1,"updatedAt"=stamp,"updatedById"=actor WHERE id=k RETURNING * INTO t;
 PERFORM project_leads.client_audit(actor,'tender.document.uploaded','pre_bid',k,jsonb_build_object('attachmentId',attachment_id,'fileId',file_id,'fileVersion',latest,'checksum',checksum_value));
 RETURN c||jsonb_build_object('contract','project-leads-tender-document-commit-v1','tenderId',k,'tender',project_leads.tender_record(t));
END $pl$;
CREATE FUNCTION project_leads.tender_document_object(w uuid,k uuid,attachment_id uuid,preview boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.tender_document_context(w,k,false,NULL); f record;
BEGIN
 SELECT sf."storageKey",sf."originalName",sf."mimeType" INTO f FROM project_leads.attachments a JOIN project_leads.stored_files sf ON sf.id=a."fileId" WHERE a.id=attachment_id AND a."ownerType"='pre_bid' AND a."ownerId"=k AND a.kind='OTHER' AND a."archivedAt" IS NULL AND sf.status='READY' AND sf."archivedAt" IS NULL AND sf."scannedAt" IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tender document unavailable' USING ERRCODE='PT404'; END IF;
 IF preview IS DISTINCT FROM false THEN RAISE EXCEPTION 'Select download' USING ERRCODE='22023'; END IF;
 RETURN c||jsonb_build_object('storageKey',f."storageKey",'filename',f."originalName",'mimeType',f."mimeType");
END $pl$;
REVOKE ALL ON FUNCTION project_leads.tender_document_context(uuid,uuid,boolean,integer),project_leads.commit_tender_document(uuid,uuid,integer,text,text,bigint,text,text,text),project_leads.tender_document_object(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;

COMMIT;
