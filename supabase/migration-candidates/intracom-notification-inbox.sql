-- CP-INTRACOM-06A.2 — Native notification inbox, mentions, assignments and lifecycle alerts.
-- Additive: retains the seven public signed RPC signatures and their existing grants.
-- Notifications are created transactionally from committed discussion events.
begin;

do $preflight$
begin
  if to_regclass('intracom.notification_inbox') is not null then
    raise exception 'INTRACOM notification inbox already exists; do not apply this migration twice'
      using errcode='55000';
  end if;
  if to_regclass('intracom.notification_outbox') is null
      or to_regclass('intracom.thread_follow') is null
      or to_regclass('intracom.thread_read_state') is null then
    raise exception 'CP-INTRACOM-06A.1 follow/read/outbox foundation is required'
      using errcode='55000';
  end if;
end
$preflight$;

create table intracom.notification_inbox (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  recipient_id uuid not null,
  thread_id uuid not null,
  event_version bigint not null,
  kind text not null check (kind in ('mention','assignment','reply','lifecycle')),
  actor_id uuid not null,
  target_reply_id uuid,
  created_at timestamptz not null,
  read_at timestamptz,
  foreign key (workspace_id,thread_id,event_version)
    references intracom.thread_event (workspace_id,thread_id,version) on delete cascade,
  foreign key (workspace_id,thread_id,target_reply_id)
    references intracom.reply (workspace_id,thread_id,id) on delete cascade
);

-- One notification per recipient and committed event. Mention takes precedence over
-- assignment, reply and lifecycle when one person qualifies for multiple reasons.
create unique index intracom_notification_inbox_recipient_event
  on intracom.notification_inbox (workspace_id,recipient_id,thread_id,event_version);
create index intracom_notification_inbox_recipient_created
  on intracom.notification_inbox (workspace_id,recipient_id,created_at desc,id desc);
create index intracom_notification_inbox_unread
  on intracom.notification_inbox (workspace_id,recipient_id,created_at desc,id desc)
  where read_at is null;

alter table intracom.notification_inbox enable row level security;
revoke all on intracom.notification_inbox from public,anon,authenticated,service_role;

-- Activation boundary: never replay events committed before inbox activation.
update intracom.notification_outbox
set processed_at=clock_timestamp()
where processed_at is null;

create function intracom.fanout_thread_notifications() returns trigger
language plpgsql security invoker set search_path='' as $$
declare
  v_thread intracom.thread%rowtype;
  v_reply intracom.reply%rowtype;
  v_reply_id uuid;
  v_quoted_author uuid;
  v_recipient uuid;
  v_owner uuid;
  v_previous_owner uuid;
  v_lifecycle boolean := false;
