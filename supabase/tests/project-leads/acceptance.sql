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
  c:=public.project_leads_client_detail_v1(w,'50000000-0000-4000-8000-000000000001');
  IF c->'client'->>'name'<>'Client 1' OR (c->'metrics'->>'leadCount')::int<>3 OR NOT (c->'metrics' ? 'quotedValue') THEN RAISE EXCEPTION 'Client overview scope'; END IF;
  p:=public.project_leads_client_records_v1(w,'50000000-0000-4000-8000-000000000001','leads',2);
  p2:=public.project_leads_client_records_v1(w,'50000000-0000-4000-8000-000000000001','leads',2,(p->'nextCursor'->>'id')::uuid);
  IF jsonb_array_length(p->'items')<>2 OR jsonb_array_length(p2->'items')<>1 OR p2->'nextCursor'<>'null'::jsonb THEN RAISE EXCEPTION 'Client related records pagination'; END IF;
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
BEGIN;
INSERT INTO project_leads.lead_type_definitions(id,key,label,"sortOrder","updatedAt") VALUES('71000000-0000-4000-8000-000000000001','project','Project',1,now());
INSERT INTO project_leads.lead_source_definitions(id,key,label,"sortOrder","updatedAt") VALUES('72000000-0000-4000-8000-000000000001','email','Email',1,now());
UPDATE project_leads.leads SET "typeId"='71000000-0000-4000-8000-000000000001',"sourceId"='72000000-0000-4000-8000-000000000001',"updatedAt"=now()-interval '10 days' WHERE "leadNo"='L-1';
UPDATE project_leads.leads SET "updatedAt"=now() WHERE "leadNo"<>'L-1';
INSERT INTO project_leads.lead_assignees(id,"leadId","userId","updatedAt") VALUES('73000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',now());
INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES('76000000-0000-4000-8000-000000000001','PHP','Philippine peso',now()),('76000000-0000-4000-8000-000000000002','USD','US dollar',now());
INSERT INTO project_leads.quotes(id,"leadId","quoteNo",revision,status,"currencyCode","markupPctSnapshot","fxSnapshot","taxRuleSnapshot","taxRateSnapshot","grandTotal","updatedAt")
SELECT ('74000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'60000000-0000-4000-8000-000000000001',q,r,s::project_leads.quote_status,code,0,'{}','{}',0,amount,now()
FROM (VALUES(1,'Q-1',1,'ACCEPTED','PHP',100),(2,'Q-1',2,'DRAFT','PHP',120),(3,'Q-2',1,'SENT','USD',40),(4,'Q-3',1,'SENT','PHP',50),(5,'Q-3',2,'SUPERSEDED','PHP',50)) AS v(i,q,r,s,code,amount);
INSERT INTO project_leads.purchase_orders(id,"leadId","poNo",amount,"currencyCode","updatedAt") VALUES('75000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','PO-1',100,'PHP',now());
INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,status,"scannedAt","updatedAt") VALUES
 ('77000000-0000-4000-8000-000000000001','fixture-only/ready','Scanned fixture.pdf','application/pdf',42,'fixture-only','READY',now(),now()),
 ('77000000-0000-4000-8000-000000000002','fixture-only/unscanned','Unscanned fixture.pdf','application/pdf',42,'fixture-only','UPLOADED',NULL,now());
