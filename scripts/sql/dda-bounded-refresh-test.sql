-- Disposable only. Run after the existing multiple-task-owner integration.
-- The existing fixture models the signed session and workspace helpers. Add the
-- production auxiliary-access signature, using a fixture-only access table.
\set ON_ERROR_STOP on
create table public.fixture_dda_access(workspace_id uuid,user_id uuid,enabled boolean not null,primary key(workspace_id,user_id));
insert into public.fixture_dda_access select workspace_id,user_id,true from public.fixture_membership;
create function private.apsyntra_auxiliary_require_access(p_workspace_id uuid,p_actor uuid,p_key text)
returns void language plpgsql stable security definer set search_path='' as $fixture$
begin
 if p_key<>'daily-department-activity' or not exists(select 1 from public.fixture_dda_access a
   where a.workspace_id=p_workspace_id and a.user_id=p_actor and a.enabled) then
  raise exception 'Fixture application access denied' using errcode='42501';
 end if;
end $fixture$;
\ir ../../supabase/migration-candidates/dda-bounded-refresh.sql

do $acl$
begin
 assert not has_function_privilege('anon','public.dda_refresh_v1(uuid,bigint,text)','execute');
 assert not has_function_privilege('service_role','public.dda_refresh_v1(uuid,bigint,text)','execute');
 assert not has_function_privilege('authenticated','dda.snapshot(uuid)','execute');
 assert not has_function_privilege('authenticated','dda.refresh_capacity(uuid,boolean)','execute');
 assert not has_table_privilege('authenticated','dda.activity','select');
 assert has_function_privilege('authenticated','public.dda_refresh_v1(uuid,bigint,text)','execute');
end $acl$;

-- Use the same fixture workspace/actor claims as signed RPC regression.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
begin read only;
do $test$
declare
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 w2 constant uuid:='00000000-0000-4000-8000-000000000002';
 r jsonb;
 initial jsonb;
 start_at timestamptz;
begin
 initial:=public.dda_refresh_v1(w,null,null);
 assert initial->>'state'='changed', initial::text;
 assert initial->'snapshot'=public.dda_snapshot_v1(w);
 assert initial->>'actorId'=current_setting('request.jwt.claim.sub');
 assert initial->>'directoryDigest' ~ '^[a-f0-9]{64}$';
 assert initial->>'directoryDigest'=encode(sha256(convert_to(jsonb_build_object('directory',initial->'snapshot'->'directory','categories',initial->'snapshot'->'categories')::text,'UTF8')),'hex');
 start_at:=clock_timestamp();
 for i in 1..20 loop
   r:=public.dda_refresh_v1(w,(initial->>'revision')::bigint,initial->>'directoryDigest');
   assert r->>'state'='unchanged' and not(r?'snapshot');
 end loop;
 raise notice 'PASS 20 read-only unchanged probes, mean ms %, bytes %', 1000*extract(epoch from clock_timestamp()-start_at)/20, octet_length(r::text);
 begin
   perform public.dda_refresh_v1(w,-1,null);
   raise exception 'invalid revision accepted';
 exception when invalid_parameter_value then null; end;
 begin
   perform public.dda_refresh_v1(w,null,'invalid');
   raise exception 'invalid digest accepted';
 exception when invalid_parameter_value then null; end;
 begin
   perform public.dda_refresh_v1(w2,null,null);
   raise exception 'foreign workspace accepted';
 exception when insufficient_privilege then null; end;
 -- A second authorized signed actor observes the same revision and directory.
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
 perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
 r:=public.dda_refresh_v1(w,(initial->>'revision')::bigint,initial->>'directoryDigest');
 assert r->>'state'='unchanged' and r->>'actorId'=current_setting('request.jwt.claim.sub');
 perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000399',false);
 begin
   perform public.dda_refresh_v1(w,null,null);
   raise exception 'revoked session accepted';
 exception when invalid_authorization_specification then null; end;
end $test$;
commit;
reset role;

