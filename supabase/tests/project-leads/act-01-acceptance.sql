-- Disposable ACT-01 signed contract fixture. Roll back all fixture rows.
BEGIN;
-- Earlier disposable access tests intentionally reassign the sales fixture. Restore only within this rollback transaction.
UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
INSERT INTO project_leads.tasks(id,"leadId",title,"startDate","dueDate","createdAt","updatedAt","archivedAt") VALUES
 ('a0100000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','Planned task','2026-12-11','2026-12-14','2026-12-01',now(),NULL),
 ('a0100000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000001','Unscheduled task',NULL,NULL,'2026-12-02',now(),NULL),
 ('a0100000-0000-4000-8000-000000000003','60000000-0000-4000-8000-000000000002','Other lead task',NULL,'2026-12-15','2026-12-03',now(),NULL),
 ('a0100000-0000-4000-8000-000000000004','60000000-0000-4000-8000-000000000001','Archived task',NULL,'2026-12-15','2026-12-03',now(),now());
INSERT INTO project_leads.stage_history(id,"leadId","toStageId","changedById",reason,"changedAt","updatedAt") VALUES
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Created','2026-12-01',now());
INSERT INTO project_leads.lead_assignment_history(id,"leadId","userId","assignedById",action,reason,"changedAt","updatedAt") VALUES
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','ASSIGNED','Assigned','2026-12-02',now());
INSERT INTO project_leads.site_visits(id,"leadId","scheduledAt","updatedAt") VALUES
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','2026-12-12T01:00:00Z',now());
INSERT INTO project_leads.pre_bid_submissions(id,"leadId",deadline,"updatedAt") VALUES
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','2026-12-13T01:00:00Z',now());
INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'PHP','Philippine peso',now()) ON CONFLICT(code) DO NOTHING;
INSERT INTO project_leads.quotes(id,"leadId","quoteNo","currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot","updatedAt") VALUES
 ('a0100000-0000-4000-8000-000000000010','60000000-0000-4000-8000-000000000001','ACT-01-FIXTURE','PHP',0,'{}','{}',0,now());
