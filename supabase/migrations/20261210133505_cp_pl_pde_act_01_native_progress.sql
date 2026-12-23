-- CP-PL-PDE-ACT-01: inactive native Checklist, History and Timeline contract.
-- Original operation-access.ts and lead/timeline services at 0bddf9e00b3038f471d5ad5f09d8a466973957fb.
-- No new tables, roles or production migration registration.
BEGIN;

CREATE FUNCTION project_leads.progress_timeline_events(k uuid)
RETURNS TABLE(event_id text,event_start text,payload jsonb)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 WITH derived(id,title,kind,start_at,end_at,all_day,status) AS (
  SELECT 'task-'||t.id,t.title::text,'TASK',coalesce(t."startDate",t."dueDate")::timestamp AT TIME ZONE 'UTC',
   t."dueDate"::timestamp AT TIME ZONE 'UTC',true,t.status::text
  FROM project_leads.tasks t WHERE t."leadId"=k AND t."archivedAt" IS NULL AND coalesce(t."startDate",t."dueDate") IS NOT NULL
  UNION ALL
  SELECT 'visit-'||v.id,'Site visit','SITE_VISIT',v."scheduledAt",NULL::timestamptz,false,v.status::text
  FROM project_leads.site_visits v WHERE v."leadId"=k AND v."archivedAt" IS NULL
  UNION ALL
  SELECT 'tender-'||b.id,'Tender deadline','PRE_BID',b.deadline,NULL::timestamptz,false,b.status::text
  FROM project_leads.pre_bid_submissions b WHERE b."leadId"=k AND b."archivedAt" IS NULL AND b.deadline IS NOT NULL
  UNION ALL
  SELECT 'follow-'||f.id,'Follow-up '||q."quoteNo"||'-R'||q.revision,'QUOTE_FOLLOW_UP',f."scheduledAt",NULL::timestamptz,false,f.status::text
  FROM project_leads.quote_follow_ups f JOIN project_leads.quotes q ON q.id=f."quoteId" AND q."leadId"=k
  WHERE f."leadId"=k AND f."archivedAt" IS NULL
 ), manual AS (
  SELECT DISTINCT ON (m.type,m.title,m."startAt") 'calendar-'||m.id AS id,m.title::text AS title,m.type::text AS kind,
   m."startAt" AS start_at,m."endAt" AS end_at,false AS all_day,NULL::text AS status
  FROM project_leads.calendar_events m WHERE m."leadId"=k AND m."archivedAt" IS NULL
  AND NOT EXISTS(SELECT 1 FROM derived d WHERE d.kind=m.type::text AND d.title=m.title AND d.start_at=m."startAt")
  ORDER BY m.type,m.title,m."startAt",m.id
 ), events AS (SELECT * FROM derived UNION ALL SELECT * FROM manual)
 SELECT id,to_char(start_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  jsonb_build_object('id',id,'title',title,'type',kind,
   'start',to_char(start_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
   'end',to_char(end_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'allDay',all_day,'status',status)
 FROM events
$pl$;

CREATE FUNCTION project_leads.read_lead_progress(w uuid,k uuid,section_name text,page_offset integer,page_limit integer)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.read_lead_overview(w,k); items jsonb; total bigint;
BEGIN
 IF section_name IS NULL OR section_name NOT IN ('checklist','history','timeline','calendar_export')
  OR page_offset IS NULL OR page_offset<0 OR page_limit IS NULL OR page_limit NOT BETWEEN 1 AND 100
  OR (section_name='calendar_export' AND page_offset<>0)
 THEN RAISE EXCEPTION 'Invalid lead progress page' USING ERRCODE='22023'; END IF;
 IF section_name='calendar_export' AND c->'actor'->>'role' NOT IN ('admin','sales_estimator') THEN
  RAISE EXCEPTION 'Calendar export capability required' USING ERRCODE='42501';
 END IF;
 IF section_name='checklist' THEN
  SELECT count(*) INTO total FROM project_leads.tasks t WHERE t."leadId"=k AND t."archivedAt" IS NULL;
  SELECT coalesce(jsonb_agg(p.item ORDER BY p.created_at,p.id),'[]'::jsonb) INTO items FROM (
   SELECT t.id,t."createdAt" AS created_at,jsonb_build_object('id',t.id,'leadId',t."leadId",'title',t.title,'description',t.description,
    'status',t.status,'version',t.version,'startDate',t."startDate",'dueDate',t."dueDate",'completedAt',t."completedAt",
    'assignedToId',t."assignedToId",'assigneeName',u.name,'parentTaskId',t."parentTaskId",'dependsOnTaskId',t."dependsOnTaskId") AS item
   FROM project_leads.tasks t LEFT JOIN project_leads.users u ON u.id=t."assignedToId"
   WHERE t."leadId"=k AND t."archivedAt" IS NULL ORDER BY t."createdAt",t.id LIMIT page_limit OFFSET page_offset
  ) p;
 ELSIF section_name='history' THEN
  WITH records AS (
   SELECT h.id,h."changedAt" AS changed_at,'stage' AS kind,
    jsonb_build_object('id',h.id,'kind','stage','changedAt',h."changedAt",'actorName',u.name,'reason',h.reason,
     'fromStage',f.label,'toStage',t.label) AS item
   FROM project_leads.stage_history h LEFT JOIN project_leads.stage_definitions f ON f.id=h."fromStageId"
   JOIN project_leads.stage_definitions t ON t.id=h."toStageId" LEFT JOIN project_leads.users u ON u.id=h."changedById"
   WHERE h."leadId"=k AND h."archivedAt" IS NULL
   UNION ALL
   SELECT h.id,h."changedAt",'assignment',jsonb_build_object('id',h.id,'kind','assignment','changedAt',h."changedAt",
    'actorName',a.name,'reason',h.reason,'userName',u.name,'action',h.action)
   FROM project_leads.lead_assignment_history h JOIN project_leads.users u ON u.id=h."userId"
   LEFT JOIN project_leads.users a ON a.id=h."assignedById" WHERE h."leadId"=k AND h."archivedAt" IS NULL
  )
  SELECT (SELECT count(*) FROM records),coalesce((SELECT jsonb_agg(p.item ORDER BY p.changed_at,p.kind,p.id)
   FROM (SELECT * FROM records ORDER BY changed_at,kind,id LIMIT page_limit OFFSET page_offset) p),'[]'::jsonb) INTO total,items;
 ELSE
  WITH events AS (SELECT * FROM project_leads.progress_timeline_events(k))
  SELECT (SELECT count(*) FROM events),coalesce((SELECT jsonb_agg(p.payload ORDER BY p.event_start,p.event_id)
   FROM (SELECT * FROM events ORDER BY event_start,event_id LIMIT CASE WHEN section_name='calendar_export' THEN NULL ELSE page_limit END OFFSET page_offset) p),'[]'::jsonb) INTO total,items;
 END IF;
 RETURN c||jsonb_build_object('contract','project-leads-progress-v1','section',section_name,'offset',page_offset,'limit',page_limit,'count',total,'items',items);
END $pl$;

CREATE FUNCTION project_leads.update_lead_checklist(w uuid,k uuid,task_id uuid,expected integer,new_status text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor uuid:=(c->'actor'->>'id')::uuid;
 old_task project_leads.tasks%ROWTYPE; saved_task project_leads.tasks%ROWTYPE;
BEGIN
 -- Matches original LeadsController_updateTask: engineers may update checklist status.
 IF c->'actor'->>'role' NOT IN ('admin','sales_estimator','engineer') THEN
  RAISE EXCEPTION 'Checklist write capability required' USING ERRCODE='42501'; END IF;
 IF k IS NULL OR task_id IS NULL OR expected IS NULL OR expected<1 OR new_status IS NULL
  OR new_status NOT IN ('OPEN','IN_PROGRESS','BLOCKED','DONE','CANCELLED')
 THEN RAISE EXCEPTION 'Invalid checklist update' USING ERRCODE='22023'; END IF;
 -- Serialize with other native lead lifecycle writes; never increment the parent
 -- version merely for a task status change (original standalone semantics).
 PERFORM id FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='22023'; END IF;
 SELECT * INTO old_task FROM project_leads.tasks WHERE id=task_id AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Checklist item unavailable' USING ERRCODE='22023'; END IF;
 IF old_task.version<>expected THEN RAISE EXCEPTION 'Checklist item changed. Reload before saving.' USING ERRCODE='PT409'; END IF;
 UPDATE project_leads.tasks SET status=new_status::project_leads.task_status,
  "completedAt"=CASE WHEN new_status='DONE' THEN clock_timestamp() ELSE NULL END,
  "updatedAt"=clock_timestamp(),"updatedById"=actor,version=expected+1
 WHERE id=task_id RETURNING * INTO saved_task;
 PERFORM project_leads.client_audit(actor,'lead.checklist.updated','task',task_id,
  jsonb_build_object('leadId',k,'before',old_task.status,'after',saved_task.status));
 RETURN project_leads.read_lead_overview(w,k)||jsonb_build_object('contract','project-leads-checklist-update-v1',
  'task',jsonb_build_object('id',saved_task.id,'leadId',k,'status',saved_task.status,'version',saved_task.version,'completedAt',saved_task."completedAt"));
END $pl$;

CREATE FUNCTION public.project_leads_progress_v1(p_workspace_id uuid,p_lead_id uuid,p_section text,p_offset integer DEFAULT 0,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT project_leads.read_lead_progress(p_workspace_id,p_lead_id,p_section,p_offset,p_limit)
$pl$;
CREATE FUNCTION public.project_leads_checklist_update_v1(p_workspace_id uuid,p_lead_id uuid,p_task_id uuid,p_expected_version integer,p_status text)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$
 SELECT project_leads.update_lead_checklist(p_workspace_id,p_lead_id,p_task_id,p_expected_version,p_status)
$pl$;
REVOKE ALL ON FUNCTION project_leads.progress_timeline_events(uuid),project_leads.read_lead_progress(uuid,uuid,text,integer,integer),project_leads.update_lead_checklist(uuid,uuid,uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_lead_progress(uuid,uuid,text,integer,integer),project_leads.update_lead_checklist(uuid,uuid,uuid,integer,text) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_progress_v1(uuid,uuid,text,integer,integer),public.project_leads_checklist_update_v1(uuid,uuid,uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_progress_v1(uuid,uuid,text,integer,integer),public.project_leads_checklist_update_v1(uuid,uuid,uuid,integer,text) TO authenticated;
COMMIT;
