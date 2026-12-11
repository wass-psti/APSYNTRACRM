\set ON_ERROR_STOP on

-- This fixture runs after the existing signed RPC and thread-management fixtures.
-- It uses disposable users, sessions and threads only.

-- Previous SQL contract suites leave synthetic discussions in this fixed test workspace.
-- Clear only the disposable discussion graph so exact queue counts remain isolated.
truncate table intracom.thread cascade;

-- The disposable PostgreSQL image does not ship pg_cron. This fixture
-- supplies the scheduler registration surface so the migration must prove that it
-- installs exactly one active job rather than silently skipping scheduling.
create schema if not exists cron;
create table cron.job (
  jobid bigint generated always as identity primary key,
  jobname text not null,
  username name not null default current_user,
  schedule text not null,
  command text not null,
  active boolean not null default true,
  unique(jobname,username)
);
create function cron.schedule(job_name text, job_schedule text, job_command text)
returns bigint language plpgsql as $function$
declare v_jobid bigint;
begin
  insert into cron.job(jobname,username,schedule,command,active)
  values(job_name,current_user,job_schedule,job_command,true)
  returning jobid into v_jobid;
  return v_jobid;
end
$function$;

-- Same-name jobs owned by another database user are independent under
-- pg_cron's (jobname, username) unique key and must not block this migration.
insert into cron.job(jobname,username,schedule,command,active)
values(
  'intracom-daily-toolbox-briefing',
  'toolbox_other_owner',
  '0 0 * * *',
  'select 1',
  true
);

insert into public.profiles(id,display_name,status)
values
 ('00000000-0000-4000-8000-000000000016','Fixture IT','active'),
 ('00000000-0000-4000-8000-000000000030','Fixture Brendaline','active'),
 ('00000000-0000-4000-8000-000000000031','Fixture HR recipient','active');
insert into public.workspace_members(workspace_id,user_id,active)
values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000016',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000031',true);
insert into dda.department(workspace_id,id,name,parent_id)
values
 ('00000000-0000-4000-8000-000000000001','IT','Information Technology',null),
 ('00000000-0000-4000-8000-000000000001','HR','Human Resources',null),
 ('00000000-0000-4000-8000-000000000001','GA','General Administration',null)
on conflict (workspace_id,id) do update set name=excluded.name,parent_id=excluded.parent_id;
insert into dda.person(workspace_id,id,name,department_id,company)
values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000016','Fixture IT','IT','WASS'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030','Fixture Brendaline','HR','WASS'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000031','Fixture HR recipient','HR','WASS')
on conflict (workspace_id,id) do update
set name=excluded.name,department_id=excluded.department_id,company=excluded.company;

-- The directory reconciliation fixture uses this same-name identity to verify
-- General Administration mapping precedence. Reconcile it to HR for this
-- separate Daily Toolbox membership scenario; the second same-name identity
-- remains an unselected HR duplicate.
update private.tt_employee_departments
set department='HR'
where workspace_id='00000000-0000-4000-8000-000000000001'
  and user_id='00000000-0000-4000-8000-000000000023';

insert into auth.sessions(id,user_id,not_after)
values ('00000000-0000-4000-8000-000000000304','00000000-0000-4000-8000-000000000016',null);
insert into auth.sessions(id,user_id,not_after)
values ('00000000-0000-4000-8000-000000000303','00000000-0000-4000-8000-000000000013',null)
on conflict (id) do update set user_id=excluded.user_id,not_after=null;

-- User 013 is a fixture-only HR publisher used to seed the sample HR thread.
-- The three selected recipients below receive read-only HR membership.
insert into intracom.department_grant(workspace_id,user_id,department_id,can_post,can_moderate)
values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','HR',true,true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000023','HR',false,false),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030','HR',false,false),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000031','HR',false,false),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','GA',true,false)
on conflict (workspace_id,user_id,department_id) do update
set can_post=excluded.can_post,can_moderate=excluded.can_moderate;

