\set ON_ERROR_STOP on

\ir intracom-realtime-fixture.sql

-- Capture the existing public RPC signatures, owners and ACLs before applying the additive private-state migration.
create temporary table intracom_06a1_public_rpc_before as
select p.proname, pg_get_function_identity_arguments(p.oid) as identity_arguments,
       pg_get_functiondef(p.oid) as definition,
       coalesce(p.proacl::text, '<default>') as acl,
       p.proowner::regrole::text as owner
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and left(p.proname,9)='intracom_';

\ir ../../supabase/migration-candidates/intracom-follow-read-notification.sql

do $$
declare before_count integer; after_count integer;
begin
  select count(*) into before_count from intracom_06a1_public_rpc_before;
  select count(*) into after_count from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and left(p.proname,9)='intracom_';
  if before_count<>7 or after_count<>before_count then
    raise exception '06A.1 changed the seven existing public INTRACOM RPC count';
  end if;
  if exists (
    select 1 from intracom_06a1_public_rpc_before b
    full join (
      select p.proname, pg_get_function_identity_arguments(p.oid) as identity_arguments,
             pg_get_functiondef(p.oid) as definition,
             coalesce(p.proacl::text,'<default>') as acl,
             p.proowner::regrole::text as owner
      from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and left(p.proname,9)='intracom_'
    ) a using (proname,identity_arguments)
    where b.proname is null or a.proname is null
       or b.definition is distinct from a.definition
       or b.acl is distinct from a.acl
       or b.owner is distinct from a.owner
  ) then
    raise exception '06A.1 changed an existing public INTRACOM RPC definition, owner or grant';
  end if;
end $$;

-- Historical activity is backfilled as processed; no old notifications are replayed.
do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  t uuid;
  event_count bigint;
  outbox_count bigint;
  pending_count bigint;
begin
  assert exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='intracom' and c.relname='thread_follow' and c.relrowsecurity);
  assert exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='intracom' and c.relname='thread_read_state' and c.relrowsecurity);
  assert exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='intracom' and c.relname='notification_outbox' and c.relrowsecurity);
  assert not has_table_privilege('authenticated','intracom.thread_follow','select');
  assert not has_table_privilege('authenticated','intracom.thread_read_state','select');
  assert not has_table_privilege('authenticated','intracom.notification_outbox','select');
  assert not has_function_privilege('authenticated','intracom.thread_personal_state(uuid,uuid,uuid)','execute');
  assert not has_function_privilege('authenticated','intracom.set_thread_personal_state(uuid,uuid,uuid,uuid,bigint,text,jsonb,intracom.thread)','execute');
  assert not exists (select 1 from realtime.messages where event='intracom-change');
  select id into t from intracom.thread where workspace_id=w and title='Signed sales fixture'
    order by created_at desc limit 1;
  assert t is not null;
  select count(*) into event_count from intracom.thread_event where workspace_id=w and thread_id=t;
  select count(*) into outbox_count from intracom.notification_outbox where workspace_id=w and thread_id=t;
  select count(*) into pending_count from intracom.notification_outbox
    where workspace_id=w and thread_id=t and processed_at is null;
  assert event_count > 0;
  assert outbox_count=event_count;
  assert pending_count=0;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  engineering uuid := '00000000-0000-4000-8000-000000000012';
  sales uuid := '00000000-0000-4000-8000-000000000011';
  t uuid;
  v bigint;
  k uuid := gen_random_uuid();
  result jsonb;
  detail jsonb;
  list_item jsonb;
  before_events integer;
  after_events integer;
