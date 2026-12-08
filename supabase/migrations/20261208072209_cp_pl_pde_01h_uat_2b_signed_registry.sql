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
-- Bounded registry projection; related-row enrichment runs only for the selected page.
CREATE FUNCTION project_leads.read_registry(w uuid,n integer,t timestamptz,k uuid,q text,s text,f jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); data jsonb; cursor_value jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR (t IS NULL)<>(k IS NULL)
 OR length(coalesce(q,''))>120 OR length(coalesce(s,''))>48
 OR f IS NULL OR jsonb_typeof(f)<>'object'
 OR f-ARRAY['typeKey','sourceKey','clientId','assigneeId','fromDate','toDate','stuck','inactiveDays']<>'{}'::jsonb
 OR length(coalesce(f->>'typeKey',''))>64 OR length(coalesce(f->>'sourceKey',''))>64
 OR (f->>'stuck' IS NOT NULL AND f->>'stuck' NOT IN ('true','false'))
 OR (f->>'inactiveDays' IS NOT NULL AND (f->>'inactiveDays')::integer<1)
 OR (f->>'fromDate')::date>(f->>'toDate')::date THEN
  RAISE EXCEPTION 'Invalid registry filter or cursor' USING ERRCODE='22023';
 END IF;
 WITH page AS (
 SELECT l.*,st.key stage_key,st.label stage_label,st.color stage_color,
 cl.name client_name
 FROM project_leads.leads l JOIN project_leads.stage_definitions st ON st.id=l."stageId"
 LEFT JOIN project_leads.clients cl ON cl.id=l."clientId"
 WHERE l."archivedAt" IS NULL AND (t IS NULL OR (l."updatedAt",l.id)<(t,k))
 AND (s IS NULL OR f->>'stuck' IS NOT NULL OR st.key=s)
 AND (f->>'typeKey' IS NULL OR EXISTS(SELECT 1 FROM project_leads.lead_type_definitions x WHERE x.id=l."typeId" AND x.key=f->>'typeKey'))
 AND (f->>'sourceKey' IS NULL OR EXISTS(SELECT 1 FROM project_leads.lead_source_definitions x WHERE x.id=l."sourceId" AND x.key=f->>'sourceKey'))
 AND (f->>'clientId' IS NULL OR l."clientId"=(f->>'clientId')::uuid)
 AND (f->>'assigneeId' IS NULL OR EXISTS(SELECT 1 FROM project_leads.lead_assignees x WHERE x."leadId"=l.id AND x."userId"=(f->>'assigneeId')::uuid AND x."archivedAt" IS NULL))
 AND (f->>'fromDate' IS NULL OR l."dueDate">=(f->>'fromDate')::date)
 AND (f->>'toDate' IS NULL OR l."dueDate"<=(f->>'toDate')::date)
 AND (f->>'stuck' IS NULL OR (st.key='stuck')=(f->>'stuck')::boolean)
 AND (f->>'inactiveDays' IS NULL OR (l."updatedAt"<now()-make_interval(days=>(f->>'inactiveDays')::integer)
 AND NOT EXISTS(SELECT 1 FROM project_leads.posts x WHERE x."leadId"=l.id AND x."archivedAt" IS NULL
 AND x."createdAt">now()-make_interval(days=>(f->>'inactiveDays')::integer))))
 AND (coalesce(q,'')='' OR strpos(lower(l.name),lower(q))>0 OR strpos(lower(l."leadNo"),lower(q))>0
 OR strpos(lower(cl.name),lower(q))>0
 OR strpos(lower(l.description),lower(q))>0 OR strpos(lower(l."designObjectives"),lower(q))>0
 OR strpos(lower(l."scopeIn"),lower(q))>0 OR strpos(lower(l."scopeOut"),lower(q))>0
 OR strpos(lower(l.standards),lower(q))>0 OR strpos(lower(cl.industry),lower(q))>0
 OR strpos(lower(cl.address),lower(q))>0 OR strpos(lower(cl.notes),lower(q))>0
 OR EXISTS(SELECT 1 FROM project_leads.boq_lines b WHERE b."leadId"=l.id AND
  (strpos(lower(b.description),lower(q))>0 OR strpos(lower(b."modelPartNo"),lower(q))>0 OR strpos(lower(b.note),lower(q))>0))
 OR EXISTS(SELECT 1 FROM project_leads.posts p WHERE p."leadId"=l.id AND p."archivedAt" IS NULL AND strpos(lower(p.body),lower(q))>0))
 ORDER BY l."updatedAt" DESC,l.id DESC LIMIT n+1
 ), bounded AS (SELECT * FROM page ORDER BY "updatedAt" DESC,id DESC LIMIT n),
 visible AS (
 SELECT l.id,l."leadNo",l.name,l."updatedAt",l."dueDate",l.priority,l.version,l."timelineStart",l."timelineEnd",
 jsonb_build_object('key',l.stage_key,'label',l.stage_label,'color',l.stage_color) stage,
 CASE WHEN l."clientId" IS NULL THEN NULL ELSE jsonb_build_object('id',l."clientId",'name',l.client_name) END client,
 CASE WHEN ty.id IS NULL THEN NULL ELSE jsonb_build_object('id',ty.id,'key',ty.key,'label',ty.label) END type,
 CASE WHEN src.id IS NULL THEN NULL ELSE jsonb_build_object('id',src.id,'key',src.key,'label',src.label) END source,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'roleOnLead',a."roleOnLead") ORDER BY a.name,a.id),'[]'::jsonb)
  FROM (SELECT u.id,u.name,la."roleOnLead" FROM project_leads.lead_assignees la JOIN project_leads.users u ON u.id=la."userId"
        WHERE la."leadId"=l.id AND la."archivedAt" IS NULL ORDER BY u.name,u.id LIMIT 100) a) assignees,
 coalesce((SELECT max(p."createdAt") FROM project_leads.posts p WHERE p."leadId"=l.id AND p."archivedAt" IS NULL),l."updatedAt") "lastActivityAt",
 jsonb_build_object('complete',greatest(0,4+extra.total-base.missing_count-extra.missing_count),
 'total',4+extra.total,'percent',round(100.0*(4+extra.total-base.missing_count-extra.missing_count)/(4+extra.total)),
 'missing',to_jsonb(base.missing)||to_jsonb(extra.missing)) completeness
 FROM bounded l
 LEFT JOIN project_leads.lead_type_definitions ty ON ty.id=l."typeId"
 LEFT JOIN project_leads.lead_source_definitions src ON src.id=l."sourceId"
 CROSS JOIN LATERAL (
 SELECT coalesce(array_agg(label ORDER BY ord) FILTER(WHERE NOT present),ARRAY[]::text[]) missing,
 count(*) FILTER(WHERE NOT present) missing_count
 FROM (VALUES (1,'Client',l."clientId" IS NOT NULL),
 (2,'Assignee',EXISTS(SELECT 1 FROM project_leads.lead_assignees la WHERE la."leadId"=l.id AND la."archivedAt" IS NULL)),
 (3,'Design objectives',coalesce(l."designObjectives"~'[^[:space:]]',false)),
 (4,'Timeline dates',l."timelineStart" IS NOT NULL AND l."timelineEnd" IS NOT NULL)) v(ord,label,present)
 ) base
 CROSS JOIN LATERAL (
 SELECT count(*) total,count(*) FILTER(WHERE NOT present) missing_count,
 coalesce(array_agg(label ORDER BY ord) FILTER(WHERE NOT present),ARRAY[]::text[]) missing
 FROM (VALUES (1,'scopeIn','Scope in',coalesce(l."scopeIn"~'[^[:space:]]',false)),
 (2,'scopeOut','Scope out',coalesce(l."scopeOut"~'[^[:space:]]',false)),
 (3,'dueDate','Due date',l."dueDate" IS NOT NULL),
 (4,'siteId','Site',l."siteId" IS NOT NULL),
 (5,'contactId','Client contact',l."contactId" IS NOT NULL),
 (6,'description','Description',coalesce(l.description~'[^[:space:]]',false)),
 (7,'standards','Applicable standards',coalesce(l.standards~'[^[:space:]]',false)),
 (8,'priority','Priority',coalesce(l.priority~'[^[:space:]]',false))) v(ord,field,label,present)
 WHERE field=ANY(coalesce(ty."requiredFields",ARRAY[]::text[]))
 ) extra
 )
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
 SELECT cl.id,cl.name,cl.industry,cl.address,cl."preferredCurrencyCode",cl."preferredLanguage",cl.version
 FROM project_leads.clients cl WHERE cl."archivedAt" IS NULL
 AND (k IS NULL OR (cl.name,cl.id)>(a,k))
 AND (coalesce(q,'')='' OR strpos(lower(cl.name),lower(q))>0 OR strpos(lower(cl.industry),lower(q))>0
 OR strpos(lower(cl.address),lower(q))>0 OR strpos(lower(cl.notes),lower(q))>0
 OR strpos(cl."normalizedName",trim(regexp_replace(lower(regexp_replace(normalize(q,NFKD),U&'[\0300-\036f]','','g')),'[^a-z0-9]+',' ','g')))>0)
 ORDER BY cl.name,cl.id LIMIT n+1
 ), bounded AS (SELECT * FROM page ORDER BY name,id LIMIT n),
 visible AS (
 SELECT cl.*,jsonb_build_object(
 'contacts',(SELECT count(*) FROM project_leads.contacts co WHERE co."clientId"=cl.id AND co."archivedAt" IS NULL),
 'sites',(SELECT count(*) FROM project_leads.sites si WHERE si."clientId"=cl.id AND si."archivedAt" IS NULL),
 'leads',(SELECT count(*) FROM project_leads.leads le WHERE le."clientId"=cl.id AND le."archivedAt" IS NULL)) "_count"
 FROM bounded cl
 )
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
 'assignees',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name) ORDER BY x.name,x.id),'[]'::jsonb) FROM (SELECT id,name FROM project_leads.users WHERE status='ACTIVE' AND "archivedAt" IS NULL ORDER BY name,id LIMIT 501) x),
 'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'code',x.code,'name',x.name,'minorUnit',x."minorUnit") ORDER BY x.code),'[]'::jsonb) FROM (SELECT * FROM project_leads.currencies WHERE "isActive" AND "archivedAt" IS NULL ORDER BY code LIMIT 501) x));
