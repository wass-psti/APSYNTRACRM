-- Inactive candidate, after the exact qualified foundation. No operational enrollment.
BEGIN;
CREATE TABLE project_leads.crm_membership (
  workspace_id uuid NOT NULL CHECK (workspace_id='00000000-0000-4000-8000-000000000001'::uuid),
  crm_user_id uuid NOT NULL,
  project_user_id uuid NOT NULL UNIQUE REFERENCES project_leads.users(id),
  enabled boolean NOT NULL DEFAULT false,
  PRIMARY KEY (workspace_id,crm_user_id)
);
ALTER TABLE project_leads.crm_membership ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON project_leads.crm_membership FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX project_leads_registry_updated_idx ON project_leads.leads ("updatedAt" DESC,id DESC) WHERE "archivedAt" IS NULL;
CREATE INDEX project_leads_client_directory_idx ON project_leads.clients (name,id) WHERE "archivedAt" IS NULL;

-- CRM account identity is derived from the signed session, not request inputs.
-- The local user record remains authoritative for the four certified roles.
CREATE FUNCTION project_leads.signed_context(w uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); a record;
BEGIN
 IF u IS NULL OR NOT coalesce(private.wm_board_config_session_active(),false) THEN
   RAISE EXCEPTION 'Signed CRM session required' USING ERRCODE='28000';
 END IF;
 IF w IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
 OR public.current_workspace_id(u) IS DISTINCT FROM w
 OR NOT EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
   WHERE m.workspace_id=w AND m.user_id=u AND m.active IS TRUE AND p.status='active') THEN
   RAISE EXCEPTION 'Project Leads requires active Work Management membership' USING ERRCODE='42501';
 END IF;
 SELECT p.id,p.name,r.key INTO a FROM project_leads.crm_membership m
 JOIN project_leads.users p ON p.id=m.project_user_id
 JOIN project_leads.roles r ON r.id=p."roleId"
 WHERE m.workspace_id=w AND m.crm_user_id=u AND m.enabled
 AND p.status='ACTIVE' AND p."archivedAt" IS NULL
 AND r."isActive" AND r."archivedAt" IS NULL AND r.key IN ('admin','sales_estimator','engineer','viewer');
 IF NOT FOUND THEN RAISE EXCEPTION 'Project Leads access unavailable' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('contract','project-leads-context-v1','workspaceId',w,'crmUserId',u,'actor',
 jsonb_build_object('id',a.id,'name',a.name,'role',a.key,'commercial',a.key IN ('admin','sales_estimator')));
END $$;

CREATE FUNCTION project_leads.read_context(w uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT project_leads.signed_context(w)
$$;
-- First bounded registry slice. This is not the full legacy search/detail contract.
CREATE FUNCTION project_leads.read_registry(w uuid,n integer,t timestamptz,k uuid,q text,s text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); data jsonb; cursor_value jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR (t IS NULL)<>(k IS NULL)
 OR length(coalesce(q,''))>120 OR length(coalesce(s,''))>48 THEN
  RAISE EXCEPTION 'Invalid registry filter or cursor' USING ERRCODE='22023';
 END IF;
 WITH page AS (
 SELECT l.id,l."leadNo",l.name,l."updatedAt",l."dueDate",l.priority,l.version,
  jsonb_build_object('key',st.key,'label',st.label,'color',st.color) stage,
  CASE WHEN cl.id IS NULL THEN NULL ELSE jsonb_build_object('id',cl.id,'name',cl.name) END client
 FROM project_leads.leads l JOIN project_leads.stage_definitions st ON st.id=l."stageId"
 LEFT JOIN project_leads.clients cl ON cl.id=l."clientId"
 WHERE l."archivedAt" IS NULL AND (t IS NULL OR (l."updatedAt",l.id)<(t,k))
 AND (s IS NULL OR st.key=s)
 AND (coalesce(q,'')='' OR strpos(lower(l.name),lower(q))>0 OR strpos(lower(l."leadNo"),lower(q))>0
 OR strpos(lower(cl.name),lower(q))>0)
 ORDER BY l."updatedAt" DESC,l.id DESC LIMIT n+1
 ), visible AS (SELECT * FROM page ORDER BY "updatedAt" DESC,id DESC LIMIT n)
 SELECT coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY v."updatedAt" DESC,v.id DESC) FROM visible v),'[]'::jsonb),
 CASE WHEN (SELECT count(*) FROM page)>n THEN
 (SELECT jsonb_build_object('updatedAt',v."updatedAt",'id',v.id) FROM visible v ORDER BY v."updatedAt",v.id LIMIT 1) ELSE NULL END
 INTO data,cursor_value;
 RETURN c||jsonb_build_object('contract','project-leads-registry-v1','items',data,'nextCursor',cursor_value);
