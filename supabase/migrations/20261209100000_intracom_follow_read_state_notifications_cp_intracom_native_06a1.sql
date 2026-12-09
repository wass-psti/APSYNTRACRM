-- CP-INTRACOM-NATIVE-06A.1 production migration.
-- Source: supabase/migration-candidates/intracom-follow-read-state-notifications.sql
-- Additive per-user follow/read state and transactional notification event journal.
-- Existing seven INTRACOM signed RPC contracts remain unchanged.
-- CP-INTRACOM-NATIVE-06A.1
-- Additive per-user follow/read state and a transactional notification event journal.
-- Existing discussion, receipt and seven signed RPC contracts remain unchanged.
-- Historical discussions are not backfilled as unread; the journal begins at activation.
begin;

create table intracom.thread_follow (
  workspace_id uuid not null,
  thread_id uuid not null,
  user_id uuid not null,
  is_following boolean not null default true,
  followed_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (workspace_id, thread_id, user_id),
  foreign key (workspace_id, thread_id)
    references intracom.thread(workspace_id, id) on delete cascade,
  check (not is_following or followed_at is not null)
);

create index thread_follow_active_user_idx
  on intracom.thread_follow(workspace_id, user_id, updated_at desc)
  where is_following;

create table intracom.thread_read_state (
  workspace_id uuid not null,
  thread_id uuid not null,
  user_id uuid not null,
  last_read_version bigint not null default 0,
  last_read_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (workspace_id, thread_id, user_id),
  foreign key (workspace_id, thread_id)
    references intracom.thread(workspace_id, id) on delete cascade,
  check (last_read_version >= 0)
);

create index thread_read_state_user_idx
  on intracom.thread_read_state(workspace_id, user_id, updated_at desc);

create table intracom.notification_event (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  thread_id uuid not null,
  thread_version bigint not null,
  actor_id uuid not null,
  event_kind text not null,
  occurred_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (workspace_id, thread_id, thread_version),
  foreign key (workspace_id, thread_id, thread_version)
    references intracom.thread_event(workspace_id, thread_id, version) on delete cascade,
  check (length(btrim(event_kind)) > 0)
);

create index notification_event_workspace_time_idx
  on intracom.notification_event(workspace_id, occurred_at desc);

create index notification_event_thread_version_idx
  on intracom.notification_event(workspace_id, thread_id, thread_version desc);

alter table intracom.thread_follow enable row level security;
alter table intracom.thread_read_state enable row level security;
alter table intracom.notification_event enable row level security;

revoke all on intracom.thread_follow, intracom.thread_read_state, intracom.notification_event
  from public, anon, authenticated, service_role;

comment on table intracom.thread_follow is
  'Current per-user follow preference for an INTRACOM discussion.';
comment on table intracom.thread_read_state is
  'Per-user read cursor; unread activity is newer than last_read_version.';
comment on table intracom.notification_event is
  'Transactional, idempotent event journal for downstream INTRACOM notification delivery; contains no message body or recipient records.';

create function intracom.capture_notification_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into intracom.notification_event(
    workspace_id, thread_id, thread_version, actor_id, event_kind, occurred_at
  )
  values (
    new.workspace_id, new.thread_id, new.version, new.actor_id, new.event_kind, new.recorded_at
  )
  on conflict (workspace_id, thread_id, thread_version) do nothing;

  -- An actor has necessarily seen the event they just committed. Keep the
  -- cursor monotonic if two operations race or a retry reaches this trigger.
  insert into intracom.thread_read_state as current_state(
    workspace_id, thread_id, user_id, last_read_version, last_read_at, updated_at
  )
  values (
    new.workspace_id, new.thread_id, new.actor_id, new.version, new.recorded_at, new.recorded_at
  )
  on conflict (workspace_id, thread_id, user_id) do update
  set last_read_version = greatest(current_state.last_read_version, excluded.last_read_version),
      last_read_at = case
        when excluded.last_read_version >= current_state.last_read_version
          then excluded.last_read_at
        else current_state.last_read_at
      end,
      updated_at = greatest(current_state.updated_at, excluded.updated_at);

  -- Authors automatically follow the discussions they create. Other users
  -- choose their own follow state independently.
  if new.event_kind = 'create' then
    insert into intracom.thread_follow(
      workspace_id, thread_id, user_id, is_following, followed_at, updated_at
    )
    values (
      new.workspace_id, new.thread_id, new.actor_id, true, new.recorded_at, new.recorded_at
    )
    on conflict (workspace_id, thread_id, user_id) do nothing;
  end if;

  return new;
end
$function$;

create trigger intracom_thread_event_notification_state
after insert on intracom.thread_event
for each row execute function intracom.capture_notification_event();

create function intracom.signed_follow(w uuid, t uuid, p_following boolean)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  u uuid := intracom.require_actor(w);
  row_data intracom.thread%rowtype;
  at_time timestamptz := clock_timestamp();
begin
  if t is null or p_following is null then
    raise exception 'Thread and follow state are required' using errcode = '22023';
  end if;

  select * into row_data
  from intracom.thread x
  where x.workspace_id = w and x.id = t;

  if not found or not coalesce(intracom.can_read(w, u, row_data.department_id), false) then
    raise exception 'Thread unavailable' using errcode = 'P0002';
  end if;

  insert into intracom.thread_follow as current_follow(
    workspace_id, thread_id, user_id, is_following, followed_at, updated_at
  )
  values (
    w, t, u, p_following,
    case when p_following then at_time end,
    at_time
  )
  on conflict (workspace_id, thread_id, user_id) do update
  set is_following = excluded.is_following,
      followed_at = case
        when excluded.is_following then excluded.followed_at
        else current_follow.followed_at
      end,
      updated_at = excluded.updated_at;

  return jsonb_build_object(
    'contract', 'intracom-follow-v1',
    'workspaceId', w,
    'threadId', t,
    'following', p_following,
    'updatedAt', at_time
  );
