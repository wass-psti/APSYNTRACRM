-- CP-INTRACOM-07A.1 - Daily Toolbox snapshots and scheduled morning briefing.
-- Additive feature built on the existing signed INTRACOM repository.
-- The single tenant job checks the configured Asia/Manila schedule every minute.

begin;

do $preflight$
begin
  if to_regclass('intracom.thread') is null
      or to_regclass('intracom.resolution') is null
      or to_regclass('intracom.directory_departments') is null
      or to_regclass('intracom.directory_people') is null then
    raise exception 'INTRACOM thread, resolution and directory foundations are required'
      using errcode='55000';
  end if;
  if to_regprocedure('intracom.require_actor(uuid)') is null
      or to_regprocedure('intracom.actor_snapshot(uuid,uuid)') is null
      or to_regprocedure('intracom.visible_departments(uuid,uuid)') is null
      or to_regprocedure('intracom.can_read(uuid,uuid,text)') is null
      or to_regprocedure('intracom.display_reference(bigint)') is null then
    raise exception 'Existing signed INTRACOM read functions are required'
      using errcode='55000';
  end if;
  if to_regclass('cron.job') is null
      or to_regprocedure('cron.schedule(text,text,text)') is null then
    raise exception 'The existing pg_cron scheduler is required for the Daily Toolbox'
      using errcode='55000';
  end if;
  if to_regclass('intracom.toolbox_briefings') is not null
      or to_regclass('intracom.toolbox_settings') is not null then
    raise exception 'CP-INTRACOM-07A.1 objects already exist; do not apply this migration twice'
      using errcode='55000';
  end if;
end
$preflight$;

create table intracom.toolbox_settings (
  workspace_id uuid primary key,
  timezone text not null default 'Asia/Manila' check (timezone='Asia/Manila'),
  schedule_time time not null default time '07:00',
  workdays smallint[] not null default array[1,2,3,4,5]::smallint[],
  enabled boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default clock_timestamp(),
  check (cardinality(workdays) between 1 and 7),
  check (workdays <@ array[1,2,3,4,5,6,7]::smallint[])
);

create table intracom.toolbox_briefings (
  workspace_id uuid not null,
  briefing_date date not null,
  audience text not null check (audience in ('group','hr')),
  status text not null check (status in ('failed','published')),
  as_of timestamptz,
  previous_briefing_at timestamptz,
  payload jsonb,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_attempt_at timestamptz not null,
  last_error text,
  published_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (workspace_id,briefing_date,audience),
  check (
    (status='published' and payload is not null and jsonb_typeof(payload)='object'
      and as_of is not null and published_at is not null)
    or
    (status='failed' and payload is null and published_at is null)
  )
);

create index intracom_toolbox_briefings_latest
  on intracom.toolbox_briefings (workspace_id,audience,briefing_date desc)
  where status='published';

alter table intracom.toolbox_settings enable row level security;
alter table intracom.toolbox_briefings enable row level security;
revoke all on intracom.toolbox_settings,intracom.toolbox_briefings
  from public,anon,authenticated,service_role;

insert into intracom.toolbox_settings (workspace_id)
values ('00000000-0000-4000-8000-000000000001'::uuid);

create function intracom.signed_toolbox_settings(p_workspace_id uuid)
returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_actor uuid:=intracom.require_actor(p_workspace_id);
  v_identity jsonb;
  v_settings intracom.toolbox_settings%rowtype;
begin
  v_identity:=intracom.actor_snapshot(p_workspace_id,v_actor);
  select * into strict v_settings
  from intracom.toolbox_settings
  where workspace_id=p_workspace_id;

  return jsonb_build_object(
    'contract','intracom-toolbox-settings-v1',
    'workspaceId',p_workspace_id,
    'timezone',v_settings.timezone,
    'scheduleTime',to_char(v_settings.schedule_time,'HH24:MI'),
    'workdays',to_jsonb(v_settings.workdays),
    'enabled',v_settings.enabled,
    'canConfigure',v_identity->>'departmentId'='IT',
    'canReadHr',intracom.can_read(p_workspace_id,v_actor,'HR')
  );
