-- Inactive B4 candidate. No production data writes at installation.
BEGIN;
-- Quoted Excel TSV: embedded tabs/newlines, doubled quotes, CRLF, empty cells.
-- Bounded chunks avoid repeatedly copying an entire large cell.
CREATE FUNCTION project_leads.boq_clipboard_rows(txt text) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE ch text; buffer text:=''; chunks text[]:='{}'; row_cells text[]:='{}'; rows jsonb:='[]';
 quoted boolean:=false; ended_quote boolean:=false; skip_lf boolean:=false; delimiter boolean;
BEGIN
 IF txt IS NULL OR length(txt)>500000 THEN RAISE EXCEPTION 'Paste up to 500000 characters.' USING ERRCODE='22023'; END IF;
 FOREACH ch IN ARRAY string_to_array(txt,NULL) LOOP
  IF skip_lf THEN skip_lf:=false;IF ch=E'\n' THEN CONTINUE;END IF;END IF;
  delimiter:=false;
  IF quoted THEN
   IF ch='"' THEN quoted:=false;ended_quote:=true;
   ELSE buffer:=buffer||ch;END IF;
  ELSIF ended_quote AND ch='"' THEN
   buffer:=buffer||'"';quoted:=true;ended_quote:=false;
  ELSIF ch IN (E'\t',E'\n',E'\r') THEN
   delimiter:=true;
  ELSIF ch='"' AND buffer='' AND cardinality(chunks)=0 AND NOT ended_quote THEN quoted:=true;
  ELSE
   IF ended_quote OR ch='"' THEN RAISE EXCEPTION 'Invalid quoted clipboard cell.' USING ERRCODE='22023'; END IF;
   buffer:=buffer||ch;
  END IF;
  IF delimiter THEN
   row_cells:=array_append(row_cells,array_to_string(array_append(chunks,buffer),''));
   buffer:='';chunks:='{}';ended_quote:=false;
   IF cardinality(row_cells)>80 THEN RAISE EXCEPTION 'Paste up to 80 columns.' USING ERRCODE='22023'; END IF;
   IF ch<>E'\t' THEN
    skip_lf:=ch=E'\r';
    IF EXISTS(SELECT 1 FROM unnest(row_cells) x WHERE x<>'') THEN rows:=rows||jsonb_build_array(to_jsonb(row_cells));END IF;
    row_cells:='{}';
    IF jsonb_array_length(rows)>201 THEN RAISE EXCEPTION 'Paste up to 200 data rows.' USING ERRCODE='22023'; END IF;
   END IF;
  ELSIF length(buffer)>=1024 THEN
   chunks:=array_append(chunks,buffer);buffer:='';
  END IF;
 END LOOP;
 IF quoted THEN RAISE EXCEPTION 'Unclosed quoted clipboard cell.' USING ERRCODE='22023'; END IF;
 row_cells:=array_append(row_cells,array_to_string(array_append(chunks,buffer),''));
 IF cardinality(row_cells)>80 THEN RAISE EXCEPTION 'Paste up to 80 columns.' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(row_cells) x WHERE x<>'') THEN rows:=rows||jsonb_build_array(to_jsonb(row_cells));END IF;
 IF jsonb_array_length(rows)>201 THEN RAISE EXCEPTION 'Paste up to 200 data rows.' USING ERRCODE='22023'; END IF;
 RETURN rows;
END $pl$;

