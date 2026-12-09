\set ON_ERROR_STOP on
BEGIN;
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'costing','Costing',20,now()) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","designObjectives","updatedAt") VALUES
('86000000-0000-4000-8000-000000000001','ENG-OPS-1','Engineering operations','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','Controls test',now()),
('86000000-0000-4000-8000-000000000002','ENG-OPS-2','Other lead','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','Other test',now());
INSERT INTO project_leads.lead_assignees(id,"leadId","userId","roleOnLead","updatedAt") VALUES(gen_random_uuid(),'86000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','Lead Engineer',now()),(gen_random_uuid(),'86000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000003','lead engineer',now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='86000000-0000-4000-8000-000000000001'; other uuid:='86000000-0000-4000-8000-000000000002';
 p jsonb; r uuid; v uuid; d uuid; t text; i integer;
 register_fields jsonb:='{"kind":"RISK","title":" Risk ","description":"Test risk","ownerId":"20000000-0000-4000-8000-000000000003","status":"OPEN","dueDate":"2026-12-31"}';
 visit_fields jsonb:='{"scheduledAt":"2026-12-20T08:00:00+08:00","status":"PLANNED","findings":"Survey","checklist":[{"label":" Panel ","done":false}],"photoUrls":["https://example.com/test.png","https://example.com/test.png"]}';
 deliverable_fields jsonb:='{"kind":"Technical review","title":"Review","revision":"A","status":"DRAFT","dueDate":"2026-12-31","reviewedById":null,"reviewNotes":""}';
BEGIN
 -- Default costing gate remains optional on other lead.
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_change_stage_v1(w,other,1,'{"stageKey":"costing"}');
 IF p->'lead'->'stage'->>'key'<>'costing' THEN RAISE EXCEPTION 'Default costing gate changed'; END IF;
 IF public.project_leads_configuration_v1(w)->>'engineeringLifecycle' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Capability missing'; END IF;
 -- Policy denial for both non-admin engineering roles.
 FOR i IN 2..3 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  BEGIN PERFORM public.project_leads_save_engineering_review_policy_v1(w,k,1,true); RAISE EXCEPTION 'Nonadmin policy write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 -- Engineer creates and edits register.
 p:=public.project_leads_create_engineering_register_v1(w,k,register_fields);r:=(p->'mutation'->>'id')::uuid;
 IF p->'mutation'->>'version' IS DISTINCT FROM '1' OR p->'lead'->>'version'<>'1' OR p->'register'->0->>'title'<>'Risk' OR p->'progress'->>'outstandingItems'<>'1' THEN RAISE EXCEPTION 'Register creation mismatch'; END IF;
 p:=public.project_leads_update_engineering_register_v1(w,k,r,1,register_fields||'{"status":"RESOLVED"}');t:=p->'register'->0->>'resolvedAt';
 IF t IS NULL OR p->'progress'->>'outstandingItems'<>'0' THEN RAISE EXCEPTION 'Resolution failed'; END IF;
 p:=public.project_leads_update_engineering_register_v1(w,k,r,2,register_fields||'{"status":"CLOSED"}');
 IF p->'register'->0->>'resolvedAt' IS DISTINCT FROM t THEN RAISE EXCEPTION 'Resolution timestamp changed'; END IF;
 p:=public.project_leads_update_engineering_register_v1(w,k,r,3,register_fields||'{"status":"MONITORING"}');
 IF p->'register'->0->>'resolvedAt' IS NOT NULL OR p->'progress'->>'outstandingItems'<>'1' THEN RAISE EXCEPTION 'Reopen failed'; END IF;
 BEGIN PERFORM public.project_leads_update_engineering_register_v1(w,k,r,3,register_fields); RAISE EXCEPTION 'Stale accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_update_engineering_register_v1(w,other,r,4,register_fields); RAISE EXCEPTION 'Cross lead accepted'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 BEGIN PERFORM public.project_leads_update_engineering_register_v1(w,k,NULL,NULL,register_fields); RAISE EXCEPTION 'Null update created'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 -- Sales estimator visits.
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 p:=public.project_leads_create_engineering_visit_v1(w,k,visit_fields);v:=(p->'mutation'->>'id')::uuid;
 IF p->'visits'->0->'checklist'->'photoUrls' IS DISTINCT FROM '["https://example.com/test.png"]'::jsonb OR p->'visits'->0->'checklist'->'items'->0->>'label'<>'Panel' THEN RAISE EXCEPTION 'Visit normalization failed'; END IF;
 p:=public.project_leads_update_engineering_visit_v1(w,k,v,1,visit_fields||'{"status":"COMPLETED","checklist":[{"label":"Panel","done":true}]}');t:=p->'visits'->0->>'completedAt';
 IF t IS NULL OR p->'progress'->>'completedVisits'<>'1' THEN RAISE EXCEPTION 'Completion failed'; END IF;
 p:=public.project_leads_update_engineering_visit_v1(w,k,v,2,visit_fields||'{"status":"COMPLETED"}');
 IF p->'visits'->0->>'completedAt' IS DISTINCT FROM t THEN RAISE EXCEPTION 'Completion changed'; END IF;
 p:=public.project_leads_update_engineering_visit_v1(w,k,v,3,visit_fields||'{"status":"CANCELLED"}');
 IF p->'visits'->0->>'completedAt' IS NOT NULL OR p->'progress'->>'completedVisits'<>'0' THEN RAISE EXCEPTION 'Cancellation failed'; END IF;
 BEGIN PERFORM public.project_leads_update_engineering_visit_v1(w,k,v,3,visit_fields); RAISE EXCEPTION 'Stale visit accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_create_engineering_visit_v1(w,k,visit_fields||'{"photoUrls":["http://example.com/a"]}'); RAISE EXCEPTION 'HTTP photo accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 -- Admin policy and real original pipeline gate.
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_save_engineering_review_policy_v1(w,k,1,true);
 IF p->'lead'->>'version'<>'2' OR p->'technicalReview'->>'required'<>'true' THEN RAISE EXCEPTION 'Policy missing'; END IF;
 BEGIN PERFORM public.project_leads_change_stage_v1(w,k,2,'{"stageKey":"costing"}'); RAISE EXCEPTION 'Unsigned costing accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_create_engineering_deliverable_v1(w,k,deliverable_fields||'{"status":"APPROVED"}'); RAISE EXCEPTION 'Direct approval accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_create_engineering_deliverable_v1(w,k,deliverable_fields);d:=(p->'mutation'->>'id')::uuid;
 IF p->'lead'->>'version'<>'3' THEN RAISE EXCEPTION 'Technical review did not advance parent'; END IF;
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,1,deliverable_fields||'{"status":"IN_REVIEW"}');
 BEGIN PERFORM public.project_leads_update_engineering_deliverable_v1(w,k,d,2,deliverable_fields||'{"status":"APPROVED","reviewedById":"20000000-0000-4000-8000-000000000001"}'); RAISE EXCEPTION 'Undesignated signoff accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,2,deliverable_fields||'{"status":"APPROVED","reviewedById":"20000000-0000-4000-8000-000000000003"}');
 IF p->'technicalReview'->>'signedOff'<>'true' OR p->'lead'->>'version'<>'5' OR p->'progress'->>'approvedDeliverables'<>'1' THEN RAISE EXCEPTION 'Review approval failed'; END IF;
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,3,deliverable_fields||'{"revision":"B","status":"APPROVED","reviewNotes":"Must clear","reviewedById":"20000000-0000-4000-8000-000000000003"}');
 IF p->'deliverables'->0->>'status'<>'DRAFT' OR p->'deliverables'->0->>'reviewedAt' IS NOT NULL OR p->'deliverables'->0->>'reviewNotes' IS NOT NULL OR p->'technicalReview'->>'signedOff'<>'false' OR p->'lead'->>'version'<>'6' THEN RAISE EXCEPTION 'Revision reset failed'; END IF;
 BEGIN PERFORM public.project_leads_change_stage_v1(w,k,6,'{"stageKey":"costing"}'); RAISE EXCEPTION 'Revised unsigned costing accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,4,deliverable_fields||'{"revision":"B","status":"IN_REVIEW"}');
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,5,deliverable_fields||'{"revision":"B","status":"REJECTED","reviewedById":"20000000-0000-4000-8000-000000000003"}');
 IF p->'technicalReview'->>'signedOff'<>'false' THEN RAISE EXCEPTION 'Rejection counted as signoff'; END IF;
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,6,deliverable_fields||'{"revision":"B","status":"IN_REVIEW"}');
 p:=public.project_leads_update_engineering_deliverable_v1(w,k,d,7,deliverable_fields||'{"revision":"B","status":"APPROVED","reviewedById":"20000000-0000-4000-8000-000000000003"}');
 IF p->'lead'->>'version'<>'10' OR p->'technicalReview'->>'signedOff'<>'true' THEN RAISE EXCEPTION 'Resubmission failed'; END IF;
 p:=public.project_leads_change_stage_v1(w,k,10,'{"stageKey":"costing"}');
 IF p->'lead'->'stage'->>'key'<>'costing' THEN RAISE EXCEPTION 'Signed costing denied'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000004',true);
 BEGIN PERFORM public.project_leads_create_engineering_register_v1(w,k,register_fields); RAISE EXCEPTION 'Viewer accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 PERFORM set_config('fixture.session','revoked',true);
 BEGIN PERFORM public.project_leads_create_engineering_visit_v1(w,k,visit_fields); RAISE EXCEPTION 'Revoked session accepted'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT count(*) FROM project_leads.audit_logs WHERE action LIKE 'engineering.%' AND ("entityId"='86000000-0000-4000-8000-000000000001' OR "entityId" IN (SELECT id FROM project_leads.engineering_register_items WHERE "leadId"='86000000-0000-4000-8000-000000000001' UNION SELECT id FROM project_leads.site_visits WHERE "leadId"='86000000-0000-4000-8000-000000000001' UNION SELECT id FROM project_leads.design_deliverables WHERE "leadId"='86000000-0000-4000-8000-000000000001')) AND "actorId" IS NOT NULL)<>17 THEN RAISE EXCEPTION 'Lifecycle audit count mismatch'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_ENGINEERING_LIFECYCLE_PASS';