END $$;
-- Signed client master and exact existing quotation-revision metrics.
CREATE FUNCTION project_leads.read_client_detail(w uuid,k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); master jsonb; metrics jsonb;
BEGIN
 SELECT jsonb_build_object('id',cl.id,'name',cl.name,'industry',cl.industry,'address',cl.address,'notes',cl.notes,
 'preferredCurrencyCode',cl."preferredCurrencyCode",'preferredLanguage',cl."preferredLanguage",'version',cl.version)
 INTO master FROM project_leads.clients cl WHERE cl.id=k AND cl."archivedAt" IS NULL;
 IF master IS NULL THEN RAISE EXCEPTION 'Client unavailable' USING ERRCODE='22023'; END IF;
 WITH leads AS (
  SELECT l.id,l."updatedAt" FROM project_leads.leads l WHERE l."clientId"=k AND l."archivedAt" IS NULL
 ), latest_quotes AS (
  SELECT DISTINCT ON (q."quoteNo") q."quoteNo",q.status,q."currencyCode",q."grandTotal"
  FROM project_leads.quotes q JOIN leads l ON l.id=q."leadId"
  WHERE q."archivedAt" IS NULL AND q.status NOT IN ('DRAFT','PENDING_APPROVAL')
  ORDER BY q."quoteNo",q.revision DESC,q.id DESC
 ), relevant AS (
  SELECT * FROM latest_quotes WHERE status IN ('SENT','ACCEPTED')
 ), totals AS (
  SELECT "currencyCode",count(*) quoted_count,count(*) FILTER(WHERE status='ACCEPTED') won_count,
   sum("grandTotal") quoted,coalesce(sum("grandTotal") FILTER(WHERE status='ACCEPTED'),0::numeric(18,4)) won
  FROM relevant GROUP BY "currencyCode"
 ), amounts AS (
  SELECT *,CASE WHEN quoted=0 THEN 0 ELSE round(100*won/quoted,2) END rate FROM totals
 ), interactions AS (
  SELECT "updatedAt" AS at FROM leads
  UNION ALL SELECT p."createdAt" FROM project_leads.posts p JOIN leads l ON l.id=p."leadId" WHERE p."archivedAt" IS NULL
  UNION ALL SELECT q."updatedAt" FROM project_leads.quotes q JOIN leads l ON l.id=q."leadId" WHERE q."archivedAt" IS NULL
  UNION ALL SELECT p."updatedAt" FROM project_leads.purchase_orders p JOIN leads l ON l.id=p."leadId" WHERE p."archivedAt" IS NULL
 )
 SELECT jsonb_build_object('leadCount',(SELECT count(*) FROM leads),
 'quoteCount',coalesce(sum(quoted_count),0),'acceptedQuoteCount',coalesce(sum(won_count),0),
 'quoteWinRateCount',CASE WHEN coalesce(sum(quoted_count),0)=0 THEN 0 ELSE round(100*sum(won_count)/sum(quoted_count),2) END,
 'lastInteractionAt',(SELECT max(at) FROM interactions))
 || jsonb_build_object(
 'quotedValue',CASE WHEN count(*)>1 THEN NULL WHEN count(*)=0 THEN '0.0000' ELSE max(quoted)::text END,
 'wonValue',CASE WHEN count(*)>1 THEN NULL WHEN count(*)=0 THEN '0.0000' ELSE max(won)::text END,
 'quoteWinRateValue',CASE WHEN count(*)>1 THEN NULL ELSE coalesce(max(rate),0) END,
 'quoteValuesByCurrency',coalesce(jsonb_agg(jsonb_build_object('currencyCode',"currencyCode",'quoteCount',quoted_count,
 'acceptedQuoteCount',won_count,'quotedValue',quoted::text,'wonValue',won::text,'quoteWinRateValue',rate) ORDER BY "currencyCode"),'[]'::jsonb))
 INTO metrics FROM amounts;
 RETURN c||jsonb_build_object('contract','project-leads-client-detail-v1','client',master,'metrics',metrics);