UPDATE project_leads.stored_files SET "extractedText"='Searchable fixture text' WHERE id='77000000-0000-4000-8000-000000000001';
INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId",kind,"fileVersion","updatedAt") VALUES
 ('78000000-0000-4000-8000-000000000001','library_client','50000000-0000-4000-8000-000000000001','77000000-0000-4000-8000-000000000001','OTHER',1,now()),
 ('78000000-0000-4000-8000-000000000002','library_client','50000000-0000-4000-8000-000000000001','77000000-0000-4000-8000-000000000002','OTHER',1,now()),
 ('78000000-0000-4000-8000-000000000003','library_client','50000000-0000-4000-8000-000000000002','77000000-0000-4000-8000-000000000001','OTHER',1,now());
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.session','active',true);
DO $$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='50000000-0000-4000-8000-000000000001'; p jsonb; i int; m jsonb;
BEGIN
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  p:=public.project_leads_registry_filtered_v1(w,2,NULL,NULL,NULL,NULL,'{"typeKey":"project","sourceKey":"email","assigneeId":"20000000-0000-4000-8000-000000000001","inactiveDays":7}');
  IF jsonb_array_length(p->'items')<>1 OR p->'items'->0->>'leadNo'<>'L-1' OR p->'items'->0->'assignees'->0->>'name'<>'admin' THEN RAISE EXCEPTION 'Positive advanced filter mismatch'; END IF;
  p:=public.project_leads_client_detail_v1(w,k);
  IF p->'sectionCounts' IS DISTINCT FROM '{"contacts":0,"sites":0,"leads":3,"quotes":5,"purchase-orders":1}'::jsonb OR p->'documentLibraryMetadata' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Authoritative section counts'; END IF;
  m:=p->'metrics';
  p:=public.project_leads_client_records_v1(w,k,'leads',2);
  IF p->'items'->0->'assignees'->0->>'userId'<>'20000000-0000-4000-8000-000000000001' OR (p->'items'->0->>'assigneeCount')::int<>1 OR p->'items'->1->'assignees' IS DISTINCT FROM '[]'::jsonb THEN RAISE EXCEPTION 'Linked lead assignee projection'; END IF;
  IF (m->>'quoteCount')::int<>2 OR (m->>'acceptedQuoteCount')::int<>1 OR (m->>'quoteWinRateCount')::numeric<>50 THEN RAISE EXCEPTION 'Quote count and revision parity'; END IF;
  IF m->'quotedValue'<>'null'::jsonb OR m->'wonValue'<>'null'::jsonb OR m->'quoteWinRateValue'<>'null'::jsonb OR jsonb_array_length(m->'quoteValuesByCurrency')<>2 OR m->'quoteValuesByCurrency'->0->>'currencyCode'<>'PHP' OR m->'quoteValuesByCurrency'->0->>'quotedValue'<>'100.0000' OR m->'quoteValuesByCurrency'->0->>'wonValue'<>'100.0000' OR m->'quoteValuesByCurrency'->1->>'quotedValue'<>'40.0000' OR m ? 'costTotal' OR m ? 'marginTotal' THEN RAISE EXCEPTION 'Selling-value projection mismatch'; END IF;
  p:=public.project_leads_client_records_v1(w,k,'quotes',2);
  IF jsonb_array_length(p->'items')<>2 OR NOT (p->'items'->0 ? 'grandTotal') OR p->'items'->0 ? 'costTotal' THEN RAISE EXCEPTION 'Quote records projection mismatch'; END IF;
  p:=public.project_leads_client_records_v1(w,k,'quotes',2,(p->'nextCursor'->>'id')::uuid);
  IF jsonb_array_length(p->'items')<>2 OR p->'items'->0->>'name'<>'Q-2' THEN RAISE EXCEPTION 'Quote revision page two'; END IF;
  p:=public.project_leads_client_records_v1(w,k,'quotes',2,(p->'nextCursor'->>'id')::uuid);
  IF jsonb_array_length(p->'items')<>1 OR p->'nextCursor' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Quote revision last page'; END IF;
  p:=public.project_leads_client_records_v1(w,k,'purchase-orders',2);
  IF jsonb_array_length(p->'items')<>1 OR NOT (p->'items'->0 ? 'amount') THEN RAISE EXCEPTION 'PO records projection mismatch'; END IF;
  p:=public.project_leads_client_records_v1(w,k,'documents',1);
  IF jsonb_array_length(p->'items')<>1 OR p->'items'->0->>'name'<>'Scanned fixture.pdf' OR p->'items'->0 ? 'storageKey' OR p->'items'->0 ? 'extractedText' OR p->'items'->0->'contentIndexed' IS DISTINCT FROM 'true'::jsonb OR p->'nextCursor' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'Document metadata scope or scan status'; END IF;
  p:=public.project_leads_client_records_v1(w,'50000000-0000-4000-8000-000000000003','documents',1);
  IF jsonb_array_length(p->'items')<>0 THEN RAISE EXCEPTION 'Cross client document projection'; END IF;
 END LOOP;
