-- Isolated disposable test; all records rolled back.
BEGIN;
INSERT INTO project_leads.lead_type_definitions(id,key,label,"sortOrder","requiredFields","updatedAt") VALUES('81000000-0000-4000-8000-000000000002','lifecycle-test','Lifecycle test',99,ARRAY['designObjectives'],now());
INSERT INTO project_leads.lead_source_definitions(id,key,label,"sortOrder","updatedAt") VALUES('82000000-0000-4000-8000-000000000002','lifecycle-test','Lifecycle test',99,now());
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") SELECT gen_random_uuid(),key,key,ord::int+10,now() FROM unnest(ARRAY['engineering','costing','quoted','po_received','handed_over','stuck','lost']) WITH ORDINALITY v(key,ord) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.lost_reasons(id,key,label,"updatedAt") VALUES('83000000-0000-4000-8000-000000000002','lifecycle-test','Lifecycle test',now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid; a jsonb; v int:=1;
 f jsonb:='{"name":"Lifecycle fixture","clientId":"50000000-0000-4000-8000-000000000001","typeKey":"lifecycle-test","sourceKey":"lifecycle-test","designObjectives":"Original scope","assignees":[{"userId":"20000000-0000-4000-8000-000000000001","roleOnLead":"lead engineer"},{"userId":"20000000-0000-4000-8000-000000000003","roleOnLead":"contributor"}]}';
 first_user jsonb:='{"userId":"20000000-0000-4000-8000-000000000001","roleOnLead":"manager"}'; stage_key text;
BEGIN
 a:=public.project_leads_create_lead_v1(w,f); k:=(a->'lead'->>'id')::uuid;
 a:=public.project_leads_update_lead_v1(w,k,v,'{"name":"Lifecycle edited","description":"Updated"}'); v:=v+1;
 IF a->'lead'->>'name' IS DISTINCT FROM 'Lifecycle edited' OR a->'lead'->>'description' IS DISTINCT FROM 'Updated' OR (a->'lead'->>'version')::int IS DISTINCT FROM v THEN RAISE EXCEPTION 'Edit persistence'; END IF;
 BEGIN PERFORM public.project_leads_update_lead_v1(w,k,1,'{"name":"Stale"}'); RAISE EXCEPTION 'Stale edit accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_update_lead_v1(w,k,v,'{"designObjectives":null}'); RAISE EXCEPTION 'Required field cleared'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_update_lead_v1(w,k,v,'{"stageId":"40000000-0000-4000-8000-000000000001"}'); RAISE EXCEPTION 'Unsupported edit accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 a:=public.project_leads_replace_assignees_v1(w,k,v,jsonb_build_array(first_user),'Controlled replacement'); v:=v+1;
 IF jsonb_array_length(a->'lead'->'assignees')<>1 OR a->'lead'->'assignees'->0->>'roleOnLead' IS DISTINCT FROM 'manager' THEN RAISE EXCEPTION 'Assignment replacement'; END IF;
 a:=public.project_leads_replace_assignees_v1(w,k,v,jsonb_build_array(first_user,f->'assignees'->1),'Controlled reassignment'); v:=v+1;
 IF jsonb_array_length(a->'lead'->'assignees')<>2 THEN RAISE EXCEPTION 'Reassignment'; END IF;
 BEGIN PERFORM public.project_leads_replace_assignees_v1(w,k,v-1,jsonb_build_array(first_user)); RAISE EXCEPTION 'Stale assignment accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 FOREACH stage_key IN ARRAY ARRAY['quoted','po_received','handed_over','stuck','lost'] LOOP
  BEGIN PERFORM public.project_leads_change_stage_v1(w,k,v,jsonb_build_object('stageKey',stage_key)); RAISE EXCEPTION 'Invalid stage accepted: %',stage_key; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 END LOOP;
 a:=public.project_leads_change_stage_v1(w,k,v,'{"stageKey":"costing"}'); v:=v+1;
 IF a->'lead'->'stage'->>'key' IS DISTINCT FROM 'costing' THEN RAISE EXCEPTION 'Costing transition'; END IF;
 a:=public.project_leads_change_stage_v1(w,k,v,'{"stageKey":"stuck","stuckReason":"Waiting for input","stuckOwnerId":"20000000-0000-4000-8000-000000000001"}'); v:=v+1;
 IF a->'lead'->'stage'->>'key' IS DISTINCT FROM 'stuck' THEN RAISE EXCEPTION 'Stuck transition'; END IF;
 a:=public.project_leads_change_stage_v1(w,k,v,'{"stageKey":"lost","lostReasonId":"83000000-0000-4000-8000-000000000002"}'); v:=v+1;
 IF a->'lead'->'stage'->>'key' IS DISTINCT FROM 'lost' OR (a->'lead'->>'version')::int IS DISTINCT FROM v THEN RAISE EXCEPTION 'Lost transition'; END IF;
 a:=public.project_leads_change_stage_v1(w,k,v,'{"stageKey":"lost"}');
 IF (a->'lead'->>'version')::int IS DISTINCT FROM v THEN RAISE EXCEPTION 'Same stage mutated'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000004',true);
 BEGIN PERFORM public.project_leads_update_lead_v1(w,k,v,'{"name":"Denied"}'); RAISE EXCEPTION 'Viewer edit accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_replace_assignees_v1(w,k,v,jsonb_build_array(first_user)); RAISE EXCEPTION 'Viewer assignment accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_change_stage_v1(w,k,v,'{"stageKey":"new"}'); RAISE EXCEPTION 'Viewer stage change accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
DECLARE k uuid;
BEGIN
 SELECT id INTO k FROM project_leads.leads WHERE name='Lifecycle edited';
 IF k IS NULL OR (SELECT count(*) FROM project_leads.lead_assignment_history WHERE "leadId"=k AND action IN ('UNASSIGNED','REASSIGNED','ROLE_CHANGED'))<>3 THEN RAISE EXCEPTION 'Assignment history'; END IF;
 IF (SELECT count(*) FROM project_leads.stage_history WHERE "leadId"=k)<>4 THEN RAISE EXCEPTION 'Stage history'; END IF;
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"=k AND "actorId"='20000000-0000-4000-8000-000000000001')<>7 THEN RAISE EXCEPTION 'Attributable mutation audits'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_LIFECYCLE_CANDIDATE_PASS';