begin
  if not exists (
    select 1 from intracom.notification_outbox o
    where o.workspace_id=new.workspace_id
      and o.thread_id=new.thread_id
      and o.event_version=new.version
  ) then
    raise exception 'INTRACOM notification outbox row is missing for event %',new.version
      using errcode='55000';
  end if;

  if exists (
    select 1 from intracom.notification_outbox o
    where o.workspace_id=new.workspace_id
      and o.thread_id=new.thread_id
      and o.event_version=new.version
      and o.processed_at is not null
  ) then
    return new;
  end if;

  select * into strict v_thread
  from intracom.thread t
  where t.workspace_id=new.workspace_id and t.id=new.thread_id;

  if new.event_kind='create' then
    foreach v_recipient in array coalesce(v_thread.mentions,'{}'::uuid[]) loop
      if v_recipient is distinct from new.actor_id
          and intracom.can_read(new.workspace_id,v_recipient,v_thread.department_id) then
        insert into intracom.notification_inbox
          (workspace_id,recipient_id,thread_id,event_version,kind,actor_id,target_reply_id,created_at)
        values
          (new.workspace_id,v_recipient,new.thread_id,new.version,'mention',
           new.actor_id,null,new.recorded_at)
        on conflict (workspace_id,recipient_id,thread_id,event_version) do nothing;
      end if;
    end loop;
  elsif new.event_kind='reply' then
    v_reply_id := nullif(new.detail->>'replyId','')::uuid;
    select * into strict v_reply
    from intracom.reply r
    where r.workspace_id=new.workspace_id
      and r.thread_id=new.thread_id
      and r.id=v_reply_id;

    foreach v_recipient in array coalesce(v_reply.mentions,'{}'::uuid[]) loop
      if v_recipient is distinct from new.actor_id
          and intracom.can_read(new.workspace_id,v_recipient,v_thread.department_id) then
        insert into intracom.notification_inbox
          (workspace_id,recipient_id,thread_id,event_version,kind,actor_id,target_reply_id,created_at)
        values
          (new.workspace_id,v_recipient,new.thread_id,new.version,'mention',
           new.actor_id,v_reply_id,new.recorded_at)
        on conflict (workspace_id,recipient_id,thread_id,event_version) do nothing;
      end if;
    end loop;

    if v_reply.quoted_reply_id is not null then
      select r.author_id into v_quoted_author
      from intracom.reply r
      where r.workspace_id=new.workspace_id
        and r.thread_id=new.thread_id
        and r.id=v_reply.quoted_reply_id;
      if v_quoted_author is not null
          and v_quoted_author is distinct from new.actor_id
          and intracom.can_read(new.workspace_id,v_quoted_author,v_thread.department_id) then
        insert into intracom.notification_inbox
          (workspace_id,recipient_id,thread_id,event_version,kind,actor_id,target_reply_id,created_at)
        values
          (new.workspace_id,v_quoted_author,new.thread_id,new.version,'reply',
           new.actor_id,v_reply_id,new.recorded_at)
        on conflict (workspace_id,recipient_id,thread_id,event_version) do nothing;
      end if;
    end if;

    for v_recipient in
      select f.user_id
      from intracom.thread_follow f
      where f.workspace_id=new.workspace_id
        and f.thread_id=new.thread_id
        and f.user_id is distinct from new.actor_id
      order by f.user_id
    loop
      if intracom.can_read(new.workspace_id,v_recipient,v_thread.department_id) then
        insert into intracom.notification_inbox
          (workspace_id,recipient_id,thread_id,event_version,kind,actor_id,target_reply_id,created_at)
        values
          (new.workspace_id,v_recipient,new.thread_id,new.version,'reply',
           new.actor_id,v_reply_id,new.recorded_at)
        on conflict (workspace_id,recipient_id,thread_id,event_version) do nothing;
      end if;
    end loop;
  end if;

  v_previous_owner := nullif(new.before_state->>'owner_id','')::uuid;
  v_owner := nullif(new.after_state->>'owner_id','')::uuid;
  if v_owner is not null
      and v_owner is distinct from v_previous_owner
      and v_owner is distinct from new.actor_id
      and intracom.can_read(new.workspace_id,v_owner,v_thread.department_id) then
    insert into intracom.notification_inbox
      (workspace_id,recipient_id,thread_id,event_version,kind,actor_id,target_reply_id,created_at)
    values
      (new.workspace_id,v_owner,new.thread_id,new.version,'assignment',
       new.actor_id,null,new.recorded_at)
    on conflict (workspace_id,recipient_id,thread_id,event_version) do nothing;
  end if;

  v_lifecycle := new.event_kind in
      ('transfer','request-close','close','request-reopen','reopen')
    or (new.event_kind='update'
      and new.before_state->>'status' is distinct from new.after_state->>'status');

  if v_lifecycle then
    for v_recipient in
      select distinct candidate.user_id
      from (
        select v_thread.author_id as user_id
        union all
        select v_owner
        union all
        select f.user_id
        from intracom.thread_follow f
        where f.workspace_id=new.workspace_id and f.thread_id=new.thread_id
      ) candidate
      where candidate.user_id is not null
        and candidate.user_id is distinct from new.actor_id
        and intracom.can_read(new.workspace_id,candidate.user_id,v_thread.department_id)
      order by candidate.user_id
    loop
      insert into intracom.notification_inbox
        (workspace_id,recipient_id,thread_id,event_version,kind,actor_id,target_reply_id,created_at)
      values
        (new.workspace_id,v_recipient,new.thread_id,new.version,'lifecycle',
         new.actor_id,null,new.recorded_at)
      on conflict (workspace_id,recipient_id,thread_id,event_version) do nothing;
    end loop;
  end if;

  update intracom.notification_outbox
  set processed_at=clock_timestamp()
  where workspace_id=new.workspace_id
    and thread_id=new.thread_id
    and event_version=new.version
    and processed_at is null;

  return new;
