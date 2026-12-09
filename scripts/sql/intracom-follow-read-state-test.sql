-- CP-INTRACOM-NATIVE-06A.1 disposable PostgreSQL 17 acceptance.
-- Run after the existing INTRACOM core, signed RPC and directory fixtures.
\set ON_ERROR_STOP on
\ir ../../supabase/migration-candidates/intracom-follow-read-state-notifications.sql

do $test$
declare
  w uuid := '00000000-0000-4000-8000-000000000001';
  sales uuid := '00000000-0000-4000-8000-000000000011';
  eng uuid := '00000000-0000-4000-8000-000000000012';
  old_thread uuid;
  new_thread uuid;
  result jsonb;
begin
  select id into old_thread from intracom.thread
  where workspace_id=w and title='Fixture issue'
  order by created_at limit 1;

  assert old_thread is not null;
  assert not exists (
    select 1 from intracom.notification_event
    where workspace_id=w and thread_id=old_thread
  ), 'Existing discussion history must not be backfilled into the new event journal.';
  assert not exists (
    select 1 from intracom.thread_read_state
    where workspace_id=w and thread_id=old_thread
  ), 'Existing discussions must not receive synthetic read cursors.';

  result := intracom.submit(
    w, sales, gen_random_uuid(), null, null, 'create',
    jsonb_build_object('departmentId','SALES','type','Topic',
      'title','06A.1 event journal fixture','body','Transactional notification event test')
  );
  new_thread := (result->>'threadId')::uuid;

  assert (select count(*)=1 from intracom.notification_event
    where workspace_id=w and thread_id=new_thread and thread_version=1 and event_kind='create'),
    'Thread creation must atomically record one notification event.';
  assert exists (
    select 1 from intracom.thread_follow
    where workspace_id=w and thread_id=new_thread and user_id=sales and is_following
  ), 'Thread authors must automatically follow the discussion.';
  assert exists (
    select 1 from intracom.thread_read_state
    where workspace_id=w and thread_id=new_thread and user_id=sales and last_read_version=1
  ), 'The actor must be marked read through the event they created.';
  assert not exists (
    select 1 from intracom.thread_read_state
    where workspace_id=w and thread_id=new_thread and user_id=eng
  ), 'Read cursors must remain per-user.';

  result := intracom.submit(
    w, eng, gen_random_uuid(), new_thread, 1, 'reply',
    jsonb_build_object('body','Engineering follow-up')
  );

  assert (result->>'version')::bigint=2;
  assert (select count(*)=2 from intracom.notification_event
    where workspace_id=w and thread_id=new_thread),
    'Each new thread event must produce one notification journal row.';
  assert exists (
    select 1 from intracom.thread_read_state
    where workspace_id=w and thread_id=new_thread and user_id=eng and last_read_version=2
  ), 'The replying actor must be marked read through their committed reply.';
  assert exists (
    select 1 from intracom.notification_event n
    join intracom.thread_read_state r
      on r.workspace_id=n.workspace_id and r.thread_id=n.thread_id and r.user_id=sales
    where n.workspace_id=w and n.thread_id=new_thread
      and n.thread_version>r.last_read_version
  ), 'New activity must remain unread for other users until they read it.';

  raise notice 'INTRACOM_06A1_FOLLOW_READ_NOTIFICATION_JOURNAL_PASS';
end
$test$;
