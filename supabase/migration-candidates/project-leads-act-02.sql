-- CP-PL-PDE-ACT-02: inactive native lead collaboration contract.
-- Reuse the original posts, tasks, reactions, mentions and notifications.
BEGIN;
CREATE FUNCTION project_leads.collaboration_notify(a uuid, recipients uuid[], kind text, entity_kind text, entity_id uuid, payload jsonb)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$
 INSERT INTO project_leads.notifications(id,"userId",type,"entityType","entityId",payload,"createdById","updatedById","updatedAt")
 SELECT gen_random_uuid(),u.id,kind,entity_kind,entity_id,payload,a,a,clock_timestamp()
 FROM project_leads.users u WHERE u.id=ANY(recipients) AND u.id<>a AND u.status='ACTIVE' AND u."archivedAt" IS NULL
 AND coalesce(u."notificationPreferences"->kind,'true'::jsonb)<>'false'::jsonb
$pl$;
CREATE FUNCTION project_leads.read_lead_collaboration(w uuid,k uuid,section_name text,search_query text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.read_lead_overview(w,k); a uuid:=(c->'actor'->>'id')::uuid; items jsonb; people jsonb; q text:=lower(normalize(btrim(coalesce(search_query,'')),NFC));
BEGIN
 IF section_name IS NULL OR section_name NOT IN ('activity','tasks','notifications') OR length(q)>120 THEN
  RAISE EXCEPTION 'Invalid collaboration section or search' USING ERRCODE='22023'; END IF;
 IF section_name='tasks' AND c->'actor'->>'role' NOT IN ('admin','sales_estimator','engineer') THEN
  RAISE EXCEPTION 'Task workspace capability required' USING ERRCODE='42501'; END IF;
 IF section_name='activity' THEN
  WITH RECURSIVE posts AS (
   SELECT p.* FROM project_leads.posts p WHERE p."leadId"=k AND p."archivedAt" IS NULL
  ), selected(id,parent) AS (
   SELECT p.id,p."parentPostId" FROM posts p WHERE q='' OR position(q in lower(normalize(p.body,NFC)))>0
   UNION SELECT p.id,p."parentPostId" FROM posts p JOIN selected s ON p.id=s.parent
  ), entries AS (
   SELECT p."createdAt" AS stamp,p.id::text AS key,jsonb_build_object('id',p.id,'leadId',k,'kind',p.kind,'body',p.body,'authorId',p."authorId",'authorName',u.name,
    'parentPostId',p."parentPostId",'pinned',p.pinned,'createdAt',p."createdAt",'editedAt',p."editedAt",'version',p.version,
    'mentions',coalesce((SELECT jsonb_agg(jsonb_build_object('id',m."userId",'name',mu.name) ORDER BY mu.name,m."userId") FROM project_leads.post_mentions m JOIN project_leads.users mu ON mu.id=m."userId" WHERE m."postId"=p.id AND m."archivedAt" IS NULL),'[]'::jsonb),
    'reactions',coalesce((SELECT jsonb_agg(jsonb_build_object('emoji',r.emoji,'userId',r."userId") ORDER BY r.emoji,r."userId") FROM project_leads.reactions r WHERE r."postId"=p.id AND r."archivedAt" IS NULL),'[]'::jsonb),
    'converted',EXISTS(SELECT 1 FROM project_leads.tasks t WHERE t."leadId"=k AND t."sourcePostId"=p.id AND t."archivedAt" IS NULL)) item
   FROM posts p JOIN selected s ON s.id=p.id JOIN project_leads.users u ON u.id=p."authorId"
   UNION ALL
   SELECT h."changedAt",'stage:'||h.id,jsonb_build_object('id','stage:'||h.id,'leadId',k,'kind','SYSTEM','body','Stage: '||coalesce(f.label,'Created')||' → '||t.label,'authorName',coalesce(u.name,'System'),'createdAt',h."changedAt")
   FROM project_leads.stage_history h LEFT JOIN project_leads.stage_definitions f ON f.id=h."fromStageId" JOIN project_leads.stage_definitions t ON t.id=h."toStageId" LEFT JOIN project_leads.users u ON u.id=h."changedById"
   WHERE h."leadId"=k AND h."archivedAt" IS NULL AND (q='' OR position(q in lower(normalize('Stage: '||coalesce(f.label,'Created')||' → '||t.label,NFC)))>0)
   UNION ALL
   SELECT h."createdAt",'rfq:'||h.id,jsonb_build_object('id','rfq:'||h.id,'leadId',k,'kind','SYSTEM','body','RFQ '||r."rfqNo"||' · '||replace(substr(h.action,5),'.',' '),'authorName','System','createdAt',h."createdAt")
   FROM project_leads.audit_logs h JOIN project_leads.rfqs r ON r.id=h."entityId"
   WHERE r."leadId"=k AND h."entityType"='rfq' AND h."archivedAt" IS NULL AND h.action IN ('rfq.draft.saved','rfq.sent.synthetic','rfq.sent.manual','rfq.reply.saved','rfq.replied','rfq.cancelled','rfq.applied')
    AND (q='' OR position(q in lower(normalize('RFQ '||r."rfqNo"||' · '||replace(substr(h.action,5),'.',' '),NFC)))>0)
  ) SELECT coalesce(jsonb_agg(item ORDER BY stamp,key),'[]'::jsonb) INTO items FROM entries;
 ELSIF section_name='tasks' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'leadId',k,'title',t.title,'description',t.description,'status',t.status,'version',t.version,
   'assignedToId',t."assignedToId",'assigneeName',u.name,'startDate',t."startDate",'dueDate',t."dueDate",'parentTaskId',t."parentTaskId",'dependsOnTaskId',t."dependsOnTaskId",
   'sourcePostId',t."sourcePostId",'completedAt',t."completedAt") ORDER BY t."createdAt",t.id),'[]'::jsonb)
   INTO items FROM project_leads.tasks t LEFT JOIN project_leads.users u ON u.id=t."assignedToId" WHERE t."leadId"=k AND t."archivedAt" IS NULL;
 ELSE
  SELECT coalesce(jsonb_agg(x.item ORDER BY x.stamp DESC,x.id),'[]'::jsonb) INTO items FROM (
   SELECT n.id,n."createdAt" stamp,jsonb_build_object('id',n.id,'leadId',k,'type',n.type,'entityId',n."entityId",'readAt',n."readAt",'createdAt',n."createdAt") item
   FROM project_leads.notifications n WHERE n."userId"=a AND n.channel='in_app' AND n."archivedAt" IS NULL AND n.payload->>'leadId'=k::text ORDER BY n."createdAt" DESC,n.id LIMIT 100
  ) x;
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) ORDER BY u.name,u.id),'[]'::jsonb) INTO people
 FROM project_leads.users u WHERE u.status='ACTIVE' AND u."archivedAt" IS NULL;
 RETURN c||jsonb_build_object('contract','project-leads-collaboration-v1','section',section_name,'items',items,'people',people);
