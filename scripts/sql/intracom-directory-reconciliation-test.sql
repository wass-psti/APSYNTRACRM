-- Execute after the existing core, read, signed and concurrency suites.
\set ON_ERROR_STOP on
\ir intracom-directory-source-fixture.sql
insert into private.tt_department_catalog values ('00000000-0000-4000-8000-000000000001','General Administration');
insert into dda.department(workspace_id,id,name) values
 ('00000000-0000-4000-8000-000000000001','IT','Information Technology'),
 ('00000000-0000-4000-8000-000000000001','OJT_PENDING','OJT placement pending'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000099','General Administration'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000098','General Administration');
insert into public.profiles values
 ('00000000-0000-4000-8000-000000000021','Fixture Missing DDA','active'),
 ('00000000-0000-4000-8000-000000000022','Fixture Moved OJT','active'),
 ('00000000-0000-4000-8000-000000000023','Fixture Same Name','active'),
 ('00000000-0000-4000-8000-000000000024','Fixture Same Name','active'),
 ('00000000-0000-4000-8000-000000000025','Fixture OJT','active'),
 ('00000000-0000-4000-8000-000000000026','Fixture IT fallback','active'),
 ('00000000-0000-4000-8000-000000000027','Fixture Unassigned','active'),
 ('00000000-0000-4000-8000-000000000028','Fixture Unknown','active'),
 ('00000000-0000-4000-8000-000000000029','Fixture DDA GA fallback','active');
insert into public.workspace_members
select '00000000-0000-4000-8000-000000000001',id,true from public.profiles where id between '00000000-0000-4000-8000-000000000021' and '00000000-0000-4000-8000-000000000029';
insert into dda.person values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000022','Fixture Moved OJT','OJT_PENDING',''),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000023','Fixture Same Name','HR',''),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000026','Fixture IT fallback','IT',''),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000028','Fixture Unknown','ENG',''),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000029','Fixture DDA GA fallback','00000000-0000-4000-8000-000000000099','');
insert into private.tt_employee_departments values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021','Engineering'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000022','Engineering'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000023','General Administration'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000024','HR'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000025','OJT'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000028','Unknown department'),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000015','Engineering');
create temporary table before_grants as select * from intracom.department_grant;
create temporary table before_group as select * from intracom.group_grant;
create temporary table before_dda as select * from dda.person;
create temporary table before_departments as select * from dda.department;
create temporary table before_tt as select * from private.tt_employee_departments;
\ir ../../supabase/migration-candidates/intracom-directory-reconciliation.sql
\ir ../../supabase/migration-candidates/intracom-directory-ga-canonical-fix.sql

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
begin
 assert (select array_agg(department_id order by id) from intracom.directory_people where workspace_id=w and id between '00000000-0000-4000-8000-000000000021' and '00000000-0000-4000-8000-000000000028') is not distinct from array['ENG','ENG','GA','HR','OJT_PENDING','IT',null,null]::text[];
 assert (select count(*) from intracom.directory_people where workspace_id=w)=12;
 assert (select count(*) from intracom.directory_departments where workspace_id=w and id='GA')=1;
 assert (select count(*) from intracom.directory_departments where workspace_id=w and lower(btrim(name))='general administration')=1;
 assert (select id from intracom.directory_departments where workspace_id=w and lower(btrim(name))='general administration')='GA';
 assert exists(select 1 from dda.department where workspace_id=w and id='00000000-0000-4000-8000-000000000099');
 assert not exists(select 1 from intracom.directory_departments where workspace_id=w and id='00000000-0000-4000-8000-000000000099');
 assert exists(select 1 from intracom.directory_departments where workspace_id='00000000-0000-4000-8000-000000000002' and id='00000000-0000-4000-8000-000000000098');
 assert (select department_id from intracom.directory_people where workspace_id=w and id='00000000-0000-4000-8000-000000000029')='GA';
 assert not exists(select 1 from intracom.directory_departments where workspace_id<>w and id='GA');
 assert not exists(select 1 from dda.department where id='GA');
 assert not exists((select * from intracom.department_grant except select * from before_grants) union all (select * from before_grants except select * from intracom.department_grant));
 assert not exists((select * from intracom.group_grant except select * from before_group) union all (select * from before_group except select * from intracom.group_grant));
 assert not exists((select * from dda.person except select * from before_dda) union all (select * from before_dda except select * from dda.person));
 assert not exists((select * from dda.department except select * from before_departments) union all (select * from before_departments except select * from dda.department));
 assert not exists((select * from private.tt_employee_departments except select * from before_tt) union all (select * from before_tt except select * from private.tt_employee_departments));
 assert not has_table_privilege('authenticated','intracom.directory_people','select');
 assert not has_table_privilege('anon','intracom.directory_departments','select');
 assert not intracom.can_read(w,'00000000-0000-4000-8000-000000000024','HR');
 assert not intracom.can_post(w,'00000000-0000-4000-8000-000000000023','GA');
 assert not intracom.can_report(w,'00000000-0000-4000-8000-000000000023');
 assert not intracom.can_read(w,'00000000-0000-4000-8000-000000000025','OJT_PENDING');
 perform intracom.require_owner(w,'ENG','00000000-0000-4000-8000-000000000021');
 perform intracom.require_owner(w,'GA','00000000-0000-4000-8000-000000000023');
 begin
   perform intracom.require_owner(w,'HR','00000000-0000-4000-8000-000000000023');
   raise exception 'Unapproved HR owner';
 exception when invalid_parameter_value then null; end;
end $$;
-- Fixture-only ordinary grant to exercise the existing signed API, not a seed.
insert into auth.sessions values ('00000000-0000-4000-8000-000000000323','00000000-0000-4000-8000-000000000023',null);
insert into intracom.department_grant values ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000023','GA',true,false);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000023',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000323',false);
do $$
declare w uuid:='00000000-0000-4000-8000-000000000001'; u uuid:='00000000-0000-4000-8000-000000000023'; d jsonb; r jsonb;
begin
 d:=public.intracom_directory_v1(w);
 assert d->'actor'->>'departmentId'='GA';
 assert exists(select 1 from jsonb_array_elements(d->'departments') x where x->>'id'='GA' and (x->>'canPost')::boolean and not (x->>'canModerate')::boolean);
 assert not exists(select 1 from jsonb_array_elements(d->'departments') x where x->>'id' in ('HR','OJT_PENDING'));
 assert not (d->>'canReport')::boolean;
 r:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',jsonb_build_object('departmentId','GA','type','Issue','title','General Administration fixture','body','Fixture only','ownerId',u));
 assert public.intracom_detail_v1(w,(r->>'threadId')::uuid)->'thread'->>'department_id'='GA';
end $$;
reset role;
\echo INTRACOM_DIRECTORY_RECONCILIATION_PASS