end
$function$;

create function intracom.signed_toolbox_settings_save(
  p_workspace_id uuid,
  p_schedule_time time,
  p_workdays smallint[]
)
returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_actor uuid:=intracom.require_actor(p_workspace_id);
  v_identity jsonb;
  v_workdays smallint[];
begin
  v_identity:=intracom.actor_snapshot(p_workspace_id,v_actor);
  if v_identity->>'departmentId' is distinct from 'IT' then
    raise exception 'IT department membership is required to configure the briefing schedule'
      using errcode='42501';
  end if;
  if p_schedule_time is null or p_workdays is null
      or cardinality(p_workdays) not between 1 and 7
      or array_position(p_workdays,null) is not null
      or exists(select 1 from unnest(p_workdays) as days(day) where day<1 or day>7) then
    raise exception 'Choose a valid briefing time and at least one workday'
      using errcode='22023';
  end if;

  select array_agg(distinct day order by day)
  into v_workdays
  from unnest(p_workdays) as days(day);

  insert into intracom.toolbox_settings
    (workspace_id,schedule_time,workdays,enabled,updated_by,updated_at)
  values
    (p_workspace_id,p_schedule_time,v_workdays,true,v_actor,clock_timestamp())
  on conflict (workspace_id) do update
    set schedule_time=excluded.schedule_time,
        workdays=excluded.workdays,
        enabled=true,
        updated_by=excluded.updated_by,
        updated_at=excluded.updated_at;

  return intracom.signed_toolbox_settings(p_workspace_id);
end
$function$;

create function intracom.toolbox_capture(
  p_workspace_id uuid,
  p_audience text,
  p_as_of timestamptz,
  p_window_start timestamptz
)
returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_date date:=(p_as_of at time zone 'Asia/Manila')::date;
  v_payload jsonb;
begin
  if p_workspace_id is distinct from '00000000-0000-4000-8000-000000000001'::uuid
      or p_audience is null or p_audience not in ('group','hr')
      or p_as_of is null or p_window_start is null then
    raise exception 'Invalid INTRACOM briefing capture scope'
      using errcode='22023';
  end if;

  with eligible as (
    select
      t.id,
      intracom.display_reference(t.reference_no) as reference,
      t.department_id,
      d.name as department_name,
      t.thread_type,
      t.title,
      t.status,
      t.priority,
      t.owner_id,
      owner.name as owner_name,
      t.created_at,
      t.last_activity,
      t.target_date,
      t.next_action,
      t.waiting_on,
      t.waiting_for,
      t.waiting_since,
      resolution.outcome,
      resolution.summary as resolution_summary,
      resolution.closed_at
    from intracom.thread t
    join intracom.directory_departments d
      on d.workspace_id=t.workspace_id and d.id=t.department_id
    left join intracom.directory_people owner
      on owner.workspace_id=t.workspace_id and owner.id=t.owner_id
    left join lateral (
      select r.outcome,r.summary,r.closed_at
      from intracom.resolution r
      where r.workspace_id=t.workspace_id and r.thread_id=t.id
      order by r.version desc
      limit 1
    ) resolution on true
    where t.workspace_id=p_workspace_id
      and (to_jsonb(t)->>'deleted_at') is null
      and t.department_id<>'OJT_PENDING'
      and (
        (p_audience='group' and t.department_id<>'HR')
        or
        (p_audience='hr' and t.department_id='HR')
      )
  ),
  snapshot_rows as (
    select
      e.*,
      (e.status='Closed' and e.closed_at is not null
        and e.closed_at>p_window_start and e.closed_at<=p_as_of) as recently_closed,
      case when e.status='Waiting for Input' and e.waiting_since is not null
        then greatest(0,v_date-(e.waiting_since at time zone 'Asia/Manila')::date)
        else null end as waiting_days
    from eligible e
  )
  select jsonb_build_object(
    'counts',jsonb_build_object(
      'Open',count(*) filter(where status='Open'),
      'In Progress',count(*) filter(where status='In Progress'),
      'Waiting for Input',count(*) filter(where status='Waiting for Input'),
      'Closed',count(*) filter(where status='Closed')
    ),
    'highPriority',count(*) filter(where status<>'Closed' and priority='High'),
    'dueOrOverdue',count(*) filter(where status<>'Closed' and target_date<=v_date),
    'unassigned',count(*) filter(where status<>'Closed' and owner_id is null),
    'waitingForInput',count(*) filter(where status='Waiting for Input'),
    'rows',coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id',id,
          'reference',reference,
          'departmentId',department_id,
          'departmentName',department_name,
          'type',thread_type,
          'title',title,
          'status',status,
          'priority',priority,
          'ownerId',owner_id,
          'ownerName',owner_name,
          'createdAt',created_at,
          'lastActivity',last_activity,
          'targetDate',target_date,
          'nextAction',next_action,
          'waitingOn',waiting_on,
          'waitingFor',waiting_for,
          'waitingSince',waiting_since,
          'waitingDays',waiting_days,
          'outcome',outcome,
          'resolutionSummary',resolution_summary,
          'closedAt',closed_at,
          'recentlyClosed',recently_closed
        )
        order by
          case status
            when 'Waiting for Input' then 1
            when 'In Progress' then 2
            when 'Open' then 3
            else 4
          end,
          case when status='Open' and priority='High' then 0 else 1 end,
          case when status='Open' and owner_id is null then 0 else 1 end,
          case when status='Open' then created_at end desc nulls last,
          case when status='In Progress' and target_date<=v_date then 0 else 1 end,
          case when status='In Progress' then target_date end asc nulls last,
          case when status='Waiting for Input' then waiting_since end asc nulls first,
          case when status='Closed' and recently_closed then 0 else 1 end,
          case when status='Closed' then closed_at end desc nulls last,
          last_activity desc,
          id
      ),
      '[]'::jsonb
    )
  )
  into v_payload
  from snapshot_rows;

  return v_payload;
