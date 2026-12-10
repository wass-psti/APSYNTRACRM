-- Runs after the INTRACOM core, signed RPC, follow/read and inbox fixtures.
\set ON_ERROR_STOP on

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null,
  file_size_limit bigint
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  owner_id text,
  metadata jsonb not null default '{}',
  unique(bucket_id,name)
);
alter table storage.objects enable row level security;
create function storage.allow_any_operation(p_operations text[])
returns boolean language sql stable as $$ select true $$;
grant usage on schema storage to authenticated,anon;
grant select,insert,delete on storage.objects to authenticated;
grant select on storage.buckets to authenticated;
insert into auth.sessions(id,user_id,not_after) values
 ('00000000-0000-4000-8000-000000000304','00000000-0000-4000-8000-000000000015',null);

\ir ../../supabase/migration-candidates/intracom-attachments.sql

set role authenticated;

do $test$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  foreign_w uuid:='00000000-0000-4000-8000-000000000002';
  sales uuid:='00000000-0000-4000-8000-000000000011';
  foreign_user uuid:='00000000-0000-4000-8000-000000000015';
  t uuid;
  a uuid:='00000000-0000-4000-8000-000000000501';
  pending_id uuid:='00000000-0000-4000-8000-000000000502';
  object_path text;
  pending_path text;
  result jsonb;
  listed jsonb;
  count_before bigint;
begin
  assert (select public=false and file_size_limit=20971520
    from storage.buckets where id='intracom-attachments');
  assert (select relrowsecurity from pg_class where oid='intracom.attachment'::regclass);
  assert not has_table_privilege('authenticated','intracom.attachment','select');
  assert has_function_privilege('authenticated','public.intracom_attachment_list_v1(uuid,uuid)','execute');
  assert has_function_privilege('authenticated',
    'public.intracom_attachment_register_v1(uuid,uuid,uuid,text,text,bigint,text,text)','execute');
  assert not has_function_privilege('anon','public.intracom_attachment_list_v1(uuid,uuid)','execute');

  select id into t from intracom.thread
  where workspace_id=w and department_id='SALES' and status<>'Closed'
  order by created_at desc,id limit 1;
  assert t is not null;

  object_path:=concat_ws('/',w,t,sales,a);
  pending_path:=concat_ws('/',w,t,sales,pending_id);

  perform set_config('request.jwt.claim.sub',sales::text,true);
  perform set_config('request.jwt.claim.session_id',
    '00000000-0000-4000-8000-000000000301',true);

  insert into storage.objects(bucket_id,name,owner_id,metadata)
  values ('intracom-attachments',object_path,sales::text,
    jsonb_build_object('size','5','mimetype','application/pdf'));

  assert public.intracom_attachment_storage_allowed(object_path,'read');
  assert public.intracom_attachment_storage_allowed(object_path,'discard');
  result:=public.intracom_attachment_register_v1(
    w,t,a,'specification.pdf','application/pdf',5,
    repeat('a',64),object_path
  );
  assert result->>'contract'='intracom-attachment-register-v1';
  assert result->'attachment'->>'id'=a::text;
  assert result->'attachment'->>'sha256'=repeat('a',64);

  listed:=public.intracom_attachment_list_v1(w,t);
  assert listed->>'contract'='intracom-attachment-list-v1';
  assert listed->>'threadId'=t::text;
  assert jsonb_array_length(listed->'attachments')=1;
  assert listed->'attachments'->0->>'fileName'='specification.pdf';
  assert listed->'attachments'->0->>'objectPath'=object_path;

  -- Registration is idempotent for the exact same metadata.
  result:=public.intracom_attachment_register_v1(
    w,t,a,'specification.pdf','application/pdf',5,
    repeat('a',64),object_path
  );
  assert result->'attachment'->>'id'=a::text;

  -- A committed attachment cannot be discarded as an unregistered upload.
  select count(*) into count_before from storage.objects
  where bucket_id='intracom-attachments' and name=object_path;
  delete from storage.objects
  where bucket_id='intracom-attachments' and name=object_path;
  assert (select count(*)=count_before from storage.objects
    where bucket_id='intracom-attachments' and name=object_path);

  -- A second upload can be discarded if metadata registration never commits.
  insert into storage.objects(bucket_id,name,owner_id,metadata)
  values ('intracom-attachments',pending_path,sales::text,
    jsonb_build_object('size','3','mimetype','text/plain'));
  assert public.intracom_attachment_storage_allowed(pending_path,'upload');
  assert public.intracom_attachment_storage_allowed(pending_path,'read');
  delete from storage.objects
  where bucket_id='intracom-attachments' and name=pending_path;
  assert not exists(select 1 from storage.objects
    where bucket_id='intracom-attachments' and name=pending_path);

  -- Malformed paths and unsupported operations fail closed.
  assert not public.intracom_attachment_storage_allowed('not/a/uuid/path','read');
  assert not public.intracom_attachment_storage_allowed(object_path,'update');

  -- Invalid metadata is rejected before it can be associated with the object.
  begin
    perform public.intracom_attachment_register_v1(
      w,t,gen_random_uuid(),'../unsafe.pdf','application/pdf',5,
      repeat('b',64),object_path
    );
    raise exception 'Unsafe attachment filename was accepted';
  exception when invalid_parameter_value then null; end;

  perform set_config('request.jwt.claim.sub',foreign_user::text,true);
  perform set_config('request.jwt.claim.session_id',
    '00000000-0000-4000-8000-000000000304',true);
  assert not public.intracom_attachment_storage_allowed(object_path,'read');
  assert not public.intracom_attachment_storage_allowed(object_path,'upload');

  raise notice 'INTRACOM_ATTACHMENTS_SQL_PASS';
end
$test$;

reset role;
\echo INTRACOM_ATTACHMENTS_SQL_PASS
