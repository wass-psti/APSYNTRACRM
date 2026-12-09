\set ON_ERROR_STOP on
\ir ../../supabase/migration-candidates/intracom-follow-read-notification.sql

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
  assert (detail->'personalState'->>'unreadCount')::integer=(v-1)::integer;
  select entry.item into list_item
  from jsonb_array_elements(public.intracom_list_v1(w,'{}'::jsonb,50,null)->'items') as entry(item)
  where entry.item->>'id'=t::text;
  assert list_item is not null;
  assert (list_item->>'isFollowing')::boolean=false;
  assert (list_item->>'isUnread')::boolean=true;
  assert (list_item->>'unreadCount')::integer=(v-1)::integer;

  perform set_config('request.jwt.claim.sub',engineering::text,false);
  perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'reply',
    '{"body":"Post-activation notification outbox event"}'::jsonb);
  assert (result->>'version')::bigint=v+1;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=false;
  assert (detail->'personalState'->>'unreadCount')::integer=0;
  after_events := jsonb_array_length(detail->'events');
  assert after_events=before_events+1;
  perform set_config('fixture.personal_thread',t::text,false);
  perform set_config('fixture.personal_version',(v+1)::text,false);
end $$;

reset role;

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
  result := public.intracom_submit_v1(w,gen_random_uuid(),t,v,'mark-read','{}'::jsonb);
  assert (result->>'version')::bigint=v;
  detail := public.intracom_detail_v1(w,t);
  assert (detail->'personalState'->>'isUnread')::boolean=false;
end $$;

reset role;
\echo INTRACOM_06A1_FOLLOW_READ_NOTIFICATION_OUTBOX_PASS