begin
  select (entry.item->>'id')::uuid into t
  from jsonb_array_elements(public.intracom_list_v1(w,'{}'::jsonb,50,null)->'items') as entry(item)
  where entry.item->>'title'='Signed sales fixture';
  assert t is not null;
  detail := public.intracom_detail_v1(w,t);
  v := (detail->'thread'->>'version')::bigint;
  assert (detail->'personalState'->>'isFollowing')::boolean=false;
  assert (detail->'personalState'->>'isUnread')::boolean=false;
  assert (detail->'personalState'->>'unreadCount')::integer=0;
  before_events := jsonb_array_length(detail->'events');

  result := public.intracom_submit_v1(w,k,t,v,'follow','{}'::jsonb);
  assert result->>'contract'='intracom-command-v1';
  assert (result->>'version')::bigint=v;
  assert (result->>'replayed')::boolean=false;
  assert (public.intracom_submit_v1(w,k,t,v,'follow','{}'::jsonb)->>'replayed')::boolean=true;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isFollowing')::boolean=true;
  begin
    perform public.intracom_submit_v1(w,k,t,v,'unfollow','{}'::jsonb);
    raise exception 'Conflicting personal-state request envelope was accepted';
  exception when sqlstate 'PT409' then null;
  end;

  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'mark-unread','{}'::jsonb);
  assert (result->>'version')::bigint=v;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=true;
  assert (detail->'personalState'->>'unreadCount')::integer=1;
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'mark-read','{}'::jsonb);
  assert (result->>'version')::bigint=v;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=false;
  assert (detail->'personalState'->>'unreadCount')::integer=0;
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'unfollow','{}'::jsonb);
  assert (result->>'version')::bigint=v;
  assert (public.intracom_detail_v1(w,t)->'personalState'->>'isFollowing')::boolean=false;
  assert (public.intracom_submit_v1(w,k,t,v,'follow','{}'::jsonb)->>'replayed')::boolean=true;
  assert (public.intracom_detail_v1(w,t)->'personalState'->>'isFollowing')::boolean=false;
  begin
    perform public.intracom_submit_v1(w,gen_random_uuid(),t,v-1,'follow','{}'::jsonb);
    raise exception 'Stale personal-state command was accepted';
  exception when sqlstate 'PT409' then null;
  end;

  detail := public.intracom_detail_v1(w,t);
  after_events := jsonb_array_length(detail->'events');
  assert after_events=before_events;

  perform set_config('request.jwt.claim.sub',sales::text,false);
  perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isFollowing')::boolean=false;
  assert (detail->'personalState'->>'isUnread')::boolean=true;
  assert (detail->'personalState'->>'unreadCount')::integer=(v-1)::integer;
  assert (detail->'personalState'->>'lastReadVersion')::bigint=1;
  select entry.item into list_item
  from jsonb_array_elements(public.intracom_list_v1(w,'{}'::jsonb,50,null)->'items') as entry(item)
  where entry.item->>'id'=t::text;
  assert list_item is not null;
  assert (list_item->>'isFollowing')::boolean=false;
  assert (list_item->>'isUnread')::boolean=true;
  assert (list_item->>'unreadCount')::integer=(v-1)::integer;
  assert (detail->'personalState'->>'isUnread')::boolean=(list_item->>'isUnread')::boolean;
  assert (detail->'personalState'->>'unreadCount')::integer=(list_item->>'unreadCount')::integer;
  assert (detail->'personalState'->>'lastReadVersion')::bigint=(list_item->>'lastReadVersion')::bigint;

  perform set_config('request.jwt.claim.sub',engineering::text,false);
  perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'reply',
    '{"body":"Post-activation notification outbox event"}'::jsonb);
  assert (result->>'version')::bigint=v+1;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=false;
  assert (detail->'personalState'->>'unreadCount')::integer=0;
  assert (detail->'personalState'->>'lastReadVersion')::bigint=v+1;
  after_events := jsonb_array_length(detail->'events');
  assert after_events=before_events+1;
  perform set_config('fixture.personal_thread',t::text,false);
  perform set_config('fixture.personal_version',(v+1)::text,false);
end $$;

reset role;

-- Personal-state changes notify only the acting account's other private sessions.
do $$
declare
  t uuid := current_setting('fixture.personal_thread')::uuid;
  engineering uuid := '00000000-0000-4000-8000-000000000012';
begin
  assert (
    select count(*) from realtime.messages
    where event='intracom-change'
      and payload->>'thread_id'=t::text
      and payload->>'change_type'='personal-state'
      and topic='chatroom:user:'||engineering::text
  )=4;
  assert not exists (
    select 1 from realtime.messages
    where event='intracom-change'
      and payload->>'thread_id'=t::text
      and payload->>'change_type'='personal-state'
      and topic<>'chatroom:user:'||engineering::text
  );
  assert not exists (
    select 1 from realtime.messages
    where event='intracom-change'
      and payload->>'thread_id'=t::text
      and (private is not true or (select count(*) from jsonb_object_keys(payload))<>3)
  );
end $$;

-- Each activity event broadcasts once to every active employee who can already read the discussion.
do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  t uuid := current_setting('fixture.personal_thread')::uuid;
  v bigint := current_setting('fixture.personal_version')::bigint;
  department text;
  expected_count bigint;
  actual_count bigint;
begin
  select department_id into department
  from intracom.thread where workspace_id=w and id=t;

  select count(*) into expected_count
  from public.workspace_members m
  join public.profiles p on p.id=m.user_id and p.status='active'
  where m.workspace_id=w and m.active is true
    and intracom.can_read(w,m.user_id,department);

  select count(*) into actual_count
  from realtime.messages
  where event='intracom-change'
    and payload->>'thread_id'=t::text
    and payload->>'event_version'=v::text
    and payload->>'change_type'='activity';

  assert actual_count=expected_count;
  assert actual_count>0;
  assert (
    select count(distinct topic) from realtime.messages
    where event='intracom-change'
      and payload->>'thread_id'=t::text
      and payload->>'event_version'=v::text
      and payload->>'change_type'='activity'
  )=expected_count;
  assert not exists (
    select 1 from realtime.messages
    where event='intracom-change'
      and payload->>'thread_id'=t::text
      and payload->>'event_version'=v::text
      and (private is not true or (select count(*) from jsonb_object_keys(payload))<>3)
  );
end $$;