end
$function$;

create function intracom.generate_toolbox_briefing(
  p_workspace_id uuid,
  p_audience text,
  p_now timestamptz default clock_timestamp()
)
returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_date date:=(p_now at time zone 'Asia/Manila')::date;
  v_previous timestamptz;
  v_window_start timestamptz;
  v_payload jsonb;
  v_status text;
  v_error text;
begin
  if p_workspace_id is distinct from '00000000-0000-4000-8000-000000000001'::uuid
      or p_audience is null or p_audience not in ('group','hr')
      or p_now is null then
    raise exception 'Unknown INTRACOM briefing scope or timestamp' using errcode='22023';
  end if;

  insert into intracom.toolbox_briefings
    (workspace_id,briefing_date,audience,status,attempt_count,last_attempt_at)
  values
    (p_workspace_id,v_date,p_audience,'failed',1,p_now)
  on conflict (workspace_id,briefing_date,audience) do update
    set status='failed',
        attempt_count=intracom.toolbox_briefings.attempt_count+1,
        last_attempt_at=excluded.last_attempt_at,
        last_error=null,
        payload=null,
        as_of=null,
        previous_briefing_at=null,
        published_at=null,
        updated_at=excluded.last_attempt_at
    where intracom.toolbox_briefings.status<>'published'
  returning status into v_status;

  if not found then
    return jsonb_build_object(
      'status','already-published',
      'workspaceId',p_workspace_id,
      'audience',p_audience,
      'briefingDate',v_date
    );
  end if;

  begin
    select max(published_at) into v_previous
    from intracom.toolbox_briefings
    where workspace_id=p_workspace_id
      and audience=p_audience
      and status='published'
      and briefing_date<v_date;

    v_window_start:=coalesce(
      v_previous,
      v_date::timestamp at time zone 'Asia/Manila'
    );

    v_payload:=intracom.toolbox_capture(
      p_workspace_id,p_audience,p_now,v_window_start
    );

    update intracom.toolbox_briefings
    set status='published',
        as_of=p_now,
        previous_briefing_at=v_window_start,
        payload=v_payload,
        last_error=null,
        published_at=p_now,
        updated_at=p_now
    where workspace_id=p_workspace_id
      and briefing_date=v_date
      and audience=p_audience;

    return jsonb_build_object(
      'status','published',
      'workspaceId',p_workspace_id,
      'audience',p_audience,
      'briefingDate',v_date,
      'asOf',p_now,
      'previousBriefingAt',v_window_start,
      'counts',v_payload->'counts',
      'rowCount',jsonb_array_length(v_payload->'rows')
    );
  exception when others then
    get stacked diagnostics v_error=message_text;
    update intracom.toolbox_briefings
    set status='failed',
        payload=null,
        as_of=null,
        previous_briefing_at=null,
        published_at=null,
        last_error=left(v_error,1000),
        last_attempt_at=p_now,
        updated_at=p_now
    where workspace_id=p_workspace_id
      and briefing_date=v_date
      and audience=p_audience;

    return jsonb_build_object(
      'status','failed',
      'workspaceId',p_workspace_id,
      'audience',p_audience,
      'briefingDate',v_date,
      'lastAttemptAt',p_now,
      'error',left(v_error,1000)
    );
  end;
