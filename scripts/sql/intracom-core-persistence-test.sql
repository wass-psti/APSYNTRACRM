-- Disposable PostgreSQL 17 fixture. No production data or credentials.
\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema dda;
create table public.profiles(id uuid primary key,display_name text,status text not null);
create table public.workspaces(id uuid primary key);
create table public.workspace_members(workspace_id uuid not null references public.workspaces(id),user_id uuid not null references public.profiles(id),active boolean not null,primary key(workspace_id,user_id));
create table dda.department(workspace_id uuid not null,id text not null,name text not null,parent_id text,primary key(workspace_id,id));
create table dda.person(workspace_id uuid not null,id uuid not null,name text not null,department_id text,company text not null,primary key(workspace_id,id),foreign key(workspace_id,department_id) references dda.department(workspace_id,id));
insert into public.workspaces values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.profiles values
 ('00000000-0000-4000-8000-000000000011','Fixture Sales','active'),
 ('00000000-0000-4000-8000-000000000012','Fixture Engineer','active'),
 ('00000000-0000-4000-8000-000000000013','Fixture HR','active'),
 ('00000000-0000-4000-8000-000000000014','Fixture Disabled','disabled'),
 ('00000000-0000-4000-8000-000000000015','Fixture Foreign','active');
insert into public.workspace_members values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014',true),
 ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000015',true);
insert into dda.department(workspace_id,id,name) values
 ('00000000-0000-4000-8000-000000000001','SALES','Sales and Marketing'),
 ('00000000-0000-4000-8000-000000000001','ENG','Engineering'),
 ('00000000-0000-4000-8000-000000000001','HR','HR and Administration'),
 ('00000000-0000-4000-8000-000000000002','ENG','Engineering');
insert into dda.person values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','Fixture Sales','SALES','WASS'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','Fixture Engineer','ENG','PSTI'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','Fixture HR','HR','WAO');
\ir ../../supabase/migration-candidates/intracom-core-persistence.sql

do $test$
declare
 w uuid:='00000000-0000-4000-8000-000000000001';
 w2 uuid:='00000000-0000-4000-8000-000000000002';
 sales uuid:='00000000-0000-4000-8000-000000000011';
 eng uuid:='00000000-0000-4000-8000-000000000012';
 hr uuid:='00000000-0000-4000-8000-000000000013';
 disabled uuid:='00000000-0000-4000-8000-000000000014';
 foreign_user uuid:='00000000-0000-4000-8000-000000000015';
 request_id uuid:=gen_random_uuid();
 input jsonb;
 result jsonb;
 original jsonb;
 fixture_thread_id uuid;
 hr_thread uuid;
 reply_id uuid;
 ref bigint;
 v bigint;