END $$;

-- Related records are fetched only on an explicit tab request; stable UUID keyset, no full client graph.
CREATE FUNCTION project_leads.read_client_records(w uuid,k uuid,kind text,n integer,after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); data jsonb; next_cursor jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR kind IS NULL OR kind NOT IN ('contacts','sites','leads','quotes','purchase-orders')
 OR NOT EXISTS(SELECT 1 FROM project_leads.clients cl WHERE cl.id=k AND cl."archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Invalid client records request' USING ERRCODE='22023'; END IF;
 WITH related AS (
  SELECT x.id,jsonb_build_object('id',x.id,'name',x.name,'roleTitle',x."roleTitle",'email',x.email,'phone',x.phone,
   'preferredLanguage',x."preferredLanguage",'isPrimary',x."isPrimary",'version',x.version) item
  FROM project_leads.contacts x WHERE kind='contacts' AND x."clientId"=k AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x.name,'address',x.address,'latitude',x.latitude,'longitude',x.longitude,'version',x.version)
  FROM project_leads.sites x WHERE kind='sites' AND x."clientId"=k AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x.name,'leadNo',x."leadNo",'stage',st.label,'type',ty.label,'updatedAt',x."updatedAt")
  FROM project_leads.leads x JOIN project_leads.stage_definitions st ON st.id=x."stageId" LEFT JOIN project_leads.lead_type_definitions ty ON ty.id=x."typeId"
  WHERE kind='leads' AND x."clientId"=k AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x."quoteNo",'leadName',l.name,'revision',x.revision,'status',x.status,'currencyCode',x."currencyCode")
  ||jsonb_build_object('grandTotal',x."grandTotal"::text)
  FROM project_leads.quotes x JOIN project_leads.leads l ON l.id=x."leadId"
  WHERE kind='quotes' AND l."clientId"=k AND l."archivedAt" IS NULL AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x."poNo",'leadName',l.name,'poDate',x."poDate",'currencyCode',x."currencyCode")
  ||jsonb_build_object('amount',x.amount::text)
  FROM project_leads.purchase_orders x JOIN project_leads.leads l ON l.id=x."leadId"
  WHERE kind='purchase-orders' AND l."clientId"=k AND l."archivedAt" IS NULL AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
 ), page AS (SELECT * FROM related ORDER BY id LIMIT n+1),
 bounded AS (SELECT * FROM page ORDER BY id LIMIT n)
 SELECT coalesce((SELECT jsonb_agg(item ORDER BY id) FROM bounded),'[]'::jsonb),
 CASE WHEN (SELECT count(*) FROM page)>n THEN (SELECT jsonb_build_object('id',id) FROM bounded ORDER BY id DESC LIMIT 1) ELSE NULL END
 INTO data,next_cursor;
 RETURN c||jsonb_build_object('contract','project-leads-client-records-v1','clientId',k,'kind',kind,'items',data,'nextCursor',next_cursor);
