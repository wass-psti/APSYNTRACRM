\set ON_ERROR_STOP on
-- Runs after intracom-follow-read-notification-test.sql in the same disposable PostgreSQL 17 service.

create temporary table intracom_06a2_public_rpc_before as
select p.proname,pg_get_function_identity_arguments(p.oid) as identity_arguments,
       pg_get_functiondef(p.oid) as definition,coalesce(p.proacl::text,'<default>') as acl,
       p.proowner::regrole::text as owner
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in (
 'intracom_directory_v1','intracom_list_v1','intracom_detail_v1','intracom_submit_v1',
 'intracom_receipt_v1','intracom_toolbox_v1','intracom_participation_v1'
);

\ir ../../supabase/migration-candidates/intracom-notification-inbox.sql

do $$
declare before_count integer; after_count integer;
begin
 select count(*) into before_count from intracom_06a2_public_rpc_before;
 select count(*) into after_count from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname like 'intracom\_%' escape '\';
 assert before_count=7;
 assert after_count=7;
 assert not exists (
  select 1 from intracom_06a2_public_rpc_before b
  full join (
   select p.proname,pg_get_function_identity_arguments(p.oid) as identity_arguments,
          pg_get_functiondef(p.oid) as definition,coalesce(p.proacl::text,'<default>') as acl,
          p.proowner::regrole::text as owner
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname in (
    'intracom_directory_v1','intracom_list_v1','intracom_detail_v1','intracom_submit_v1',
    'intracom_receipt_v1','intracom_toolbox_v1','intracom_participation_v1'
   )
  ) a using (proname,identity_arguments)
  where b.proname is null or a.proname is null or b.definition is distinct from a.definition
     or b.acl is distinct from a.acl or b.owner is distinct from a.owner
 );
 assert exists (
  select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='intracom' and c.relname='notification_inbox' and c.relrowsecurity
 );
 assert not has_table_privilege('authenticated','intracom.notification_inbox','select');
 assert not has_table_privilege('authenticated','intracom.notification_inbox','insert');
 assert not has_function_privilege('authenticated','intracom.fanout_thread_notifications()','execute');
 assert not exists (select 1 from intracom.notification_outbox where processed_at is null);
 assert (select count(*) from intracom.notification_inbox)=0;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        engineering uuid:='00000000-0000-4000-8000-000000000012'; result jsonb;
begin
 result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
  jsonb_build_object('departmentId','SALES','type','Topic','title','06A.2 mention fixture',
   'body','Mention notification test','mentions',jsonb_build_array(engineering)));
 assert (result->>'version')::bigint=1;
 perform set_config('fixture.intracom06a2_mention_thread',result->>'threadId',false);
end $$;
reset role;

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        t uuid:=current_setting('fixture.intracom06a2_mention_thread')::uuid;
        engineering uuid:='00000000-0000-4000-8000-000000000012'; n uuid;
begin
 select id into n from intracom.notification_inbox
 where workspace_id=w and recipient_id=engineering and thread_id=t
   and event_version=1 and kind='mention';
 assert n is not null;
 assert (select count(*) from intracom.notification_inbox where thread_id=t)=1;
 assert not exists (select 1 from intracom.notification_inbox
   where thread_id=t and recipient_id='00000000-0000-4000-8000-000000000011');
 perform set_config('fixture.intracom06a2_mention_notification',n::text,false);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        t uuid:=current_setting('fixture.intracom06a2_mention_thread')::uuid;
        n uuid:=current_setting('fixture.intracom06a2_mention_notification')::uuid;
        result jsonb; inbox jsonb; detail jsonb; event_count integer;
