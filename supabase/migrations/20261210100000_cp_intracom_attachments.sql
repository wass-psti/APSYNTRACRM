-- CP-INTRACOM-ATTACHMENTS-01 — native thread attachments.
-- Additive to existing INTRACOM threads and signed CRM session contracts.
-- One private object per attachment; metadata is registered only after Storage
-- confirms the uploaded object's owner, size and MIME metadata.

begin;

do $preflight$
begin
  if to_regclass('intracom.attachment') is not null then
    raise exception 'INTRACOM attachment metadata already exists; do not replay this migration'
      using errcode='55000';
  end if;
  if exists (select 1 from storage.buckets where id='intracom-attachments') then
    raise exception 'INTRACOM attachment bucket already exists; reconcile before migration'
      using errcode='55000';
  end if;
  if to_regprocedure('intracom.require_actor(uuid)') is null
      or to_regprocedure('intracom.can_read(uuid,uuid,text)') is null
      or to_regprocedure('intracom.can_post(uuid,uuid,text)') is null
      or to_regprocedure('intracom.signed_detail(uuid,uuid)') is null then
    raise exception 'The existing signed INTRACOM repository contract is required'
      using errcode='55000';
  end if;
end
$preflight$;

create table intracom.attachment (
  workspace_id uuid not null,
  id uuid not null,
  thread_id uuid not null,
  uploaded_by uuid not null,
  file_name text not null check (
    char_length(file_name) between 1 and 250
    and btrim(file_name)<>''
    and file_name not in ('.','..')
    and file_name !~ '[[:cntrl:]/]'
    and strpos(file_name,chr(92))=0
  ),
  content_type text not null check (
    char_length(content_type) between 1 and 200
    and content_type=lower(btrim(content_type))
    and content_type ~ '^[a-z0-9.+_-]+/[a-z0-9.+_-]+$'
  ),
  size_bytes bigint not null check (size_bytes between 1 and 20971520),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  object_path text not null unique,
  created_at timestamptz not null default now(),
  primary key (workspace_id,id),
  foreign key (workspace_id,thread_id)
    references intracom.thread(workspace_id,id)
);
create index intracom_attachment_thread_created
  on intracom.attachment(workspace_id,thread_id,created_at,id);

alter table intracom.attachment enable row level security;
revoke all on intracom.attachment from public,anon,authenticated,service_role;

-- Dedicated private bucket. Existing Chatroom and other application buckets
-- and their policies remain unchanged.
insert into storage.buckets(id,name,public,file_size_limit)
values ('intracom-attachments','intracom-attachments',false,20971520);

create function public.intracom_attachment_storage_allowed(
  p_path text,
  p_operation text
)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $$
declare
  parts text[] := string_to_array(coalesce(p_path,''),'/');
  w uuid;
  t uuid;
  owner_user uuid;
  attachment_id uuid;
  actor uuid;
  department text;
  thread_status text;
  registered boolean;
begin
  if cardinality(parts) is distinct from 4
      or p_operation is null
      or p_operation not in ('upload','read','discard') then
    return false;
  end if;

  w:=parts[1]::uuid;
  t:=parts[2]::uuid;
  owner_user:=parts[3]::uuid;
  attachment_id:=parts[4]::uuid;
  if p_path is distinct from concat_ws('/',w,t,owner_user,attachment_id) then
    return false;
  end if;

  actor:=intracom.require_actor(w);
  select x.department_id,x.status into department,thread_status
  from intracom.thread x
  where x.workspace_id=w and x.id=t;
  if not found then return false; end if;

  select exists(
    select 1 from intracom.attachment a
    where a.workspace_id=w and a.thread_id=t and a.id=attachment_id
      and a.uploaded_by=owner_user and a.object_path=p_path
  ) into registered;

  if p_operation='upload' then
    return actor=owner_user
      and thread_status<>'Closed'
      and intracom.can_post(w,actor,department)
      and not registered;
  end if;

  if p_operation='discard' then
    -- Only an uploader may remove an object that has not been attached to a
    -- committed thread. Registered attachments are immutable in this release.
    return actor=owner_user
      and intracom.can_read(w,actor,department)
      and not registered;
  end if;

  -- Readers may retrieve registered attachments. The uploader may also read
  -- their own unregistered object to reconcile an interrupted upload.
  return (
    registered and intracom.can_read(w,actor,department)
  ) or (
    not registered and actor=owner_user and intracom.can_read(w,actor,department)
  );