end
$function$;

create function intracom.signed_mark_read(w uuid, t uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  u uuid := intracom.require_actor(w);
  row_data intracom.thread%rowtype;
  at_time timestamptz := clock_timestamp();
  saved_state intracom.thread_read_state%rowtype;
begin
  if t is null then
    raise exception 'Thread is required' using errcode = '22023';
  end if;

  -- Serialize the cursor update with discussion mutations so a concurrent
  -- reply is either included in this read or remains unread afterwards.
  select * into row_data
  from intracom.thread x
  where x.workspace_id = w and x.id = t
  for update;

  if not found or not coalesce(intracom.can_read(w, u, row_data.department_id), false) then
    raise exception 'Thread unavailable' using errcode = 'P0002';
  end if;

  insert into intracom.thread_read_state as current_state(
    workspace_id, thread_id, user_id, last_read_version, last_read_at, updated_at
  )
  values (w, t, u, row_data.version, at_time, at_time)
  on conflict (workspace_id, thread_id, user_id) do update
  set last_read_version = greatest(current_state.last_read_version, excluded.last_read_version),
      last_read_at = case
        when excluded.last_read_version >= current_state.last_read_version
          then excluded.last_read_at
        else current_state.last_read_at
      end,
      updated_at = greatest(current_state.updated_at, excluded.updated_at)
  returning * into saved_state;

  return jsonb_build_object(
    'contract', 'intracom-read-state-v1',
    'workspaceId', w,
    'threadId', t,
    'threadVersion', row_data.version,
    'lastReadVersion', saved_state.last_read_version,
    'lastReadAt', saved_state.last_read_at,
    'unread', false
  );
end
$function$;

create function intracom.signed_user_state(w uuid, p_thread_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  u uuid := intracom.require_actor(w);
  allowed text[] := intracom.visible_departments(w, u);
  requested uuid[] := coalesce(p_thread_ids, '{}'::uuid[]);
  unread_total bigint;
  state_items jsonb;
begin
  if cardinality(requested) > 100 or array_position(requested, null) is not null then
    raise exception 'Request up to 100 valid discussion identifiers' using errcode = '22023';
  end if;

  select count(*) into unread_total
  from intracom.thread t
  left join intracom.thread_read_state r
    on r.workspace_id = t.workspace_id and r.thread_id = t.id and r.user_id = u
  left join lateral (
    select max(e.thread_version) as latest_version
    from intracom.notification_event e
    where e.workspace_id = t.workspace_id and e.thread_id = t.id
  ) latest on true
  where t.workspace_id = w
    and t.department_id = any(coalesce(allowed, '{}'::text[]))
    and coalesce(latest.latest_version, 0) > coalesce(r.last_read_version, 0);

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'threadId', t.id,
      'following', coalesce(f.is_following, false),
      'unread', coalesce(latest.latest_version, 0) > coalesce(r.last_read_version, 0),
      'threadVersion', t.version,
      'lastReadVersion', coalesce(r.last_read_version, 0),
      'lastReadAt', r.last_read_at
    ) order by t.last_activity desc, t.id
  ), '[]'::jsonb)
  into state_items
  from intracom.thread t
  left join intracom.thread_follow f
    on f.workspace_id = t.workspace_id and f.thread_id = t.id
    and f.user_id = u and f.is_following
  left join intracom.thread_read_state r
    on r.workspace_id = t.workspace_id and r.thread_id = t.id and r.user_id = u
  left join lateral (
    select max(e.thread_version) as latest_version
    from intracom.notification_event e
    where e.workspace_id = t.workspace_id and e.thread_id = t.id
  ) latest on true
  where t.workspace_id = w
    and t.id = any(requested)
    and t.department_id = any(coalesce(allowed, '{}'::text[]));

  return jsonb_build_object(
    'contract', 'intracom-user-state-v1',
    'workspaceId', w,
    'unreadCount', unread_total,
    'items', state_items
  );
end
$function$;

create function public.intracom_follow_v1(
  p_workspace_id uuid, p_thread_id uuid, p_following boolean
)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $function$
  select intracom.signed_follow(p_workspace_id, p_thread_id, p_following)
$function$;

create function public.intracom_mark_read_v1(p_workspace_id uuid, p_thread_id uuid)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $function$
  select intracom.signed_mark_read(p_workspace_id, p_thread_id)
$function$;

create function public.intracom_user_state_v1(p_workspace_id uuid, p_thread_ids uuid[])
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select intracom.signed_user_state(p_workspace_id, p_thread_ids)
$function$;

revoke all on function intracom.capture_notification_event()
  from public, anon, authenticated, service_role;
revoke all on function intracom.signed_follow(uuid, uuid, boolean),
  intracom.signed_mark_read(uuid, uuid),
  intracom.signed_user_state(uuid, uuid[])
  from public, anon, authenticated, service_role;
revoke all on function public.intracom_follow_v1(uuid, uuid, boolean),
  public.intracom_mark_read_v1(uuid, uuid),
  public.intracom_user_state_v1(uuid, uuid[])
  from public, anon, authenticated, service_role;

grant execute on function intracom.signed_follow(uuid, uuid, boolean),
  intracom.signed_mark_read(uuid, uuid),
  intracom.signed_user_state(uuid, uuid[]),
  public.intracom_follow_v1(uuid, uuid, boolean),
  public.intracom_mark_read_v1(uuid, uuid),
  public.intracom_user_state_v1(uuid, uuid[])
  to authenticated;

commit;
