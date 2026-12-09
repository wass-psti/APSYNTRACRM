-- Disposable-only minimal base for genuine GoTrue role mappings.
INSERT INTO project_leads.roles(id,key,name,"updatedAt")
 SELECT ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,k,k,now()
 FROM unnest(ARRAY['admin','sales_estimator','engineer','viewer']) WITH ORDINALITY r(k,i);
INSERT INTO project_leads.users(id,email,name,"roleId","updatedAt")
 SELECT ('20000000-0000-4000-8000-'||right(id::text,12))::uuid,key||'@example.test',key,id,now() FROM project_leads.roles;
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt") VALUES('40000000-0000-4000-8000-000000000001','new','New',1,now());
INSERT INTO project_leads.clients(id,name,"normalizedName","updatedAt") VALUES('50000000-0000-4000-8000-000000000001','BOQ fixture client','boq fixture client',now());