do $hr_membership_contract$
declare w uuid:='00000000-0000-4000-8000-000000000001';
begin
  assert intracom.can_read(w,'00000000-0000-4000-8000-000000000023','HR');
  assert intracom.can_read(w,'00000000-0000-4000-8000-000000000030','HR');
  assert intracom.can_read(w,'00000000-0000-4000-8000-000000000031','HR');
  assert not intracom.can_read(w,'00000000-0000-4000-8000-000000000024','HR');
  assert not intracom.can_read(w,'00000000-0000-4000-8000-000000000016','HR');
  assert (
    select count(*)=3 and bool_and(not can_post and not can_moderate)
    from intracom.department_grant
    where workspace_id=w and department_id='HR'
      and user_id in (
        '00000000-0000-4000-8000-000000000023',
        '00000000-0000-4000-8000-000000000030',
        '00000000-0000-4000-8000-000000000031'
      )
  );
  assert not exists (
    select 1 from intracom.department_grant
    where workspace_id=w and department_id='HR'
      and user_id='00000000-0000-4000-8000-000000000016'
  );
end
$hr_membership_contract$;

\ir ../../supabase/migration-candidates/intracom-toolbox-briefing.sql

do $contract$
begin
  assert not has_function_privilege('anon','public.intracom_toolbox_briefing_v1(uuid,text,text,uuid,boolean)','execute');
  assert has_function_privilege('authenticated','public.intracom_toolbox_briefing_v1(uuid,text,text,uuid,boolean)','execute');
  assert has_function_privilege('authenticated','public.intracom_toolbox_settings_save_v1(uuid,time,smallint[])','execute');
  assert not has_table_privilege('authenticated','intracom.toolbox_briefings','select');
  assert not has_table_privilege('authenticated','intracom.toolbox_settings','update');
  assert not has_function_privilege('authenticated','intracom.signed_toolbox_settings(uuid)','execute');
  assert not has_function_privilege('authenticated','intracom.run_toolbox_briefing_schedule(uuid,timestamptz)','execute');
  assert (
    select count(*)=1 and bool_and(active)
      from cron.job
      where jobname='intracom-daily-toolbox-briefing'
        and username=current_user
        and schedule='* * * * *'
        and command='select intracom.run_toolbox_briefing_schedule(''00000000-0000-4000-8000-000000000001''::uuid)'
  );
  assert (
    select count(*)=1
      and bool_and(schedule='0 0 * * *' and command='select 1' and active)
      from cron.job
      where jobname='intracom-daily-toolbox-briefing'
        and username='toolbox_other_owner'
  );
end
$contract$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000016',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000304',false);
do $it_settings$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  result jsonb;
begin
  result:=public.intracom_toolbox_briefing_v1(w,'group',null,null,false);
  assert result->'schedule'->>'timezone'='Asia/Manila';
  assert result->'schedule'->>'scheduleTime'='07:00';
  assert (result->'schedule'->>'canConfigure')::boolean;
  assert not (result->'schedule'->>'canReadHr')::boolean;
  result:=public.intracom_toolbox_settings_save_v1(w,'07:00',array[1,2,3,4,5]::smallint[]);
  assert result->>'contract'='intracom-toolbox-settings-v1';
  assert result->>'scheduleTime'='07:00';
  assert result->'workdays'=to_jsonb(array[1,2,3,4,5]::smallint[]);
end
$it_settings$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000023',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000323',false);
do $hr_settings$
declare w uuid:='00000000-0000-4000-8000-000000000001'; result jsonb;
begin
  result:=public.intracom_toolbox_briefing_v1(w,'group',null,null,false);
  assert (result->'schedule'->>'canReadHr')::boolean;
  assert not (result->'schedule'->>'canConfigure')::boolean;
  begin
    perform public.intracom_toolbox_settings_save_v1(w,'08:00',array[1,2,3,4,5]::smallint[]);
    raise exception 'HR schedule edit was accepted';
  exception when insufficient_privilege then null; end;