-- Exact signed ordinary write still works, and changed token returns the same
-- authoritative snapshot, without any extra writes from the refresh endpoint.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $changed$
declare
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 person_id constant uuid:='00000000-0000-4000-8000-000000000011';
 task_id constant uuid:='00000000-0000-4000-8000-000000000720';
 before_value jsonb;
 saved jsonb;
 after_value jsonb;
begin
 before_value:=public.dda_refresh_v1(w,null,null);
 saved:=public.dda_submit_v1(w,gen_random_uuid(),(before_value->>'revision')::bigint,'save-activity',
   jsonb_build_object('id',task_id,'personId',person_id,'departmentId',(select person->>'departmentId' from jsonb_array_elements(before_value->'snapshot'->'directory'->'people') person where person->>'id'=person_id::text),'date','2026-12-28','title','Bounded changed task','details','','status','Pending','categoryId',null,'ownerIds','[]'::jsonb));
 assert saved?'acknowledgedRequestId',saved::text;
 after_value:=public.dda_refresh_v1(w,(before_value->>'revision')::bigint,before_value->>'directoryDigest');
 assert after_value->>'state'='changed' and (after_value->>'revision')::bigint=(before_value->>'revision')::bigint+1;
 assert after_value->'snapshot'=public.dda_snapshot_v1(w);
 assert after_value->'snapshot'->'records' @> jsonb_build_array(jsonb_build_object('id',task_id));
 assert after_value->>'directoryDigest'=before_value->>'directoryDigest';
 raise notice 'PASS ordinary signed save remains intact and changed revision returns exact snapshot';
end $changed$;
reset role;

-- External directory changes need no DDA command and therefore no revision.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $directory$
declare
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 extra constant uuid:='00000000-0000-4000-8000-000000000719';
 before_value jsonb;
 after_value jsonb;
begin
 before_value:=public.dda_refresh_v1(w,null,null);
 insert into public.profiles(id,display_name,status) values(extra,'New external fixture','active');
 insert into public.workspace_members(workspace_id,user_id,active) values(w,extra,true);
 after_value:=public.dda_refresh_v1(w,(before_value->>'revision')::bigint,before_value->>'directoryDigest');
 assert after_value->>'state'='changed' and after_value->>'revision'=before_value->>'revision';
 assert after_value->>'directoryDigest'<>before_value->>'directoryDigest';
 assert after_value->'snapshot'=public.dda_snapshot_v1(w);
 assert after_value->'snapshot'->'directory'->'unassigned' @> jsonb_build_array(jsonb_build_object('id',extra));
 update public.workspace_members set active=false where workspace_id=w and user_id=extra;
 before_value:=public.dda_refresh_v1(w,(after_value->>'revision')::bigint,after_value->>'directoryDigest');
 assert before_value->>'state'='changed' and before_value->>'directoryDigest'<>after_value->>'directoryDigest';
 assert not(before_value->'snapshot'->'directory'->'unassigned' @> jsonb_build_array(jsonb_build_object('id',extra)));
 raise notice 'PASS external roster addition/revocation changes digest independent of revision';
end $directory$;

-- Scoped application revocation denies the new endpoint even with a valid session.
update public.fixture_dda_access set enabled=false where user_id='00000000-0000-4000-8000-000000000011';
set role authenticated;
do $revoked$
begin
 begin
   perform public.dda_refresh_v1('00000000-0000-4000-8000-000000000001',null,null);
   raise exception 'revoked app access accepted';
 exception when insufficient_privilege then null; end;
end $revoked$;
reset role;
update public.fixture_dda_access set enabled=true where user_id='00000000-0000-4000-8000-000000000011';

-- 500 / 5000 task rows: seed synthetic facts directly, keeping foreground
-- snapshot and existing UI semantics complete. New endpoint never returns a
-- partial projection or walks the rich history at this scale.
do $stress$
declare
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 person_id constant uuid:='00000000-0000-4000-8000-000000000011';
 prior integer;
 r jsonb;
 started timestamptz;
 target integer;
 plan jsonb;
 prior_seq text:=current_setting('enable_seqscan');
 prior_bitmap text:=current_setting('enable_bitmapscan');
 prior_sort text:=current_setting('enable_sort');
