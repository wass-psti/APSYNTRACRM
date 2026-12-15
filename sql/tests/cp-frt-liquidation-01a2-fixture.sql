-- DISPOSABLE ONLY: exact request attachment table and registration routine from existing source.
CREATE SCHEMA storage;
CREATE TABLE storage.objects (bucket_id text NOT NULL,name text NOT NULL,owner_id text,metadata jsonb,PRIMARY KEY(bucket_id,name));
create table if not exists public.frt_attachments (
  id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces(id) on delete cascade,
  fund_request_id uuid not null references public.frt_requests(id) on delete cascade, uploaded_by uuid not null references auth.users(id),
  object_path text not null unique, file_name text not null, mime_type text not null, file_size bigint not null check(file_size>=0),
  category text not null default 'supporting_document', created_at timestamptz not null default now()
);
create or replace function public.frt_register_attachment(p_workspace_id uuid,p_request_id uuid,p_object_path text,p_file_name text,p_mime_type text,p_file_size bigint,p_category text default 'supporting_document') returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare r public.frt_requests; a public.frt_attachments; role text; begin
 role:=private.frt_current_role(p_workspace_id); if role is null then raise exception 'Active Fund Released Tracker membership is required'; end if;
 select * into r from public.frt_requests where workspace_id=p_workspace_id and id=p_request_id and archived_at is null;
 if r.id is null then raise exception 'Request not found'; end if;
 if role='REQUESTOR' and r.requestor_id<>auth.uid() then raise exception 'Requestors may upload files only to their own requests'; end if;
 if p_file_size<0 or p_file_size>15728640 then raise exception 'File exceeds the 15 MB upload limit'; end if;
 insert into public.frt_attachments(workspace_id,fund_request_id,uploaded_by,object_path,file_name,mime_type,file_size,category) values(p_workspace_id,p_request_id,auth.uid(),p_object_path,p_file_name,coalesce(nullif(p_mime_type,''),'application/octet-stream'),p_file_size,coalesce(nullif(p_category,''),'supporting_document')) returning * into a;
 insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) values(p_workspace_id,p_request_id,auth.uid(),'ATTACHMENT_UPLOADED',jsonb_build_object('file',p_file_name,'category',p_category));
 return jsonb_build_object('id',a.id,'file_name',a.file_name);
end $$;