end
$hr_settings$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $group_settings$
declare w uuid:='00000000-0000-4000-8000-000000000001'; result jsonb;
begin
  result:=public.intracom_toolbox_briefing_v1(w,'group',null,null,false);
  assert not (result->'schedule'->>'canReadHr')::boolean;
  assert not (result->'schedule'->>'canConfigure')::boolean;
  begin
    perform public.intracom_toolbox_briefing_v1(w,'hr',null,null,false);
    raise exception 'Group member read the restricted HR briefing';
  exception when no_data_found then null; end;
end
$group_settings$;

-- Create representative group and HR discussions using the existing signed RPC.
do $create_threads$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  sales uuid:='00000000-0000-4000-8000-000000000011';
  t jsonb;
  open_id uuid;
  progress_id uuid;
  waiting_id uuid;
  old_closed_id uuid;
  recent_closed_id uuid;
  stable_id uuid;
  deleted_id uuid;
  ga_id uuid;
begin
  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Issue','title','Toolbox open fixture',
      'body','High priority unassigned fixture','priority','High','targetDate',current_date::text,
      'nextAction','Assign an owner'));
  open_id:=(t->>'threadId')::uuid;

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Request','title','Toolbox progress fixture',
      'body','In progress fixture','ownerId',sales,'targetDate',current_date::text));
  progress_id:=(t->>'threadId')::uuid;
  t:=public.intracom_submit_v1(w,gen_random_uuid(),progress_id,1,'update',
    jsonb_build_object('status','In Progress','ownerId',sales,'targetDate',current_date::text,
      'nextAction','Confirm the delivery status'));

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Issue','title','Toolbox waiting fixture',
      'body','Waiting for external input','ownerId',sales));
  waiting_id:=(t->>'threadId')::uuid;
  t:=public.intracom_submit_v1(w,gen_random_uuid(),waiting_id,1,'update',
    jsonb_build_object('status','Waiting for Input','ownerId',sales,'waitingOn','Supplier',
      'waitingFor','Updated quotation','nextAction','Follow up with supplier'));

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Issue','title','Toolbox old closed fixture',
      'body','Older closed item','ownerId',sales));
  old_closed_id:=(t->>'threadId')::uuid;

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Issue','title','Toolbox recent closed fixture',
      'body','Will close after Friday snapshot','ownerId',sales));
  recent_closed_id:=(t->>'threadId')::uuid;

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Topic','title','Toolbox stable snapshot fixture',
      'body','Snapshot values must remain unchanged','ownerId',sales));
  stable_id:=(t->>'threadId')::uuid;

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Topic','title','Toolbox deleted fixture',
      'body','Must disappear from published rows','ownerId',sales));
  deleted_id:=(t->>'threadId')::uuid;

  t:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','GA','type','Topic','title','Toolbox GA fixture',
      'body','General Administration remains in group scope'));
  ga_id:=(t->>'threadId')::uuid;

  perform set_config('fixture.toolbox_open',open_id::text,false);
  perform set_config('fixture.toolbox_progress',progress_id::text,false);
  perform set_config('fixture.toolbox_waiting',waiting_id::text,false);
  perform set_config('fixture.toolbox_old_closed',old_closed_id::text,false);
  perform set_config('fixture.toolbox_recent_closed',recent_closed_id::text,false);
  perform set_config('fixture.toolbox_stable',stable_id::text,false);
  perform set_config('fixture.toolbox_deleted',deleted_id::text,false);
  perform set_config('fixture.toolbox_ga',ga_id::text,false);
end
$create_threads$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
do $close_old$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.toolbox_old_closed')::uuid;
begin
  perform public.intracom_submit_v1(w,gen_random_uuid(),t,1,'close',
    '{"outcome":"Resolved","summary":"Older resolved item"}');
end
$close_old$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000013',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000303',false);
do $create_hr$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  result jsonb;
begin
  result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    '{"departmentId":"HR","type":"Topic","title":"HR toolbox fixture","body":"Private HR briefing fixture"}');
  perform set_config('fixture.toolbox_hr',result->>'threadId',false);
