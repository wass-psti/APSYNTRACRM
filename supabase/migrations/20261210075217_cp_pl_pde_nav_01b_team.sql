-- NAV-01B: read-only candidate, not a production migration.
BEGIN;
CREATE FUNCTION project_leads.read_team(w uuid,n integer,o integer,q text,d text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); result jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 OR length(coalesce(q,''))>120 OR length(coalesce(d,''))>120 THEN
  RAISE EXCEPTION 'Invalid team query' USING ERRCODE='22023';
 END IF;
 WITH people AS (
  SELECT u.id,u.name,u."jobTitle",coalesce(u."disciplineTags",ARRAY[]::text[]) AS tags,r.key AS role_key,r.name AS role_name
  FROM project_leads.users u JOIN project_leads.roles r ON r.id=u."roleId"
  WHERE u.status='ACTIVE' AND u."archivedAt" IS NULL
 ), filtered AS (
  SELECT * FROM people p WHERE (coalesce(d,'')='' OR d=ANY(p.tags))
  AND (coalesce(q,'')='' OR strpos(lower(concat_ws(' ',p.name,p."jobTitle",p.role_name,array_to_string(p.tags,' '))),lower(q))>0)
 ), selected AS (
  SELECT * FROM filtered ORDER BY lower(name),id LIMIT n OFFSET o
 ), open_leads AS (
  SELECT DISTINCT a."userId" AS person_id,l.id,l."leadNo",l.name,s.key AS stage_key,s.label AS stage_label
  FROM project_leads.lead_assignees a JOIN project_leads.leads l ON l.id=a."leadId" JOIN project_leads.stage_definitions s ON s.id=l."stageId"
  WHERE a."archivedAt" IS NULL AND l."archivedAt" IS NULL AND s.key NOT IN ('lost','handed_over')
 ), pending_tasks AS (
  SELECT t.id,t.title,t.status,t."dueDate",t."assignedToId" AS person_id,l.id AS lead_id,l."leadNo",l.name AS lead_name
  FROM project_leads.tasks t JOIN project_leads.leads l ON l.id=t."leadId"
  WHERE t."archivedAt" IS NULL AND l."archivedAt" IS NULL AND t.status NOT IN ('DONE','CANCELLED')
 ), rows AS (
  SELECT p.*, (SELECT count(*) FROM open_leads l WHERE l.person_id=p.id) AS lead_count,
  (SELECT count(*) FROM pending_tasks t WHERE t.person_id=p.id) AS task_count,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'leadNo',x."leadNo",'name',x.name,'stage',x.stage_label) ORDER BY x."leadNo",x.id),'[]'::jsonb)
   FROM (SELECT * FROM open_leads l WHERE l.person_id=p.id ORDER BY l."leadNo",l.id LIMIT 25) x) AS leads,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'status',x.status,'dueDate',x."dueDate",'leadId',x.lead_id,'leadNo',x."leadNo",'leadName',x.lead_name) ORDER BY x."dueDate" NULLS LAST,x.id),'[]'::jsonb)
   FROM (SELECT * FROM pending_tasks t WHERE t.person_id=p.id ORDER BY t."dueDate" NULLS LAST,t.id LIMIT 25) x) AS tasks
  FROM selected p
 ), unassigned AS (
  SELECT * FROM pending_tasks WHERE person_id IS NULL ORDER BY "dueDate" NULLS LAST,id LIMIT 25
 )
 SELECT jsonb_build_object('limit',n,'offset',o,'count',(SELECT count(*) FROM filtered),
  'disciplines',(SELECT coalesce(jsonb_agg(tag ORDER BY tag),'[]'::jsonb) FROM (SELECT DISTINCT unnest(tags) AS tag FROM people) x WHERE tag IS NOT NULL AND tag<>''),
  'summary',jsonb_build_object('activeUsers',(SELECT count(*) FROM people),'openLeadAssignments',(SELECT count(*) FROM open_leads l JOIN people p ON p.id=l.person_id),
   'assignedTasks',(SELECT count(*) FROM pending_tasks t JOIN people p ON p.id=t.person_id),
   'unassignedTasks',(SELECT count(*) FROM pending_tasks WHERE person_id IS NULL),
   'unavailableAssigneeTasks',(SELECT count(*) FROM pending_tasks t WHERE person_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM people p WHERE p.id=t.person_id))),
  'unassigned',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'status',x.status,'dueDate',x."dueDate",'leadId',x.lead_id,'leadNo',x."leadNo",'leadName',x.lead_name) ORDER BY x."dueDate" NULLS LAST,x.id),'[]'::jsonb) FROM unassigned x),
  'items',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'jobTitle',x."jobTitle",'disciplines',to_jsonb(x.tags),'role',jsonb_build_object('key',x.role_key,'name',x.role_name),
   'openLeadCount',x.lead_count,'outstandingTaskCount',x.task_count,'leads',x.leads,'tasks',x.tasks) ORDER BY lower(x.name),x.id),'[]'::jsonb) FROM rows x))
 INTO result;
 RETURN c||jsonb_build_object('contract','project-leads-team-v1')||result;
END $$;
CREATE FUNCTION public.project_leads_team_v1(p_workspace_id uuid,p_limit integer DEFAULT 25,p_offset integer DEFAULT 0,p_query text DEFAULT '',p_discipline text DEFAULT '') RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.read_team(p_workspace_id,p_limit,p_offset,p_query,p_discipline) $$;
REVOKE ALL ON FUNCTION project_leads.read_team(uuid,integer,integer,text,text),public.project_leads_team_v1(uuid,integer,integer,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_team(uuid,integer,integer,text,text),public.project_leads_team_v1(uuid,integer,integer,text,text) TO authenticated;
COMMIT;