begin
 inbox:=public.intracom_list_v1(w,'{"notificationInbox":true,"notificationKind":"mention"}',50,null);
 assert jsonb_array_length(inbox->'notifications')=1;
 assert (inbox->>'unreadCount')::integer=1;
 assert (inbox->'notifications'->0->>'id')=n::text;
 assert (inbox->'notifications'->0->>'threadId')=t::text;
 assert (inbox->'notifications'->0->>'kind')='mention';
 assert (inbox->'notifications'->0->>'isUnread')::boolean=true;

 detail:=public.intracom_detail_v1(w,t);
 event_count:=jsonb_array_length(detail->'events');
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'mark-read',jsonb_build_object('notificationId',n));
 assert (result->>'version')::bigint=1;
 inbox:=public.intracom_list_v1(w,'{"notificationInbox":true,"notificationKind":"all"}',50,null);
 assert (inbox->>'unreadCount')::integer=0;
 assert (inbox->'notifications'->0->>'isUnread')::boolean=false;

 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'mark-unread',jsonb_build_object('notificationId',n));
 assert (result->>'version')::bigint=1;
 inbox:=public.intracom_list_v1(w,'{"notificationInbox":true,"notificationKind":"mention"}',50,null);
 assert (inbox->>'unreadCount')::integer=1;
 assert (inbox->'notifications'->0->>'isUnread')::boolean=true;

 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'mark-read','{}'::jsonb);
 assert (result->>'version')::bigint=1;
 detail:=public.intracom_detail_v1(w,t);
 assert jsonb_array_length(detail->'events')=event_count;
 assert (detail->'thread'->>'version')::bigint=1;
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'follow','{}'::jsonb);
 assert (result->>'version')::bigint=1;
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        t uuid:=current_setting('fixture.intracom06a2_mention_thread')::uuid;
        engineering uuid:='00000000-0000-4000-8000-000000000012'; result jsonb;
begin
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'reply',
  jsonb_build_object('body','Reply with a direct mention','mentions',jsonb_build_array(engineering)));
 assert (result->>'version')::bigint=2;
 perform set_config('fixture.intracom06a2_mention_reply',result->>'replyId',false);
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,2,'reply',jsonb_build_object('body','Followed discussion reply'));
 assert (result->>'version')::bigint=3;
 perform set_config('fixture.intracom06a2_followed_reply',result->>'replyId',false);
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        t uuid:=current_setting('fixture.intracom06a2_mention_thread')::uuid;
        mention_reply uuid:=current_setting('fixture.intracom06a2_mention_reply')::uuid;
        followed_reply uuid:=current_setting('fixture.intracom06a2_followed_reply')::uuid;
        inbox jsonb;
begin
 inbox:=public.intracom_list_v1(w,'{"notificationInbox":true,"notificationKind":"mention"}',50,null);
 assert exists (select 1 from jsonb_array_elements(inbox->'notifications') as n(value)
  where n.value->>'threadId'=t::text and n.value->>'eventVersion'='2'
   and n.value->>'replyId'=mention_reply::text);
 inbox:=public.intracom_list_v1(w,'{"notificationInbox":true,"notificationKind":"reply"}',50,null);
 assert exists (select 1 from jsonb_array_elements(inbox->'notifications') as n(value)
  where n.value->>'threadId'=t::text and n.value->>'eventVersion'='3'
   and n.value->>'replyId'=followed_reply::text);
end $$;

select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        sales uuid:='00000000-0000-4000-8000-000000000011'; result jsonb; t uuid;
begin
 result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
  jsonb_build_object('departmentId','ENG','type','Issue','title','06A.2 assignment fixture',
   'body','Assignment and lifecycle notification test'));
 t:=(result->>'threadId')::uuid;
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'transfer',
  jsonb_build_object('departmentId','SALES','ownerId',sales));
 assert (result->>'version')::bigint=2;
 perform set_config('fixture.intracom06a2_assignment_thread',t::text,false);
end $$;
reset role;
do $$
begin
  assert (select count(*) from intracom.notification_inbox
    where workspace_id='00000000-0000-4000-8000-000000000001'
      and recipient_id='00000000-0000-4000-8000-000000000012'
      and thread_id=current_setting('fixture.intracom06a2_mention_thread')::uuid
      and event_version=2)=1;
  assert (select kind from intracom.notification_inbox
    where workspace_id='00000000-0000-4000-8000-000000000001'
      and recipient_id='00000000-0000-4000-8000-000000000012'
      and thread_id=current_setting('fixture.intracom06a2_mention_thread')::uuid
      and event_version=2)='mention';
end $$;


