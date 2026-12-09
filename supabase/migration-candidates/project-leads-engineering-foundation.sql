-- Inactive R8 candidate. Reuses the existing schema, signed CRM context and lead revision lock.
-- Original FR-E1/E2 at standalone 0bddf9e00b3038f471d5ad5f09d8a466973957fb.
BEGIN;
CREATE FUNCTION project_leads.engineering_context(w uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF c->'actor'->>'role' NOT IN ('admin','sales_estimator','engineer') THEN
  RAISE EXCEPTION 'Engineering workspace unavailable' USING ERRCODE='42501';
 END IF;
 RETURN c;
END $pl$;

-- Source parity: numbers including zero count as filled; recursively inspect JSON.
CREATE FUNCTION project_leads.engineering_nonempty(v jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
BEGIN
 CASE jsonb_typeof(v)
 WHEN 'string' THEN RETURN btrim(v#>>'{}')<>'';
 WHEN 'number' THEN RETURN true;
 WHEN 'array' THEN RETURN EXISTS(SELECT 1 FROM jsonb_array_elements(v) x WHERE project_leads.engineering_nonempty(x));
 WHEN 'object' THEN RETURN EXISTS(SELECT 1 FROM jsonb_each(v) x WHERE project_leads.engineering_nonempty(x.value));
 ELSE RETURN false;
 END CASE;
END $pl$;

CREATE FUNCTION project_leads.read_engineering(w uuid,k uuid,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); l project_leads.leads%ROWTYPE;
 templates jsonb; items jsonb; visits jsonb; deliverables jsonb; review jsonb; required boolean;
 counts jsonb; progress jsonb; current_template jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 THEN
  RAISE EXCEPTION 'Invalid engineering page' USING ERRCODE='22023';
 END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT to_jsonb(t) INTO current_template FROM project_leads.discipline_templates t WHERE id=l."disciplineTemplateId";
 SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.label,t.id),'[]'::jsonb) INTO templates FROM
 (SELECT id,key,label,"iconKey","scopeQuestions","defaultSections",version FROM project_leads.discipline_templates
 WHERE "isActive" AND "archivedAt" IS NULL ORDER BY label,id LIMIT n OFFSET o) t;
 SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t."createdAt",t.id),'[]'::jsonb) INTO items FROM
 (SELECT r.id,r."leadId",r.kind,r.title,r.description,r."ownerId",r.status,r."dueDate",r."resolvedAt",r."createdAt",r.version,
 CASE WHEN u.id IS NULL THEN NULL ELSE jsonb_build_object('id',u.id,'name',u.name) END owner
 FROM project_leads.engineering_register_items r LEFT JOIN project_leads.users u ON u.id=r."ownerId"
 WHERE r."leadId"=k AND r."archivedAt" IS NULL ORDER BY r."createdAt",r.id LIMIT n OFFSET o) t;
 SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t."scheduledAt" DESC,t.id),'[]'::jsonb) INTO visits FROM
 (SELECT id,"leadId","scheduledAt","completedAt",status,findings,checklist,version FROM project_leads.site_visits
 WHERE "leadId"=k AND "archivedAt" IS NULL ORDER BY "scheduledAt" DESC,id LIMIT n OFFSET o) t;
 SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t."createdAt",t.id),'[]'::jsonb) INTO deliverables FROM
 (SELECT d.id,d."leadId",d.kind,d.title,d.revision,d.status,d."dueDate",d."reviewedById",d."reviewedAt",d."reviewNotes",d."createdAt",d.version,
 CASE WHEN u.id IS NULL THEN NULL ELSE jsonb_build_object('id',u.id,'name',u.name) END "reviewedBy"
 FROM project_leads.design_deliverables d LEFT JOIN project_leads.users u ON u.id=d."reviewedById"
 WHERE d."leadId"=k AND d."archivedAt" IS NULL ORDER BY d."createdAt",d.id LIMIT n OFFSET o) t;
 SELECT s.value='true'::jsonb INTO required FROM project_leads.settings s
 WHERE s.key='engineering_review_required:'||k::text AND s."archivedAt" IS NULL AND s."effectiveFrom"<=now()
 ORDER BY s."effectiveFrom" DESC,s.id DESC LIMIT 1;
 SELECT jsonb_build_object('id',id,'status',status,'revision',revision,'reviewedById',"reviewedById",'reviewedAt',"reviewedAt") INTO review
 FROM project_leads.design_deliverables WHERE "leadId"=k AND kind='Technical review' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 counts:=jsonb_build_object(
 'templates',(SELECT count(*) FROM project_leads.discipline_templates WHERE "isActive" AND "archivedAt" IS NULL),
 'register',(SELECT count(*) FROM project_leads.engineering_register_items WHERE "leadId"=k AND "archivedAt" IS NULL),
 'visits',(SELECT count(*) FROM project_leads.site_visits WHERE "leadId"=k AND "archivedAt" IS NULL),
 'deliverables',(SELECT count(*) FROM project_leads.design_deliverables WHERE "leadId"=k AND "archivedAt" IS NULL));
 progress:=jsonb_build_object(
 'requirementsComplete',(SELECT count(*) FROM jsonb_array_elements(jsonb_build_array(l."designObjectives",l."scopeIn",l."scopeOut",l.standards,l."siteConditions",l."ioCounts",l.protocols,l."powerRatings",l.environment)) v WHERE project_leads.engineering_nonempty(v)),
 'requirementsTotal',9,
 'outstandingItems',(SELECT count(*) FROM project_leads.engineering_register_items WHERE "leadId"=k AND "archivedAt" IS NULL AND status NOT IN ('RESOLVED','CLOSED')),
 'approvedDeliverables',(SELECT count(*) FROM project_leads.design_deliverables WHERE "leadId"=k AND "archivedAt" IS NULL AND status='APPROVED'),
 'totalDeliverables',counts->'deliverables',
 'completedVisits',(SELECT count(*) FROM project_leads.site_visits WHERE "leadId"=k AND "archivedAt" IS NULL AND status='COMPLETED'));
 RETURN c||jsonb_build_object('contract','project-leads-engineering-v1','lead',jsonb_build_object(
 'id',l.id,'version',l.version,'designObjectives',l."designObjectives",'scopeIn',l."scopeIn",'scopeOut',l."scopeOut",
 'standards',l.standards,'siteConditions',l."siteConditions",'ioCounts',l."ioCounts",'protocols',l.protocols,
 'powerRatings',l."powerRatings",'environment',l.environment,'disciplineTemplateId',l."disciplineTemplateId",'disciplineTemplate',current_template),
 'overview',project_leads.read_lead_overview(w,k)->'lead',
 'templates',templates,'register',items,'visits',visits,'deliverables',deliverables,
 'technicalReview',jsonb_build_object('required',coalesce(required,false),'signedOff',coalesce(review->>'status'='APPROVED' AND review->>'reviewedById' IS NOT NULL AND review->>'reviewedAt' IS NOT NULL,false),'review',review),
 'progress',progress,'counts',counts,'offset',o,'limit',n);
