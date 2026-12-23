-- CP-INTRACOM-NATIVE-01A production migration.
-- Source: supabase/migration-candidates/intracom-core-read.sql
-- Source Git blob: b5889226fc0abb371c13719fe8ac1a65915c244e
-- Applied in the APSYNTRACRM production migration ledger as 20261208021107.
-- Private read contracts only; no public RPCs or client grants.
begin;

create function intracom.read_directory(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[])
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare identity jsonb; departments jsonb; people jsonb;
begin
  identity:=intracom.actor_snapshot(p_workspace_id,p_actor_id);
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'parentId',d.parent_id)
    order by d.name,d.id),'[]'::jsonb) into departments
  from dda.department d where d.workspace_id=p_workspace_id
    and d.id=any(coalesce(p_department_ids,'{}'::text[]));
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,
    'name',coalesce(nullif(btrim(p.display_name),''),d.name),
    'departmentId',case when d.department_id=any(coalesce(p_department_ids,'{}'::text[])) then d.department_id end,
    'company',nullif(d.company,''),'office',null) order by coalesce(p.display_name,d.name),p.id),'[]'::jsonb)
    into people
  from public.profiles p join public.workspace_members m on m.user_id=p.id and m.workspace_id=p_workspace_id and m.active
  left join dda.person d on d.workspace_id=p_workspace_id and d.id=p.id
  where p.status='active';
  return jsonb_build_object('contract','intracom-directory-v1','workspaceId',p_workspace_id,
    'actor',identity,'departments',departments,'people',people,'officeAvailable',false);
end $$;

create function intracom.display_reference(n bigint) returns text
language sql immutable security invoker set search_path='' as $$
  select 'IC-'||lpad(n::text,greatest(4,length(n::text)),'0')
$$;

