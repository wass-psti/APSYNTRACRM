\set ON_ERROR_STOP on
INSERT INTO project_leads.roles (id,key,name,"updatedAt") SELECT ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,k,k,now() FROM unnest(ARRAY['admin','sales_estimator','engineer','viewer']) WITH ORDINALITY r(k,i);
INSERT INTO project_leads.users (id,email,name,"roleId","updatedAt")
 SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'fixture'||i||'@example.test',key,id,now() FROM project_leads.roles, LATERAL (SELECT right(id::text,1)::int i) x;
INSERT INTO public.profiles SELECT ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'active' FROM generate_series(1,5) i;
INSERT INTO public.workspace_members SELECT '00000000-0000-4000-8000-000000000001',id,true FROM public.profiles;
INSERT INTO project_leads.crm_membership SELECT '00000000-0000-4000-8000-000000000001',('30000000-0000-4000-8000-'||right(id::text,12))::uuid,id,true FROM project_leads.users;
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES('40000000-0000-4000-8000-000000000001','new','New',1,now());
INSERT INTO project_leads.clients(id,name,"normalizedName","updatedAt") SELECT ('50000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Client '||i,'client '||i,now() FROM generate_series(1,3) i;
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","updatedAt") SELECT ('60000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'L-'||i,'Lead '||i,'40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','2026-12-08T00:00:00Z'::timestamptz FROM generate_series(1,3) i;
UPDATE project_leads.leads SET "designObjectives"='Unique objective' WHERE "leadNo"='L-1';
UPDATE project_leads.clients SET notes='Unique customer note' WHERE name='Client 1';
UPDATE project_leads.leads SET "dueDate"='2026-12-20' WHERE "leadNo"='L-1';
SET ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',false),set_config('fixture.session','active',false);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; c jsonb; p jsonb; p2 jsonb; i int; role_name text;
BEGIN
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),false);
  role_name:=(ARRAY['admin','sales_estimator','engineer','viewer'])[i];
  c:=public.project_leads_context_v1(w);
  IF c->'actor'->>'role'<>role_name OR (c->'actor'->>'commercial')::boolean<>(i<=2) THEN RAISE EXCEPTION 'Role mismatch'; END IF;
  p:=public.project_leads_registry_v1(w,2);
  IF jsonb_array_length(p->'items')<>2 OR p->'items'->0 ? 'buyingPrice' OR p->'items'->0 ? 'costTotal' THEN RAISE EXCEPTION 'Projection mismatch'; END IF;
  p2:=public.project_leads_registry_v1(w,2,(p->'nextCursor'->>'updatedAt')::timestamptz,(p->'nextCursor'->>'id')::uuid);
  IF jsonb_array_length(p2->'items')<>1 OR p2->'items'->0->>'id'=p->'items'->1->>'id' OR p2->'nextCursor'<>'null'::jsonb THEN RAISE EXCEPTION 'Registry pagination'; END IF;
  p:=public.project_leads_registry_v1(w,2,NULL,NULL,'Unique objective');
  IF jsonb_array_length(p->'items')<>1 OR p->'items'->0->>'leadNo'<>'L-1' OR (p->'items'->0->'completeness'->>'percent')::int<>50 THEN RAISE EXCEPTION 'Engineering search or completeness mismatch'; END IF;
  p:=public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"fromDate":"2026-12-01","toDate":"2026-12-31","stuck":"false","clientId":"50000000-0000-4000-8000-000000000001"}');
  IF jsonb_array_length(p->'items')<>1 OR p->'items'->0->>'leadNo'<>'L-1' OR p->'nextCursor'<>'null'::jsonb THEN RAISE EXCEPTION 'Advanced registry filters before pagination'; END IF;
  p:=public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"stuck":"true"}');
  IF jsonb_array_length(p->'items')<>0 THEN RAISE EXCEPTION 'Stuck filter mismatch'; END IF;
  p:=public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"clientId":"50000000-0000-4000-8000-000000000002"}');
  IF jsonb_array_length(p->'items')<>0 THEN RAISE EXCEPTION 'Client identity filter mismatch'; END IF;
  p:=public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"typeKey":"missing","sourceKey":"missing"}');
  IF jsonb_array_length(p->'items')<>0 THEN RAISE EXCEPTION 'Definition filters mismatch'; END IF;
  p:=public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"assigneeId":"20000000-0000-4000-8000-000000000001"}');
  IF jsonb_array_length(p->'items')<>0 THEN RAISE EXCEPTION 'Assignee filter mismatch'; END IF;
  p:=public.project_leads_clients_v1(w,2,NULL,NULL,'Unique customer note');
  IF jsonb_array_length(p->'items')<>1 OR (p->'items'->0->'_count'->>'leads')::int<>3 THEN RAISE EXCEPTION 'Client search or count mismatch'; END IF;
  p:=public.project_leads_clients_v1(w,2);
  p2:=public.project_leads_clients_v1(w,2,(p->'nextCursor'->>'id')::uuid,p->'nextCursor'->>'name');
  IF jsonb_array_length(p->'items')<>2 OR jsonb_array_length(p2->'items')<>1 THEN RAISE EXCEPTION 'Client pagination'; END IF;
  IF public.project_leads_configuration_v1(w)->'stages'->0->>'key'<>'new' THEN RAISE EXCEPTION 'Configuration'; END IF;
 END LOOP;
 BEGIN PERFORM public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"inactiveDays":0}'); RAISE EXCEPTION 'Invalid inactive filter accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"unexpected":true}'); RAISE EXCEPTION 'Unknown filter accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_registry_v1(w,101); RAISE EXCEPTION 'Limit accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_context_v1('00000000-0000-4000-8000-000000000002'); RAISE EXCEPTION 'Wrong workspace accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM count(*) FROM project_leads.users; RAISE EXCEPTION 'Raw read accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000005',false);
 BEGIN PERFORM public.project_leads_context_v1(w); RAISE EXCEPTION 'Unmapped accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('fixture.session','revoked',false);
 BEGIN PERFORM public.project_leads_context_v1(w); RAISE EXCEPTION 'Revoked session accepted'; EXCEPTION WHEN invalid_authorization_specification THEN NULL; END;
END $$;
RESET ROLE;
UPDATE project_leads.crm_membership SET enabled=false WHERE crm_user_id='30000000-0000-4000-8000-000000000001';
SET ROLE authenticated;
SELECT set_config('fixture.uid','30000000-0000-4000-8000-000000000001',false),set_config('fixture.session','active',false);
DO $$ BEGIN
 BEGIN PERFORM public.project_leads_context_v1('00000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Revoked access accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.project_leads_context_v1('00000000-0000-4000-8000-000000000001'); RAISE EXCEPTION 'Anon accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PROJECT_LEADS_SIGNED_REGISTRY_PASS';
