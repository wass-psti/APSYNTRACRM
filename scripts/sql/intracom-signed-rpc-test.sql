-- After core tests; fixture-only CRM session helpers, not live GoTrue.
\set ON_ERROR_STOP on
create schema auth;
create schema private;
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function private.wm_board_config_session_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s where s.user_id=auth.uid()
 and s.id=nullif(current_setting('request.jwt.claim.session_id',true),'')::uuid
 and (s.not_after is null or s.not_after>now()))
$$;
create function public.current_workspace_id(u uuid) returns uuid language sql stable security definer set search_path='' as $$
 select m.workspace_id from public.workspace_members m where m.user_id=u and m.active limit 1
$$;
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000301','00000000-0000-4000-8000-000000000011',null),
 ('00000000-0000-4000-8000-000000000302','00000000-0000-4000-8000-000000000012',null),
 ('00000000-0000-4000-8000-000000000303','00000000-0000-4000-8000-000000000013',null);
\ir ../../supabase/migration-candidates/intracom-signed-rpc.sql
\ir ../../supabase/migration-candidates/intracom-command-receipt-recovery.sql
insert into intracom.department_grant values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','SALES',true,false),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','ENG',true,true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','HR',true,true);
insert into intracom.group_grant values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012',true,true);
do $$ begin
 assert not has_function_privilege('anon','public.intracom_directory_v1(uuid)','execute');
 assert not has_function_privilege('anon','public.intracom_receipt_v1(uuid,uuid)','execute');
 assert has_function_privilege('authenticated','public.intracom_receipt_v1(uuid,uuid)','execute');
 assert not has_function_privilege('authenticated','intracom.submit(uuid,uuid,uuid,uuid,bigint,text,jsonb)','execute');
 assert not has_table_privilege('authenticated','intracom.department_grant','insert');
 assert not has_table_privilege('authenticated','intracom.thread','select');
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $$
declare w uuid:='00000000-0000-4000-8000-000000000001'; s uuid:='00000000-0000-4000-8000-000000000011';
 result jsonb; receipt jsonb; t uuid; k uuid:=gen_random_uuid(); r jsonb:='{"departmentId":"SALES","type":"Issue","title":"Signed sales fixture","body":"Real RPC fixture"}';
begin
 result:=public.intracom_directory_v1(w);
 assert result->'actor'->>'id'=s::text;
 assert not (result->>'canReport')::boolean;
 assert not exists(select 1 from jsonb_array_elements(result->'departments') d where d->>'id'='HR');
 assert jsonb_array_length(public.intracom_list_v1(w,'{"query":"Private fixture"}',50,null)->'items')=0;
 begin
  perform public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',r||'{"departmentId":"ENG"}');
  raise exception 'Unapproved posting accepted';
 exception when insufficient_privilege then null; end;
 result:=public.intracom_submit_v1(w,k,null,null,'create',r);t:=(result->>'threadId')::uuid;
 assert (public.intracom_submit_v1(w,k,null,null,'create',r)->>'replayed')::boolean;
 receipt:=public.intracom_receipt_v1(w,k);
 assert (receipt->>'found')::boolean;
 assert receipt->>'requestId'=k::text;
 assert receipt->'response'->>'threadId'=t::text;
 assert (receipt->'response'->>'replayed')::boolean;
 receipt:=public.intracom_receipt_v1(w,gen_random_uuid());
 assert not (receipt->>'found')::boolean;
 perform set_config('fixture.sales_request',k::text,false);
 assert (public.intracom_detail_v1(w,t)->'actions') ? 'edit';
 begin
  perform public.intracom_submit_v1(w,gen_random_uuid(),t,1,'close','{"outcome":"Withdrawn","summary":"Not moderator"}');
  raise exception 'Unauthorized close accepted';
 exception when insufficient_privilege then null; end;
 begin
  perform public.intracom_participation_v1(w,current_date,current_date,null,null,null);
  raise exception 'Unauthorized report accepted';
 exception when insufficient_privilege then null; end;
 perform set_config('fixture.signed_thread',t::text,false);
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
do $$
declare w uuid:='00000000-0000-4000-8000-000000000001'; e uuid:='00000000-0000-4000-8000-000000000012';
 t uuid:=current_setting('fixture.signed_thread')::uuid; result jsonb; receipt jsonb; k uuid:=gen_random_uuid();