exception
  when others then
    return false;
end
$$;

revoke all on function public.intracom_attachment_storage_allowed(text,text)
  from public,anon;
grant execute on function public.intracom_attachment_storage_allowed(text,text)
  to authenticated;

create policy intracom_attachment_insert
on storage.objects for insert to authenticated
with check (
  bucket_id='intracom-attachments'
  and public.intracom_attachment_storage_allowed(name,'upload')
);
create policy intracom_attachment_insert_guard
on storage.objects as restrictive for insert to authenticated
with check (
  bucket_id is distinct from 'intracom-attachments'
  or (
    owner_id=auth.uid()::text
    and public.intracom_attachment_storage_allowed(name,'upload')
  )
);
create policy intracom_attachment_read
on storage.objects for select to authenticated
using (
  bucket_id='intracom-attachments'
  and public.intracom_attachment_storage_allowed(name,'read')
);
create policy intracom_attachment_read_guard
on storage.objects as restrictive for select to authenticated
using (
  bucket_id is distinct from 'intracom-attachments'
  or (
    storage.allow_any_operation(ARRAY[
      'object.get_authenticated',
      'object.get_authenticated_info',
      'object.delete',
      'object.delete_many'
    ])
    and public.intracom_attachment_storage_allowed(name,'read')
  )
);
create policy intracom_attachment_update_guard
on storage.objects as restrictive for update to authenticated
using (bucket_id is distinct from 'intracom-attachments')
with check (bucket_id is distinct from 'intracom-attachments');
create policy intracom_attachment_discard
on storage.objects for delete to authenticated
using (
  bucket_id='intracom-attachments'
  and public.intracom_attachment_storage_allowed(name,'discard')
);
create policy intracom_attachment_discard_guard
on storage.objects as restrictive for delete to authenticated
using (
  bucket_id is distinct from 'intracom-attachments'
  or (
    owner_id=auth.uid()::text
    and public.intracom_attachment_storage_allowed(name,'discard')
  )
);
create policy intracom_attachment_anonymous_guard
on storage.objects as restrictive for all to anon
using (bucket_id is distinct from 'intracom-attachments')
with check (bucket_id is distinct from 'intracom-attachments');

create function intracom.signed_attachment_list(w uuid,t uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $$
declare
  actor uuid:=intracom.require_actor(w);
  rows jsonb;
begin
  perform intracom.signed_detail(w,t);
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',a.id,
    'threadId',a.thread_id,
    'uploadedBy',a.uploaded_by,
    'fileName',a.file_name,
    'contentType',a.content_type,
    'sizeBytes',a.size_bytes,
    'sha256',a.sha256,
    'objectPath',a.object_path,
    'createdAt',a.created_at
  ) order by a.created_at,a.id),'[]'::jsonb)
  into rows
  from intracom.attachment a
  where a.workspace_id=w and a.thread_id=t;
  return jsonb_build_object(
    'contract','intracom-attachment-list-v1',
    'workspaceId',w,
    'threadId',t,
    'attachments',rows
  );
end
$$;