end
$function$;

create function intracom.run_toolbox_briefing_schedule(
  p_workspace_id uuid,
  p_now timestamptz default clock_timestamp()
)
returns jsonb
language plpgsql security definer set search_path=''
as $function$
declare
  v_settings intracom.toolbox_settings%rowtype;
  v_local timestamp;
  v_day smallint;
  v_group jsonb;
  v_hr jsonb;
begin
  if p_workspace_id is distinct from '00000000-0000-4000-8000-000000000001'::uuid
      or p_now is null then
    raise exception 'Unknown INTRACOM workspace or briefing timestamp' using errcode='22023';
  end if;

  select * into strict v_settings
  from intracom.toolbox_settings
  where workspace_id=p_workspace_id;

  v_local:=p_now at time zone v_settings.timezone;
  v_day:=extract(isodow from v_local)::smallint;

  if not v_settings.enabled
      or not (v_day=any(v_settings.workdays))
      or v_local::time<v_settings.schedule_time then
    return jsonb_build_object(
      'status','not-due',
      'workspaceId',p_workspace_id,
      'localDate',v_local::date,
      'scheduleTime',to_char(v_settings.schedule_time,'HH24:MI')
    );
  end if;

  v_group:=intracom.generate_toolbox_briefing(p_workspace_id,'group',p_now);
  v_hr:=intracom.generate_toolbox_briefing(p_workspace_id,'hr',p_now);

  return jsonb_build_object(
    'status',case when v_group->>'status'='failed' or v_hr->>'status'='failed'
      then 'partial' else 'processed' end,
    'workspaceId',p_workspace_id,
    'localDate',v_local::date,
    'scheduleTime',to_char(v_settings.schedule_time,'HH24:MI'),
    'group',v_group,
    'hr',v_hr
  );
end
$function$;

create function intracom.signed_toolbox_briefing(
  p_workspace_id uuid,
  p_audience text,
  p_department_id text default null,
  p_owner_id uuid default null,
  p_live boolean default false
)
returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_actor uuid:=intracom.require_actor(p_workspace_id);
  v_visible_departments text[];
  v_today date:=(statement_timestamp() at time zone 'Asia/Manila')::date;
  v_settings jsonb;
  v_briefing intracom.toolbox_briefings%rowtype;
  v_failed intracom.toolbox_briefings%rowtype;
  v_source_rows jsonb;
  v_rows jsonb;
  v_counts jsonb;
  v_high integer:=0;
  v_due integer:=0;
  v_unassigned integer:=0;
  v_waiting integer:=0;
  v_due_date date;
  v_as_of timestamptz;
  v_live_as_of timestamptz:=statement_timestamp();
  v_previous timestamptz;
  v_briefing_date date;
  v_mode text;
  v_window_start timestamptz;