-- The event trigger produces one pending outbox row atomically with the new event.
do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  t uuid := current_setting('fixture.personal_thread')::uuid;
  event_count bigint;
  outbox_count bigint;
  pending_count bigint;
begin
  select count(*) into event_count from intracom.thread_event where workspace_id=w and thread_id=t;
  select count(*) into outbox_count from intracom.notification_outbox where workspace_id=w and thread_id=t;
  select count(*) into pending_count from intracom.notification_outbox
    where workspace_id=w and thread_id=t and processed_at is null;
  assert outbox_count=event_count;
  assert pending_count=1;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  t uuid := current_setting('fixture.personal_thread')::uuid;
  v bigint := current_setting('fixture.personal_version')::bigint;
  result jsonb;
  detail jsonb;
begin
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=true;
  assert (detail->'personalState'->>'unreadCount')::integer=(v-1)::integer;
  begin
    perform public.intracom_submit_v1(w,gen_random_uuid(),t,v-1,'mark-read','{}'::jsonb);
    raise exception 'Stale mark-read command was accepted' using errcode='PZ001';
  exception when sqlstate 'PT409' then null;
  end;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=true;
  assert (detail->'personalState'->>'unreadCount')::integer=(v-1)::integer;
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'mark-read','{}'::jsonb);
  assert (result->>'version')::bigint=v;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=false;
end $$;

reset role;

-- New threads auto-follow their author; a later assignment auto-follows the new owner.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  engineering uuid := '00000000-0000-4000-8000-000000000012';
  result jsonb; t uuid; detail jsonb;
begin
  result := public.intracom_submit_v1(
    w, gen_random_uuid(), null, null, 'create',
    jsonb_build_object('departmentId','SALES','type','Topic',
      'title','06A.1 new-thread outbox fixture','body','Disposable creation event')
  );
  t := (result->>'threadId')::uuid;
  if t is null or (result->>'version')::bigint<>1 then
    raise exception 'The new thread command did not create version one';
  end if;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isFollowing')::boolean=true;
  assert (detail->'personalState'->>'lastReadVersion')::bigint=1;
  assert (detail->'personalState'->>'isUnread')::boolean=false;

  perform set_config('request.jwt.claim.sub',engineering::text,false);
  perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,1,'transfer',
    jsonb_build_object('departmentId','ENG','ownerId',engineering));
  assert (result->>'version')::bigint=2;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isFollowing')::boolean=true;
  assert (detail->'personalState'->>'lastReadVersion')::bigint=2;
  assert (detail->'personalState'->>'isUnread')::boolean=false;

  perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
  perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isFollowing')::boolean=true;
  assert (detail->'personalState'->>'isUnread')::boolean=true;
  assert (detail->'personalState'->>'unreadCount')::integer=1;
  perform set_config('fixture.created_thread',t::text,false);
end $$;

-- A forced rollback after the RPC returns must roll back both the event and its outbox row.
do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  t uuid := current_setting('fixture.created_thread')::uuid;
  detail jsonb; version_before bigint;
begin
  detail := public.intracom_detail_v1(w,t);
  version_before := (detail->'thread'->>'version')::bigint;
  begin
    perform public.intracom_submit_v1(
      w, gen_random_uuid(), t, version_before, 'reply',
      jsonb_build_object('body','This event must roll back with its outbox row')
    );
    raise exception 'Forced transaction rollback after outbox insert' using errcode='PZ001';
  exception when sqlstate 'PZ001' then null;
  end;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'thread'->>'version')::bigint=version_before;
  assert jsonb_array_length(detail->'events')=2;
end $$;

reset role;

do $$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  t uuid := current_setting('fixture.created_thread')::uuid;
  event_count bigint; outbox_count bigint; pending_count bigint;
begin
  select count(*) into event_count from intracom.thread_event where workspace_id=w and thread_id=t;
  select count(*) into outbox_count from intracom.notification_outbox where workspace_id=w and thread_id=t;
  select count(*) into pending_count from intracom.notification_outbox
    where workspace_id=w and thread_id=t and processed_at is null;
  assert not exists (
    select 1 from realtime.messages
    where event='intracom-change'
      and payload->>'thread_id'=t::text
      and payload->>'event_version'='3'
      and payload->>'change_type'='activity'
  );
  assert exists (select 1 from realtime.messages where event='intracom-change'
    and topic='chatroom:user:00000000-0000-4000-8000-000000000011'
    and payload->>'thread_id'=t::text and payload->>'event_version'='2'
    and payload->>'change_type'='activity');
  assert exists (select 1 from realtime.messages where event='intracom-change'
    and topic='chatroom:user:00000000-0000-4000-8000-000000000012'
    and payload->>'thread_id'=t::text and payload->>'event_version'='2'
    and payload->>'change_type'='activity');
  assert event_count=2;
  assert outbox_count=event_count;
  assert pending_count=2;
end $$;

\echo INTRACOM_06A1_FOLLOW_READ_NOTIFICATION_OUTBOX_PASS