CREATE FUNCTION project_leads.boq_import_rows(txt text,mapping jsonb,header boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE rows jsonb; row_cells jsonb; fields jsonb; result jsonb:='[]'; field record; used integer[]:='{}';
 col integer; idx integer:=0; descr text; sec text; model text; note_text text; unit_text text; unit_row project_leads.units%ROWTYPE;
 qty numeric; buy numeric; currency text; flag project_leads.boq_note_flag;
BEGIN
 IF mapping IS NULL OR jsonb_typeof(mapping)<>'object' OR header IS NULL THEN RAISE EXCEPTION 'Invalid clipboard mapping.' USING ERRCODE='22023'; END IF;
 FOR field IN SELECT * FROM jsonb_each(mapping) LOOP
  IF field.key NOT IN ('description','modelPartNo','quantity','unit','note','section','buyingPrice','buyingCurrencyCode') OR jsonb_typeof(field.value)<>'number' OR field.value::text !~ '^[0-9]{1,2}$' THEN RAISE EXCEPTION 'Map each field to a distinct valid column.' USING ERRCODE='22023'; END IF;
  col:=field.value::text::integer;
  IF col>=80 OR col=ANY(used) THEN RAISE EXCEPTION 'Map each field to a distinct valid column.' USING ERRCODE='22023'; END IF;
  used:=array_append(used,col);
 END LOOP;
 IF NOT(mapping ?& ARRAY['description','quantity','unit']) THEN RAISE EXCEPTION 'Map description, quantity and unit.' USING ERRCODE='22023'; END IF;
 rows:=project_leads.boq_clipboard_rows(txt);
 IF header THEN rows:=rows-0;END IF;
 IF jsonb_array_length(rows) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Paste 1 to 200 data rows.' USING ERRCODE='22023'; END IF;
 FOR row_cells IN SELECT value FROM jsonb_array_elements(rows) LOOP
  idx:=idx+1;fields:='{}';
  BEGIN
   FOR field IN SELECT * FROM jsonb_each(mapping) LOOP
    col:=field.value::text::integer;
    IF col>=jsonb_array_length(row_cells) THEN RAISE EXCEPTION 'Missing mapped column.' USING ERRCODE='22023'; END IF;
    fields:=fields||jsonb_build_object(field.key,row_cells->col);
   END LOOP;
   descr:=btrim(fields->>'description',E' \t\r\n');sec:=nullif(btrim(fields->>'section',E' \t\r\n'),'');model:=nullif(btrim(fields->>'modelPartNo',E' \t\r\n'),'');
   note_text:=fields->>'note';unit_text:=lower(btrim(fields->>'unit',E' \t\r\n'));
   IF descr IS NULL OR descr='' OR length(descr)>10000 OR coalesce(length(fields->>'section'),0)>120 OR coalesce(length(fields->>'modelPartNo'),0)>120 OR coalesce(length(note_text),0)>2000 OR unit_text IS NULL OR length(unit_text)>80 THEN RAISE EXCEPTION 'Enter a valid description and field lengths.' USING ERRCODE='22023'; END IF;
   qty:=project_leads.boq_input_decimal(btrim(fields->>'quantity',E' \t\r\n'),false);
   SELECT u.* INTO unit_row FROM project_leads.units u WHERE u."isActive" AND u."archivedAt" IS NULL AND
    (lower(u.code)=unit_text OR lower(u.label)=unit_text OR EXISTS(SELECT 1 FROM project_leads.unit_aliases a WHERE a."unitId"=u.id AND a."normalizedAlias"=unit_text AND a."archivedAt" IS NULL))
    ORDER BY CASE WHEN lower(u.code)=unit_text THEN 0 WHEN lower(u.label)=unit_text THEN 1 ELSE 2 END,u.id LIMIT 1;
   IF NOT FOUND THEN RAISE EXCEPTION 'Unknown unit.' USING ERRCODE='22023'; END IF;
   flag:=CASE WHEN length(btrim(note_text,E' \t\r\n'))=1 THEN 'LOW_INFORMATION'::project_leads.boq_note_flag ELSE 'NORMAL'::project_leads.boq_note_flag END;
   buy:=CASE WHEN nullif(btrim(fields->>'buyingPrice',E' \t\r\n'),'') IS NULL THEN NULL ELSE project_leads.boq_input_decimal(btrim(fields->>'buyingPrice',E' \t\r\n'),true) END;
   currency:=nullif(upper(btrim(fields->>'buyingCurrencyCode',E' \t\r\n')),'');
   IF (buy IS NOT NULL AND currency IS NULL) OR (currency IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.currencies WHERE code=currency AND "isActive" AND "archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Select an active buying currency.' USING ERRCODE='22023'; END IF;
   result:=result||jsonb_build_array(jsonb_build_object('description',descr,'section',sec,'modelPartNo',model,'quantity',trim_scale(qty)::text,'unit',unit_row.code,'unitId',unit_row.id,'note',note_text,'noteFlag',flag,'buyingPrice',trim_scale(buy)::text,'buyingCurrencyCode',currency));
  EXCEPTION WHEN invalid_parameter_value THEN RAISE EXCEPTION 'Data row %: %',idx,SQLERRM USING ERRCODE='22023';
  END;
 END LOOP;
 RETURN result;
END $pl$;

CREATE FUNCTION project_leads.preview_boq_import(w uuid,k uuid,txt text,mapping jsonb,header boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); rows jsonb; version_number integer;
BEGIN
 IF c->'actor'->>'role' NOT IN ('admin','sales_estimator') THEN RAISE EXCEPTION 'BOQ import unavailable for this role.' USING ERRCODE='42501'; END IF;
 SELECT version INTO version_number FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 rows:=project_leads.boq_import_rows(txt,mapping,header);
 RETURN c||jsonb_build_object('contract','project-leads-boq-import-preview-v1','leadId',k,'version',version_number,'count',jsonb_array_length(rows),'rows',(SELECT jsonb_agg(x-'unitId' ORDER BY ord) FROM jsonb_array_elements(rows) WITH ORDINALITY a(x,ord)));
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.read_boq(w uuid,k uuid,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE result jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN RAISE EXCEPTION 'Invalid BOQ page' USING ERRCODE='22023'; END IF;
 result:=project_leads.boq_workspace_internal(w,k,n,o,false,NULL)||jsonb_build_object(
 'units',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'label',label) ORDER BY code),'[]'::jsonb) FROM project_leads.units WHERE "isActive" AND "archivedAt" IS NULL),
 'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) ORDER BY code),'[]'::jsonb) FROM project_leads.currencies WHERE "isActive" AND "archivedAt" IS NULL));
 IF result->'actor'->>'role'='admin' THEN result:=result||jsonb_build_object('commercialRegistry',project_leads.boq_commercial_registry()); END IF;
 IF (result->'actor'->>'commercial')::boolean THEN
  result:=result||jsonb_build_object('cloneSources',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'leadNo',"leadNo") ORDER BY name,id),'[]'::jsonb) FROM project_leads.leads WHERE id<>k AND "archivedAt" IS NULL));
 END IF;
 RETURN result;
