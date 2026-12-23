-- Disposable only; run after the existing registry and access fixture.
BEGIN;
INSERT INTO project_leads.lead_type_definitions(id,key,label,"sortOrder","requiredFields","defaultChecklist","updatedAt")
 VALUES('81000000-0000-4000-8000-000000000001','intake-test','Intake test',99,ARRAY['designObjectives'],'[{"key":"scope","label":"Review scope"},{"key":"client","label":"Confirm client"}]',now());
INSERT INTO project_leads.lead_source_definitions(id,key,label,"sortOrder","updatedAt")
 VALUES('82000000-0000-4000-8000-000000000001','intake-test','Intake test',99,now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; client_id uuid:='50000000-0000-4000-8000-000000000001';
 f jsonb:='{"name":"Intake – café system","clientId":"50000000-0000-4000-8000-000000000001","typeKey":"intake-test","sourceKey":"intake-test","designObjectives":"Verify engineering scope","assignees":[{"userId":"20000000-0000-4000-8000-000000000001","roleOnLead":"lead engineer"},{"userId":"20000000-0000-4000-8000-000000000003","roleOnLead":"contributor"}]}';
 a jsonb; b jsonb; k uuid; i int;
BEGIN
 BEGIN PERFORM public.project_leads_create_lead_v1(w,f-'designObjectives'); RAISE EXCEPTION 'Required field accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_create_lead_v1(w,f||'{"assignees":[]}'); RAISE EXCEPTION 'Empty assignees accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_create_lead_v1(w,f||jsonb_build_object('assignees',jsonb_build_array(f->'assignees'->0,f->'assignees'->0))); RAISE EXCEPTION 'Duplicate assignee accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_create_lead_v1(w,f||'{"timelineStart":"2026-12-31","timelineEnd":"2026-12-01"}'); RAISE EXCEPTION 'Reversed timeline accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_create_lead_v1(w,f||'{"actorId":"20000000-0000-4000-8000-000000000002"}'); RAISE EXCEPTION 'Actor spoofing accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 a:=public.project_leads_create_lead_v1(w,f);
 k:=(a->'lead'->>'id')::uuid;
 IF k IS NULL OR a->'lead'->>'stage' IS NULL OR a->'lead'->'stage'->>'key' IS DISTINCT FROM 'new' OR (a->'lead'->>'version')::int IS DISTINCT FROM 1 OR jsonb_array_length(a->'lead'->'assignees') IS DISTINCT FROM 2 OR (a->'lead'->>'checklistCount')::int IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'Create projection mismatch'; END IF;
 b:=public.project_leads_lead_duplicates_v1(w,client_id,'INTAKE Cafe system');
 IF b->'duplicates'->0->>'id' IS DISTINCT FROM k::text OR (b->'duplicates'->0->>'similarityPercent')::int IS DISTINCT FROM 100 THEN RAISE EXCEPTION 'Original duplicate normalization mismatch'; END IF;
 IF jsonb_array_length(public.project_leads_lead_duplicates_v1(w,client_id,'Intake cafe system',k)->'duplicates')<>0 THEN RAISE EXCEPTION 'Excluded lead matched'; END IF;
 IF jsonb_array_length(public.project_leads_lead_duplicates_v1(w,'50000000-0000-4000-8000-000000000002','Intake cafe system')->'duplicates')<>0 THEN RAISE EXCEPTION 'Cross-client duplicate'; END IF;
 b:=public.project_leads_create_lead_v1(w,f||'{"name":"Another intake lead"}');
 IF a->'lead'->>'leadNo'=b->'lead'->>'leadNo' OR b->'lead'->>'leadNo' NOT LIKE 'LD-%' THEN RAISE EXCEPTION 'Lead numbering collision'; END IF;
 FOR i IN 3..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  b:=public.project_leads_lead_overview_v1(w,k);
  IF b->'lead'->>'name' IS DISTINCT FROM 'Intake – café system' OR b->'lead' ? 'buyingPrice' OR b->'lead' ? 'costTotal' THEN RAISE EXCEPTION 'Signed overview projection'; END IF;
  BEGIN PERFORM public.project_leads_create_lead_v1(w,f); RAISE EXCEPTION 'Ordinary role wrote lead'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 PERFORM set_config('fixture.session','revoked',true);
 BEGIN PERFORM public.project_leads_lead_overview_v1(w,k); RAISE EXCEPTION 'Revoked session read lead'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT count(*) FROM project_leads.leads WHERE name IN ('Intake – café system','Another intake lead'))<>2 THEN RAISE EXCEPTION 'Lead persistence count'; END IF;
 IF (SELECT count(*) FROM project_leads.lead_assignment_history h JOIN project_leads.leads l ON l.id=h."leadId" WHERE l.name IN ('Intake – café system','Another intake lead') AND h."assignedById"='20000000-0000-4000-8000-000000000001')<>4 THEN RAISE EXCEPTION 'Assignment history'; END IF;
 IF (SELECT count(*) FROM project_leads.stage_history h JOIN project_leads.leads l ON l.id=h."leadId" WHERE l.name IN ('Intake – café system','Another intake lead') AND h."changedById"='20000000-0000-4000-8000-000000000001')<>2 THEN RAISE EXCEPTION 'Stage history'; END IF;
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE action='lead.created' AND "actorId"='20000000-0000-4000-8000-000000000001')<>2 THEN RAISE EXCEPTION 'Attributable audit'; END IF;
 IF (SELECT count(*) FROM project_leads.notifications n JOIN project_leads.leads l ON l.id=n."entityId" WHERE l.name IN ('Intake – café system','Another intake lead') AND n.type='assignment')<>2 THEN RAISE EXCEPTION 'Assignment notifications'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_NATIVE_INTAKE_CANDIDATE_PASS';