set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        t uuid:=current_setting('fixture.intracom06a2_assignment_thread')::uuid; result jsonb;
begin
 result:=public.intracom_submit_v1(w,gen_random_uuid(),t,2,'request-close',
  jsonb_build_object('outcome','Resolved','summary','Lifecycle notification fixture'));
 assert (result->>'version')::bigint=3;
end $$;
reset role;

do $$
declare w uuid:='00000000-0000-4000-8000-000000000001';
        t uuid:=current_setting('fixture.intracom06a2_assignment_thread')::uuid;
        sales uuid:='00000000-0000-4000-8000-000000000011';
        engineering uuid:='00000000-0000-4000-8000-000000000012';
begin
 assert exists (select 1 from intracom.notification_inbox where workspace_id=w
  and thread_id=t and recipient_id=sales and event_version=2 and kind='assignment');
 assert exists (select 1 from intracom.notification_inbox where workspace_id=w
  and thread_id=t and recipient_id=engineering and event_version=3 and kind='lifecycle');
 assert not exists (select 1 from intracom.notification_inbox where workspace_id=w
  and thread_id=t and recipient_id=sales and event_version=3);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare inbox jsonb; t uuid:=current_setting('fixture.intracom06a2_assignment_thread')::uuid;
begin
 inbox:=public.intracom_list_v1('00000000-0000-4000-8000-000000000001',
  '{"notificationInbox":true,"notificationKind":"all"}',50,null);
 assert exists (select 1 from jsonb_array_elements(inbox->'notifications') as n(value)
  where n.value->>'threadId'=t::text and n.value->>'kind'='assignment');
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare inbox jsonb; t uuid:=current_setting('fixture.intracom06a2_assignment_thread')::uuid;
begin
 inbox:=public.intracom_list_v1('00000000-0000-4000-8000-000000000001',
  '{"notificationInbox":true,"notificationKind":"lifecycle"}',50,null);
 assert exists (select 1 from jsonb_array_elements(inbox->'notifications') as n(value)
  where n.value->>'threadId'=t::text and n.value->>'kind'='lifecycle');
end $$;
reset role;

do $$
declare t uuid:=current_setting('fixture.intracom06a2_mention_thread')::uuid;
        engineering uuid:='00000000-0000-4000-8000-000000000012';
begin
 assert exists (select 1 from realtime.messages where event='intracom-change'
  and topic='chatroom:user:'||engineering::text and private is true
  and payload->>'thread_id'=t::text and payload->>'change_type'='personal-state');
 assert not exists (select 1 from intracom.notification_outbox where processed_at is null);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
begin
 begin
  perform public.intracom_submit_v1('00000000-0000-4000-8000-000000000001',
   gen_random_uuid(),null,null,'create',
   jsonb_build_object('departmentId','SALES','type','Topic',
    'title','06A.2 rolled back notification fixture','body','Must not persist',
    'mentions',jsonb_build_array('00000000-0000-4000-8000-000000000012'::uuid)));
  raise exception 'Force notification transaction rollback' using errcode='PZ001';
 exception when sqlstate 'PZ001' then null;
 end;
end $$;
reset role;

do $$
begin
 assert not exists (select 1 from intracom.thread where title='06A.2 rolled back notification fixture');
 assert not exists (
  select 1 from intracom.notification_inbox i join intracom.thread t
   on t.workspace_id=i.workspace_id and t.id=i.thread_id
  where t.title='06A.2 rolled back notification fixture');
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  first_page jsonb;
  second_page jsonb;
  cursor_value jsonb;
