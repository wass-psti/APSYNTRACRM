-- Disposable qualification only; roll back all fixture rows.
BEGIN;
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'po_received','PO received',30,now()) ON CONFLICT(key) DO NOTHING;
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","updatedAt") SELECT 'a0400000-0000-4000-8000-000000000001','ACT04-UAT','Handover fixture',id,'50000000-0000-4000-8000-000000000001',now() FROM project_leads.stage_definitions WHERE key='po_received';
INSERT INTO project_leads.checklist_item_defs(id,key,label,"sortOrder","autoCheckRule","updatedAt") VALUES
 ('a0400000-0000-4000-8000-000000000002','scope_boq_approved','Scope and BOQ approved',1,NULL,now()),
 ('a0400000-0000-4000-8000-000000000003','procurement_list_issued','Procurement list issued',2,'procurement_list_generated',now()),
 ('a0400000-0000-4000-8000-000000000004','po_checked','PO checked against the quote',3,NULL,now()) ON CONFLICT(key) DO NOTHING;
UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='a0400000-0000-4000-8000-000000000001'; manager uuid:='20000000-0000-4000-8000-000000000001'; p jsonb; def uuid; automatic uuid; po_def uuid; i integer;
BEGIN
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_handover_v1(w,k);
  IF p->>'editable' IS DISTINCT FROM (i<=2)::text OR p->'handover'<>'null'::jsonb OR jsonb_array_length(p->'blockers')<1 THEN RAISE EXCEPTION 'Handover read or role mismatch'; END IF;
 END LOOP;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,1,'manager',jsonb_build_object('managerId',manager)); RAISE EXCEPTION 'Viewer mutation accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_handover_v1(w,k);
 SELECT (value->>'id')::uuid INTO def FROM jsonb_array_elements(p->'checklist') WHERE value->>'key'='scope_boq_approved';
 SELECT (value->>'id')::uuid INTO automatic FROM jsonb_array_elements(p->'checklist') WHERE value->>'key'='procurement_list_issued';
 SELECT (value->>'id')::uuid INTO po_def FROM jsonb_array_elements(p->'checklist') WHERE value->>'key'='po_checked';
 p:=public.project_leads_handover_write_v1(w,k,1,'manager',jsonb_build_object('managerId',manager));
 IF p->'handover'->>'managerId'<>manager::text OR p->'lead'->>'version'<>'2' THEN RAISE EXCEPTION 'Manager receipt mismatch'; END IF;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,1,'manager',jsonb_build_object('managerId',manager)); RAISE EXCEPTION 'Stale mutation accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,2,'checklist',jsonb_build_object('definitionId',automatic,'complete',true)); RAISE EXCEPTION 'Automatic evidence bypass'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_handover_write_v1(w,k,2,'checklist',jsonb_build_object('definitionId',po_def,'complete',true)); RAISE EXCEPTION 'PO gate bypass'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_handover_write_v1(w,k,2,'checklist',jsonb_build_object('definitionId',def,'complete',true,'notes','Fixture approved'));
 IF p->'lead'->>'version'<>'3' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'checklist') WHERE value->>'id'=def::text AND value->>'complete'='true' AND value->>'notes'='Fixture approved' AND value->>'completedAt' IS NOT NULL) THEN RAISE EXCEPTION 'Checklist persistence mismatch'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 p:=public.project_leads_handover_v1(w,k);
 IF p->'lead'->>'version'<>'3' OR p->'handover'->>'managerId'<>manager::text THEN RAISE EXCEPTION 'Second account readback mismatch'; END IF;
 p:=public.project_leads_handover_write_v1(w,k,3,'checklist',jsonb_build_object('definitionId',def,'complete',false));
 IF p->'lead'->>'version'<>'4' OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'checklist') WHERE value->>'id'=def::text AND value->>'complete'='false' AND value->>'completedAt' IS NULL) THEN RAISE EXCEPTION 'Checklist reopen mismatch'; END IF;
END $pl$;
RESET ROLE;
DO $pl$ BEGIN
 IF (SELECT count(*) FROM project_leads.handovers WHERE "leadId"='a0400000-0000-4000-8000-000000000001')<>1 OR EXISTS(SELECT 1 FROM project_leads.projects WHERE "leadId"='a0400000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'Unexpected handover or project count'; END IF;
 IF has_function_privilege('anon','public.project_leads_handover_v1(uuid,uuid)','EXECUTE') THEN RAISE EXCEPTION 'Anonymous read enabled'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_ACT04_HANDOVER_PREPARATION_PASS';