END $pl$;

CREATE FUNCTION project_leads.save_engineering_brief(w uuid,k uuid,expected integer,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 before_row project_leads.leads%ROWTYPE; v jsonb; key_name text; io jsonb; normalized_protocols text[];
BEGIN
 IF jsonb_typeof(fields) IS DISTINCT FROM 'object' OR fields-ARRAY['standards','siteConditions','ioCounts','protocols','powerRatings','environment']<>'{}'::jsonb THEN
  RAISE EXCEPTION 'Invalid engineering brief' USING ERRCODE='22023';
 END IF;
 FOREACH key_name IN ARRAY ARRAY['standards','siteConditions','powerRatings','environment'] LOOP
  IF jsonb_typeof(fields->key_name) IS DISTINCT FROM 'string' OR length(fields->>key_name)>10000 THEN
   RAISE EXCEPTION 'Invalid engineering text' USING ERRCODE='22023';
  END IF;
 END LOOP;
 io:=fields->'ioCounts';
 IF jsonb_typeof(io) IS DISTINCT FROM 'object' OR io-ARRAY['di','do','ai','ao']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid I/O counts' USING ERRCODE='22023'; END IF;
 FOREACH key_name IN ARRAY ARRAY['di','do','ai','ao'] LOOP
  v:=io->key_name;
  IF jsonb_typeof(v) IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'Invalid I/O count' USING ERRCODE='22023'; END IF;
  IF (v#>>'{}')::numeric NOT BETWEEN 0 AND 1000000 OR trunc((v#>>'{}')::numeric)<>(v#>>'{}')::numeric THEN
   RAISE EXCEPTION 'Invalid I/O count' USING ERRCODE='22023';
  END IF;
 END LOOP;
 IF jsonb_typeof(fields->'protocols') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid protocols' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(fields->'protocols')>40 OR EXISTS(SELECT 1 FROM jsonb_array_elements(fields->'protocols') x WHERE jsonb_typeof(x)<>'string' OR length(x#>>'{}')>120) THEN
  RAISE EXCEPTION 'Invalid protocols' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(array_agg(p.value ORDER BY p.first_index),ARRAY[]::text[]) INTO normalized_protocols FROM
 (SELECT btrim(x.value) value,min(x.ordinality) first_index FROM jsonb_array_elements_text(fields->'protocols') WITH ORDINALITY x(value,ordinality)
 WHERE btrim(x.value)<>'' GROUP BY btrim(x.value)) p;
 before_row:=project_leads.lock_lead(k,expected);
 UPDATE project_leads.leads SET standards=btrim(fields->>'standards'),"siteConditions"=jsonb_build_object('notes',btrim(fields->>'siteConditions')),
 "ioCounts"=io,protocols=normalized_protocols,"powerRatings"=jsonb_build_object('notes',btrim(fields->>'powerRatings')),
 environment=jsonb_build_object('notes',btrim(fields->>'environment')),"updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=k;
 PERFORM project_leads.client_audit(actor,'engineering.brief.updated','lead',k,jsonb_build_object('before',jsonb_build_object('standards',before_row.standards,'siteConditions',before_row."siteConditions",'ioCounts',before_row."ioCounts",'protocols',before_row.protocols,'powerRatings',before_row."powerRatings",'environment',before_row.environment),'after',jsonb_build_object('standards',btrim(fields->>'standards'),'siteConditions',jsonb_build_object('notes',btrim(fields->>'siteConditions')),'ioCounts',io,'protocols',normalized_protocols,'powerRatings',jsonb_build_object('notes',btrim(fields->>'powerRatings')),'environment',jsonb_build_object('notes',btrim(fields->>'environment')))));
 RETURN project_leads.read_engineering(w,k,25,0);
END $pl$;

CREATE FUNCTION project_leads.apply_engineering_template(w uuid,k uuid,expected integer,template_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.engineering_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 t project_leads.discipline_templates%ROWTYPE; item_id uuid; title_value text; added integer:=0;
BEGIN
 PERFORM project_leads.lock_lead(k,expected);
 SELECT * INTO t FROM project_leads.discipline_templates WHERE id=template_id AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Select an active discipline template' USING ERRCODE='22023'; END IF;
 UPDATE project_leads.leads SET "disciplineTemplateId"=t.id,"updatedById"=actor,"updatedAt"=clock_timestamp(),version=expected+1 WHERE id=k;
 FOR title_value IN SELECT DISTINCT ON (lower(btrim(x.value))) btrim(x.value)
 FROM jsonb_array_elements_text(t."scopeQuestions") WITH ORDINALITY x(value,ordinality)
 WHERE btrim(x.value)<>'' ORDER BY lower(btrim(x.value)),x.ordinality LOOP
  IF NOT EXISTS(SELECT 1 FROM project_leads.engineering_register_items r WHERE r."leadId"=k AND r.kind='OPEN_QUESTION' AND r."archivedAt" IS NULL AND lower(btrim(r.title))=lower(title_value)) THEN
   item_id:=gen_random_uuid();
   INSERT INTO project_leads.engineering_register_items(id,"leadId",kind,title,"createdById","updatedById","updatedAt") VALUES(item_id,k,'OPEN_QUESTION',title_value,actor,actor,clock_timestamp());
   added:=added+1;
   PERFORM project_leads.client_audit(actor,'engineering.register.created','engineering_register_item',item_id,jsonb_build_object('leadId',k,'templateId',t.id,'title',title_value));
  END IF;
 END LOOP;
 PERFORM project_leads.client_audit(actor,'engineering.template.applied','lead',k,jsonb_build_object('templateId',t.id,'questionsAdded',added));
 RETURN project_leads.read_engineering(w,k,25,0);
END $pl$;

CREATE FUNCTION public.project_leads_engineering_v1(p_workspace_id uuid,p_lead_id uuid,p_limit integer DEFAULT 25,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_engineering(p_workspace_id,p_lead_id,p_limit,p_offset) $pl$;
CREATE FUNCTION public.project_leads_save_engineering_brief_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_fields jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.save_engineering_brief(p_workspace_id,p_lead_id,p_expected_version,p_fields) $pl$;
CREATE FUNCTION public.project_leads_apply_engineering_template_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_template_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.apply_engineering_template(p_workspace_id,p_lead_id,p_expected_version,p_template_id) $pl$;
-- Additive capability on the existing signed configuration; old deployed schemas omit it.
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.engineering_context(uuid),project_leads.engineering_nonempty(jsonb),project_leads.read_engineering(uuid,uuid,integer,integer),project_leads.save_engineering_brief(uuid,uuid,integer,jsonb),project_leads.apply_engineering_template(uuid,uuid,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_engineering(uuid,uuid,integer,integer),project_leads.save_engineering_brief(uuid,uuid,integer,jsonb),project_leads.apply_engineering_template(uuid,uuid,integer,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_engineering_v1(uuid,uuid,integer,integer),public.project_leads_save_engineering_brief_v1(uuid,uuid,integer,jsonb),public.project_leads_apply_engineering_template_v1(uuid,uuid,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_engineering_v1(uuid,uuid,integer,integer),public.project_leads_save_engineering_brief_v1(uuid,uuid,integer,jsonb),public.project_leads_apply_engineering_template_v1(uuid,uuid,integer,uuid) TO authenticated;
COMMIT;