begin
  first_page:=public.intracom_list_v1(w,
    '{"notificationInbox":true,"notificationKind":"unread"}',2,null);
  assert (first_page->>'totalCount')::integer >= 4;
  assert (first_page->>'unreadCount')::integer >= 4;
  assert jsonb_array_length(first_page->'notifications')=2;
  assert (first_page->>'hasMore')::boolean=true;
  cursor_value:=first_page->'nextCursor';
  assert jsonb_typeof(cursor_value)='object';
  assert cursor_value ? 'createdAt' and cursor_value ? 'id';

  second_page:=public.intracom_list_v1(w,
    '{"notificationInbox":true,"notificationKind":"unread"}',2,cursor_value);
  assert jsonb_array_length(second_page->'notifications')=2;
  assert (second_page->>'hasMore')::boolean=false;
  assert second_page->'nextCursor'='null'::jsonb;
  assert not exists (
    select 1
    from jsonb_array_elements(first_page->'notifications') a(value)
    join jsonb_array_elements(second_page->'notifications') b(value)
      on a.value->>'id'=b.value->>'id'
  );

  begin
    perform public.intracom_list_v1(w,
      '{"notificationInbox":true,"notificationKind":"all"}',2,
      '{"createdAt":"not-a-date","id":"00000000-0000-4000-8000-000000000202"}');
    raise exception 'Invalid notification cursor was accepted';
  exception when invalid_parameter_value then
    null;
  end;
end $$;
reset role;


-- A quoted reply author receives a notification even when they do not follow the thread.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  result jsonb;
  t uuid;
begin
  result:=public.intracom_submit_v1(w,gen_random_uuid(),null,null,'create',
    jsonb_build_object('departmentId','SALES','type','Topic',
      'title','06A.2 quoted reply fixture','body','Quoted reply recipient test'));
  t:=(result->>'threadId')::uuid;
  perform set_config('fixture.intracom06a2_quote_thread',t::text,false);
end $$;
reset role;

do $$
begin
  assert not exists (
    select 1 from intracom.thread_follow
    where workspace_id='00000000-0000-4000-8000-000000000001'
      and thread_id=current_setting('fixture.intracom06a2_quote_thread')::uuid
      and user_id='00000000-0000-4000-8000-000000000012'
  );
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.intracom06a2_quote_thread')::uuid;
  result jsonb;
begin
  result:=public.intracom_submit_v1(w,gen_random_uuid(),t,1,'reply',
    jsonb_build_object('body','Reply authored by the quoted recipient'));
  assert (result->>'version')::bigint=2;
  perform set_config('fixture.intracom06a2_quote_source_reply',result->>'replyId',false);
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

do $$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.intracom06a2_quote_thread')::uuid;
  source_reply uuid:=current_setting('fixture.intracom06a2_quote_source_reply')::uuid;
  result jsonb;
begin
  result:=public.intracom_submit_v1(w,gen_random_uuid(),t,2,'reply',
    jsonb_build_object('body','Reply that quotes the earlier response','quotedReplyId',source_reply));
  assert (result->>'version')::bigint=3;
  perform set_config('fixture.intracom06a2_quote_response_reply',result->>'replyId',false);
end $$;
reset role;

do $$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.intracom06a2_quote_thread')::uuid;
  engineering uuid:='00000000-0000-4000-8000-000000000012';
  response_reply uuid:=current_setting('fixture.intracom06a2_quote_response_reply')::uuid;
begin
  assert exists (
    select 1 from intracom.notification_inbox
    where workspace_id=w and recipient_id=engineering and thread_id=t
      and event_version=3 and kind='reply' and target_reply_id=response_reply
  );
  assert not exists (
    select 1 from intracom.notification_inbox
    where workspace_id=w and recipient_id=engineering and thread_id=t and event_version=2
  );
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

do $$
declare
  w uuid:='00000000-0000-4000-8000-000000000001';
  t uuid:=current_setting('fixture.intracom06a2_quote_thread')::uuid;
  response_reply uuid:=current_setting('fixture.intracom06a2_quote_response_reply')::uuid;
  inbox jsonb;
begin
  inbox:=public.intracom_list_v1(w,'{"notificationInbox":true,"notificationKind":"reply"}',50,null);
  assert exists (
    select 1 from jsonb_array_elements(inbox->'notifications') as n(value)
    where n.value->>'threadId'=t::text and n.value->>'eventVersion'='3'
      and n.value->>'replyId'=response_reply::text
  );
end $$;
reset role;

do $$ begin
  assert not exists (select 1 from intracom.notification_outbox where processed_at is null);
end $$;

\echo INTRACOM_06A2_NOTIFICATION_INBOX_PASS
