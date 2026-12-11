\set ON_ERROR_STOP on
-- Disposable fixture only. Run after inbox tests. Minimal Storage schema for the existing attachment policy contract.
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint);
create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner_id text,metadata jsonb);
alter table storage.objects enable row level security;
create function storage.allow_any_operation(text[]) returns boolean language sql stable as $$ select true $$;
\ir ../../supabase/migrations/20261210150000_cp_intracom_attachments_01a.sql
\ir ../../supabase/migration-candidates/intracom-thread-management.sql

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $$
declare
 w uuid:='00000000-0000-4000-8000-000000000001';
 u uuid:='00000000-0000-4000-8000-000000000011';
 t uuid; b uuid; c uuid; k uuid:=gen_random_uuid(); result jsonb; targets jsonb;
 record jsonb:='{"departmentId":"SALES","type":"Topic","title":"Thread management fixture","body":"Body stays unchanged"}';
begin
 result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',record); t:=(result->>'threadId')::uuid;
 assert public.intracom_detail_v1(w,t)->'actions' ? 'rename';
 assert exists(select 1 from jsonb_array_elements(public.intracom_list_v1(w,'{"query":"Thread management fixture"}',50,null)->'items') x
   where x->>'id'=t::text and x->'actions' ? 'delete');
 begin
   perform public.intracom_submit_v1(w,gen_random_uuid(),t,1,'rename','{"title":"  "}');
   raise exception 'Blank rename accepted';
 exception when invalid_parameter_value then null; end;
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'rename','{"title":"Renamed management fixture"}');
 assert (result->>'version')::integer=2;
 assert public.intracom_detail_v1(w,t)->'thread'->>'body'='Body stays unchanged';
 assert public.intracom_detail_v1(w,t)->'thread'->>'title'='Renamed management fixture';
 begin
   perform public.intracom_submit_v1(w,gen_random_uuid(),t,1,'rename','{"title":"Stale rename"}');
   raise exception 'Stale rename accepted';
 exception when sqlstate 'PT409' then null; end;
 result:=public.intracom_submit_v1(w,k,t,2,'delete','{}');
 assert result->'deletedThreadIds'=jsonb_build_array(t);
 assert (public.intracom_submit_v1(w,k,t,2,'delete','{}')->>'replayed')::boolean;
 assert public.intracom_receipt_v1(w,k)->'response'->'deletedThreadIds'=jsonb_build_array(t);
 assert jsonb_array_length(public.intracom_list_v1(w,'{"query":"Renamed management fixture"}',50,null)->'items')=0;
 begin
   perform public.intracom_detail_v1(w,t);
   raise exception 'Deleted thread visible';
 exception when no_data_found then null; end;
 assert not public.intracom_attachment_storage_allowed(concat_ws('/',w,t,u,gen_random_uuid()),'upload');
 result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',record||'{"title":"Batch management fixture B"}'); b:=(result->>'threadId')::uuid;
 result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',record||'{"title":"Batch management fixture C"}'); c:=(result->>'threadId')::uuid;
 targets:=jsonb_build_array(jsonb_build_object('id',b,'version',1),jsonb_build_object('id',c,'version',2));
 begin
   perform public.intracom_submit_v1(w,gen_random_uuid(),b,1,'delete-batch',jsonb_build_object('targets',targets));
   raise exception 'Stale batch accepted';
 exception when sqlstate 'PT409' then null; end;
 assert jsonb_array_length(public.intracom_list_v1(w,'{"query":"Batch management fixture"}',50,null)->'items')=2;
 targets:=jsonb_build_array(jsonb_build_object('id',b,'version',1),jsonb_build_object('id',c,'version',1));
 result:=public.intracom_submit_v1(w,gen_random_uuid(),b,1,'delete-batch',jsonb_build_object('targets',targets));
 assert jsonb_array_length(result->'deletedThreadIds')=2;
 assert jsonb_array_length(public.intracom_list_v1(w,'{"query":"Batch management fixture"}',50,null)->'items')=0;
 perform set_config('fixture.management_deleted',t::text,false);
end $$;
reset role;
do $$ begin
 assert exists(select 1 from intracom.thread where id=current_setting('fixture.management_deleted')::uuid and deleted_at is not null);
 assert exists(select 1 from intracom.thread_event where thread_id=current_setting('fixture.management_deleted')::uuid and event_kind='delete');
 assert not has_function_privilege('authenticated','intracom.delete_threads(uuid,uuid,uuid,uuid,bigint,text,jsonb)','execute');
end $$;