create function intracom.list_threads(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[],
  p_filter jsonb default '{}',p_limit integer default 50,p_cursor jsonb default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  q text:=lower(btrim(coalesce(p_filter->>'query','')));
  sorting text:=coalesce(p_filter->>'sort','latest');
  start_date date:=nullif(p_filter->>'start','')::date;
  end_date date:=nullif(p_filter->>'end','')::date;
  cursor_rank integer; cursor_at timestamptz; cursor_id uuid; result jsonb;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  if jsonb_typeof(p_filter) is distinct from 'object' or p_limit is null or p_limit not between 1 and 100
    or sorting not in ('latest','relevance') or (start_date is not null and end_date is not null and start_date>end_date) then
    raise exception 'Invalid discussion filter, range or page size' using errcode='22023';
  end if;
  if p_cursor is not null then
    cursor_rank:=(p_cursor->>'rank')::integer;
    cursor_at:=(p_cursor->>'lastActivity')::timestamptz;
    cursor_id:=(p_cursor->>'id')::uuid;
    if cursor_rank is null or cursor_at is null or cursor_id is null then
      raise exception 'Invalid discussion cursor' using errcode='22023';
    end if;
  end if;
  with visible as (
    select t.*,intracom.display_reference(t.reference_no) as reference
    from intracom.thread t
    where t.workspace_id=p_workspace_id and t.department_id=any(coalesce(p_department_ids,'{}'::text[]))
      and (nullif(p_filter->>'departmentId','') is null or t.department_id=p_filter->>'departmentId')
      and (nullif(p_filter->>'type','') is null or t.thread_type=p_filter->>'type')
      and (nullif(p_filter->>'status','') is null or t.status=p_filter->>'status')
      and (nullif(p_filter->>'priority','') is null or t.priority=p_filter->>'priority')
      and (nullif(p_filter->>'ownerId','') is null or t.owner_id=nullif(p_filter->>'ownerId','')::uuid)
      and (start_date is null or (t.created_at at time zone 'Asia/Manila')::date>=start_date)
      and (end_date is null or (t.created_at at time zone 'Asia/Manila')::date<=end_date)
  ), matched as (
    select t.*,m.label,m.target,m.match_text,
      case when sorting<>'relevance' or q='' then 0
        when lower(t.reference)=q then 3 when position(q in lower(t.title))>0 then 2 else 1 end as rank
    from visible t left join lateral (
      select candidate.label,candidate.target,candidate.match_text
      from (
        select 1 as ord,'Reference' as label,null::text as target,t.reference as match_text
        union all select 2,'Title',null,t.title
        union all select 3,'Description',null,t.body
        union all select 4,'Tags',null,array_to_string(t.tags,' ')
        union all select 5,'Reply',r.id::text,r.body from intracom.reply r
          where r.workspace_id=t.workspace_id and r.thread_id=t.id and r.hidden_at is null
        union all select 6,'Resolution',r.version::text,r.summary from intracom.resolution r
          where r.workspace_id=t.workspace_id and r.thread_id=t.id
      ) candidate where q<>'' and position(q in lower(candidate.match_text))>0
      order by candidate.ord,candidate.target limit 1
    ) m on true where q='' or m.label is not null
  ), limited as (
    select t.* from matched t
    where p_cursor is null or (t.rank,t.last_activity,t.id)<(cursor_rank,cursor_at,cursor_id)
    order by t.rank desc,t.last_activity desc,t.id desc limit p_limit+1
  ), numbered as (
    select t.*,row_number() over(order by t.rank desc,t.last_activity desc,t.id desc) as rn
    from limited t
  )
  select jsonb_build_object('contract','intracom-list-v1','workspaceId',p_workspace_id,
    'items',coalesce(jsonb_agg(jsonb_build_object('id',t.id,'reference',t.reference,
      'departmentId',t.department_id,'publicationDepartmentId',t.publication_department_id,
      'type',t.thread_type,'title',t.title,'status',t.status,'priority',t.priority,'ownerId',t.owner_id,
      'createdAt',t.created_at,'lastActivity',t.last_activity,'version',t.version,'pinned',t.pinned,
      'targetDate',t.target_date,'nextAction',t.next_action,'waitingOn',t.waiting_on,
      'waitingFor',t.waiting_for,'waitingSince',t.waiting_since,'tags',t.tags,
      'match',case when t.label is not null then jsonb_build_object('label',t.label,'target',t.target,
        'excerpt',substring(t.match_text from greatest(1,position(q in lower(t.match_text))-60) for 240)) end)
      order by t.rank desc,t.last_activity desc,t.id desc) filter(where t.rn<=p_limit),'[]'::jsonb),
    'nextCursor',case when count(*)>p_limit then
      (select jsonb_build_object('rank',n.rank,'lastActivity',n.last_activity,'id',n.id)
       from numbered n where n.rn=p_limit) end) into result from numbered t;
  return result;
end $$;

create function intracom.read_thread(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[],p_thread_id uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare t intracom.thread%rowtype; replies jsonb; events jsonb; resolutions jsonb; revision_count bigint;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  select * into t from intracom.thread x where x.workspace_id=p_workspace_id and x.id=p_thread_id
    and x.department_id=any(coalesce(p_department_ids,'{}'::text[]));
  if not found then raise exception 'Thread unavailable' using errcode='P0002'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,'author',r.author_snapshot,
    'publicationDepartmentId',r.publication_department_id,'createdAt',r.created_at,
    'hidden',r.hidden_at is not null,'body',case when r.hidden_at is null then r.body end,
    'quotedReplyId',case when r.hidden_at is null then r.quoted_reply_id end,
    'mentions',case when r.hidden_at is null then to_jsonb(r.mentions) else '[]'::jsonb end)
    order by r.created_at,r.id),'[]'::jsonb) into replies
  from intracom.reply r where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  -- Ordinary activity history is not a raw audit or historical body export.
  select coalesce(jsonb_agg(jsonb_build_object('version',e.version,'kind',e.event_kind,
    'actorId',e.actor_id,'actor',e.actor_snapshot,'recordedAt',e.recorded_at,
    'replyId',case when e.event_kind='reply' then e.detail->>'replyId' end)
    order by e.version),'[]'::jsonb) into events
  from intracom.thread_event e where e.workspace_id=p_workspace_id and e.thread_id=p_thread_id;
  select coalesce(jsonb_agg(jsonb_build_object('version',r.version,'outcome',r.outcome,'summary',r.summary,
    'closerId',r.closer_id,'creditedId',r.credited_id,'credited',r.credited_snapshot,'duplicateThreadId',case when exists(select 1 from intracom.thread linked
      where linked.workspace_id=r.workspace_id and linked.id=r.duplicate_thread_id
      and linked.department_id=any(coalesce(p_department_ids,'{}'::text[]))) then r.duplicate_thread_id end,'closedAt',r.closed_at)
    order by r.version),'[]'::jsonb) into resolutions
  from intracom.resolution r where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  select count(*) into revision_count from intracom.thread_revision r
    where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  return jsonb_build_object('contract','intracom-detail-v1','workspaceId',p_workspace_id,
    'thread',(to_jsonb(t)-'related_thread_id')||jsonb_build_object('reference',intracom.display_reference(t.reference_no),
      'related_thread_id',case when exists(select 1 from intracom.thread linked where linked.workspace_id=t.workspace_id
        and linked.id=t.related_thread_id and linked.department_id=any(coalesce(p_department_ids,'{}'::text[]))) then t.related_thread_id end),
    'replies',replies,'events',events,'resolutions',resolutions,'revisionCount',revision_count);