END $$;
CREATE FUNCTION project_leads.read_clients(w uuid,n integer,k uuid,a text,q text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); data jsonb; cursor_value jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR (k IS NULL)<>(a IS NULL)
 OR length(coalesce(a,''))>200 OR length(coalesce(q,''))>120 THEN
 RAISE EXCEPTION 'Invalid client filter or cursor' USING ERRCODE='22023'; END IF;
 WITH page AS (
 SELECT cl.id,cl.name,cl.industry,cl."preferredCurrencyCode",cl."preferredLanguage",cl.version
 FROM project_leads.clients cl WHERE cl."archivedAt" IS NULL
 AND (k IS NULL OR (cl.name,cl.id)>(a,k))
 AND (coalesce(q,'')='' OR strpos(lower(cl.name),lower(q))>0 OR strpos(lower(cl.industry),lower(q))>0)
 ORDER BY cl.name,cl.id LIMIT n+1
 ), visible AS (SELECT * FROM page ORDER BY name,id LIMIT n)
 SELECT coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY v.name,v.id) FROM visible v),'[]'::jsonb),
 CASE WHEN (SELECT count(*) FROM page)>n THEN
 (SELECT jsonb_build_object('name',v.name,'id',v.id) FROM visible v ORDER BY v.name DESC,v.id DESC LIMIT 1) ELSE NULL END
 INTO data,cursor_value;
 RETURN c||jsonb_build_object('contract','project-leads-clients-v1','items',data,'nextCursor',cursor_value);
END $$;
CREATE FUNCTION project_leads.read_configuration(w uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 RETURN c||jsonb_build_object('contract','project-leads-configuration-v1',
 'stages',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'key',x.key,'label',x.label,'color',x.color) ORDER BY x."sortOrder",x.id),'[]'::jsonb) FROM (SELECT * FROM project_leads.stage_definitions WHERE "isActive" AND "archivedAt" IS NULL ORDER BY "sortOrder",id LIMIT 501) x),
 'types',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'key',x.key,'label',x.label,'requiredFields',x."requiredFields") ORDER BY x."sortOrder",x.id),'[]'::jsonb) FROM (SELECT * FROM project_leads.lead_type_definitions WHERE "isActive" AND "archivedAt" IS NULL ORDER BY "sortOrder",id LIMIT 501) x),
 'sources',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'key',x.key,'label',x.label) ORDER BY x."sortOrder",x.id),'[]'::jsonb) FROM (SELECT * FROM project_leads.lead_source_definitions WHERE "isActive" AND "archivedAt" IS NULL ORDER BY "sortOrder",id LIMIT 501) x),
 'lostReasons',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'key',x.key,'label',x.label) ORDER BY x.label,x.id),'[]'::jsonb) FROM (SELECT * FROM project_leads.lost_reasons WHERE "isActive" AND "archivedAt" IS NULL ORDER BY label,id LIMIT 501) x),
 'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'code',x.code,'name',x.name,'minorUnit',x."minorUnit") ORDER BY x.code),'[]'::jsonb) FROM (SELECT * FROM project_leads.currencies WHERE "isActive" AND "archivedAt" IS NULL ORDER BY code LIMIT 501) x));
END $$;
-- Public invoker RPCs delegate only to scoped signed functions. No raw table privileges.
CREATE FUNCTION public.project_leads_context_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_context(p_workspace_id) $$;
CREATE FUNCTION public.project_leads_registry_v1(p_workspace_id uuid,p_limit integer DEFAULT 25,p_cursor_at timestamptz DEFAULT NULL,p_cursor_id uuid DEFAULT NULL,p_query text DEFAULT NULL,p_stage text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_registry(p_workspace_id,p_limit,p_cursor_at,p_cursor_id,p_query,p_stage) $$;
CREATE FUNCTION public.project_leads_clients_v1(p_workspace_id uuid,p_limit integer DEFAULT 25,p_cursor_id uuid DEFAULT NULL,p_cursor_name text DEFAULT NULL,p_query text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_clients(p_workspace_id,p_limit,p_cursor_id,p_cursor_name,p_query) $$;
CREATE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_configuration(p_workspace_id) $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA project_leads FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA project_leads TO authenticated;
REVOKE ALL ON FUNCTION project_leads.read_context(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_context(uuid) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.read_registry(uuid,integer,timestamptz,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_registry(uuid,integer,timestamptz,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.read_clients(uuid,integer,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_clients(uuid,integer,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.read_configuration(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_configuration(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_context_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_context_v1(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_registry_v1(uuid,integer,timestamptz,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_registry_v1(uuid,integer,timestamptz,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_clients_v1(uuid,integer,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_clients_v1(uuid,integer,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_configuration_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_configuration_v1(uuid) TO authenticated;
COMMIT;
