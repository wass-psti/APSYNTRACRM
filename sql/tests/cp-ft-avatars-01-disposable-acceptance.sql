-- CP-FT-AVATARS-01 disposable acceptance. Run on an EMPTY scratch database only:
--   psql -v ON_ERROR_STOP=1 -f this-file   (after applying nothing else)
-- Creates stand-ins for auth.uid, the FuelTrack guard and module role, applies
-- the migration, then asserts the new fields, email redaction and grants.
\set ON_ERROR_STOP on
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
create table public.profiles(id uuid primary key, display_name text, email text);
create table public.fueltrack_v3_requests(id uuid primary key, workspace_id uuid, board_id uuid, kind text, state text, revision int,
  details jsonb, requested_by uuid, refueled_by uuid, refueled_at timestamptz, created_at timestamptz, updated_at timestamptz, completed_at timestamptz);
create table public.fueltrack_v3_audit_events(id bigserial primary key, workspace_id uuid, board_id uuid, request_id uuid, revision int,
  actor_id uuid, operation text, from_state text, to_state text, occurred_at timestamptz default now());
create function public.fueltrack_v3_guard(uuid, boolean, boolean) returns uuid language sql as $$ select '22222222-2222-4222-8222-222222222222'::uuid $$;
create function public.module_role_for(text, uuid) returns text language sql as $$ select 'Admin' $$;
insert into public.profiles values
 ('33333333-3333-4333-8333-333333333333','Owner Member','o@x.test'),
 ('44444444-4444-4444-8444-444444444444','pump@x.test','p@x.test');
insert into public.fueltrack_v3_requests values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','vehicle','refueling_done',3,
  '{"plate":"ABC 123"}','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444',now(),now()-interval '1 day',now(),null),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','container','submitted',1,
  '{"containerCount":2}','44444444-4444-4444-8444-444444444444',null,null,now(),now(),null);
insert into public.fueltrack_v3_audit_events(workspace_id,board_id,request_id,revision,actor_id,operation,from_state,to_state)
 values ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2,'33333333-3333-4333-8333-333333333333','approve','submitted','approved');
\ir ../../supabase/migrations/20261223120000_cp_ft_avatars_01_person_ids.sql
set test.uid = '33333333-3333-4333-8333-333333333333';
do $$
declare v jsonb := public.fueltrack_v3_shared_summary_read_v2('11111111-1111-4111-8111-111111111111');
        done jsonb; pending jsonb; e jsonb;
begin
  select r into done from jsonb_array_elements(v->'rows') r where r->>'state' = 'refueling_done';
  select r into pending from jsonb_array_elements(v->'rows') r where r->>'state' = 'submitted';
  assert done->>'requestor_id' = '33333333-3333-4333-8333-333333333333', 'requestor id returned';
  assert done->>'refueler_id' = '44444444-4444-4444-8444-444444444444', 'refueler id returned';
  assert done->>'refueler_name' = 'Member', 'email-like refueler name is redacted';
  assert done->>'refueled_at' is not null, 'refuel time returned';
  assert pending->'refueler_name' = 'null'::jsonb and pending->'refueler_id' = 'null'::jsonb, 'no refueler before refueling';
  assert pending->>'requestor_name' = 'Member', 'email-like requestor name is still redacted';
  assert (select count(*) from jsonb_object_keys(done)) = 14, 'exact shared row shape';
  e := public.fueltrack_v3_audit_read('11111111-1111-4111-8111-111111111111')->'events'->0;
  assert e->>'actor_id' = '33333333-3333-4333-8333-333333333333', 'audit actor id returned';
  assert not exists (select 1 from information_schema.routine_privileges
    where routine_name in ('fueltrack_v3_shared_summary_read_v2','fueltrack_v3_audit_read') and grantee in ('anon','PUBLIC')),
    'no anonymous or public execute';
  raise notice 'CP-FT-AVATARS-01 acceptance: PASS';
end $$;