INSERT INTO project_leads.quote_follow_ups(id,"leadId","quoteId","scheduledAt","updatedAt") VALUES
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','a0100000-0000-4000-8000-000000000010','2026-12-14T01:00:00Z',now());
INSERT INTO project_leads.calendar_events(id,"leadId",type,title,"startAt","updatedAt") VALUES
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','SITE_VISIT','Site visit','2026-12-12T01:00:00Z',now()),
 (gen_random_uuid(),'60000000-0000-4000-8000-000000000001','SITE_VISIT','Separate visit','2026-12-15T01:00:00Z',now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='60000000-0000-4000-8000-000000000001';
 t uuid:='a0100000-0000-4000-8000-000000000001'; p jsonb; p2 jsonb; i integer;
BEGIN
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_progress_v1(w,k,'checklist',0,1);
  p2:=public.project_leads_progress_v1(w,k,'checklist',1,1);
  IF (p->>'count')::int<>2 OR p->'items'->0->>'id' IS DISTINCT FROM t::text
   OR p2->'items'->0->>'title' IS DISTINCT FROM 'Unscheduled task' OR (p->'lead'->>'checklistCount')::int<>2
  THEN RAISE EXCEPTION 'Checklist page, scope or counts'; END IF;
  p:=public.project_leads_progress_v1(w,k,'history');
  IF (p->>'count')::int<>2 OR p->'items'->0->>'toStage' IS DISTINCT FROM 'New'
   OR p->'items'->1->>'userName' IS DISTINCT FROM 'engineer' OR p->'items'->1->>'actorName' IS DISTINCT FROM 'admin'
  THEN RAISE EXCEPTION 'History projection'; END IF;
  p:=public.project_leads_progress_v1(w,k,'timeline',0,2);
  p2:=public.project_leads_progress_v1(w,k,'timeline',2,100);
  IF (p->>'count')::int<>5 OR jsonb_array_length(p->'items')<>2 OR jsonb_array_length(p2->'items')<>3
   OR p->'items'->0->>'id' IS DISTINCT FROM 'task-'||t::text OR p->'items'->0->>'end' IS DISTINCT FROM '2026-12-14T00:00:00.000Z'
   OR p->'items'->1->>'title' IS DISTINCT FROM 'Site visit'
   OR p2->'items'->0->>'type' IS DISTINCT FROM 'PRE_BID' OR p2->'items'->1->>'title' IS DISTINCT FROM 'Follow-up ACT-01-FIXTURE-R1'
   OR p2->'items'->2->>'title' IS DISTINCT FROM 'Separate visit'
  THEN RAISE EXCEPTION 'Timeline aggregation, deduplication or scope: % %',p,p2; END IF;
  IF i<=2 THEN
   p:=public.project_leads_progress_v1(w,k,'calendar_export',0,1);
   IF jsonb_array_length(p->'items')<>5 THEN RAISE EXCEPTION 'Incomplete calendar export'; END IF;
  ELSE
   BEGIN PERFORM public.project_leads_progress_v1(w,k,'calendar_export'); RAISE EXCEPTION 'Unexpected calendar export'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
 END LOOP;
 BEGIN PERFORM public.project_leads_checklist_update_v1(w,k,t,1,'DONE'); RAISE EXCEPTION 'Viewer mutation accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
 p:=public.project_leads_checklist_update_v1(w,k,t,1,'DONE');
 IF p->'task'->>'status' IS DISTINCT FROM 'DONE' OR (p->'task'->>'version')::int<>2 OR p->'task'->>'completedAt' IS NULL
  OR (p->'lead'->>'checklistDoneCount')::int<>1 OR (p->'lead'->>'version')::int<>1 THEN RAISE EXCEPTION 'Engineer completion receipt'; END IF;
 BEGIN PERFORM public.project_leads_checklist_update_v1(w,k,t,1,'OPEN'); RAISE EXCEPTION 'Stale update accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_checklist_update_v1(w,k,'a0100000-0000-4000-8000-000000000003',1,'DONE'); RAISE EXCEPTION 'Cross-lead update accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_checklist_update_v1(w,k,'a0100000-0000-4000-8000-000000000004',1,'DONE'); RAISE EXCEPTION 'Archived update accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_checklist_update_v1(w,k,t,2,'INVALID'); RAISE EXCEPTION 'Invalid status accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 p:=public.project_leads_progress_v1(w,k,'checklist');
 IF p->'items'->0->>'status' IS DISTINCT FROM 'DONE' THEN RAISE EXCEPTION 'Independent signed readback'; END IF;
 p:=public.project_leads_checklist_update_v1(w,k,t,2,'OPEN');
 IF p->'task'->>'completedAt' IS NOT NULL OR (p->'lead'->>'checklistDoneCount')::int<>0 THEN RAISE EXCEPTION 'Reopen completion state'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_checklist_update_v1(w,k,t,3,'IN_PROGRESS');
 IF p->'task'->>'status' IS DISTINCT FROM 'IN_PROGRESS' THEN RAISE EXCEPTION 'Admin status update'; END IF;
 BEGIN PERFORM public.project_leads_progress_v1(w,k,'history',0,101); RAISE EXCEPTION 'Invalid page accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM set_config('fixture.session','revoked',true);
 BEGIN PERFORM public.project_leads_progress_v1(w,k,'history'); RAISE EXCEPTION 'Revoked read accepted'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='a0100000-0000-4000-8000-000000000001' AND action='lead.checklist.updated')<>3
  OR (SELECT count(DISTINCT "actorId") FROM project_leads.audit_logs WHERE "entityId"='a0100000-0000-4000-8000-000000000001' AND action='lead.checklist.updated')<>3
  OR (SELECT version FROM project_leads.tasks WHERE id='a0100000-0000-4000-8000-000000000002')<>1
 THEN RAISE EXCEPTION 'Audit attribution or unrelated task mutation'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_ACT_01_CONTRACT_PASS';