begin
 foreach target in array array[500,5000] loop
   select count(*) into prior from dda.activity where workspace_id=w;
   insert into dda.activity(workspace_id,id,person_id,department_id,activity_date,title,details,status)
    select w,gen_random_uuid(),person_id,'ops','2026-12-28','Synthetic task '||i,repeat('x',400),'Pending'
    from generate_series(prior+1,target) i;
   update dda.workspace_state set revision=revision+1 where workspace_id=w;
   started:=clock_timestamp();
   r:=public.dda_refresh_v1(w,null,null);
   assert r->>'state'='manual' and r->>'reason'='task-capacity' and not(r?'snapshot');
   assert octet_length(r::text)<512;
   assert current_setting('enable_seqscan')=prior_seq and current_setting('enable_bitmapscan')=prior_bitmap and current_setting('enable_sort')=prior_sort;
   raise notice 'PASS % tasks, bounded cap response bytes %, elapsed ms %',target,octet_length(r::text),1000*extract(epoch from clock_timestamp()-started);
   perform set_config('enable_seqscan','off',true);
   perform set_config('enable_bitmapscan','off',true);
   perform set_config('enable_sort','off',true);
   execute 'explain (analyze,buffers,format json) select 1 from dda.activity where workspace_id=$1 order by id offset 50 limit 1' into plan using w;
   assert plan->0->'Plan'->'Plans'->0->>'Node Type' in ('Index Only Scan','Index Scan'),plan::text;
   assert (plan->0->'Plan'->'Plans'->0->>'Actual Rows')::int=51,plan::text;
   raise notice 'PASS % task preflight %, rows %, read/ hit blocks %/%',target,plan->0->'Plan'->'Plans'->0->>'Node Type',
    plan->0->'Plan'->'Plans'->0->>'Actual Rows',plan->0->'Plan'->'Plans'->0->>'Shared Read Blocks',plan->0->'Plan'->'Plans'->0->>'Shared Hit Blocks';
   perform set_config('enable_seqscan',prior_seq,true);
   perform set_config('enable_bitmapscan',prior_bitmap,true);
   perform set_config('enable_sort',prior_sort,true);
 end loop;
end $stress$;
-- Workspace-prefixed PK enables the cap+1 scan without walking the full dataset.
-- Same planner preferences as the private cap helper, scoped only here.
begin;
set local enable_seqscan=off;
set local enable_bitmapscan=off;
set local enable_sort=off;
explain (analyze,buffers)
 select 1 from dda.activity where workspace_id='00000000-0000-4000-8000-000000000001'
 order by id offset 50 limit 1;
commit;
-- Restore disposable activity rows, then exercise independent history and roster caps.
delete from dda.activity where title like 'Synthetic task %';
do $history$
declare
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 person_id constant uuid:='00000000-0000-4000-8000-000000000011';
 r jsonb;
 req uuid;
begin
 for i in 1..501 loop
   insert into dda.command_receipt(workspace_id,request_id,command,committed_revision)
    values(w,gen_random_uuid(),jsonb_build_object('fixture','history'),10000+i)
    returning request_id into req;
   insert into dda.activity_event(workspace_id,request_id,record_id,actor_id,action,before_record,after_record)
    values(w,req,'fixture',person_id,'save-activity','{}','{}');
 end loop;
 r:=public.dda_refresh_v1(w,null,null);
 assert r->>'state'='manual' and r->>'reason'='history-capacity' and not(r?'snapshot');
 raise notice 'PASS independent history cap';
end $history$;
insert into public.workspace_members(workspace_id,user_id,active)
 select '00000000-0000-4000-8000-000000000001',gen_random_uuid(),false from generate_series(1,257);
do $roster$
declare r jsonb;
begin
 r:=public.dda_refresh_v1('00000000-0000-4000-8000-000000000001',null,null);
 assert r->>'state'='manual' and r->>'reason'='directory-capacity' and not(r?'snapshot') and not(r?'directoryDigest');
 raise notice 'PASS bounded raw membership cap before unassigned aggregation';
end $roster$;