begin
  if p_audience is null or p_audience not in ('group','hr') then
    raise exception 'Invalid INTRACOM briefing audience' using errcode='22023';
  end if;

  v_settings:=intracom.signed_toolbox_settings(p_workspace_id);
  if p_audience='hr' and v_settings->>'canReadHr' is distinct from 'true' then
    raise exception 'Thread unavailable' using errcode='P0002';
  end if;

  select coalesce(array_agg(d.id order by d.id),'{}'::text[])
  into v_visible_departments
  from unnest(intracom.visible_departments(p_workspace_id,v_actor)) as d(id)
  where
    (p_audience='group' and d.id not in ('HR','OJT_PENDING'))
    or
    (p_audience='hr' and d.id='HR');

  if p_audience='hr' then
    v_visible_departments:=array['HR']::text[];
  end if;

  if p_department_id is not null
      and not (p_department_id=any(v_visible_departments)) then
    raise exception 'Thread unavailable' using errcode='P0002';
  end if;

  select failed.* into v_failed
  from intracom.toolbox_briefings failed
  where failed.workspace_id=p_workspace_id
    and failed.audience=p_audience
    and failed.status='failed'
    and failed.briefing_date<=v_today
    and not exists (
      select 1
      from intracom.toolbox_briefings published
      where published.workspace_id=failed.workspace_id
        and published.audience=failed.audience
        and published.status='published'
        and published.briefing_date>=failed.briefing_date
    )
  order by failed.briefing_date desc
  limit 1;

  select * into v_briefing
  from intracom.toolbox_briefings
  where workspace_id=p_workspace_id
    and audience=p_audience
    and status='published'
  order by briefing_date desc
  limit 1;

  if p_live or not found then
    v_mode:='live';
    v_as_of:=v_briefing.as_of;
    v_briefing_date:=v_briefing.briefing_date;
    v_previous:=v_briefing.previous_briefing_at;
    v_window_start:=coalesce(
      v_briefing.published_at,
      v_today::timestamp at time zone 'Asia/Manila'
    );
    v_due_date:=v_today;
    v_source_rows:=intracom.toolbox_capture(
      p_workspace_id,p_audience,v_live_as_of,v_window_start
    )->'rows';
  else
    v_mode:=case when v_briefing.briefing_date=v_today then 'snapshot' else 'fallback' end;
    v_as_of:=v_briefing.as_of;
    v_briefing_date:=v_briefing.briefing_date;
    v_previous:=v_briefing.previous_briefing_at;
    v_due_date:=v_briefing.briefing_date;
    v_source_rows:=v_briefing.payload->'rows';
  end if;

  select coalesce(jsonb_agg(item order by ordinality),'[]'::jsonb)
  into v_rows
  from jsonb_array_elements(coalesce(v_source_rows,'[]'::jsonb))
    with ordinality as snapshot(item,ordinality)
  where (p_department_id is null or item->>'departmentId'=p_department_id)
    and (p_owner_id is null or item->>'ownerId'=p_owner_id::text)
    and exists (
      select 1
      from intracom.thread current_thread
      where current_thread.workspace_id=p_workspace_id
        and current_thread.id=(item->>'id')::uuid
        and current_thread.department_id=any(v_visible_departments)
        and intracom.can_read(p_workspace_id,v_actor,current_thread.department_id)
        and (to_jsonb(current_thread)->>'deleted_at') is null
    );

  select jsonb_build_object(
      'Open',count(*) filter(where item->>'status'='Open'),
      'In Progress',count(*) filter(where item->>'status'='In Progress'),
      'Waiting for Input',count(*) filter(where item->>'status'='Waiting for Input'),
      'Closed',count(*) filter(where item->>'status'='Closed')
    ),
    count(*) filter(where item->>'status'<>'Closed' and item->>'priority'='High'),
    count(*) filter(where item->>'status'<>'Closed'
      and nullif(item->>'targetDate','')::date<=v_due_date),
    count(*) filter(where item->>'status'<>'Closed' and item->>'ownerId' is null),
    count(*) filter(where item->>'status'='Waiting for Input')
  into v_counts,v_high,v_due,v_unassigned,v_waiting
  from jsonb_array_elements(v_rows) as snapshot(item);

  return jsonb_build_object(
    'contract','intracom-toolbox-briefing-v1',
    'workspaceId',p_workspace_id,
    'audience',p_audience,
    'mode',v_mode,
    'briefingDate',v_briefing_date,
    'asOf',v_as_of,
    'previousBriefingAt',v_previous,
    'liveAsOf',v_live_as_of,
    'counts',v_counts,
    'highPriority',v_high,
    'dueOrOverdue',v_due,
    'unassigned',v_unassigned,
    'waitingForInput',v_waiting,
    'rows',v_rows,
    'schedule',v_settings,
    'lastError',case when v_settings->>'canConfigure'='true' then v_failed.last_error end,
    'lastAttemptAt',v_failed.last_attempt_at
  );
