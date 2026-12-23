\set ON_ERROR_STOP on
INSERT INTO project_leads.roles (id,key,name,"updatedAt") SELECT ('10000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,k,k,now() FROM unnest(ARRAY['admin','sales_estimator','engineer','viewer']) WITH ORDINALITY r(k,i);
INSERT INTO project_leads.users (id,email,name,"roleId","updatedAt")
 SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'fixture'||i||'@example.test',key,id,now() FROM project_leads.roles, LATERAL (SELECT right(id::text,1)::int i) x;
INSERT INTO public.profiles SELECT ('30000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'active' FROM generate_series(1,5) i;
INSERT INTO public.workspace_members SELECT '00000000-0000-4000-8000-000000000001',id,true FROM public.profiles;
INSERT INTO project_leads.crm_membership SELECT '00000000-0000-4000-8000-000000000001',('30000000-0000-4000-8000-'||right(id::text,12))::uuid,id,true FROM project_leads.users;
INSERT INTO project_leads.clients(id,name,"normalizedName","updatedAt") VALUES
 ('50000000-0000-4000-8000-000000000001','Document client A','document client a',now()),
 ('50000000-0000-4000-8000-000000000002','Document client B','document client b',now());