end
$create_hr$;

reset role;

do $date_setup$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  today date:=(clock_timestamp() at time zone 'Asia/Manila')::date;
  friday date;
  monday date;
  friday_at timestamptz;
  monday_at timestamptz;
  tuesday_at timestamptz;
begin
  friday:=today-((extract(isodow from today)::integer+2)%7);
  if friday>=today then friday:=friday-7; end if;
  monday:=friday+3;
  friday_at:=(friday+time '07:05') at time zone 'Asia/Manila';
  monday_at:=(monday+time '07:05') at time zone 'Asia/Manila';
  tuesday_at:=(monday+1+time '07:05') at time zone 'Asia/Manila';

  perform set_config('fixture.toolbox_friday',friday::text,false);
  perform set_config('fixture.toolbox_monday',monday::text,false);
  perform set_config('fixture.toolbox_friday_at',friday_at::text,false);
  perform set_config('fixture.toolbox_monday_at',monday_at::text,false);
  perform set_config('fixture.toolbox_tuesday_at',tuesday_at::text,false);

  update intracom.thread
  set created_at=friday_at-interval '1 day',
      last_activity=friday_at-interval '1 day',
      waiting_since=case when id=current_setting('fixture.toolbox_waiting')::uuid
        then friday_at-interval '1 day' else waiting_since end
  where id in (
    current_setting('fixture.toolbox_open')::uuid,
    current_setting('fixture.toolbox_progress')::uuid,
    current_setting('fixture.toolbox_waiting')::uuid,
    current_setting('fixture.toolbox_old_closed')::uuid,
    current_setting('fixture.toolbox_recent_closed')::uuid,
    current_setting('fixture.toolbox_stable')::uuid,
    current_setting('fixture.toolbox_deleted')::uuid,
    current_setting('fixture.toolbox_ga')::uuid,
    current_setting('fixture.toolbox_hr')::uuid
  );

  update intracom.resolution
  set closed_at=friday_at-interval '2 days'
  where thread_id=current_setting('fixture.toolbox_old_closed')::uuid;
end
$date_setup$;

do $friday_schedule$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  before_time jsonb;
  result jsonb;
  friday_at timestamptz:=current_setting('fixture.toolbox_friday_at')::timestamptz;
begin
  before_time:=intracom.run_toolbox_briefing_schedule(w,friday_at-interval '10 minutes');
  assert before_time->>'status'='not-due';
  result:=intracom.run_toolbox_briefing_schedule(w,friday_at);
  assert result->>'status'='processed';
  assert result->'group'->>'status'='published';
  assert result->'hr'->>'status'='published';
  assert (select previous_briefing_at=(
    current_setting('fixture.toolbox_friday')::date::timestamp at time zone 'Asia/Manila'
  ) from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=current_setting('fixture.toolbox_friday')::date
      and audience='group');
end
$friday_schedule$;

-- Close a group thread between the Friday and Monday briefing windows.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
do $close_recent$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.toolbox_recent_closed')::uuid;
  result jsonb;
begin
  result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'close',
    '{"outcome":"Resolved","summary":"Closed after the Friday briefing"}');
end
$close_recent$;
reset role;

update intracom.resolution
set closed_at=(
  (current_setting('fixture.toolbox_friday')::date+1)+time '12:00'
) at time zone 'Asia/Manila'
where thread_id=current_setting('fixture.toolbox_recent_closed')::uuid;

do $monday_schedule$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  result jsonb;
  monday_at timestamptz:=current_setting('fixture.toolbox_monday_at')::timestamptz;
  v_payload jsonb;
  closed_ids text[];
