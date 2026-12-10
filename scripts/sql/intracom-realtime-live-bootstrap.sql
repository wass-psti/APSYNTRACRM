-- CP-INTRACOM-06A.3 disposable Supabase Realtime bootstrap.
-- This mirrors the existing Chatroom private-user topic contract for CI only.
-- It is never registered as a production migration.

create schema if not exists private;
create schema if not exists dda;

create table if not exists public.profiles (
  id uuid primary key,
  display_name text not null,
  status text not null
);
create table if not exists public.workspaces (
  id uuid primary key
);
create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id),
  user_id uuid not null references public.profiles(id),
  active boolean not null,
  primary key (workspace_id,user_id)
);
create table if not exists dda.department (
  workspace_id uuid not null,
  id text not null,
  name text not null,
  parent_id text,
  primary key (workspace_id,id)
);
create table if not exists dda.person (
  workspace_id uuid not null,
  id uuid not null,
  name text not null,
  department_id text,
  company text not null,
  primary key (workspace_id,id),
  foreign key (workspace_id,department_id)
    references dda.department(workspace_id,id)
);

create or replace function private.wm_board_config_session_active()
returns boolean
language sql stable security definer set search_path=''
as $$
  select exists (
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

-- Minimal DDA actor helper for the disposable copy of the existing
-- Chatroom private-topic policy.
create or replace function dda.require_actor(p_workspace uuid)
returns uuid
language plpgsql stable security definer set search_path=''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null
      or not coalesce(private.wm_board_config_session_active(),false)
      or public.current_workspace_id(actor) is distinct from p_workspace then
    raise exception 'Signed Work Management session required'
      using errcode='42501';
  end if;
  return actor;
end
$$;

create or replace function private.chatroom_active_account(p_workspace uuid,p_user uuid)
returns boolean
language sql stable set search_path=''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.workspace_members m on m.user_id=p.id
    where p.id=p_user and p.status='active'
      and m.workspace_id=p_workspace and m.active is true
  )
$$;

create or replace function private.chatroom_actor(p_workspace uuid)
returns uuid
language plpgsql stable set search_path=''
as $$
declare
  actor uuid;
begin
  if p_workspace is distinct from '00000000-0000-4000-8000-000000000001'::uuid then
    raise exception 'Chatroom requires Work Management' using errcode='42501';
  end if;
  actor := dda.require_actor(p_workspace);
  if not private.chatroom_active_account(p_workspace,actor) then
    raise exception 'Active CRM account required' using errcode='42501';
  end if;
  return actor;
end
$$;

-- Same per-user topic check and SELECT policy as the existing
-- CP-CHATROOM-01B production contract. Only the fixture helper is simplified.
create or replace function public.chatroom_realtime_topic_access(p_topic text)
returns boolean
language plpgsql stable security definer set search_path=''
as $$
declare
  actor uuid;
begin
  actor := private.chatroom_actor('00000000-0000-4000-8000-000000000001');
  return p_topic is not distinct from ('chatroom:user:' || actor::text);
exception when others then
  return false;
end
$$;

grant execute on function public.chatroom_realtime_topic_access(text) to authenticated;

alter table realtime.messages enable row level security;
drop policy if exists chatroom_realtime_receive on realtime.messages;
create policy chatroom_realtime_receive
on realtime.messages
for select to authenticated
using (
  extension='broadcast'
  and public.chatroom_realtime_topic_access(realtime.topic())
);

do $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null
      or to_regprocedure('realtime.topic()') is null then
    raise exception 'Supabase-managed Realtime functions are unavailable';
  end if;
  if not (
    select c.relrowsecurity
    from pg_class c
    where c.oid='realtime.messages'::regclass
  ) then
    raise exception 'Realtime message row security is not enabled';
  end if;
end
$$;