end $$;

create function intracom.toolbox_counts(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[],
  p_department_id text default null,p_owner_id uuid default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  with visible as (
    select * from intracom.thread t where t.workspace_id=p_workspace_id and t.department_id<>'HR'
      and t.department_id=any(coalesce(p_department_ids,'{}'::text[]))
      and (p_department_id is null or t.department_id=p_department_id)
      and (p_owner_id is null or t.owner_id=p_owner_id)
  ), counts as (
    select s.status,(select count(*) from visible v where v.status=s.status) as total
    from unnest(array['Open','In Progress','Waiting for Input','Closed']) s(status)
  )
  select jsonb_build_object('contract','intracom-toolbox-v1','workspaceId',p_workspace_id,'asOf',now(),
    'counts',(select jsonb_object_agg(status,total) from counts),
    'highPriority',count(*) filter(where status<>'Closed' and priority='High'),
    'dueOrOverdue',count(*) filter(where status<>'Closed' and target_date<=(now() at time zone 'Asia/Manila')::date),
    'unassigned',count(*) filter(where status<>'Closed' and owner_id is null))
  into result from visible;
  return result;
end $$;

-- Reporting permission is a prerequisite at the future signed boundary.
-- Published identity snapshots, not current directory values, drive filters.
create function intracom.participation(p_workspace_id uuid,p_actor_id uuid,p_start date,p_end date,
  p_department_id text default null,p_company text default null,p_office text default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  if p_start is null or p_end is null or p_start>p_end then
    raise exception 'Valid reporting range required' using errcode='22023';
  end if;
  if p_office is not null then raise exception 'Canonical office source is not available' using errcode='22023'; end if;
  with published as (
    select t.id as event_id,t.author_id,t.author_snapshot,t.publication_department_id as department_id,
      t.created_at as at_time,'thread' as kind
    from intracom.thread t where t.workspace_id=p_workspace_id and t.department_id<>'HR' and t.publication_department_id<>'HR'
    union all
    select r.id,r.author_id,r.author_snapshot,r.publication_department_id,r.created_at,'reply'
    from intracom.reply r join intracom.thread t on t.workspace_id=r.workspace_id and t.id=r.thread_id
    where r.workspace_id=p_workspace_id and t.department_id<>'HR' and r.publication_department_id<>'HR' and r.hidden_at is null
  ), events as (
    select * from published e where (e.at_time at time zone 'Asia/Manila')::date between p_start and p_end
      and (p_department_id is null or e.department_id=p_department_id)
      and (p_company is null or e.author_snapshot->>'company'=p_company)
      and (p_office is null or e.author_snapshot->>'office'=p_office)
  ), people as (
    select author_id,(array_agg(author_snapshot->>'name' order by at_time desc,event_id desc))[1] as name,
      count(*) filter(where kind='thread') as threads,count(*) filter(where kind='reply') as replies,count(*) as total
    from events group by author_id
  ), departments as (
    select department_id,count(*) filter(where kind='thread') as threads,count(*) filter(where kind='reply') as replies,
      count(distinct author_id) as contributors from events group by department_id
  ), weeks as (
    select date_trunc('week',at_time at time zone 'Asia/Manila')::date as week,
      count(*) filter(where kind='thread') as threads,count(*) filter(where kind='reply') as replies
    from events group by 1
  )
  select jsonb_build_object('contract','intracom-participation-v1','workspaceId',p_workspace_id,'start',p_start,'end',p_end,
    'refreshedAt',now(),'contributors',(select count(*) from people),
    'people',coalesce((select jsonb_agg(to_jsonb(p) order by p.total desc,p.name,p.author_id) from people p),'[]'::jsonb),
    'departments',coalesce((select jsonb_agg(to_jsonb(d) order by d.department_id) from departments d),'[]'::jsonb),
    'weekly',coalesce((select jsonb_agg(to_jsonb(w) order by w.week) from weeks w),'[]'::jsonb))
    into result;
  return result;
end $$;

revoke all on all functions in schema intracom from public, anon, authenticated, service_role;
commit;