begin
  result:=intracom.run_toolbox_briefing_schedule(w,monday_at);
  assert result->>'status'='processed';
  assert result->'group'->>'status'='published';
  assert result->'hr'->>'status'='published';

  select b.payload into v_payload from intracom.toolbox_briefings b
  where b.workspace_id=w and b.briefing_date=current_setting('fixture.toolbox_monday')::date
    and b.audience='group';
  assert v_payload->'counts'->>'Open'='4';
  assert v_payload->'counts'->>'In Progress'='1';
  assert v_payload->'counts'->>'Waiting for Input'='1';
  assert v_payload->'counts'->>'Closed'='2';
  assert jsonb_array_length(v_payload->'rows')=8;

  assert (select previous_briefing_at=published_at from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=current_setting('fixture.toolbox_monday')::date
      and audience='group') is false;
  assert (select previous_briefing_at=(
    select published_at from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=current_setting('fixture.toolbox_friday')::date
      and audience='group'
  ) from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=current_setting('fixture.toolbox_monday')::date
      and audience='group');

  select array_agg(item->>'id' order by ordinality)
  into closed_ids
  from jsonb_array_elements(v_payload->'rows') with ordinality as rows(item,ordinality)
  where item->>'status'='Closed';
  assert closed_ids[1]=current_setting('fixture.toolbox_recent_closed');
  assert closed_ids[2]=current_setting('fixture.toolbox_old_closed');
  assert (select (item->>'recentlyClosed')::boolean
    from jsonb_array_elements(v_payload->'rows') item
    where item->>'id'=current_setting('fixture.toolbox_recent_closed'));
  assert not (select (item->>'recentlyClosed')::boolean
    from jsonb_array_elements(v_payload->'rows') item
    where item->>'id'=current_setting('fixture.toolbox_old_closed'));
  assert exists(select 1 from jsonb_array_elements(v_payload->'rows') item
    where item->>'id'=current_setting('fixture.toolbox_ga'));
  assert not exists(select 1 from jsonb_array_elements(v_payload->'rows') item
    where item->>'id'=current_setting('fixture.toolbox_hr'));

  result:=intracom.run_toolbox_briefing_schedule(w,monday_at+interval '1 minute');
  assert result->'group'->>'status'='already-published';
  assert (select count(*)=1 from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=current_setting('fixture.toolbox_monday')::date
      and audience='group');
end
$monday_schedule$;

-- The live thread can change after publication, while the saved snapshot remains stable.
-- Preserve the existing owner; this check changes status, not moderator-only assignment.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $mutate_after_snapshot$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.toolbox_stable')::uuid;
  result jsonb;
begin
  result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'update',
    jsonb_build_object('status','In Progress','nextAction','Updated after publication'));

  t:=current_setting('fixture.toolbox_deleted')::uuid;
  result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'delete','{}');
  assert result->'deletedThreadIds'=jsonb_build_array(t);
end
$mutate_after_snapshot$;

do $snapshot_read$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  result jsonb;
  stable_id text:=current_setting('fixture.toolbox_stable');
  deleted_id text:=current_setting('fixture.toolbox_deleted');
  sales_id uuid:='00000000-0000-4000-8000-000000000011';
  eng_id uuid:='00000000-0000-4000-8000-000000000012';
begin
  result:=public.intracom_toolbox_briefing_v1(w,'group',null,null,false);
  assert result->'counts'->>'Open'='3';
  assert result->'counts'->>'In Progress'='1';
  assert not exists(select 1 from jsonb_array_elements(result->'rows') item
    where item->>'id'=deleted_id);
  assert exists(select 1 from jsonb_array_elements(result->'rows') item
    where item->>'id'=stable_id and item->>'status'='Open');
  assert (select count(*) from jsonb_array_elements(result->'rows'))=
    (select sum((result->'counts'->>status)::integer)
      from unnest(array['Open','In Progress','Waiting for Input','Closed']) as statuses(status));

  result:=public.intracom_toolbox_briefing_v1(w,'group','SALES',sales_id,false);
  assert exists(select 1 from jsonb_array_elements(result->'rows') item
    where item->>'id'=stable_id);
  result:=public.intracom_toolbox_briefing_v1(w,'group','SALES',eng_id,false);
  assert not exists(select 1 from jsonb_array_elements(result->'rows') item
    where item->>'id'=stable_id);

  result:=public.intracom_detail_v1(w,stable_id::uuid);
  assert result->'thread'->>'status'='In Progress';