END $pl$;


CREATE FUNCTION project_leads.write_boq_bulk(w uuid,k uuid,expected integer,op text,txt text,mapping jsonb,header boolean,source_id uuid,include_prices boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w);actor_id uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE;h project_leads.handovers%ROWTYPE;stamp timestamptz;audit_stamp timestamptz;
 latest jsonb;dates jsonb;snapshot jsonb;receipt uuid:=gen_random_uuid();changed integer;
 source_dates jsonb;source_latest jsonb;source_line project_leads.boq_lines%ROWTYPE;
 rows jsonb;r jsonb;line_id uuid;max_pos integer;added integer:=0;buy numeric;currency text;
BEGIN
 IF c->'actor'->>'role' NOT IN ('admin','sales_estimator') THEN RAISE EXCEPTION 'BOQ bulk operation unavailable for this role.' USING ERRCODE='42501'; END IF;
 IF expected IS NULL OR expected<1 OR op IS NULL OR op NOT IN ('import','clone') THEN RAISE EXCEPTION 'Invalid bulk operation.' USING ERRCODE='22023'; END IF;
 IF op='clone' THEN
  IF source_id IS NULL OR source_id=k OR include_prices IS NULL OR txt IS NOT NULL OR mapping IS NOT NULL OR header IS NOT NULL THEN RAISE EXCEPTION 'Choose a different source lead and price option.' USING ERRCODE='22023'; END IF;
  -- All existing native BOQ writers lock the lead; acquire both in deterministic order.
  PERFORM id FROM project_leads.leads WHERE id IN (k,source_id) AND "archivedAt" IS NULL ORDER BY id FOR UPDATE;
  IF NOT EXISTS(SELECT 1 FROM project_leads.leads WHERE id=source_id AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Source lead unavailable' USING ERRCODE='PT404'; END IF;
 ELSE
  IF source_id IS NOT NULL OR include_prices IS NOT NULL THEN RAISE EXCEPTION 'Invalid import fields.' USING ERRCODE='22023'; END IF;
 END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 IF l.version<>expected THEN RAISE EXCEPTION 'The BOQ or lead changed. Reload before saving.' USING ERRCODE='PT409'; END IF;
 IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Handover is completed. Reopen it before changing BOQ.' USING ERRCODE='PT409'; END IF;
 stamp:=clock_timestamp();
 SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO dates FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
 SELECT coalesce(max(position),0) INTO max_pos FROM project_leads.boq_lines WHERE "leadId"=k;
 IF op='import' THEN
  rows:=project_leads.boq_import_rows(txt,mapping,header);
  FOR r IN SELECT value FROM jsonb_array_elements(rows) LOOP
   line_id:=gen_random_uuid();added:=added+1;buy:=(r->>'buyingPrice')::numeric;currency:=r->>'buyingCurrencyCode';
   INSERT INTO project_leads.boq_lines(id,"leadId",position,description,section,"modelPartNo",quantity,"unitId",note,"noteFlag","buyingPrice","buyingCurrencyCode","priceStatus","createdById","updatedAt","updatedById")
   VALUES(line_id,k,max_pos+added,r->>'description',r->>'section',r->>'modelPartNo',(r->>'quantity')::numeric,(r->>'unitId')::uuid,r->>'note',(r->>'noteFlag')::project_leads.boq_note_flag,buy,currency,CASE WHEN buy IS NULL THEN 'PENDING'::project_leads.boq_price_status ELSE 'PRICED'::project_leads.boq_price_status END,actor_id,stamp,actor_id);
   dates:=dates||jsonb_build_object(line_id::text,CASE WHEN buy IS NOT NULL THEN to_jsonb(stamp) ELSE 'null'::jsonb END);
  END LOOP;
 ELSE
  SELECT diff INTO source_latest FROM project_leads.audit_logs WHERE "entityId"=source_id AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
  SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO source_dates FROM jsonb_array_elements(coalesce(source_latest->'lines','[]'::jsonb));
  FOR source_line IN SELECT * FROM project_leads.boq_lines WHERE "leadId"=source_id AND "archivedAt" IS NULL ORDER BY position,id LOOP
   line_id:=gen_random_uuid();added:=added+1;
   buy:=CASE WHEN include_prices THEN source_line."buyingPrice" END;currency:=CASE WHEN include_prices THEN source_line."buyingCurrencyCode" END;
   INSERT INTO project_leads.boq_lines(id,"leadId",position,description,section,"modelPartNo",quantity,"unitId",note,"noteFlag","catalogProductId","supplierId","buyingPrice","buyingCurrencyCode","priceStatus","createdById","updatedAt","updatedById")
   VALUES(line_id,k,max_pos+added,source_line.description,source_line.section,source_line."modelPartNo",source_line.quantity,source_line."unitId",source_line.note,source_line."noteFlag",source_line."catalogProductId",source_line."supplierId",buy,currency,CASE WHEN buy IS NULL THEN 'PENDING'::project_leads.boq_price_status ELSE 'PRICED'::project_leads.boq_price_status END,actor_id,stamp,actor_id);
   dates:=dates||jsonb_build_object(line_id::text,CASE WHEN include_prices THEN coalesce(source_dates->source_line.id::text,'null'::jsonb) ELSE 'null'::jsonb END);
  END LOOP;
  IF added=0 THEN RAISE EXCEPTION 'The source BOQ has no active lines.' USING ERRCODE='22023'; END IF;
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
 RETURN project_leads.read_boq(w,k,25,0)||jsonb_build_object('bulkMutation',jsonb_build_object('operation',op,'leadId',k,'version',expected+1,'revisionId',receipt,'added',added));
END $pl$;

CREATE FUNCTION public.project_leads_boq_import_preview_v1(p_workspace_id uuid,p_lead_id uuid,p_text text,p_mapping jsonb,p_has_header boolean) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.preview_boq_import(p_workspace_id,p_lead_id,p_text,p_mapping,p_has_header) $pl$;
CREATE FUNCTION public.project_leads_write_boq_bulk_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_operation text,p_text text DEFAULT NULL,p_mapping jsonb DEFAULT NULL,p_has_header boolean DEFAULT NULL,p_source_lead_id uuid DEFAULT NULL,p_include_prices boolean DEFAULT NULL) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_boq_bulk(p_workspace_id,p_lead_id,p_expected_version,p_operation,p_text,p_mapping,p_has_header,p_source_lead_id,p_include_prices) $pl$;
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true,'engineeringLifecycle',true,'boqWorkspace',true,'boqLineLifecycle',true,'boqCommercialConfiguration',true,'boqBulkLifecycle',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.boq_clipboard_rows(text),project_leads.boq_import_rows(text,jsonb,boolean),project_leads.preview_boq_import(uuid,uuid,text,jsonb,boolean),project_leads.write_boq_bulk(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean),public.project_leads_boq_import_preview_v1(uuid,uuid,text,jsonb,boolean),public.project_leads_write_boq_bulk_v1(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.preview_boq_import(uuid,uuid,text,jsonb,boolean),project_leads.write_boq_bulk(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean),public.project_leads_boq_import_preview_v1(uuid,uuid,text,jsonb,boolean),public.project_leads_write_boq_bulk_v1(uuid,uuid,integer,text,text,jsonb,boolean,uuid,boolean) TO authenticated;
COMMIT;
