-- CP-INTRACOM-06A.1 — Native follow/read state and transactional notification outbox.
-- Additive only: preserves the existing seven signed RPC wrappers and all current grants.
-- Personal actions reuse intracom_submit_v1; no new public RPC, role or permission is added.
begin;

create table intracom.thread_follow (
  workspace_id uuid not null,
  thread_id uuid not null,
  user_id uuid not null,
  followed_at timestamptz not null default clock_timestamp(),
  primary key (workspace_id, thread_id, user_id),
  foreign key (workspace_id, thread_id)
    references intracom.thread (workspace_id, id) on delete cascade
);

create table intracom.thread_read_state (
  workspace_id uuid not null,
  thread_id uuid not null,
  user_id uuid not null,
  last_read_version bigint not null default 1 check (last_read_version >= 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (workspace_id, thread_id, user_id),
  foreign key (workspace_id, thread_id)
    references intracom.thread (workspace_id, id) on delete cascade
);

create table intracom.notification_outbox (
  workspace_id uuid not null,
  thread_id uuid not null,
  event_version bigint not null,
  created_at timestamptz not null,
  processed_at timestamptz,
  primary key (workspace_id, thread_id, event_version),
  foreign key (workspace_id, thread_id, event_version)
    references intracom.thread_event (workspace_id, thread_id, version) on delete cascade
);

create index intracom_thread_follow_by_user
  on intracom.thread_follow (workspace_id, user_id, thread_id);
create index intracom_thread_read_state_by_user
  on intracom.thread_read_state (workspace_id, user_id, thread_id);
create index intracom_notification_outbox_pending
  on intracom.notification_outbox (created_at, workspace_id, thread_id, event_version)
  where processed_at is null;

alter table intracom.thread_follow enable row level security;
alter table intracom.thread_read_state enable row level security;
alter table intracom.notification_outbox enable row level security;

revoke all on intracom.thread_follow, intracom.thread_read_state, intracom.notification_outbox
  from public, anon, authenticated, service_role;

-- Existing activity is acknowledged as historical; only post-activation events
-- enter the pending outbox and are eligible for future notification fan-out.
insert into intracom.notification_outbox
  (workspace_id, thread_id, event_version, created_at, processed_at)
select e.workspace_id, e.thread_id, e.version, e.recorded_at, clock_timestamp()
from intracom.thread_event e
on conflict do nothing;

-- Preserve the latest event authored by each employee as their initial read
-- watermark. Other employees start at version 1, so later activity is unread.
insert into intracom.thread_read_state
  (workspace_id, thread_id, user_id, last_read_version, updated_at)
select e.workspace_id, e.thread_id, e.actor_id, max(e.version), max(e.recorded_at)
from intracom.thread_event e
group by e.workspace_id, e.thread_id, e.actor_id
on conflict (workspace_id, thread_id, user_id) do update
set last_read_version = greatest(intracom.thread_read_state.last_read_version, excluded.last_read_version),
    updated_at = greatest(intracom.thread_read_state.updated_at, excluded.updated_at);

create function intracom.on_thread_event_insert() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  recipient uuid;
  department text;
  assigned_owner uuid;
begin
  insert into intracom.notification_outbox
    (workspace_id, thread_id, event_version, created_at)
  values (new.workspace_id, new.thread_id, new.version, new.recorded_at)
  on conflict do nothing;

  -- An employee has read the activity they just authored. This is atomic with
  -- the thread event, so a committed reply cannot appear unread to its author.
  insert into intracom.thread_read_state
    (workspace_id, thread_id, user_id, last_read_version, updated_at)
  values (new.workspace_id, new.thread_id, new.actor_id, new.version, new.recorded_at)
  on conflict (workspace_id, thread_id, user_id) do update
  set last_read_version = greatest(intracom.thread_read_state.last_read_version, excluded.last_read_version),
      updated_at = greatest(intracom.thread_read_state.updated_at, excluded.updated_at);

  -- Authors and newly assigned owners automatically follow their discussion.
  -- Existing followers are retained when ownership changes; explicit unfollow remains available.
  if new.event_kind='create' then
    insert into intracom.thread_follow (workspace_id, thread_id, user_id, followed_at)
    values (new.workspace_id, new.thread_id, new.actor_id, new.recorded_at)
    on conflict (workspace_id, thread_id, user_id) do nothing;
  end if;

  assigned_owner := nullif(new.after_state->>'owner_id','')::uuid;
  if assigned_owner is not null
      and (new.before_state is null
        or new.before_state->>'owner_id' is distinct from new.after_state->>'owner_id') then
    insert into intracom.thread_follow (workspace_id, thread_id, user_id, followed_at)
    values (new.workspace_id, new.thread_id, assigned_owner, new.recorded_at)
    on conflict (workspace_id, thread_id, user_id) do nothing;
  end if;

  -- Broadcast only a minimal invalidation hint to active members who can read this discussion.
  -- Signed list/detail RPCs remain the source of discussion content and unread state.
  select x.department_id into department
  from intracom.thread x
  where x.workspace_id=new.workspace_id and x.id=new.thread_id;

  if department is not null then
    for recipient in
      select m.user_id
      from public.workspace_members m
      join public.profiles p on p.id=m.user_id and p.status='active'
      where m.workspace_id=new.workspace_id and m.active is true
        and intracom.can_read(new.workspace_id,m.user_id,department)
      order by m.user_id
    loop
      begin
        perform realtime.send(
          jsonb_build_object(
            'thread_id',new.thread_id,
            'event_version',new.version,
            'change_type','activity'
          ),
          'intracom-change',
          'chatroom:user:'||recipient::text,
          true
        );
      exception when others then
        raise warning 'INTRACOM activity broadcast failed for thread % (SQLSTATE %)',
          new.thread_id, SQLSTATE;
      end;
    end loop;
  end if;

  return new;
end $$;

create trigger intracom_thread_event_personal_state_outbox
after insert on intracom.thread_event
for each row execute function intracom.on_thread_event_insert();

create function intracom.thread_personal_state(w uuid, u uuid, t uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'isFollowing', exists (
      select 1 from intracom.thread_follow f
      where f.workspace_id=w and f.thread_id=t and f.user_id=u
    ),
    'lastReadVersion', coalesce(r.last_read_version, 1),
    'unreadCount', counts.unread_count,
    'isUnread', counts.unread_count > 0
  )
  from intracom.thread x
  left join intracom.thread_read_state r
    on r.workspace_id=x.workspace_id and r.thread_id=x.id and r.user_id=u
  cross join lateral (
    select count(*)::integer as unread_count
    from intracom.thread_event e
    where e.workspace_id=x.workspace_id and e.thread_id=x.id
      and e.version > coalesce(r.last_read_version, 1)
  ) counts
  where x.workspace_id=w and x.id=t
$$;

create function intracom.set_thread_personal_state(
  w uuid, u uuid, k uuid, t uuid, v bigint, a text, r jsonb, p_thread intracom.thread
) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare
  command jsonb;
  result jsonb;
  at_time timestamptz := clock_timestamp();
  next_read_version bigint;
begin
  if a not in ('follow', 'unfollow', 'mark-read', 'mark-unread')
      or r is distinct from '{}'::jsonb then
    raise exception 'Invalid personal thread-state command' using errcode='22023';
  end if;
  if p_thread.workspace_id is distinct from w or p_thread.id is distinct from t
      or p_thread.version is distinct from v then
    raise exception 'Thread version changed; refresh before retrying' using errcode='PT409';
  end if;

  if a='follow' then
    insert into intracom.thread_follow (workspace_id, thread_id, user_id, followed_at)
    values (w, t, u, at_time)
    on conflict (workspace_id, thread_id, user_id) do nothing;
  elsif a='unfollow' then
    delete from intracom.thread_follow
    where workspace_id=w and thread_id=t and user_id=u;
  else
    next_read_version := case
      when a='mark-read' then p_thread.version
      else greatest(0, p_thread.version - 1)
    end;
    insert into intracom.thread_read_state
      (workspace_id, thread_id, user_id, last_read_version, updated_at)
    values (w, t, u, next_read_version, at_time)
    on conflict (workspace_id, thread_id, user_id) do update
    set last_read_version=excluded.last_read_version,
        updated_at=excluded.updated_at;
  end if;

  command := jsonb_build_object(
    'threadId', t, 'expectedVersion', v, 'action', a, 'record', r
  );
  result := jsonb_build_object(
    'contract', 'intracom-command-v1',
    'workspaceId', w,
    'requestId', k,
    'threadId', t,
    'referenceNo', p_thread.reference_no,
    'version', p_thread.version,
    'status', p_thread.status,
    'replayed', false
  );
  insert into intracom.command_receipt
    (workspace_id, actor_id, request_id, request, response)
  values (w, u, k, command, result);

  -- Personal-state changes synchronize only the acting user's other signed sessions.
  begin
    perform realtime.send(
      jsonb_build_object(
        'thread_id',t,
        'event_version',p_thread.version,
        'change_type','personal-state'
      ),
      'intracom-change',
      'chatroom:user:'||u::text,
      true
    );
  exception when others then
    raise warning 'INTRACOM personal-state broadcast failed for thread % (SQLSTATE %)',
      t, SQLSTATE;
  end;

  return result;
end $$;

create or replace function intracom.signed_list(w uuid, f jsonb, n integer, c jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  u uuid := intracom.require_actor(w);
  allowed text[] := intracom.visible_departments(w,u);
  result jsonb;
  items jsonb;
begin
  if coalesce(f->>'groupOnly','false')='true' then
    allowed := array_remove(allowed,'HR');
  end if;
  result := intracom.list_threads(w,u,allowed,f,n,c);
  select coalesce(
    jsonb_agg(
      entry.item || intracom.thread_personal_state(w,u,(entry.item->>'id')::uuid)
      order by entry.ordinality
    ),
    '[]'::jsonb
  )
  into items
  from jsonb_array_elements(coalesce(result->'items','[]'::jsonb))
    with ordinality as entry(item, ordinality);
  return result || jsonb_build_object('items',items);
end $$;

create or replace function intracom.signed_detail(w uuid, t uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  u uuid := intracom.require_actor(w);
  allowed text[] := intracom.visible_departments(w,u);
  result jsonb;
  row_data intracom.thread%rowtype;
begin
  result := intracom.read_thread(w,u,allowed,t);
  select * into strict row_data from intracom.thread x where x.workspace_id=w and x.id=t;
  return result || jsonb_build_object(
    'actions', intracom.thread_actions(w,u,row_data),
    'canReassign', intracom.can_moderate(w,u,row_data.department_id),
    'personalState', intracom.thread_personal_state(w,u,t)
  );
end $$;

create or replace function intracom.signed_submit(w uuid,k uuid,t uuid,v bigint,a text,r jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  u uuid := intracom.require_actor(w);
  row_data intracom.thread%rowtype;
  d text; dest text; recipient uuid; owner uuid;
  prior intracom.command_receipt%rowtype;
begin
  if jsonb_typeof(r) is distinct from 'object' or k is null then
    raise exception 'Invalid command' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(w::text||u::text||k::text,0));
  select * into prior from intracom.command_receipt c
  where c.workspace_id=w and c.actor_id=u and c.request_id=k;
  if found then
    if prior.request is distinct from jsonb_build_object('threadId',t,'expectedVersion',v,'action',a,'record',r) then
      raise exception 'Request key already used for a different command' using errcode='PT409';
    end if;
    select * into row_data from intracom.thread x
    where x.workspace_id=w and x.id=(prior.response->>'threadId')::uuid for update;
    if not found or not intracom.can_read(w,u,row_data.department_id) then
      raise exception 'Thread unavailable' using errcode='P0002';
    end if;
    return prior.response || jsonb_build_object('replayed',true);
  end if;

  if a='create' then
    d := r->>'departmentId';
    if not coalesce(intracom.can_post(w,u,d),false) then
      raise exception 'Posting membership required' using errcode='42501';
    end if;
  else
    select * into row_data from intracom.thread x
    where x.workspace_id=w and x.id=t for update;
    if not found or not intracom.can_read(w,u,row_data.department_id) then
      raise exception 'Thread unavailable' using errcode='P0002';
    end if;
    d := row_data.department_id;
    if v is distinct from row_data.version then
      raise exception 'Thread version changed; refresh before retrying' using errcode='PT409';
    end if;
    if a in ('follow','unfollow','mark-read','mark-unread') then
      return intracom.set_thread_personal_state(w,u,k,t,v,a,r,row_data);
    end if;
    if not coalesce(a=any(intracom.thread_actions(w,u,row_data)),false) then
      raise exception 'Action unavailable' using errcode='42501';
    end if;
    if a='update' and r?'ownerId' and nullif(r->>'ownerId','')::uuid is distinct from row_data.owner_id
        and not intracom.can_moderate(w,u,d) then
      raise exception 'Assignment requires moderator' using errcode='42501';
    end if;
  end if;

  dest := case when a='transfer' then r->>'departmentId' else d end;
  if a='transfer' and (not coalesce(intracom.can_read(w,u,dest),false) or (dest='HR')<>(d='HR')) then
    raise exception 'Select another department in the same audience' using errcode='22023';
  end if;
  if a in ('create','update','transfer','reopen') and r?'ownerId' then
    owner := nullif(r->>'ownerId','')::uuid;
    perform intracom.require_signed_owner(w,dest,owner);
  end if;
  if a in ('create','reply') then
    foreach recipient in array intracom.mention_ids(w,r->'mentions') loop
      if not intracom.can_read(w,recipient,d) then
        raise exception 'Mention recipient unavailable' using errcode='22023';
      end if;
    end loop;
  end if;
  if a='close' and nullif(r->>'creditedId','') is not null
      and not intracom.can_read(w,(r->>'creditedId')::uuid,d) then
    raise exception 'Credited employee unavailable' using errcode='22023';
  end if;
  return intracom.submit(w,u,k,t,v,a,r);
end $$;

revoke all on intracom.thread_follow, intracom.thread_read_state, intracom.notification_outbox
  from public, anon, authenticated, service_role;
revoke all on function intracom.on_thread_event_insert(),
  intracom.thread_personal_state(uuid,uuid,uuid),
  intracom.set_thread_personal_state(uuid,uuid,uuid,uuid,bigint,text,jsonb,intracom.thread)
  from public, anon, authenticated, service_role;

commit;