begin
 assert not has_schema_privilege('authenticated','intracom','usage');
 assert not has_function_privilege('authenticated','intracom.submit(uuid,uuid,uuid,uuid,bigint,text,jsonb)','execute');
 assert not has_function_privilege('anon','intracom.submit(uuid,uuid,uuid,uuid,bigint,text,jsonb)','execute');
 assert not has_table_privilege('authenticated','intracom.thread','select');
 assert not has_table_privilege('service_role','intracom.reply','insert');
 assert (select count(*)=6 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='intracom' and c.relkind='r' and c.relrowsecurity);
 input:=jsonb_build_object('departmentId','SALES','type','Issue','title','Fixture issue','body','Original body','mentions',jsonb_build_array(eng,eng));
 result:=intracom.submit(w,sales,request_id,null,null,'create',input);
 original:=result;
 fixture_thread_id:=(result->>'threadId')::uuid; ref:=(result->>'referenceNo')::bigint; v:=1;
 assert (result->>'version')::bigint=v;
 assert result->>'contract'='intracom-command-v1' and result->>'requestId'=request_id::text and result->>'workspaceId'=w::text;
 result:=intracom.submit(w,sales,request_id,null,null,'create',input);
 assert (result->>'replayed')::boolean and result->>'threadId'=original->>'threadId';
 assert (select count(*)=1 from intracom.thread);
 assert (select cardinality(mentions)=1 from intracom.thread where id=fixture_thread_id);
 begin
   perform intracom.submit(w,sales,request_id,null,null,'create',input||'{"title":"Changed request"}');
   raise exception 'Changed request key accepted';
 exception when sqlstate 'PT409' then null; end;
 begin
   perform intracom.submit(w,disabled,gen_random_uuid(),null,null,'create',input);
   raise exception 'Disabled actor accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform intracom.submit(w,foreign_user,gen_random_uuid(),null,null,'create',input);
   raise exception 'Foreign actor accepted';
 exception when insufficient_privilege then null; end;
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),null,null,'create',input||'{"departmentId":"UNKNOWN"}');
   raise exception 'Unknown department accepted';
 exception when invalid_parameter_value then null; end;
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'update','{"status":"In Progress"}');
   raise exception 'Unassigned issue started';
 exception when check_violation then null; end;
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'update',jsonb_build_object('status','In Progress','ownerId',sales,'priority','High'));v:=v+1;
 assert (result->>'version')::bigint=v;
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v-1,'edit','{"body":"Stale body"}');
   raise exception 'Stale write accepted';
 exception when sqlstate 'PT409' then null; end;
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'update','{"status":"Waiting for Input"}');
   raise exception 'Waiting without input accepted';
 exception when check_violation then null; end;
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'update','{"status":"Waiting for Input","waitingOn":"Engineering","waitingFor":"Site details"}');v:=v+1;
 assert (select waiting_since is not null from intracom.thread where id=fixture_thread_id);
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'edit','{"body":"Revised body"}');v:=v+1;
 assert (select previous_body='Original body' from intracom.thread_revision where version=v and intracom.thread_revision.thread_id=fixture_thread_id);
 result:=intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'reply','{"body":"Site details"}');v:=v+1;
 reply_id:=(result->>'replyId')::uuid;
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'reply',jsonb_build_object('body','Thanks','quotedReplyId',reply_id));v:=v+1;
 assert (select count(*)=2 from intracom.reply where intracom.reply.thread_id=fixture_thread_id);
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'pin','{}');v:=v+1;
 assert (select pinned from intracom.thread where id=fixture_thread_id);
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'transfer',jsonb_build_object('departmentId','ENG','ownerId',sales));
   raise exception 'Wrong destination owner accepted';
 exception when invalid_parameter_value then null; end;
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'transfer',jsonb_build_object('departmentId','ENG','ownerId',eng));v:=v+1;
 assert (select department_id='ENG' and publication_department_id='SALES' and reference_no=ref and owner_id=eng and not pinned and waiting_since is null from intracom.thread where id=fixture_thread_id);
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'transfer','{"departmentId":"HR"}');
   raise exception 'Cross-audience transfer accepted';
 exception when invalid_parameter_value then null; end;
 result:=intracom.submit(w,hr,gen_random_uuid(),null,null,'create','{"departmentId":"HR","type":"Topic","title":"Private fixture","body":"Private fixture only"}');
 hr_thread:=(result->>'threadId')::uuid;
 begin
   perform intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'close',jsonb_build_object('outcome','Duplicate','summary','Wrong audience','duplicateThreadId',hr_thread));
   raise exception 'Cross-audience duplicate accepted';
 exception when invalid_parameter_value then null; end;
 begin
   perform intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'close',jsonb_build_object('outcome','Resolved','summary','Done','creditedId',sales));
   raise exception 'Unexplained credit override accepted';
 exception when invalid_parameter_value then null; end;
 result:=intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'request-close','{"outcome":"Resolved","summary":"Ready to close"}');v:=v+1;
 assert result->>'status'='Open';
 result:=intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'close','{"outcome":"Resolved","summary":"First resolution"}');v:=v+1;
 assert result->>'status'='Closed';
 begin
   perform intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'reply','{"body":"Late reply"}');
   raise exception 'Closed reply accepted';
 exception when invalid_parameter_value then null; end;
 result:=intracom.submit(w,sales,gen_random_uuid(),fixture_thread_id,v,'request-reopen','{"reason":"Review follow-up"}');v:=v+1;
 assert result->>'status'='Closed';
 result:=intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'reopen','{"reason":"Review follow-up"}');v:=v+1;
 assert result->>'status'='Open';
 result:=intracom.submit(w,eng,gen_random_uuid(),fixture_thread_id,v,'close','{"outcome":"Resolved","summary":"Second resolution"}');v:=v+1;
 assert (select count(*)=2 from intracom.resolution r where r.thread_id=fixture_thread_id and r.credited_id=eng and r.credited_snapshot->>'name'='Fixture Engineer');
 assert (select count(*)=v from intracom.thread_event e where e.thread_id=fixture_thread_id);
 assert (select count(*)=2 from intracom.reply r where r.thread_id=fixture_thread_id);
 assert (select author_snapshot->>'company'='WASS' and author_snapshot->>'office' is null from intracom.thread where id=fixture_thread_id);
 begin
   perform intracom.submit(w2,foreign_user,gen_random_uuid(),fixture_thread_id,v,'reopen','{"reason":"Wrong workspace"}');
   raise exception 'Cross-workspace thread mutation accepted';
 exception when no_data_found then null; end;
 -- Independent connections use these fresh threads for concurrency testing.
 perform intracom.submit(w,sales,gen_random_uuid(),null,null,'create',jsonb_build_object('departmentId','SALES','type','Issue','title','Concurrent close fixture','body','Test only','ownerId',sales));
 perform intracom.submit(w,sales,gen_random_uuid(),null,null,'create',jsonb_build_object('departmentId','SALES','type','Issue','title','Close reply fixture','body','Test only','ownerId',sales));
 raise notice 'INTRACOM_CORE_SQL_PASS';
end $test$;
