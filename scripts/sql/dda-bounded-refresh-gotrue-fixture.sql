-- Disposable GoTrue/PostgREST acceptance prerequisites only.
-- GoTrue owns auth.users and auth.sessions. Never replace or seed those tables.
create schema private;
create schema agt;
create table agt.workspace(id uuid primary key);
create table agt.department(code text primary key,name text not null,parent_code text references agt.department(code));
create table agt.person(workspace_id uuid references agt.workspace(id),user_id uuid,department_code text not null references agt.department(code),
 display_name text not null,identity_kind text not null,primary key(workspace_id,user_id));
insert into agt.workspace values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into agt.department values('ops','Operations',null);
create table public.profiles(id uuid primary key,display_name text,status text not null);
create table public.workspace_members(workspace_id uuid,user_id uuid,active boolean not null,created_at timestamptz not null default now(),
 primary key(workspace_id,user_id));
create table private.ws01_lifecycle_flags(id boolean primary key,selection_enabled boolean not null);
insert into private.ws01_lifecycle_flags values(true,true);
create table private.ws01_session_choices(session_id uuid primary key,actor_id uuid not null,workspace_id uuid not null);
create table public.apsyntra_workspace_module_roles(workspace_id uuid,user_id uuid,module_id text,role text not null,enabled boolean not null,
 primary key(workspace_id,user_id,module_id));
-- Supabase Auth's JWT helpers read the authenticated PostgREST claims.
create or replace function auth.jwt() returns jsonb language sql stable set search_path='' as $jwt$
 select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$jwt$;
create or replace function auth.uid() returns uuid language sql stable set search_path='' as $uid$
 select nullif(auth.jwt()->>'sub','')::uuid
$uid$;
-- A sentinel prevents the HTTP harness from running its synthetic fixture SQL
-- on any other database, even if invoked with a wrong local connection.
create table private.dda_signed_disposable_fixture(marker text primary key);
insert into private.dda_signed_disposable_fixture values('dda-bounded-refresh-gotrue-only');