END $$;

-- Public invoker RPCs delegate only to scoped signed functions. No raw table privileges.
CREATE FUNCTION public.project_leads_context_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_context(p_workspace_id) $$;
CREATE FUNCTION public.project_leads_registry_v1(p_workspace_id uuid,p_limit integer DEFAULT 25,p_cursor_at timestamptz DEFAULT NULL,p_cursor_id uuid DEFAULT NULL,p_query text DEFAULT NULL,p_stage text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_registry(p_workspace_id,p_limit,p_cursor_at,p_cursor_id,p_query,p_stage) $$;
CREATE FUNCTION public.project_leads_registry_filtered_v1(p_workspace_id uuid,p_limit integer DEFAULT 25,p_cursor_at timestamptz DEFAULT NULL,p_cursor_id uuid DEFAULT NULL,p_query text DEFAULT NULL,p_stage text DEFAULT NULL,p_filters jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_registry(p_workspace_id,p_limit,p_cursor_at,p_cursor_id,p_query,p_stage,p_filters) $$;
CREATE FUNCTION public.project_leads_clients_v1(p_workspace_id uuid,p_limit integer DEFAULT 25,p_cursor_id uuid DEFAULT NULL,p_cursor_name text DEFAULT NULL,p_query text DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_clients(p_workspace_id,p_limit,p_cursor_id,p_cursor_name,p_query) $$;
CREATE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_configuration(p_workspace_id) $$;
CREATE FUNCTION public.project_leads_client_detail_v1(p_workspace_id uuid,p_client_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_client_detail(p_workspace_id,p_client_id) $$;
CREATE FUNCTION public.project_leads_client_records_v1(p_workspace_id uuid,p_client_id uuid,p_kind text,p_limit integer DEFAULT 25,p_cursor_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_client_records(p_workspace_id,p_client_id,p_kind,p_limit,p_cursor_id) $$;

-- Client master and child operations mirror the original client.write capability.
-- All changes use the signed local actor and existing audit log, never a caller-supplied actor.
CREATE FUNCTION project_leads.require_client_write(w uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF c->'actor'->>'role' NOT IN ('admin','sales_estimator') THEN
  RAISE EXCEPTION 'Client write capability required' USING ERRCODE='42501';
 END IF;
 RETURN c;
END $pl$;
CREATE FUNCTION project_leads.normalize_client_name(n text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $pl$
 SELECT trim(regexp_replace(lower(regexp_replace(normalize(n,NFKD),U&'[\0300-\036f]','','g')),'[^a-z0-9]+',' ','g'))
$pl$;
CREATE FUNCTION project_leads.client_similarity(a text,b text) RETURNS numeric
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path='' AS $pl$
DECLARE previous integer[]; current_row integer[]; i integer; j integer; m integer:=length(b); n integer:=length(a);
BEGIN
 IF a=b THEN RETURN 1; END IF;
 IF n=0 OR m=0 THEN RETURN 0; END IF;
 previous:=array_fill(0,ARRAY[m+1],ARRAY[0]);
 FOR j IN 0..m LOOP previous[j]:=j; END LOOP;
 FOR i IN 1..n LOOP
  current_row:=array_fill(0,ARRAY[m+1],ARRAY[0]); current_row[0]:=i;
  FOR j IN 1..m LOOP
   current_row[j]:=least(current_row[j-1]+1,previous[j]+1,previous[j-1]+CASE WHEN substr(a,i,1)=substr(b,j,1) THEN 0 ELSE 1 END);
  END LOOP;
  previous:=current_row;
 END LOOP;
 RETURN 1-previous[m]::numeric/greatest(n,m);
END $pl$;
CREATE FUNCTION project_leads.client_duplicates(w uuid,n text,excluded uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); normalized text; matches jsonb;
BEGIN
 normalized:=project_leads.normalize_client_name(n);
 IF normalized IS NULL OR normalized='' OR length(n)>200 THEN RAISE EXCEPTION 'Valid client name required' USING ERRCODE='22023'; END IF;
 WITH scored AS (
  SELECT cl.id,cl.name,cl.industry,cl."updatedAt",project_leads.client_similarity(normalized,cl."normalizedName") similarity
  FROM project_leads.clients cl WHERE cl."archivedAt" IS NULL AND cl.id IS DISTINCT FROM excluded
   AND abs(length(normalized)-length(cl."normalizedName"))<=greatest(length(normalized),length(cl."normalizedName"))*0.1
 ), top_matches AS (SELECT * FROM scored WHERE similarity>=0.9 ORDER BY similarity DESC,"updatedAt" DESC,id LIMIT 5)
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'industry',industry,'similarityPercent',round(similarity*100)) ORDER BY similarity DESC,"updatedAt" DESC,id),'[]'::jsonb)
 INTO matches FROM top_matches;
 RETURN c||jsonb_build_object('contract','project-leads-client-duplicates-v1','threshold',0.9,'duplicates',matches);
END $pl$;
CREATE FUNCTION project_leads.client_audit(actor uuid,action text,kind text,entity uuid,changes jsonb) RETURNS void
LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdById","updatedById","updatedAt")
 VALUES(gen_random_uuid(),actor,action,kind,entity,changes,actor,actor,clock_timestamp())
$pl$;
CREATE FUNCTION project_leads.write_client(w uuid,operation text,k uuid,expected integer,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_client_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 before_row project_leads.clients%ROWTYPE; after_row project_leads.clients%ROWTYPE;
 clean_name text; normalized text; currency text;
BEGIN
 IF operation IS NULL OR operation NOT IN ('create','update','archive') OR fields IS NULL OR jsonb_typeof(fields)<>'object'
 OR fields-ARRAY['name','industry','address','notes','preferredCurrencyCode','preferredLanguage']<>'{}'::jsonb
 OR EXISTS(SELECT 1 FROM jsonb_each(fields) e WHERE jsonb_typeof(e.value) NOT IN ('string','null'))
 OR (operation='create' AND (k IS NOT NULL OR expected IS NOT NULL))
 OR (operation<>'create' AND (k IS NULL OR expected IS NULL OR expected<1))
 OR (operation='archive' AND fields<>'{}'::jsonb) THEN RAISE EXCEPTION 'Invalid client mutation' USING ERRCODE='22023'; END IF;
 IF operation='create' OR fields ? 'name' THEN
  clean_name:=btrim(fields->>'name'); normalized:=project_leads.normalize_client_name(clean_name);
  IF normalized IS NULL OR normalized='' OR length(clean_name)>200 THEN RAISE EXCEPTION 'Valid client name required' USING ERRCODE='22023'; END IF;
 END IF;
 currency:=nullif(upper(btrim(fields->>'preferredCurrencyCode')),'');
 IF currency IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.currencies x WHERE x.code=currency AND x."isActive" AND x."archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Select an active supported currency' USING ERRCODE='22023';
 END IF;
 IF operation='create' THEN
  INSERT INTO project_leads.clients(id,name,"normalizedName",industry,address,notes,"preferredCurrencyCode","preferredLanguage","createdById","updatedById","updatedAt")
  VALUES(gen_random_uuid(),clean_name,normalized,nullif(btrim(fields->>'industry'),''),nullif(btrim(fields->>'address'),''),
   nullif(btrim(fields->>'notes'),''),currency,nullif(btrim(fields->>'preferredLanguage'),''),actor,actor,clock_timestamp())
  RETURNING * INTO after_row;
 ELSE
  SELECT * INTO before_row FROM project_leads.clients x WHERE x.id=k AND x."archivedAt" IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client unavailable' USING ERRCODE='22023'; END IF;
  IF before_row.version<>expected THEN RAISE EXCEPTION 'Client changed; reload before saving' USING ERRCODE='PT409'; END IF;
  IF operation='archive' THEN
   IF EXISTS(SELECT 1 FROM project_leads.leads l WHERE l."clientId"=k AND l."archivedAt" IS NULL) THEN
    RAISE EXCEPTION 'Client has active leads' USING ERRCODE='PT409';
   END IF;
   UPDATE project_leads.clients x SET "archivedAt"=clock_timestamp(),"updatedAt"=clock_timestamp(),"updatedById"=actor,version=x.version+1 WHERE x.id=k RETURNING * INTO after_row;
  ELSE
   UPDATE project_leads.clients x SET
    name=CASE WHEN fields ? 'name' THEN clean_name ELSE x.name END,
    "normalizedName"=CASE WHEN fields ? 'name' THEN normalized ELSE x."normalizedName" END,
    industry=CASE WHEN fields ? 'industry' THEN nullif(btrim(fields->>'industry'),'') ELSE x.industry END,
    address=CASE WHEN fields ? 'address' THEN nullif(btrim(fields->>'address'),'') ELSE x.address END,
    notes=CASE WHEN fields ? 'notes' THEN nullif(btrim(fields->>'notes'),'') ELSE x.notes END,
    "preferredCurrencyCode"=CASE WHEN fields ? 'preferredCurrencyCode' THEN currency ELSE x."preferredCurrencyCode" END,
    "preferredLanguage"=CASE WHEN fields ? 'preferredLanguage' THEN nullif(btrim(fields->>'preferredLanguage'),'') ELSE x."preferredLanguage" END,
    "updatedAt"=clock_timestamp(),"updatedById"=actor,version=x.version+1
   WHERE x.id=k RETURNING * INTO after_row;
  END IF;
 END IF;
 PERFORM project_leads.client_audit(actor,'client.'||CASE operation WHEN 'create' THEN 'created' WHEN 'update' THEN 'updated' ELSE 'archived' END,'client',after_row.id,
  jsonb_build_object('before',jsonb_build_object('name',before_row.name,'version',before_row.version),'after',jsonb_build_object('name',after_row.name,'version',after_row.version,'archivedAt',after_row."archivedAt")));
 RETURN c||jsonb_build_object('contract','project-leads-client-mutation-v1','clientId',after_row.id,'version',after_row.version,'operation',operation,'archived',after_row."archivedAt" IS NOT NULL);
END $pl$;
CREATE FUNCTION project_leads.write_client_child(w uuid,k uuid,kind text,operation text,child uuid,expected integer,fields jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_client_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 contact_before project_leads.contacts%ROWTYPE; contact_after project_leads.contacts%ROWTYPE;
 site_before project_leads.sites%ROWTYPE; site_after project_leads.sites%ROWTYPE;
 result_id uuid; result_version integer; label text; primary_contact boolean;
BEGIN
 IF kind IS NULL OR kind NOT IN ('contact','site') OR operation IS NULL OR operation NOT IN ('create','update','archive')
 OR fields IS NULL OR jsonb_typeof(fields)<>'object'
 OR (operation='create' AND (child IS NOT NULL OR expected IS NOT NULL))
 OR (operation<>'create' AND (child IS NULL OR expected IS NULL OR expected<1))
 OR (operation='archive' AND fields<>'{}'::jsonb) THEN RAISE EXCEPTION 'Invalid client child mutation' USING ERRCODE='22023'; END IF;
 -- Lock the active parent to serialize primary-contact changes, archival and merges.
 PERFORM 1 FROM project_leads.clients x WHERE x.id=k AND x."archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Client unavailable' USING ERRCODE='22023'; END IF;
 label:=nullif(btrim(fields->>'name'),'');
 IF operation<>'archive' AND (label IS NULL OR length(label)>160 OR jsonb_typeof(fields->'name')<>'string') THEN
  RAISE EXCEPTION 'Valid name required' USING ERRCODE='22023';
 END IF;
 IF kind='contact' THEN
  IF fields-ARRAY['name','roleTitle','email','phone','preferredLanguage','isPrimary']<>'{}'::jsonb
  OR EXISTS(SELECT 1 FROM jsonb_each(fields) e WHERE e.key<>'isPrimary' AND jsonb_typeof(e.value) NOT IN ('string','null'))
  OR (fields ? 'isPrimary' AND jsonb_typeof(fields->'isPrimary') NOT IN ('boolean','null'))
  OR (nullif(btrim(fields->>'email'),'') IS NOT NULL AND btrim(fields->>'email')!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN
   RAISE EXCEPTION 'Invalid contact fields' USING ERRCODE='22023';
  END IF;
  primary_contact:=coalesce((fields->>'isPrimary')::boolean,false);
  IF operation<>'create' THEN
   SELECT * INTO contact_before FROM project_leads.contacts x WHERE x.id=child AND x."clientId"=k AND x."archivedAt" IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Contact unavailable' USING ERRCODE='22023'; END IF;
   IF contact_before.version<>expected THEN RAISE EXCEPTION 'Contact changed; reload before saving' USING ERRCODE='PT409'; END IF;
  END IF;
  IF operation='create' THEN
   INSERT INTO project_leads.contacts(id,"clientId",name,"roleTitle",email,phone,"preferredLanguage","isPrimary","createdById","updatedById","updatedAt")
   VALUES(gen_random_uuid(),k,label,nullif(btrim(fields->>'roleTitle'),''),nullif(btrim(fields->>'email'),''),
    nullif(btrim(fields->>'phone'),''),nullif(btrim(fields->>'preferredLanguage'),''),primary_contact,actor,actor,clock_timestamp())
   RETURNING * INTO contact_after;
  ELSIF operation='update' THEN
   UPDATE project_leads.contacts x SET name=label,"roleTitle"=nullif(btrim(fields->>'roleTitle'),''),
    email=nullif(btrim(fields->>'email'),''),phone=nullif(btrim(fields->>'phone'),''),
    "preferredLanguage"=nullif(btrim(fields->>'preferredLanguage'),''),"isPrimary"=primary_contact,
    "updatedAt"=clock_timestamp(),"updatedById"=actor,version=x.version+1
   WHERE x.id=child RETURNING * INTO contact_after;
  ELSE
   UPDATE project_leads.contacts x SET "archivedAt"=clock_timestamp(),"updatedAt"=clock_timestamp(),"updatedById"=actor,version=x.version+1
   WHERE x.id=child RETURNING * INTO contact_after;
  END IF;
  IF operation<>'archive' AND primary_contact THEN
   UPDATE project_leads.contacts x SET "isPrimary"=false,version=x.version+1,"updatedAt"=clock_timestamp(),"updatedById"=actor
   WHERE x."clientId"=k AND x.id<>contact_after.id AND x."archivedAt" IS NULL AND x."isPrimary";
  END IF;
  result_id:=contact_after.id; result_version:=contact_after.version;
 ELSE
  IF fields-ARRAY['name','address','latitude','longitude']<>'{}'::jsonb
  OR (operation<>'archive' AND (nullif(btrim(fields->>'address'),'') IS NULL OR jsonb_typeof(fields->'address')<>'string'))
  OR EXISTS(SELECT 1 FROM jsonb_each(fields) e WHERE e.key IN ('latitude','longitude') AND jsonb_typeof(e.value) NOT IN ('number','null')) THEN
   RAISE EXCEPTION 'Valid site address and coordinates required' USING ERRCODE='22023';
  END IF;
  IF operation<>'create' THEN
   SELECT * INTO site_before FROM project_leads.sites x WHERE x.id=child AND x."clientId"=k AND x."archivedAt" IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Site unavailable' USING ERRCODE='22023'; END IF;
   IF site_before.version<>expected THEN RAISE EXCEPTION 'Site changed; reload before saving' USING ERRCODE='PT409'; END IF;
  END IF;
  IF operation='create' THEN
   INSERT INTO project_leads.sites(id,"clientId",name,address,latitude,longitude,"createdById","updatedById","updatedAt")
   VALUES(gen_random_uuid(),k,label,btrim(fields->>'address'),(fields->>'latitude')::numeric,(fields->>'longitude')::numeric,actor,actor,clock_timestamp()) RETURNING * INTO site_after;
  ELSIF operation='update' THEN
   UPDATE project_leads.sites x SET name=label,address=btrim(fields->>'address'),
    latitude=CASE WHEN fields ? 'latitude' THEN (fields->>'latitude')::numeric ELSE x.latitude END,
    longitude=CASE WHEN fields ? 'longitude' THEN (fields->>'longitude')::numeric ELSE x.longitude END,
    "updatedAt"=clock_timestamp(),"updatedById"=actor,version=x.version+1 WHERE x.id=child RETURNING * INTO site_after;
  ELSE
   UPDATE project_leads.sites x SET "archivedAt"=clock_timestamp(),"updatedAt"=clock_timestamp(),"updatedById"=actor,version=x.version+1
   WHERE x.id=child RETURNING * INTO site_after;
  END IF;
  result_id:=site_after.id; result_version:=site_after.version;
 END IF;
 PERFORM project_leads.client_audit(actor,'client.'||kind||'.'||CASE operation WHEN 'create' THEN 'created' WHEN 'update' THEN 'updated' ELSE 'archived' END,kind,result_id,
  jsonb_build_object('clientId',k,'name',label,'beforeVersion',expected,'afterVersion',result_version));
 RETURN c||jsonb_build_object('contract','project-leads-client-child-mutation-v1','clientId',k,'kind',kind,'operation',operation,'id',result_id,'version',result_version,'archived',operation='archive');
END $pl$;
CREATE FUNCTION project_leads.merge_clients(w uuid,source_id uuid,target_id uuid,source_version integer,target_version integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.require_client_write(w); actor uuid:=(c->'actor'->>'id')::uuid;
 source_row project_leads.clients%ROWTYPE; target_row project_leads.clients%ROWTYPE;
 leads_moved integer; contacts_moved integer; sites_moved integer; moved jsonb; primary_id uuid; combined_notes text;
BEGIN
 IF source_id IS NULL OR target_id IS NULL OR source_id=target_id OR source_version IS NULL OR target_version IS NULL OR source_version<1 OR target_version<1 THEN
  RAISE EXCEPTION 'Invalid client merge' USING ERRCODE='22023'; END IF;
 PERFORM x.id FROM project_leads.clients x WHERE x.id IN (source_id,target_id) ORDER BY x.id FOR UPDATE;
 SELECT * INTO source_row FROM project_leads.clients x WHERE x.id=source_id AND x."archivedAt" IS NULL;
 SELECT * INTO target_row FROM project_leads.clients x WHERE x.id=target_id AND x."archivedAt" IS NULL;
 IF source_row.id IS NULL OR target_row.id IS NULL THEN RAISE EXCEPTION 'Client unavailable' USING ERRCODE='22023'; END IF;
 IF source_row.version<>source_version OR target_row.version<>target_version THEN
  RAISE EXCEPTION 'Client changed; reload both records' USING ERRCODE='PT409'; END IF;
 SELECT x.id INTO primary_id FROM project_leads.contacts x WHERE x."clientId" IN (source_id,target_id) AND x."archivedAt" IS NULL AND x."isPrimary"
 ORDER BY (x."clientId"=target_id) DESC,x.id LIMIT 1;
 UPDATE project_leads.leads x SET "clientId"=target_id,version=x.version+1,"updatedById"=actor,"updatedAt"=clock_timestamp() WHERE x."clientId"=source_id;
 GET DIAGNOSTICS leads_moved=ROW_COUNT;
 UPDATE project_leads.contacts x SET "clientId"=target_id,version=x.version+1,"updatedById"=actor,"updatedAt"=clock_timestamp() WHERE x."clientId"=source_id;
 GET DIAGNOSTICS contacts_moved=ROW_COUNT;
 UPDATE project_leads.sites x SET "clientId"=target_id,version=x.version+1,"updatedById"=actor,"updatedAt"=clock_timestamp() WHERE x."clientId"=source_id;
 GET DIAGNOSTICS sites_moved=ROW_COUNT;
 IF primary_id IS NOT NULL THEN
  UPDATE project_leads.contacts x SET "isPrimary"=false,version=x.version+1,"updatedById"=actor,"updatedAt"=clock_timestamp()
  WHERE x."clientId"=target_id AND x."archivedAt" IS NULL AND x."isPrimary" AND x.id<>primary_id;
 END IF;
 combined_notes:=CASE WHEN nullif(btrim(target_row.notes),'') IS NULL THEN nullif(source_row.notes,'')
  WHEN nullif(btrim(source_row.notes),'') IS NULL OR target_row.notes=source_row.notes THEN target_row.notes
  ELSE target_row.notes||E'\n\n'||source_row.notes END;
 UPDATE project_leads.clients x SET industry=coalesce(nullif(x.industry,''),source_row.industry),address=coalesce(nullif(x.address,''),source_row.address),
  notes=combined_notes,"preferredCurrencyCode"=coalesce(x."preferredCurrencyCode",source_row."preferredCurrencyCode"),
  "preferredLanguage"=coalesce(nullif(x."preferredLanguage",''),source_row."preferredLanguage"),
  version=x.version+1,"updatedAt"=clock_timestamp(),"updatedById"=actor WHERE x.id=target_id;
 UPDATE project_leads.clients x SET "archivedAt"=clock_timestamp(),version=x.version+1,"updatedAt"=clock_timestamp(),"updatedById"=actor WHERE x.id=source_id;
 moved:=jsonb_build_object('leads',leads_moved,'contacts',contacts_moved,'sites',sites_moved);
 PERFORM project_leads.client_audit(actor,'client.merged','client',target_id,jsonb_build_object('sourceClientId',source_id,'sourceName',source_row.name,'targetName',target_row.name,'moved',moved));
 PERFORM project_leads.client_audit(actor,'client.merged_into','client',source_id,jsonb_build_object('targetClientId',target_id,'targetName',target_row.name,'moved',moved));
 RETURN c||jsonb_build_object('contract','project-leads-client-merge-v1','targetClientId',target_id,'archivedSourceClientId',source_id,'moved',moved);
END $pl$;

CREATE FUNCTION public.project_leads_client_duplicates_v1(p_workspace_id uuid,p_name text,p_excluded_client_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.client_duplicates(p_workspace_id,p_name,p_excluded_client_id) $pl$;
CREATE FUNCTION public.project_leads_write_client_v1(p_workspace_id uuid,p_operation text,p_client_id uuid DEFAULT NULL,p_expected_version integer DEFAULT NULL,p_fields jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_client(p_workspace_id,p_operation,p_client_id,p_expected_version,p_fields) $pl$;
CREATE FUNCTION public.project_leads_write_client_child_v1(p_workspace_id uuid,p_client_id uuid,p_kind text,p_operation text,p_child_id uuid DEFAULT NULL,p_expected_version integer DEFAULT NULL,p_fields jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_client_child(p_workspace_id,p_client_id,p_kind,p_operation,p_child_id,p_expected_version,p_fields) $pl$;
CREATE FUNCTION public.project_leads_merge_clients_v1(p_workspace_id uuid,p_source_client_id uuid,p_target_client_id uuid,p_source_version integer,p_target_version integer) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.merge_clients(p_workspace_id,p_source_client_id,p_target_client_id,p_source_version,p_target_version) $pl$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA project_leads FROM PUBLIC,anon,authenticated,service_role;
GRANT USAGE ON SCHEMA project_leads TO authenticated;
REVOKE ALL ON FUNCTION project_leads.read_context(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_context(uuid) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.read_registry(uuid,integer,timestamptz,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_registry(uuid,integer,timestamptz,uuid,text,text,jsonb) TO authenticated;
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
REVOKE ALL ON FUNCTION public.project_leads_registry_filtered_v1(uuid,integer,timestamptz,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_registry_filtered_v1(uuid,integer,timestamptz,uuid,text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION project_leads.read_client_detail(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION project_leads.read_client_records(uuid,uuid,text,integer,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_client_detail_v1(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_client_detail_v1(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_client_records_v1(uuid,uuid,text,integer,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_client_records_v1(uuid,uuid,text,integer,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION project_leads.client_duplicates(uuid,text,uuid),project_leads.write_client(uuid,text,uuid,integer,jsonb),project_leads.write_client_child(uuid,uuid,text,text,uuid,integer,jsonb),project_leads.merge_clients(uuid,uuid,uuid,integer,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_client_duplicates_v1(uuid,text,uuid),public.project_leads_write_client_v1(uuid,text,uuid,integer,jsonb),public.project_leads_write_client_child_v1(uuid,uuid,text,text,uuid,integer,jsonb),public.project_leads_merge_clients_v1(uuid,uuid,uuid,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_client_duplicates_v1(uuid,text,uuid),public.project_leads_write_client_v1(uuid,text,uuid,integer,jsonb),public.project_leads_write_client_child_v1(uuid,uuid,text,text,uuid,integer,jsonb),public.project_leads_merge_clients_v1(uuid,uuid,uuid,integer,integer) TO authenticated;
COMMIT;