end
$function$;

create function public.intracom_toolbox_briefing_v1(
  p_workspace_id uuid,
  p_audience text,
  p_department_id text,
  p_owner_id uuid,
  p_live boolean
)
returns jsonb
language sql stable security invoker set search_path=''
as $function$
  select intracom.signed_toolbox_briefing(
    p_workspace_id,p_audience,p_department_id,p_owner_id,p_live
  )
$function$;

create function public.intracom_toolbox_settings_save_v1(
  p_workspace_id uuid,
  p_schedule_time time,
  p_workdays smallint[]
)
returns jsonb
language sql volatile security invoker set search_path=''
as $function$
  select intracom.signed_toolbox_settings_save(
    p_workspace_id,p_schedule_time,p_workdays
  )
$function$;

revoke all on function intracom.signed_toolbox_settings(uuid),
  intracom.signed_toolbox_settings_save(uuid,time,smallint[]),
  intracom.toolbox_capture(uuid,text,timestamptz,timestamptz),
  intracom.generate_toolbox_briefing(uuid,text,timestamptz),
  intracom.run_toolbox_briefing_schedule(uuid,timestamptz),
  intracom.signed_toolbox_briefing(uuid,text,text,uuid,boolean)
  from public,anon,authenticated,service_role;

revoke all on function public.intracom_toolbox_briefing_v1(uuid,text,text,uuid,boolean),
  public.intracom_toolbox_settings_save_v1(uuid,time,smallint[])
  from public,anon,authenticated,service_role;

grant execute on function intracom.signed_toolbox_settings_save(uuid,time,smallint[]),
  intracom.signed_toolbox_briefing(uuid,text,text,uuid,boolean)
  to authenticated;

grant execute on function public.intracom_toolbox_briefing_v1(uuid,text,text,uuid,boolean),
  public.intracom_toolbox_settings_save_v1(uuid,time,smallint[])
  to authenticated;

do $schedule$
declare
  v_command text:='select intracom.run_toolbox_briefing_schedule(''00000000-0000-4000-8000-000000000001''::uuid)';
  v_job_count integer;
begin
  -- pg_cron identifies named jobs by both job name and database user.
  -- Refuse a same-name job owned by another user instead of silently
  -- treating it as this migration's scheduler.
  if exists(
    select 1 from cron.job
    where jobname='intracom-daily-toolbox-briefing'
      and username<>current_user
  ) then
    raise exception 'An INTRACOM toolbox scheduler job is registered under a different database user'
      using errcode='55000';
  end if;

  select count(*) into v_job_count
  from cron.job
  where jobname='intracom-daily-toolbox-briefing'
    and username=current_user;

  if v_job_count>1 then
    raise exception 'Duplicate INTRACOM toolbox scheduler jobs already exist for this database user'
      using errcode='55000';
  end if;

  if exists(
    select 1 from cron.job
    where jobname='intracom-daily-toolbox-briefing'
      and username=current_user
      and (schedule<>'* * * * *' or command<>v_command or not active)
  ) then
    raise exception 'An INTRACOM toolbox scheduler job exists with a different or inactive definition'
      using errcode='55000';
  end if;

  if v_job_count=0 then
    perform cron.schedule(
      'intracom-daily-toolbox-briefing',
      '* * * * *',
      v_command
    );
  end if;
end
$schedule$;

commit;