begin
 receipt:=public.intracom_receipt_v1(w,current_setting('fixture.sales_request')::uuid);
 assert not (receipt->>'found')::boolean;
 result:=public.intracom_detail_v1(w,t); assert result->'thread'->>'title'='Signed sales fixture';
 assert result->'actions' ? 'transfer';
 assert not exists(select 1 from jsonb_array_elements(public.intracom_directory_v1(w)->'departments') d where d->>'id'='HR');
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'reply','{"body":"Signed engineering response"}');
 assert (result->>'version')::integer=2;
 result:=public.intracom_submit_v1(w,k,t,2,'transfer',jsonb_build_object('departmentId','ENG','ownerId',e));
 assert (result->>'version')::integer=3;
 assert (public.intracom_submit_v1(w,k,t,2,'transfer',jsonb_build_object('departmentId','ENG','ownerId',e))->>'replayed')::boolean;
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,3,'close','{"outcome":"Resolved","summary":"Signed resolution"}');
 assert result->>'status'='Closed';
 assert (public.intracom_detail_v1(w,t)->'actions') ? 'reopen';
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,4,'reopen','{"reason":"Follow-up"}');
 assert result->>'status'='Open';
 assert jsonb_array_length(public.intracom_list_v1(w,'{"query":"Signed engineering response"}',50,null)->'items')=1;
 assert (public.intracom_toolbox_v1(w,'ENG',null)->'counts'->>'Open')::integer>=1;
 assert (public.intracom_participation_v1(w,(now() at time zone 'Asia/Manila')::date,(now() at time zone 'Asia/Manila')::date,null,null,null)->>'contributors')::integer>=2;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $$ declare w uuid:='00000000-0000-4000-8000-000000000001'; t uuid:=current_setting('fixture.signed_thread')::uuid;
begin
 assert public.intracom_detail_v1(w,t)->'thread'->>'department_id'='ENG';
 assert jsonb_array_length(public.intracom_detail_v1(w,t)->'resolutions')=1;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000013',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000303',false);
do $$ declare w uuid:='00000000-0000-4000-8000-000000000001'; result jsonb; k uuid:=gen_random_uuid();
begin
 assert exists(select 1 from jsonb_array_elements(public.intracom_directory_v1(w)->'departments') d where d->>'id'='HR');
 begin
  perform public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create','{"departmentId":"HR","type":"Topic","title":"Private signed test","body":"Confidential fixture","mentions":["00000000-0000-4000-8000-000000000011"]}');
  raise exception 'Cross-audience mention accepted';
 exception when invalid_parameter_value then null; end;
 result:=public.intracom_submit_v1(w,k,null,null,'create','{"departmentId":"HR","type":"Topic","title":"Private signed test","body":"Confidential fixture"}');
 perform set_config('fixture.hr_thread',result->>'threadId',false);
 perform set_config('fixture.hr_request',k::text,false);
end $$;
reset role;
delete from intracom.department_grant where user_id='00000000-0000-4000-8000-000000000013';
set role authenticated;
do $$ declare w uuid:='00000000-0000-4000-8000-000000000001';
begin
 begin
  perform public.intracom_detail_v1(w,current_setting('fixture.hr_thread')::uuid);
  raise exception 'Revoked HR access accepted';
 exception when no_data_found then null; end;
 begin
  perform public.intracom_receipt_v1(w,current_setting('fixture.hr_request')::uuid);
  raise exception 'Revoked HR receipt visibility accepted';
 exception when no_data_found then null; end;
end $$;
reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000303';
set role authenticated;
do $$ begin
 begin
  perform public.intracom_directory_v1('00000000-0000-4000-8000-000000000001');
  raise exception 'Revoked session accepted';
 exception when invalid_authorization_specification then null; end;
 begin
  perform public.intracom_receipt_v1('00000000-0000-4000-8000-000000000001',gen_random_uuid());
  raise exception 'Revoked receipt session accepted';
 exception when invalid_authorization_specification then null; end;
end $$;
reset role;
\echo INTRACOM_SIGNED_RPC_FIXTURE_PASS