END $$;

DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; a uuid; b uuid; contact_a uuid; contact_b uuid; site_id uuid; p jsonb; i integer;
BEGIN
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 p:=public.project_leads_client_duplicates_v1(w,'Caféient 1');
 -- Exact normalized name and explicit exclusion.
 p:=public.project_leads_client_duplicates_v1(w,'CLIENT 1');
 IF jsonb_array_length(p->'duplicates')<>1 OR p->'duplicates'->0->>'similarityPercent'<>'100' THEN RAISE EXCEPTION 'Duplicate matching parity'; END IF;
 p:=public.project_leads_client_duplicates_v1(w,'Client 1','50000000-0000-4000-8000-000000000001');
 IF jsonb_array_length(p->'duplicates')<>0 THEN RAISE EXCEPTION 'Duplicate exclusion'; END IF;
 p:=public.project_leads_write_client_v1(w,'create',NULL,NULL,'{"name":"Mutation Client A","preferredCurrencyCode":"PHP","notes":"A"}');
 a:=(p->>'clientId')::uuid;
 IF (p->>'version')::int<>1 OR public.project_leads_client_detail_v1(w,a)->'client'->>'name'<>'Mutation Client A' THEN RAISE EXCEPTION 'Create client readback'; END IF;
 p:=public.project_leads_write_client_v1(w,'update',a,1,'{"name":"Mutation Client A revised","industry":"Automation"}');
 IF (p->>'version')::int<>2 OR public.project_leads_client_detail_v1(w,a)->'client'->>'industry'<>'Automation' THEN RAISE EXCEPTION 'Update client readback'; END IF;
 BEGIN PERFORM public.project_leads_write_client_v1(w,'update',a,1,'{"name":"stale"}'); RAISE EXCEPTION 'Stale client write accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 BEGIN PERFORM public.project_leads_write_client_v1(w,'update',a,2,'{"preferredCurrencyCode":"ZZZ"}'); RAISE EXCEPTION 'Inactive currency accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_write_client_child_v1(w,a,'contact','create',NULL,NULL,'{"name":"Contact A","email":"a@example.test","isPrimary":true}');
 contact_a:=(p->>'id')::uuid;
 p:=public.project_leads_write_client_child_v1(w,a,'contact','create',NULL,NULL,'{"name":"Contact B","isPrimary":true}');
 contact_b:=(p->>'id')::uuid;
 p:=public.project_leads_client_records_v1(w,a,'contacts',25);
 IF jsonb_array_length(p->'items')<>2 OR (SELECT count(*) FROM jsonb_array_elements(p->'items') x WHERE (x->>'isPrimary')::boolean)<>1
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p->'items') x WHERE x->>'id'=contact_b::text AND (x->>'isPrimary')::boolean) THEN RAISE EXCEPTION 'Primary contact integrity'; END IF;
 BEGIN PERFORM public.project_leads_write_client_child_v1(w,a,'contact','update',contact_a,1,'{"name":"stale"}'); RAISE EXCEPTION 'Stale primary revision accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_write_client_child_v1(w,a,'contact','update',contact_b,1,'{"name":"Contact B revised","isPrimary":true}');
 IF (p->>'version')::int<>2 THEN RAISE EXCEPTION 'Contact revision'; END IF;
 p:=public.project_leads_write_client_child_v1(w,a,'site','create',NULL,NULL,'{"name":"Site A","address":"Fixture address","latitude":10.1,"longitude":123.1}');
 site_id:=(p->>'id')::uuid;
 p:=public.project_leads_write_client_child_v1(w,a,'site','update',site_id,1,'{"name":"Site A revised","address":"Revised address"}');
 IF (p->>'version')::int<>2 THEN RAISE EXCEPTION 'Site revision'; END IF;
 p:=public.project_leads_client_records_v1(w,a,'sites',25);
 IF p->'items'->0->>'name'<>'Site A revised' OR (p->'items'->0->>'latitude')::numeric<>10.1 THEN RAISE EXCEPTION 'Site coordinate preservation'; END IF;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 p:=public.project_leads_write_client_v1(w,'create',NULL,NULL,'{"name":"Mutation Client B","notes":"B"}');
 b:=(p->>'clientId')::uuid;
 BEGIN PERFORM public.project_leads_write_client_child_v1(w,b,'site','archive',site_id,2); RAISE EXCEPTION 'Cross-client child mutation accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_merge_clients_v1(w,a,b,1,1); RAISE EXCEPTION 'Stale merge accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 p:=public.project_leads_merge_clients_v1(w,a,b,2,1);
 IF (p->'moved'->>'contacts')::int<>2 OR (p->'moved'->>'sites')::int<>1 OR p->>'targetClientId'<>b::text THEN RAISE EXCEPTION 'Merge related records'; END IF;
 p:=public.project_leads_client_detail_v1(w,b);
 IF (p->'client'->>'version')::int<>2 OR p->'client'->>'industry'<>'Automation' OR p->'client'->>'notes'<>E'B\n\nA' THEN RAISE EXCEPTION 'Merge master parity'; END IF;
 BEGIN PERFORM public.project_leads_client_detail_v1(w,a); RAISE EXCEPTION 'Archived source still readable'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 p:=public.project_leads_client_records_v1(w,b,'sites',25);
 PERFORM public.project_leads_write_client_child_v1(w,b,'site','archive',site_id,(p->'items'->0->>'version')::integer);
 p:=public.project_leads_client_records_v1(w,b,'sites',25);
 IF jsonb_array_length(p->'items')<>0 THEN RAISE EXCEPTION 'Site archive readback'; END IF;
 p:=public.project_leads_client_records_v1(w,b,'contacts',25);
 PERFORM public.project_leads_write_client_child_v1(w,b,'contact','archive',contact_b,(SELECT (x->>'version')::int FROM jsonb_array_elements(p->'items') x WHERE x->>'id'=contact_b::text));
 IF jsonb_array_length(public.project_leads_client_records_v1(w,b,'contacts',25)->'items')<>1 THEN RAISE EXCEPTION 'Contact archive readback'; END IF;
 BEGIN PERFORM public.project_leads_write_client_v1(w,'archive','50000000-0000-4000-8000-000000000001',1,'{}'); RAISE EXCEPTION 'Active lead client archived'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 FOR i IN 3..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  BEGIN PERFORM public.project_leads_write_client_v1(w,'create',NULL,NULL,'{"name":"Forbidden"}'); RAISE EXCEPTION 'Read role created client'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.project_leads_write_client_child_v1(w,b,'contact','create',NULL,NULL,'{"name":"Forbidden"}'); RAISE EXCEPTION 'Read role created child'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.project_leads_merge_clients_v1(w,a,b,2,2); RAISE EXCEPTION 'Read role merged client'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 END LOOP;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000002',true);
 p:=public.project_leads_write_client_v1(w,'archive',b,2,'{}');
 IF (p->>'archived')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'Client archive readback'; END IF;
END $pl$;
RESET ROLE;
DO $pl$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM project_leads.audit_logs x WHERE x.action='client.merged' AND x."actorId"='20000000-0000-4000-8000-000000000002')
 OR NOT EXISTS(SELECT 1 FROM project_leads.audit_logs x WHERE x.action='client.contact.created' AND x."actorId"='20000000-0000-4000-8000-000000000001')
 OR NOT EXISTS(SELECT 1 FROM project_leads.audit_logs x WHERE x.action='client.archived' AND x."actorId"='20000000-0000-4000-8000-000000000002') THEN
  RAISE EXCEPTION 'Signed client audit attribution';
 END IF;
END $pl$;

ROLLBACK;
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
