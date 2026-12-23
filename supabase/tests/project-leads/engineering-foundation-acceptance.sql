\set ON_ERROR_STOP on
BEGIN;
INSERT INTO project_leads.discipline_templates ("id","updatedAt","key","label","scopeQuestions","defaultSections") VALUES
(gen_random_uuid(),now(),'vfd_panel','VFD panel','["What motor power and supply voltage are required?","What speed range and overload duty are required?","What enclosure, cooling and protection are required?"]'::jsonb,'["Drive and protection","Panel and cooling","Controls and wiring"]'::jsonb),
(gen_random_uuid(),now(),'plc_upgrade','PLC upgrade','["What existing PLC and I/O must be migrated?","What downtime and cutover window are available?","Which networks and safety interlocks must be retained?"]'::jsonb,'["PLC and I/O","Communications","Panel and installation"]'::jsonb),
(gen_random_uuid(),now(),'scada_monitoring','SCADA / monitoring','["Which tags, alarms and trends are required?","What historian and reporting retention are needed?","Which protocols and remote access interfaces are required?"]'::jsonb,'["SCADA software","Servers and networking","Integration"]'::jsonb),
(gen_random_uuid(),now(),'flow_metering','Flow metering','["What fluid, flow range and pipe size are expected?","What pressure, temperature and accuracy are required?","What installation and output interfaces are available?"]'::jsonb,'["Flow instruments","Process fittings","Signal and power"]'::jsonb),
(gen_random_uuid(),now(),'level_instrumentation','Level instrumentation','["What vessel geometry and medium are involved?","What measurement range and accuracy are required?","What environmental and process constraints apply?"]'::jsonb,'["Level instruments","Mounting accessories","Signal and power"]'::jsonb),
(gen_random_uuid(),now(),'fiber_optic','Fiber optic','["What link distances and topology are required?","What fiber type, termination and link budget apply?","What cable routing and protection are available?"]'::jsonb,'["Fiber cable","Termination and patching","Network equipment"]'::jsonb),
(gen_random_uuid(),now(),'bms','BMS','["Which building systems and points must be monitored?","What controller protocols and integrations are required?","What sequences, alarms and graphics are required?"]'::jsonb,'["BMS controllers","Sensors and actuators","Network and software"]'::jsonb)
ON CONFLICT DO NOTHING;

INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","designObjectives","scopeIn","scopeOut","updatedAt")
VALUES('85000000-0000-4000-8000-000000000001','ENG-FIXTURE-1','Engineering fixture','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','Replace PLC','Controls','Civil',now()),
('85000000-0000-4000-8000-000000000002','ENG-FIXTURE-2','Empty fixture','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',NULL,NULL,NULL,now());
INSERT INTO project_leads.engineering_register_items(id,"leadId",kind,title,status,"ownerId","updatedAt") VALUES
(gen_random_uuid(),'85000000-0000-4000-8000-000000000001','RISK','Risk fixture','OPEN','20000000-0000-4000-8000-000000000003',now()),
(gen_random_uuid(),'85000000-0000-4000-8000-000000000002','ASSUMPTION','Other lead fixture','OPEN',NULL,now());
INSERT INTO project_leads.site_visits(id,"leadId","scheduledAt","completedAt",status,findings,checklist,"updatedAt") VALUES
(gen_random_uuid(),'85000000-0000-4000-8000-000000000001',now(),now(),'COMPLETED','Inspected','[{"label":"Survey","done":true}]',now());
INSERT INTO project_leads.design_deliverables(id,"leadId",kind,title,status,"reviewedById","reviewedAt","updatedAt") VALUES
(gen_random_uuid(),'85000000-0000-4000-8000-000000000001','Technical review','Review fixture','APPROVED','20000000-0000-4000-8000-000000000003',now(),now());
INSERT INTO project_leads.settings(id,key,value,"effectiveFrom","updatedAt") VALUES
(gen_random_uuid(),'engineering_review_required:85000000-0000-4000-8000-000000000001','true',now()-interval '1 hour',now()),
(gen_random_uuid(),'engineering_review_required:85000000-0000-4000-8000-000000000001','false',now()+interval '1 hour',now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='85000000-0000-4000-8000-000000000001'; empty_id uuid:='85000000-0000-4000-8000-000000000002';
 p jsonb; t uuid; i integer; data jsonb:='{"standards":" IEC 61131 ","siteConditions":"Indoor plant","ioCounts":{"di":16,"do":0,"ai":4,"ao":2},"protocols":["Modbus TCP"," Modbus TCP ","","Profinet"],"powerRatings":"24 VDC","environment":"IP54"}';
BEGIN
 FOR i IN 1..3 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_engineering_v1(w,k);
  IF p->'counts' IS DISTINCT FROM '{"templates":7,"register":1,"visits":1,"deliverables":1}'::jsonb OR p->'progress'->>'requirementsComplete'<>'3' OR p->'progress'->>'outstandingItems'<>'1' OR p->'progress'->>'completedVisits'<>'1' OR p->'technicalReview'->>'required'<>'true' OR p->'technicalReview'->>'signedOff'<>'true' THEN RAISE EXCEPTION 'Populated projection mismatch'; END IF;
  IF p->'register'->0->'owner'->>'name'<>'engineer' OR p->'deliverables'->0->'reviewedBy'->>'name'<>'engineer' THEN RAISE EXCEPTION 'Person projection mismatch'; END IF;
  p:=public.project_leads_engineering_v1(w,k,1,1);
  IF jsonb_array_length(p->'templates')<>1 OR jsonb_array_length(p->'register')<>0 OR p->'counts'->>'register'<>'1' THEN RAISE EXCEPTION 'Bounded page mismatch'; END IF;
  p:=public.project_leads_engineering_v1(w,empty_id);
  IF p->'progress'->>'requirementsComplete'<>'0' OR p->'technicalReview'->>'required'<>'false' OR p->'technicalReview'->>'signedOff'<>'false' OR jsonb_array_length(p->'visits')<>0 THEN RAISE EXCEPTION 'Empty projection mismatch'; END IF;
  IF public.project_leads_configuration_v1(w)->>'engineeringWorkspace'<>'true' THEN RAISE EXCEPTION 'Missing capability'; END IF;
 END LOOP;
 -- Engineer can write original engineering fields, without commercial authority.
 p:=public.project_leads_save_engineering_brief_v1(w,k,1,data);
 IF p->'lead'->>'version'<>'2' OR p->'overview'->>'version'<>'2' OR p->'lead'->>'standards'<>'IEC 61131' OR p->'lead'->>'designObjectives'<>'Replace PLC' OR p->'lead'->>'scopeIn'<>'Controls' OR p->'lead'->>'scopeOut'<>'Civil' OR p->'lead'->'protocols' IS DISTINCT FROM '["Modbus TCP","Profinet"]'::jsonb OR p->'lead'->'ioCounts'->>'do'<>'0' OR p->'progress'->>'requirementsComplete'<>'9' THEN RAISE EXCEPTION 'Brief persistence mismatch'; END IF;
 BEGIN PERFORM public.project_leads_save_engineering_brief_v1(w,k,1,data); RAISE EXCEPTION 'Stale write accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_save_engineering_brief_v1(w,k,2,data||'{"ioCounts":{"di":1.5,"do":0,"ai":0,"ao":0}}'); RAISE EXCEPTION 'Fractional IO accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_save_engineering_brief_v1(w,k,2,data||'{"actorId":"forged"}'); RAISE EXCEPTION 'Actor injection accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 SELECT (x->>'id')::uuid INTO t FROM jsonb_array_elements(p->'templates') x WHERE x->>'key'='plc_upgrade';
 p:=public.project_leads_apply_engineering_template_v1(w,k,2,t);
 IF p->'lead'->>'version'<>'3' OR p->'counts'->>'register'<>'4' OR p->'lead'->>'disciplineTemplateId'<>t::text THEN RAISE EXCEPTION 'Template application mismatch'; END IF;
 p:=public.project_leads_apply_engineering_template_v1(w,k,3,t);
 IF p->'lead'->>'version'<>'4' OR p->'counts'->>'register'<>'4' THEN RAISE EXCEPTION 'Repeated template duplicated questions'; END IF;
 -- Admin and sales estimator retain write access.
 FOR i IN 1..2 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_save_engineering_brief_v1(w,k,3+i,data);
 END LOOP;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000004',true);
 BEGIN PERFORM public.project_leads_engineering_v1(w,k); RAISE EXCEPTION 'Viewer read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.project_leads_save_engineering_brief_v1(w,k,6,data); RAISE EXCEPTION 'Viewer write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 BEGIN PERFORM public.project_leads_engineering_v1(w,'85000000-0000-4000-8000-000000000099'); RAISE EXCEPTION 'Missing lead accepted'; EXCEPTION WHEN SQLSTATE 'PT404' THEN NULL; END;
 BEGIN PERFORM public.project_leads_engineering_v1(w,k,101,0); RAISE EXCEPTION 'Unbounded read accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_engineering_v1('00000000-0000-4000-8000-000000000002',k); RAISE EXCEPTION 'Wrong workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','revoked',true);
 BEGIN PERFORM public.project_leads_engineering_v1(w,k); RAISE EXCEPTION 'Revoked session accepted'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $pl$;
RESET ROLE;
DO $pl$
BEGIN
 IF (SELECT version FROM project_leads.leads WHERE id='85000000-0000-4000-8000-000000000001')<>6 OR
 (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='85000000-0000-4000-8000-000000000001' AND action='engineering.brief.updated')<>3 OR
 (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='85000000-0000-4000-8000-000000000001' AND action='engineering.template.applied')<>2 OR
 (SELECT count(*) FROM project_leads.engineering_register_items WHERE "leadId"='85000000-0000-4000-8000-000000000001')<>4 OR
 NOT EXISTS(SELECT 1 FROM project_leads.audit_logs WHERE "entityId"='85000000-0000-4000-8000-000000000001' AND action='engineering.brief.updated' AND "actorId"='20000000-0000-4000-8000-000000000003') THEN RAISE EXCEPTION 'Engineering audit/version mismatch'; END IF;
END $pl$;
ROLLBACK;
SELECT 'PROJECT_LEADS_ENGINEERING_FOUNDATION_PASS';
