-- CP-PL-PDE-01H-UAT.2C.1 L2/L3/L4 initial assignment/L6 read.
-- Inactive candidate: qualify in disposable PostgreSQL before registration and activation.
-- Source: standalone 0bddf9e00b3038f471d5ad5f09d8a466973957fb
-- apps/api/src/modules/lead-management/leads.service.ts and packages/domain/src/matching.ts.
BEGIN;

CREATE FUNCTION project_leads.require_lead_write(w uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF c->'actor'->>'role' NOT IN ('admin','sales_estimator') THEN
  RAISE EXCEPTION 'Lead write capability required' USING ERRCODE='42501';
 END IF;
 RETURN c;
END $pl$;

CREATE FUNCTION project_leads.read_lead_overview(w uuid,k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); result jsonb;
BEGIN
 SELECT jsonb_build_object(
 'id',l.id,'leadNo',l."leadNo",'name',l.name,'version',l.version,
 'description',l.description,'designObjectives',l."designObjectives",'scopeIn',l."scopeIn",'scopeOut',l."scopeOut",'standards',l.standards,
 'dueDate',l."dueDate",'timelineStart',l."timelineStart",'timelineEnd',l."timelineEnd",'priority',l.priority,
 'quoteCurrencyCode',l."quoteCurrencyCode",'updatedAt',l."updatedAt",
 'client',CASE WHEN cl.id IS NULL THEN NULL ELSE jsonb_build_object('id',cl.id,'name',cl.name) END,
 'contact',CASE WHEN co.id IS NULL THEN NULL ELSE jsonb_build_object('id',co.id,'name',co.name) END,
 'site',CASE WHEN si.id IS NULL THEN NULL ELSE jsonb_build_object('id',si.id,'name',si.name,'address',si.address) END,
 'type',CASE WHEN ty.id IS NULL THEN NULL ELSE jsonb_build_object('id',ty.id,'key',ty.key,'label',ty.label,'requiredFields',ty."requiredFields") END,
 'source',CASE WHEN so.id IS NULL THEN NULL ELSE jsonb_build_object('id',so.id,'key',so.key,'label',so.label) END,
 'stage',jsonb_build_object('id',st.id,'key',st.key,'label',st.label,'color',st.color),
 'assignees',(SELECT coalesce(jsonb_agg(jsonb_build_object('userId',u.id,'name',u.name,'roleOnLead',a."roleOnLead") ORDER BY u.name,u.id),'[]'::jsonb)
  FROM project_leads.lead_assignees a JOIN project_leads.users u ON u.id=a."userId" WHERE a."leadId"=l.id AND a."archivedAt" IS NULL),
 'checklistCount',(SELECT count(*) FROM project_leads.tasks t WHERE t."leadId"=l.id AND t."archivedAt" IS NULL),
 'checklistDoneCount',(SELECT count(*) FROM project_leads.tasks t WHERE t."leadId"=l.id AND t."archivedAt" IS NULL AND t.status='DONE'))
 INTO result
 FROM project_leads.leads l JOIN project_leads.stage_definitions st ON st.id=l."stageId"
 LEFT JOIN project_leads.clients cl ON cl.id=l."clientId"
 LEFT JOIN project_leads.contacts co ON co.id=l."contactId"
 LEFT JOIN project_leads.sites si ON si.id=l."siteId"
 LEFT JOIN project_leads.lead_type_definitions ty ON ty.id=l."typeId"
 LEFT JOIN project_leads.lead_source_definitions so ON so.id=l."sourceId"
 WHERE l.id=k AND l."archivedAt" IS NULL;
 IF result IS NULL THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='22023'; END IF;
 RETURN c||jsonb_build_object('contract','project-leads-lead-overview-v1','lead',result);
END $pl$;

CREATE FUNCTION project_leads.lead_duplicates(w uuid,client_id uuid,n text,excluded uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); normalized text; matches jsonb;
BEGIN
 normalized:=project_leads.normalize_client_name(n);
 IF normalized IS NULL OR normalized='' OR length(n)>240 OR NOT EXISTS(SELECT 1 FROM project_leads.clients cl WHERE cl.id=client_id AND cl."archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Valid lead name and active client required' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',m.id,'leadNo',m."leadNo",'name',m.name,'stage',m.label,'similarityPercent',round(m.score*100)) ORDER BY m.score DESC,m."updatedAt" DESC,m.id),'[]'::jsonb)
 INTO matches FROM (
  SELECT l.id,l."leadNo",l.name,l."updatedAt",st.label,project_leads.client_similarity(normalized,project_leads.normalize_client_name(l.name)) AS score
  FROM project_leads.leads l JOIN project_leads.stage_definitions st ON st.id=l."stageId"
  WHERE l."clientId"=client_id AND l."archivedAt" IS NULL AND l.id IS DISTINCT FROM excluded
  ORDER BY score DESC,l."updatedAt" DESC,l.id LIMIT 5
 ) m WHERE m.score>=0.9;
 RETURN c||jsonb_build_object('contract','project-leads-lead-duplicates-v1','threshold',0.9,'duplicates',matches);
END $pl$;

CREATE FUNCTION project_leads.create_lead(w uuid,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_lead_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 client project_leads.clients%ROWTYPE; ty project_leads.lead_type_definitions%ROWTYPE;
 source_id uuid; stage_id uuid; contact_id uuid; site_id uuid; k uuid:=gen_random_uuid();
 clean_name text; priority_value text; first_date date; last_date date; due_date date;
 prefix text; next_number bigint; lead_no text; field_name text; missing text[]:=ARRAY[]::text[];
 assignee jsonb; assignee_id uuid; assignee_ids uuid[]:=ARRAY[]::uuid[]; role_value text; item jsonb;
BEGIN
 IF fields IS NULL OR jsonb_typeof(fields)<>'object'
 OR fields-ARRAY['name','clientId','typeKey','sourceKey','assignees','contactId','siteId','description','designObjectives','dueDate','timelineStart','timelineEnd','scopeIn','scopeOut','standards','priority']<>'{}'::jsonb
 OR EXISTS(SELECT 1 FROM jsonb_each(fields) e WHERE e.key<>'assignees' AND jsonb_typeof(e.value) NOT IN ('string','null')) THEN
  RAISE EXCEPTION 'Invalid lead input' USING ERRCODE='22023';
 END IF;
 IF jsonb_typeof(fields->'assignees') IS DISTINCT FROM 'array' OR jsonb_array_length(fields->'assignees') NOT BETWEEN 1 AND 100 THEN
  RAISE EXCEPTION 'Select at least one active assignee' USING ERRCODE='22023';
 END IF;
 clean_name:=btrim(fields->>'name'); priority_value:=coalesce(nullif(btrim(fields->>'priority'),''),'normal');
 IF coalesce(project_leads.normalize_client_name(clean_name),'')='' OR length(clean_name)>240 OR length(priority_value)>20 THEN
  RAISE EXCEPTION 'Valid lead name and priority required' USING ERRCODE='22023';
 END IF;
 SELECT * INTO client FROM project_leads.clients WHERE id=(fields->>'clientId')::uuid AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Select an active client' USING ERRCODE='22023'; END IF;
 SELECT * INTO ty FROM project_leads.lead_type_definitions WHERE key=fields->>'typeKey' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Select an active lead type' USING ERRCODE='22023'; END IF;
 SELECT id INTO source_id FROM project_leads.lead_source_definitions WHERE key=fields->>'sourceKey' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Select an active lead source' USING ERRCODE='22023'; END IF;
 SELECT id INTO stage_id FROM project_leads.stage_definitions WHERE key='new' AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'New stage unavailable' USING ERRCODE='22023'; END IF;
 FOREACH field_name IN ARRAY coalesce(ty."requiredFields",ARRAY[]::text[]) LOOP
  IF field_name NOT IN ('assignees','priority') AND coalesce(btrim(fields->>field_name),'')='' THEN missing:=array_append(missing,field_name); END IF;
 END LOOP;
 IF cardinality(missing)>0 THEN RAISE EXCEPTION 'Complete configured required fields: %',array_to_string(missing,', ') USING ERRCODE='22023'; END IF;
 contact_id:=nullif(fields->>'contactId','')::uuid; site_id:=nullif(fields->>'siteId','')::uuid;
 IF contact_id IS NOT NULL THEN
  PERFORM 1 FROM project_leads.contacts WHERE id=contact_id AND "clientId"=client.id AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contact must belong to client' USING ERRCODE='22023'; END IF;
 END IF;
 IF site_id IS NOT NULL THEN
  PERFORM 1 FROM project_leads.sites WHERE id=site_id AND "clientId"=client.id AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Site must belong to client' USING ERRCODE='22023'; END IF;
 END IF;
 first_date:=nullif(fields->>'timelineStart','')::date; last_date:=nullif(fields->>'timelineEnd','')::date; due_date:=nullif(fields->>'dueDate','')::date;
 IF first_date>last_date THEN RAISE EXCEPTION 'Timeline end must be on or after start' USING ERRCODE='22023'; END IF;
 FOR assignee IN SELECT value FROM jsonb_array_elements(fields->'assignees') LOOP
  IF jsonb_typeof(assignee)<>'object' OR assignee-ARRAY['userId','roleOnLead']<>'{}'::jsonb
  OR jsonb_typeof(assignee->'userId') IS DISTINCT FROM 'string' OR jsonb_typeof(assignee->'roleOnLead') IS DISTINCT FROM 'string' THEN
   RAISE EXCEPTION 'Invalid assignee' USING ERRCODE='22023';
  END IF;
  assignee_id:=(assignee->>'userId')::uuid; role_value:=btrim(assignee->>'roleOnLead');
  IF assignee_id IS NULL OR assignee_id=ANY(assignee_ids) OR coalesce(role_value,'')='' OR length(role_value)>40 THEN
   RAISE EXCEPTION 'Unique assignee and lead role required' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM project_leads.users WHERE id=assignee_id AND status='ACTIVE' AND "archivedAt" IS NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Every assignee must be active' USING ERRCODE='22023'; END IF;
  assignee_ids:=array_append(assignee_ids,assignee_id);
 END LOOP;
 -- Original numbering lock, numeric suffix rather than lexicographic ordering above 9999.
 PERFORM pg_advisory_xact_lock(20261207,1);
 prefix:='LD-'||extract(year FROM now() AT TIME ZONE 'UTC')::int||'-';
 SELECT coalesce(max(substring(l."leadNo" FROM length(prefix)+1)::bigint),0)+1 INTO next_number
 FROM project_leads.leads l WHERE l."leadNo" LIKE prefix||'%' AND substring(l."leadNo" FROM length(prefix)+1)~'^[0-9]{1,18}$';
 lead_no:=prefix||lpad(next_number::text,greatest(4,length(next_number::text)),'0');
 INSERT INTO project_leads.leads(id,"leadNo",name,description,"designObjectives","clientId","contactId","siteId","typeId","sourceId","stageId","dueDate","timelineStart","timelineEnd","scopeIn","scopeOut",standards,"quoteCurrencyCode",priority,"createdById","updatedById","updatedAt")
 VALUES(k,lead_no,clean_name,nullif(btrim(fields->>'description'),''),nullif(btrim(fields->>'designObjectives'),''),client.id,contact_id,site_id,ty.id,source_id,stage_id,due_date,first_date,last_date,nullif(btrim(fields->>'scopeIn'),''),nullif(btrim(fields->>'scopeOut'),''),nullif(btrim(fields->>'standards'),''),client."preferredCurrencyCode",priority_value,actor,actor,clock_timestamp());
 FOR assignee IN SELECT value FROM jsonb_array_elements(fields->'assignees') LOOP
  assignee_id:=(assignee->>'userId')::uuid; role_value:=btrim(assignee->>'roleOnLead');
  INSERT INTO project_leads.lead_assignees(id,"leadId","userId","roleOnLead","createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,assignee_id,role_value,actor,actor,clock_timestamp());
  INSERT INTO project_leads.lead_assignment_history(id,"leadId","userId","assignedById",action,reason,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,assignee_id,actor,'ASSIGNED','Initial lead assignment',actor,actor,clock_timestamp());
 END LOOP;
 INSERT INTO project_leads.stage_history(id,"leadId","toStageId","changedById",reason,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,stage_id,actor,'Lead created in the New stage',actor,actor,clock_timestamp());
 IF jsonb_typeof(ty."defaultChecklist")='array' THEN
  FOR item IN SELECT value FROM jsonb_array_elements(ty."defaultChecklist") LOOP
   IF jsonb_typeof(item->'label')='string' AND btrim(item->>'label')<>'' THEN
    INSERT INTO project_leads.tasks(id,"leadId",title,description,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),k,btrim(item->>'label'),'Default checklist item: '||coalesce(item->>'key','checklist'),actor,actor,clock_timestamp());
   END IF;
  END LOOP;
 END IF;
 INSERT INTO project_leads.notifications(id,"userId",type,"entityType","entityId",payload,channel,"createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),u.id,'assignment','lead',k,jsonb_build_object('leadId',k,'title',clean_name),'in_app',actor,actor,clock_timestamp()
 FROM project_leads.users u WHERE u.id=ANY(assignee_ids) AND u.id<>actor AND coalesce(u."notificationPreferences"->'assignment','true'::jsonb)<>'false'::jsonb;
 PERFORM project_leads.client_audit(actor,'lead.created','lead',k,jsonb_build_object('leadNo',lead_no,'name',clean_name,'clientId',client.id,'typeKey',ty.key,'sourceKey',fields->>'sourceKey','assignees',fields->'assignees'));
 RETURN project_leads.read_lead_overview(w,k);
END $pl$;

CREATE FUNCTION public.project_leads_lead_overview_v1(p_workspace_id uuid,p_lead_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_lead_overview(p_workspace_id,p_lead_id) $pl$;
CREATE FUNCTION public.project_leads_lead_duplicates_v1(p_workspace_id uuid,p_client_id uuid,p_name text,p_excluded_lead_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.lead_duplicates(p_workspace_id,p_client_id,p_name,p_excluded_lead_id) $pl$;
CREATE FUNCTION public.project_leads_create_lead_v1(p_workspace_id uuid,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.create_lead(p_workspace_id,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.require_lead_write(uuid),project_leads.read_lead_overview(uuid,uuid),project_leads.lead_duplicates(uuid,uuid,text,uuid),project_leads.create_lead(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_lead_overview(uuid,uuid),project_leads.lead_duplicates(uuid,uuid,text,uuid),project_leads.create_lead(uuid,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_lead_overview_v1(uuid,uuid),public.project_leads_lead_duplicates_v1(uuid,uuid,text,uuid),public.project_leads_create_lead_v1(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_lead_overview_v1(uuid,uuid),public.project_leads_lead_duplicates_v1(uuid,uuid,text,uuid),public.project_leads_create_lead_v1(uuid,jsonb) TO authenticated;
COMMIT;