create function intracom.signed_attachment_register(
  w uuid,
  t uuid,
  a uuid,
  file_name text,
  content_type text,
  size_bytes bigint,
  checksum text,
  object_path text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $$
declare
  actor uuid:=intracom.require_actor(w);
  department text;
  thread_status text;
  stored storage.objects%rowtype;
  saved intracom.attachment%rowtype;
begin
  if a is null
      or file_name is null
      or char_length(file_name) not between 1 and 250
      or btrim(file_name)=''
      or file_name in ('.','..')
      or file_name ~ '[[:cntrl:]/]'
      or strpos(file_name,chr(92))>0
      or content_type is null
      or char_length(content_type) not between 1 and 200
      or content_type<>lower(btrim(content_type))
      or content_type !~ '^[a-z0-9.+_-]+/[a-z0-9.+_-]+$'
      or size_bytes is null
      or size_bytes not between 1 and 20971520
      or checksum is null
      or checksum !~ '^[0-9a-f]{64}$'
      or object_path is distinct from concat_ws('/',w,t,actor,a) then
    raise exception 'Invalid INTRACOM attachment metadata'
      using errcode='22023';
  end if;

  select x.department_id,x.status into department,thread_status
  from intracom.thread x
  where x.workspace_id=w and x.id=t
  for key share;
  if not found or thread_status='Closed'
      or not intracom.can_post(w,actor,department) then
    raise exception 'A posting-enabled workspace is required to attach a file'
      using errcode='42501';
  end if;

  select * into stored
  from storage.objects o
  where o.bucket_id='intracom-attachments'
    and o.name=object_path
    and o.owner_id=actor::text
    and o.metadata->>'size'=size_bytes::text
    and lower(split_part(o.metadata->>'mimetype',';',1))=content_type
  for update;
  if not found then
    raise exception 'A verified INTRACOM file upload is required'
      using errcode='22023';
  end if;

  insert into intracom.attachment(
    workspace_id,id,thread_id,uploaded_by,file_name,content_type,
    size_bytes,sha256,object_path
  ) values (
    w,a,t,actor,file_name,content_type,size_bytes,checksum,object_path
  )
  on conflict (workspace_id,id) do nothing;

  select * into saved
  from intracom.attachment x
  where x.workspace_id=w and x.id=a;
  if not found
      or saved.thread_id is distinct from t
      or saved.uploaded_by is distinct from actor
      or saved.file_name is distinct from file_name
      or saved.content_type is distinct from content_type
      or saved.size_bytes is distinct from size_bytes
      or saved.sha256 is distinct from checksum
      or saved.object_path is distinct from object_path then
    raise exception 'Attachment identifier already belongs to different file metadata'
      using errcode='23505';
  end if;

  return jsonb_build_object(
    'contract','intracom-attachment-register-v1',
    'workspaceId',w,
    'attachment',jsonb_build_object(
      'id',saved.id,
      'threadId',saved.thread_id,
      'uploadedBy',saved.uploaded_by,
      'fileName',saved.file_name,
      'contentType',saved.content_type,
      'sizeBytes',saved.size_bytes,
      'sha256',saved.sha256,
      'objectPath',saved.object_path,
      'createdAt',saved.created_at
    )
  );
end
$$;

create function public.intracom_attachment_list_v1(
  p_workspace_id uuid,
  p_thread_id uuid
)
returns jsonb
language sql
stable
security invoker
set search_path=''
as $$
  select intracom.signed_attachment_list(p_workspace_id,p_thread_id)
$$;

create function public.intracom_attachment_register_v1(
  p_workspace_id uuid,
  p_thread_id uuid,
  p_attachment_id uuid,
  p_file_name text,
  p_content_type text,
  p_size_bytes bigint,
  p_sha256 text,
  p_object_path text
)
returns jsonb
language sql
volatile
security invoker
set search_path=''
as $$
  select intracom.signed_attachment_register(
    p_workspace_id,p_thread_id,p_attachment_id,p_file_name,
    p_content_type,p_size_bytes,p_sha256,p_object_path
  )
$$;

revoke all on function intracom.signed_attachment_list(uuid,uuid),
  intracom.signed_attachment_register(uuid,uuid,uuid,text,text,bigint,text,text)
  from public,anon,authenticated,service_role;
revoke all on function public.intracom_attachment_list_v1(uuid,uuid),
  public.intracom_attachment_register_v1(uuid,uuid,uuid,text,text,bigint,text,text)
  from public,anon,authenticated,service_role;
grant execute on function intracom.signed_attachment_list(uuid,uuid),
  intracom.signed_attachment_register(uuid,uuid,uuid,text,text,bigint,text,text),
  public.intracom_attachment_list_v1(uuid,uuid),
  public.intracom_attachment_register_v1(uuid,uuid,uuid,text,text,bigint,text,text)
  to authenticated;

commit;