END $pl$;
CREATE FUNCTION project_leads.write_lead_collaboration(w uuid,k uuid,op text,record_id uuid,expected integer,fields jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.read_lead_overview(w,k); a uuid:=(c->'actor'->>'id')::uuid;
 p project_leads.posts%ROWTYPE; t project_leads.tasks%ROWTYPE; rid uuid; parent_id uuid; dependency_id uuid; source_id uuid; owner_id uuid;
 body_text text; title_text text; status_text text; emoji_text text; start_date date; due_date date; mentions uuid[]; prior_mentions uuid[]; linked uuid; now_at timestamptz:=clock_timestamp();
BEGIN
 IF op IS NULL OR op NOT IN ('post','edit','reaction','pin','task_create','task_update','convert','notification_read') OR fields IS NULL OR jsonb_typeof(fields)<>'object' THEN
  RAISE EXCEPTION 'Invalid collaboration operation' USING ERRCODE='22023'; END IF;
 IF op<>'notification_read' AND c->'actor'->>'role' NOT IN ('admin','sales_estimator','engineer') THEN
  RAISE EXCEPTION 'Collaboration write capability required' USING ERRCODE='42501'; END IF;
 PERFORM id FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='22023'; END IF;
 now_at:=clock_timestamp();
 IF op='notification_read' THEN
  IF jsonb_typeof(fields->'read') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Read state required' USING ERRCODE='22023'; END IF;
  UPDATE project_leads.notifications SET "readAt"=CASE WHEN (fields->>'read')::boolean THEN now_at ELSE NULL END,"updatedAt"=now_at,"updatedById"=a,version=version+1
   WHERE id=record_id AND "userId"=a AND channel='in_app' AND "archivedAt" IS NULL AND payload->>'leadId'=k::text RETURNING id INTO rid;
  IF NOT FOUND THEN RAISE EXCEPTION 'Notification unavailable' USING ERRCODE='22023'; END IF;
 ELSIF op IN ('post','edit','reaction','pin','convert') THEN
  IF op<>'post' THEN
   SELECT * INTO p FROM project_leads.posts WHERE id=record_id AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
   IF NOT FOUND OR p.kind='SYSTEM' THEN RAISE EXCEPTION 'Discussion unavailable' USING ERRCODE='22023'; END IF;
  END IF;
  IF op IN ('post','edit') THEN
   body_text:=btrim(fields->>'body');
   IF body_text IS NULL OR length(body_text) NOT BETWEEN 1 AND 20000 THEN RAISE EXCEPTION 'Enter update text (1–20000 characters)' USING ERRCODE='22023'; END IF;
   IF op='post' THEN
    parent_id:=nullif(fields->>'parentPostId','')::uuid;
    IF parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.posts WHERE id=parent_id AND "leadId"=k AND "archivedAt" IS NULL AND kind<>'SYSTEM') THEN RAISE EXCEPTION 'Reply parent unavailable' USING ERRCODE='22023'; END IF;
    rid:=gen_random_uuid();
    INSERT INTO project_leads.posts(id,"leadId","authorId","parentPostId",kind,body,"createdById","updatedById","createdAt","updatedAt") VALUES(rid,k,a,parent_id,CASE WHEN parent_id IS NULL THEN 'UPDATE'::project_leads.post_kind ELSE 'REPLY'::project_leads.post_kind END,body_text,a,a,now_at,now_at);
   ELSE
    IF p."authorId"<>a OR now_at-p."createdAt">interval '15 minutes' OR expected IS DISTINCT FROM p.version THEN RAISE EXCEPTION 'Post changed or author edit window expired' USING ERRCODE='PT409'; END IF;
    rid:=p.id;parent_id:=p."parentPostId";
    UPDATE project_leads.posts SET body=body_text,"editedAt"=now_at,"updatedAt"=now_at,"updatedById"=a,version=version+1 WHERE id=rid;
   END IF;
   IF op='post' OR fields ? 'mentionIds' OR fields ? 'everyone' THEN
   SELECT coalesce(array_agg(DISTINCT v),'{}'::uuid[]) INTO mentions FROM (
    SELECT value::uuid v FROM jsonb_array_elements_text(coalesce(fields->'mentionIds','[]'::jsonb))
    UNION SELECT la."userId" FROM project_leads.lead_assignees la JOIN project_leads.users u ON u.id=la."userId" WHERE coalesce((fields->>'everyone')::boolean,false) AND la."leadId"=k AND la."archivedAt" IS NULL AND u.status='ACTIVE' AND u."archivedAt" IS NULL
   ) ids;
   IF EXISTS(SELECT 1 FROM unnest(mentions) v WHERE NOT EXISTS(SELECT 1 FROM project_leads.users u WHERE u.id=v AND u.status='ACTIVE' AND u."archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Mention recipient unavailable' USING ERRCODE='22023'; END IF;
   SELECT coalesce(array_agg("userId"),'{}'::uuid[]) INTO prior_mentions FROM project_leads.post_mentions WHERE "postId"=rid AND "archivedAt" IS NULL;
   UPDATE project_leads.post_mentions SET "archivedAt"=now_at,"updatedAt"=now_at,"updatedById"=a WHERE "postId"=rid AND "archivedAt" IS NULL AND NOT("userId"=ANY(mentions));
   INSERT INTO project_leads.post_mentions(id,"postId","userId","createdById","updatedById","updatedAt") SELECT gen_random_uuid(),rid,v,a,a,now_at FROM unnest(mentions) v
    ON CONFLICT("postId","userId") DO UPDATE SET "archivedAt"=NULL,"updatedById"=a,"updatedAt"=now_at;
   PERFORM project_leads.collaboration_notify(a,ARRAY(SELECT v FROM unnest(mentions) v WHERE NOT(v=ANY(prior_mentions))),'mention','post',rid,jsonb_build_object('leadId',k));
   ELSE mentions:='{}'::uuid[]; END IF;
   IF op='post' AND parent_id IS NOT NULL THEN
    PERFORM project_leads.collaboration_notify(a,ARRAY(SELECT "authorId" FROM project_leads.posts WHERE id=parent_id AND NOT("authorId"=ANY(mentions))),'reply','post',rid,jsonb_build_object('leadId',k,'parentPostId',parent_id));
   END IF;
   PERFORM project_leads.client_audit(a,CASE WHEN op='post' THEN 'collaboration.post.created' ELSE 'collaboration.post.edited' END,'post',rid,jsonb_build_object('leadId',k));
  ELSIF op='reaction' THEN
   rid:=p.id;emoji_text:=fields->>'emoji';
   IF emoji_text IS NULL OR emoji_text NOT IN ('like','heart','check','eyes') OR jsonb_typeof(fields->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid reaction' USING ERRCODE='22023'; END IF;
   IF (fields->>'active')::boolean THEN
    INSERT INTO project_leads.reactions(id,"postId","userId",emoji,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),rid,a,emoji_text,a,a,now_at)
     ON CONFLICT("postId","userId",emoji) DO UPDATE SET "archivedAt"=NULL,"updatedById"=a,"updatedAt"=now_at;
   ELSE UPDATE project_leads.reactions SET "archivedAt"=now_at,"updatedAt"=now_at,"updatedById"=a WHERE "postId"=rid AND "userId"=a AND emoji=emoji_text AND "archivedAt" IS NULL; END IF;
  ELSIF op='pin' THEN
   IF expected IS DISTINCT FROM p.version THEN RAISE EXCEPTION 'Post changed. Reload.' USING ERRCODE='PT409'; END IF;
   IF jsonb_typeof(fields->'pinned') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Pin state required' USING ERRCODE='22023'; END IF;
   rid:=p.id;UPDATE project_leads.posts SET pinned=(fields->>'pinned')::boolean,version=version+1,"updatedAt"=now_at,"updatedById"=a WHERE id=rid;
   PERFORM project_leads.client_audit(a,'collaboration.post.pinned','post',rid,jsonb_build_object('leadId',k,'pinned',(fields->>'pinned')::boolean));
  ELSE
   IF EXISTS(SELECT 1 FROM project_leads.tasks WHERE "leadId"=k AND "sourcePostId"=p.id AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'A task already exists for this post' USING ERRCODE='PT409'; END IF;
   rid:=gen_random_uuid();INSERT INTO project_leads.tasks(id,"leadId",title,description,"sourcePostId","createdById","updatedById","updatedAt") VALUES(rid,k,left(btrim(p.body),160),p.body,p.id,a,a,now_at);
   PERFORM project_leads.client_audit(a,'collaboration.task.created','task',rid,jsonb_build_object('leadId',k,'sourcePostId',p.id));
  END IF;
 ELSE
  IF op='task_update' THEN
   SELECT * INTO t FROM project_leads.tasks WHERE id=record_id AND "leadId"=k AND "archivedAt" IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Task unavailable' USING ERRCODE='22023'; END IF;
   IF expected IS DISTINCT FROM t.version THEN RAISE EXCEPTION 'Task changed. Reload.' USING ERRCODE='PT409'; END IF;
  END IF;
  title_text:=btrim(fields->>'title');status_text:=fields->>'status';
  IF fields ? 'sourcePostId' AND (op='task_create' OR nullif(fields->>'sourcePostId','')::uuid IS DISTINCT FROM t."sourcePostId") THEN RAISE EXCEPTION 'Original post association is immutable' USING ERRCODE='22023'; END IF;
  IF (nullif(fields->>'startDate','') IS NOT NULL AND fields->>'startDate' !~ '^\d{4}-\d{2}-\d{2}$') OR (nullif(fields->>'dueDate','') IS NOT NULL AND fields->>'dueDate' !~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION 'Use ISO task dates' USING ERRCODE='22023'; END IF;
  owner_id:=nullif(fields->>'assignedToId','')::uuid;parent_id:=nullif(fields->>'parentTaskId','')::uuid;dependency_id:=nullif(fields->>'dependsOnTaskId','')::uuid;
  start_date:=nullif(fields->>'startDate','')::date;due_date:=nullif(fields->>'dueDate','')::date;
  IF title_text IS NULL OR length(title_text) NOT BETWEEN 1 AND 240 OR status_text IS NULL OR status_text NOT IN ('OPEN','IN_PROGRESS','BLOCKED','DONE','CANCELLED')
   OR length(coalesce(fields->>'description',''))>20000 OR (start_date IS NOT NULL AND due_date IS NOT NULL AND start_date>due_date) THEN RAISE EXCEPTION 'Invalid task title, status or dates' USING ERRCODE='22023'; END IF;
  IF owner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.users WHERE id=owner_id AND status='ACTIVE' AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Task owner unavailable' USING ERRCODE='22023'; END IF;
  FOREACH linked IN ARRAY ARRAY[parent_id,dependency_id] LOOP
   IF linked IS NULL THEN CONTINUE; END IF;
   IF NOT EXISTS(SELECT 1 FROM project_leads.tasks WHERE id=linked AND "leadId"=k AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Task relationships must belong to this lead' USING ERRCODE='22023'; END IF;
   IF op='task_update' AND EXISTS(
    WITH RECURSIVE reachable(id) AS (SELECT linked UNION SELECT x.id FROM reachable r JOIN project_leads.tasks n ON n.id=r.id AND n."leadId"=k AND n."archivedAt" IS NULL CROSS JOIN LATERAL unnest(ARRAY[n."parentTaskId",n."dependsOnTaskId"]) x(id) WHERE x.id IS NOT NULL)
    SELECT 1 FROM reachable WHERE id=t.id
   ) THEN RAISE EXCEPTION 'Circular task relationship' USING ERRCODE='22023'; END IF;
  END LOOP;
  IF op='task_create' THEN
   rid:=gen_random_uuid();
   INSERT INTO project_leads.tasks(id,"leadId",title,description,status,"assignedToId","startDate","dueDate","parentTaskId","dependsOnTaskId","completedAt","createdById","updatedById","updatedAt")
   VALUES(rid,k,title_text,fields->>'description',status_text::project_leads.task_status,owner_id,start_date,due_date,parent_id,dependency_id,CASE WHEN status_text='DONE' THEN now_at ELSE NULL END,a,a,now_at);
  ELSE
   rid:=t.id;UPDATE project_leads.tasks SET title=title_text,description=fields->>'description',status=status_text::project_leads.task_status,"assignedToId"=owner_id,
    "startDate"=start_date,"dueDate"=due_date,"parentTaskId"=parent_id,"dependsOnTaskId"=dependency_id,"completedAt"=CASE WHEN status_text='DONE' THEN coalesce(t."completedAt",now_at) ELSE NULL END,
    "updatedById"=a,"updatedAt"=now_at,version=version+1 WHERE id=rid;
  END IF;
  IF owner_id IS NOT NULL AND owner_id IS DISTINCT FROM t."assignedToId" THEN PERFORM project_leads.collaboration_notify(a,ARRAY[owner_id],'assignment','task',rid,jsonb_build_object('leadId',k,'title',title_text)); END IF;
  PERFORM project_leads.client_audit(a,CASE WHEN op='task_create' THEN 'collaboration.task.created' ELSE 'collaboration.task.updated' END,'task',rid,jsonb_build_object('leadId',k,'status',status_text,'assignedToId',owner_id));
 END IF;
 RETURN project_leads.read_lead_overview(w,k)||jsonb_build_object('contract','project-leads-collaboration-write-v1','operation',op,'recordId',rid);
END $pl$;
CREATE FUNCTION public.project_leads_collaboration_v1(p_workspace_id uuid,p_lead_id uuid,p_section text,p_query text DEFAULT '')
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_lead_collaboration(p_workspace_id,p_lead_id,p_section,p_query) $pl$;
CREATE FUNCTION public.project_leads_collaboration_write_v1(p_workspace_id uuid,p_lead_id uuid,p_operation text,p_id uuid,p_expected_version integer,p_fields jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.write_lead_collaboration(p_workspace_id,p_lead_id,p_operation,p_id,p_expected_version,p_fields) $pl$;
REVOKE ALL ON FUNCTION project_leads.collaboration_notify(uuid,uuid[],text,text,uuid,jsonb),project_leads.read_lead_collaboration(uuid,uuid,text,text),project_leads.write_lead_collaboration(uuid,uuid,text,uuid,integer,jsonb),public.project_leads_collaboration_v1(uuid,uuid,text,text),public.project_leads_collaboration_write_v1(uuid,uuid,text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.read_lead_collaboration(uuid,uuid,text,text),project_leads.write_lead_collaboration(uuid,uuid,text,uuid,integer,jsonb),public.project_leads_collaboration_v1(uuid,uuid,text,text),public.project_leads_collaboration_write_v1(uuid,uuid,text,uuid,integer,jsonb) TO authenticated;
COMMIT;