end $$;

revoke all on function intracom.fanout_thread_notifications()
  from public,anon,authenticated,service_role;

-- Existing outbox trigger intracom_thread_event_personal_state_outbox sorts before zzz.
create trigger zzz_intracom_notification_fanout
after insert on intracom.thread_event
for each row execute function intracom.fanout_thread_notifications();

create or replace function intracom.signed_list(w uuid, f jsonb, n integer, c jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  u uuid := intracom.require_actor(w);
  allowed text[] := intracom.visible_departments(w,u);
  result jsonb;
  items jsonb;
  notifications jsonb;
  notification_kind text := coalesce(nullif(f->>'notificationKind',''),'all');
  unread_count bigint;
  total_count bigint;
  cursor_created_at timestamptz;
  cursor_id uuid;
  has_more boolean := false;
  next_cursor jsonb;
begin
  if coalesce(f->>'groupOnly','false')='true' then
    allowed := array_remove(allowed,'HR');
  end if;

  if coalesce(f->>'notificationInbox','false')='true' then
    if jsonb_typeof(f) is distinct from 'object'
        or n is null or n not between 1 and 50
        or notification_kind not in ('all','unread','mention','assignment','reply','lifecycle') then
      raise exception 'Invalid INTRACOM notification filter or page size'
        using errcode='22023';
    end if;

    if c is not null then
      if jsonb_typeof(c) is distinct from 'object'
          or not (c ? 'createdAt') or not (c ? 'id')
          or c - 'createdAt' - 'id' <> '{}'::jsonb
          or jsonb_typeof(c->'createdAt') is distinct from 'string'
          or jsonb_typeof(c->'id') is distinct from 'string' then
        raise exception 'Invalid INTRACOM notification cursor'
          using errcode='22023';
      end if;
      begin
        cursor_created_at := (c->>'createdAt')::timestamptz;
        cursor_id := (c->>'id')::uuid;
      exception when others then
        raise exception 'Invalid INTRACOM notification cursor'
          using errcode='22023';
      end;
    end if;

    select count(*) into unread_count
    from intracom.notification_inbox i
    join intracom.thread t on t.workspace_id=i.workspace_id and t.id=i.thread_id
    where i.workspace_id=w and i.recipient_id=u and i.read_at is null
      and t.department_id=any(coalesce(allowed,'{}'::text[]));

    select count(*) into total_count
    from intracom.notification_inbox i
    join intracom.thread t on t.workspace_id=i.workspace_id and t.id=i.thread_id
    where i.workspace_id=w and i.recipient_id=u
      and t.department_id=any(coalesce(allowed,'{}'::text[]))
      and (notification_kind='all'
        or (notification_kind='unread' and i.read_at is null)
        or i.kind=notification_kind);

    with page as (
      select i.id,i.created_at,
        jsonb_build_object(
          'id',i.id,'kind',i.kind,'eventKind',e.event_kind,
          'threadId',i.thread_id,
          'threadReference',intracom.display_reference(t.reference_no),
          'threadTitle',t.title,'departmentId',t.department_id,
          'eventVersion',i.event_version,'actorId',i.actor_id,
          'actor',e.actor_snapshot,'replyId',i.target_reply_id,
          'createdAt',i.created_at,'readAt',i.read_at,'isUnread',i.read_at is null
        ) as item
      from intracom.notification_inbox i
      join intracom.thread t on t.workspace_id=i.workspace_id and t.id=i.thread_id
      join intracom.thread_event e on e.workspace_id=i.workspace_id
        and e.thread_id=i.thread_id and e.version=i.event_version
      where i.workspace_id=w and i.recipient_id=u
        and t.department_id=any(coalesce(allowed,'{}'::text[]))
        and (notification_kind='all'
          or (notification_kind='unread' and i.read_at is null)
          or i.kind=notification_kind)
        and (cursor_created_at is null
          or (i.created_at,i.id) < (cursor_created_at,cursor_id))
      order by i.created_at desc,i.id desc
      limit n+1
    ),
    selected as (
      select * from page
      order by created_at desc,id desc
      limit n
    )
    select
      coalesce(jsonb_agg(selected.item order by selected.created_at desc,selected.id desc),'[]'::jsonb),
      (select count(*) > n from page),
      case when (select count(*) > n from page) then (
        select jsonb_build_object('createdAt',selected.created_at,'id',selected.id)
        from selected
        order by selected.created_at asc,selected.id asc
        limit 1
      ) else null end
    into notifications,has_more,next_cursor
    from selected;

    return jsonb_build_object(
      'contract','intracom-list-v1','workspaceId',w,'items','[]'::jsonb,
      'nextCursor',next_cursor,'notifications',notifications,'unreadCount',unread_count,
      'totalCount',total_count,'hasMore',has_more
    );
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

create or replace function intracom.set_thread_personal_state(
  w uuid, u uuid, k uuid, t uuid, v bigint, a text, r jsonb, p_thread intracom.thread
) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare
  command jsonb;
  result jsonb;
  at_time timestamptz := clock_timestamp();
  next_read_version bigint;
begin
  if a is null or a not in ('follow','unfollow','mark-read','mark-unread')
      or jsonb_typeof(r) is distinct from 'object' then
    raise exception 'Invalid personal thread-state command' using errcode='22023';
  end if;

  if a in ('follow','unfollow') then
    if r is distinct from '{}'::jsonb then
      raise exception 'Follow commands do not accept a record payload' using errcode='22023';
    end if;
    if a='follow' then
      insert into intracom.thread_follow (workspace_id,thread_id,user_id,followed_at)
      values (w,t,u,at_time)
      on conflict (workspace_id,thread_id,user_id) do nothing;
    else
      delete from intracom.thread_follow where workspace_id=w and thread_id=t and user_id=u;
    end if;
  elsif a in ('mark-read','mark-unread') and r ? 'notificationId' then
    if r <> jsonb_build_object('notificationId',r->'notificationId')
        or jsonb_typeof(r->'notificationId') is distinct from 'string' then
      raise exception 'Invalid notification read-state payload' using errcode='22023';
    end if;
    update intracom.notification_inbox
    set read_at=case when a='mark-read' then coalesce(read_at,at_time) else null end
    where workspace_id=w and thread_id=t and recipient_id=u
      and id=(r->>'notificationId')::uuid;
    if not found then
      raise exception 'Notification unavailable' using errcode='P0002';
    end if;
  elsif a in ('mark-read','mark-unread') and r='{}'::jsonb then
    next_read_version := case
      when a='mark-read' then p_thread.version
      else greatest(0,p_thread.version-1)
    end;
    insert into intracom.thread_read_state
      (workspace_id,thread_id,user_id,last_read_version,updated_at)
    values (w,t,u,next_read_version,at_time)
    on conflict (workspace_id,thread_id,user_id) do update
    set last_read_version=excluded.last_read_version,updated_at=excluded.updated_at;
  else
    raise exception 'Invalid personal thread-state payload' using errcode='22023';
  end if;

  if p_thread.workspace_id is distinct from w
      or p_thread.id is distinct from t
      or p_thread.version is distinct from v then
    raise exception 'Thread version changed; refresh before retrying' using errcode='PT409';
  end if;

  command := jsonb_build_object('threadId',t,'expectedVersion',v,'action',a,'record',r);
  result := jsonb_build_object(
    'contract','intracom-command-v1','workspaceId',w,'requestId',k,
    'threadId',t,'referenceNo',p_thread.reference_no,'version',p_thread.version,
    'status',p_thread.status,'replayed',false
  );
  insert into intracom.command_receipt
    (workspace_id,actor_id,request_id,request,response)
  values (w,u,k,command,result);

  begin
    perform realtime.send(
      jsonb_build_object('thread_id',t,'event_version',p_thread.version,'change_type','personal-state'),
      'intracom-change','chatroom:user:'||u::text,true
    );
  exception when others then
    raise warning 'INTRACOM personal-state broadcast failed for thread % (SQLSTATE %)',t,SQLSTATE;
  end;

  return result;
end $$;

commit;
