create schema if not exists private;
create schema if not exists dda;

create table if not exists public.profiles (
  id uuid primary key,
  display_name text,
  status text not null
);

create table if not exists public.workspaces (
  id uuid primary key
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id),
  user_id uuid not null references public.profiles(id),
  active boolean not null,
  primary key(workspace_id,user_id)
);

create table if not exists dda.department (
  workspace_id uuid not null,
  id text not null,
  name text not null,
  parent_id text,
  primary key(workspace_id,id)
);

create table if not exists dda.person (
  workspace_id uuid not null,
  id uuid not null,
  name text not null,
  department_id text,
  company text not null,
  primary key(workspace_id,id),
  foreign key(workspace_id,department_id)
    references dda.department(workspace_id,id)
);

create or replace function private.wm_board_config_session_active()
returns boolean
language sql stable security definer set search_path=''
as $$
  select exists(
    select 1
    from auth.sessions s
    where s.user_id=auth.uid()
      and s.id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid
      and (s.not_after is null or s.not_after>now())
  )
$$;

create or replace function public.current_workspace_id(u uuid)
returns uuid
language sql stable security definer set search_path=''
as $$
  select m.workspace_id
  from public.workspace_members m
  where m.user_id=u and u=auth.uid() and m.active
  limit 1
$$;

-- Disposable equivalent of the existing private chatroom user-topic policy.
-- This policy exists only inside the isolated Supabase test stack.
alter table realtime.messages enable row level security;
grant usage on schema realtime to authenticated;
grant select on realtime.messages to authenticated;

create or replace function public.intracom_realtime_topic_access(p_topic text)
returns boolean
language sql stable security definer set search_path=''
as $$
  select
    p_topic is not distinct from ('chatroom:user:' || auth.uid()::text)
    and private.wm_board_config_session_active()
    and exists (
      select 1
      from public.workspace_members m
      where m.user_id=auth.uid() and m.active
    )
$$;

drop policy if exists intracom_realtime_receive on realtime.messages;
create policy intracom_realtime_receive on realtime.messages
  for select to authenticated
  using (
    extension='broadcast'
    and public.intracom_realtime_topic_access(realtime.topic())
  );