end
$snapshot_read$;

-- A selected read-only HR recipient can read the separate HR briefing.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000023',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000323',false);
do $hr_read$
declare w uuid:='00000000-0000-4000-8000-000000000001'; result jsonb;
begin
  result:=public.intracom_toolbox_briefing_v1(w,'hr',null,null,false);
  assert result->>'audience'='hr';
  assert jsonb_array_length(result->'rows')=1;
  assert result->'rows'->0->>'departmentId'='HR';
end
$hr_read$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000016',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000304',false);
do $it_hr_read$
declare w uuid:='00000000-0000-4000-8000-000000000001';
begin
  assert not exists (
    select 1 from intracom.department_grant
    where workspace_id=w and user_id='00000000-0000-4000-8000-000000000016'
      and department_id='HR'
  );
  begin
    perform public.intracom_toolbox_briefing_v1(w,'hr',null,null,false);
    raise exception 'Unselected IT user read the HR briefing';
  exception when no_data_found then null; end;
end
$it_hr_read$;
reset role;

-- Simulate a failed scheduled capture, expose it to IT, then retry late without a duplicate.
update intracom.toolbox_settings
set schedule_time=time '00:00',workdays=array[1,2,3,4,5,6,7]::smallint[]
where workspace_id='00000000-0000-4000-8000-000000000001';

create or replace function intracom.display_reference(n bigint) returns text
language plpgsql immutable security invoker set search_path=''
as $function$
begin
  raise exception 'fixture snapshot failure';
end
$function$;

do $failure$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  failure_at timestamptz:=((
    (clock_timestamp() at time zone 'Asia/Manila')::date+time '12:00'
  ) at time zone 'Asia/Manila');
  result jsonb;
begin
  perform set_config('fixture.toolbox_failure_at',failure_at::text,false);
  result:=intracom.run_toolbox_briefing_schedule(w,failure_at);
  assert result->>'status'='partial';
  assert result->'group'->>'status'='failed';
  assert result->'hr'->>'status'='failed';
  assert (select last_error is not null from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=(failure_at at time zone 'Asia/Manila')::date
      and audience='group');
end
$failure$;

create or replace function intracom.display_reference(n bigint) returns text
language sql immutable security invoker set search_path=''
as $function$
  select 'IC-'||lpad(n::text,greatest(4,length(n::text)),'0')
$function$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000016',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000304',false);
do $it_failure_alert$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  result jsonb;
begin
  result:=public.intracom_toolbox_briefing_v1(w,'group',null,null,false);
  assert result->>'lastError'='fixture snapshot failure';
  assert result->>'lastAttemptAt' is not null;
end
$it_failure_alert$;
reset role;

do $retry$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  failure_at timestamptz:=current_setting('fixture.toolbox_failure_at')::timestamptz;
  result jsonb;
  retry_at timestamptz:=failure_at+interval '10 minutes';
  retry_date date:=(failure_at at time zone 'Asia/Manila')::date;
begin
  result:=intracom.run_toolbox_briefing_schedule(w,retry_at);
  assert result->>'status'='processed';
  assert result->'group'->>'status'='published';
  assert result->'hr'->>'status'='published';
  assert (select as_of=retry_at and attempt_count=2
    from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=retry_date and audience='group');
  assert (select count(*)=1 from intracom.toolbox_briefings
    where workspace_id=w and briefing_date=retry_date and audience='group');
  result:=intracom.run_toolbox_briefing_schedule(w,retry_at+interval '1 minute');
  assert result->'group'->>'status'='already-published';
end
$retry$;

\echo INTRACOM_TOOLBOX_BRIEFING_FIXTURE_PASS
