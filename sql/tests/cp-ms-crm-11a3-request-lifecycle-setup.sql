\set ON_ERROR_STOP on
create extension if not exists pgcrypto;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema if not exists auth;
create schema if not exists storage;
create table public.workspaces(id uuid primary key);
create table public.profiles(
 id uuid primary key,status text not null,display_name text,email text,platform_role text
);
create table public.workspace_members(
 workspace_id uuid not null,user_id uuid not null,active boolean not null,
 primary key(workspace_id,user_id)
);
create table storage.buckets(
 id text primary key,name text not null,public boolean not null,
 file_size_limit bigint,allowed_mime_types text[]
);
create table storage.objects(
 id bigint generated always as identity primary key,bucket_id text not null,name text not null
);
create or replace function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('test.actor',true),'')::uuid
$$;
insert into public.workspaces(id) values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.profiles(id,status,display_name,email,platform_role) values
 ('11111111-1111-4111-8111-111111111111','active','Fixture Administrator','admin@example.invalid','administrator'),
 ('22222222-2222-4222-8222-222222222222','active','Fixture Requestor','requestor@example.invalid','employee'),
 ('33333333-3333-4333-8333-333333333333','active','Fixture Approver','approver@example.invalid','employee'),
 ('44444444-4444-4444-8444-444444444444','active','Fixture Warehouse','warehouse@example.invalid','employee'),
 ('55555555-5555-4555-8555-555555555555','active','Fixture Viewer','viewer@example.invalid','employee');
insert into public.workspace_members(workspace_id,user_id,active)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',id,true from public.profiles;
