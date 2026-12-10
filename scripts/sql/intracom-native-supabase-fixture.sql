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
  where m.user_id=u and m.active
  limit 1
$$;
