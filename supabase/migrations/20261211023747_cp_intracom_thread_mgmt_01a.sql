-- CP-INTRACOM-THREAD-MGMT-01A: production migration; qualified in disposable PostgreSQL 17 and signed GoTrue/Chromium.

-- Baseline: abf48e5845544bae75e5095965ab34f95e24f2fb

-- Retain thread identity and dependent history; deletion removes normal portal visibility.

begin;

alter table intracom.thread add column deleted_at timestamptz, add column deleted_by uuid,
  add constraint intracom_thread_deletion_pair check ((deleted_at is null) = (deleted_by is null));

CREATE OR REPLACE FUNCTION intracom.thread_actions(w uuid, u uuid, t intracom.thread)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare moderator boolean:=intracom.can_moderate(w,u,t.department_id);
  author_or_owner boolean:=u=t.author_id or coalesce(u=t.owner_id,false);
  result text[]:='{}';
begin
 if t.deleted_at is not null then return result; end if;
 if t.status='Closed' then
   if t.department_id<>'HR' or intracom.can_post(w,u,t.department_id) then result:=array['request-reopen']; end if;
   if moderator then result:=result||array['reopen','pin']; end if;
 else
   if t.department_id<>'HR' or intracom.can_post(w,u,t.department_id) then result:=array['reply','attach']; end if;
   if u=t.author_id and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id)) then result:=result||array['edit','rename','delete']; end if;
   if author_or_owner and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id)) then result:=result||array['request-close']; end if;
   if moderator or (u=t.owner_id and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id))) then result:=result||array['update']; end if;
   if moderator then result:=result||array['transfer','close','pin','hide-reply']; end if;
 end if;
 return result;
end $function$
;

create or replace function intracom.list_threads(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[],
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
    select t.*,intracom.display_reference(t.reference_no) as reference,
      intracom.thread_actions(p_workspace_id,p_actor_id,t) as available_actions
    from intracom.thread t
    where t.workspace_id=p_workspace_id and t.deleted_at is null and t.department_id=any(coalesce(p_department_ids,'{}'::text[]))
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
      'actions',t.available_actions,'targetDate',t.target_date,'nextAction',t.next_action,'waitingOn',t.waiting_on,
      'waitingFor',t.waiting_for,'waitingSince',t.waiting_since,'tags',t.tags,
      'match',case when t.label is not null then jsonb_build_object('label',t.label,'target',t.target,
        'excerpt',substring(t.match_text from greatest(1,position(q in lower(t.match_text))-60) for 240)) end)
      order by t.rank desc,t.last_activity desc,t.id desc) filter(where t.rn<=p_limit),'[]'::jsonb),
    'nextCursor',case when count(*)>p_limit then
      (select jsonb_build_object('rank',n.rank,'lastActivity',n.last_activity,'id',n.id)
       from numbered n where n.rn=p_limit) end) into result from numbered t;
  return result;
end $$;

CREATE OR REPLACE FUNCTION intracom.read_thread(p_workspace_id uuid, p_actor_id uuid, p_department_ids text[], p_thread_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare t intracom.thread%rowtype; replies jsonb; attachments jsonb; events jsonb; resolutions jsonb; revision_count bigint;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  select * into t from intracom.thread x where x.workspace_id=p_workspace_id and x.id=p_thread_id and x.deleted_at is null
    and x.department_id=any(coalesce(p_department_ids,'{}'::text[]));
  if not found then raise exception 'Thread unavailable' using errcode='P0002'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'authorId',r.author_id,'author',r.author_snapshot,
    'publicationDepartmentId',r.publication_department_id,'createdAt',r.created_at,
    'hidden',r.hidden_at is not null,'body',case when r.hidden_at is null then r.body end,
    'quotedReplyId',case when r.hidden_at is null then r.quoted_reply_id end,
    'mentions',case when r.hidden_at is null then to_jsonb(r.mentions) else '[]'::jsonb end)
    order by r.created_at,r.id),'[]'::jsonb) into replies
  from intracom.reply r where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'uploaderId',a.uploader_id,
    'uploader',a.uploader_snapshot,'fileName',a.file_name,'contentType',a.content_type,
    'sizeBytes',a.size_bytes,'sha256',a.sha256,'objectPath',a.object_path,'createdAt',a.created_at)
    order by a.created_at,a.id),'[]'::jsonb) into attachments
  from intracom.attachment a where a.workspace_id=p_workspace_id and a.thread_id=p_thread_id;
  -- Ordinary activity history is not a raw audit or historical body export.
  select coalesce(jsonb_agg(jsonb_build_object('version',e.version,'kind',e.event_kind,
    'actorId',e.actor_id,'actor',e.actor_snapshot,'recordedAt',e.recorded_at,
    'replyId',case when e.event_kind='reply' then e.detail->>'replyId' end,
    'attachmentId',case when e.event_kind='attach' then e.detail->>'attachmentId' end)
    order by e.version),'[]'::jsonb) into events
  from intracom.thread_event e where e.workspace_id=p_workspace_id and e.thread_id=p_thread_id;
  select coalesce(jsonb_agg(jsonb_build_object('version',r.version,'outcome',r.outcome,'summary',r.summary,
    'closerId',r.closer_id,'creditedId',r.credited_id,'credited',r.credited_snapshot,'duplicateThreadId',case when exists(select 1 from intracom.thread linked
      where linked.workspace_id=r.workspace_id and linked.id=r.duplicate_thread_id
      and linked.deleted_at is null and linked.department_id=any(coalesce(p_department_ids,'{}'::text[]))) then r.duplicate_thread_id end,'closedAt',r.closed_at)
    order by r.version),'[]'::jsonb) into resolutions
  from intracom.resolution r where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  select count(*) into revision_count from intracom.thread_revision r
    where r.workspace_id=p_workspace_id and r.thread_id=p_thread_id;
  return jsonb_build_object('contract','intracom-detail-v1','workspaceId',p_workspace_id,
    'thread',(to_jsonb(t)-'related_thread_id')||jsonb_build_object('reference',intracom.display_reference(t.reference_no),
      'related_thread_id',case when exists(select 1 from intracom.thread linked where linked.workspace_id=t.workspace_id
        and linked.id=t.related_thread_id and linked.deleted_at is null and linked.department_id=any(coalesce(p_department_ids,'{}'::text[]))) then t.related_thread_id end),
    'replies',replies,'attachments',attachments,'events',events,'resolutions',resolutions,'revisionCount',revision_count);
end $function$
;

create or replace function intracom.toolbox_counts(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[],
  p_department_id text default null,p_owner_id uuid default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  perform intracom.actor_snapshot(p_workspace_id,p_actor_id);
  with visible as (
    select * from intracom.thread t where t.workspace_id=p_workspace_id and t.deleted_at is null and t.department_id<>'HR'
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

create or replace function intracom.participation(p_workspace_id uuid,p_actor_id uuid,p_start date,p_end date,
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
    from intracom.thread t where t.workspace_id=p_workspace_id and t.deleted_at is null and t.department_id<>'HR' and t.publication_department_id<>'HR'
    union all
    select r.id,r.author_id,r.author_snapshot,r.publication_department_id,r.created_at,'reply'
    from intracom.reply r join intracom.thread t on t.workspace_id=r.workspace_id and t.id=r.thread_id
    where r.workspace_id=p_workspace_id and t.deleted_at is null and t.department_id<>'HR' and r.publication_department_id<>'HR' and r.hidden_at is null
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

create or replace function intracom.require_related(w uuid,d text,current_id uuid,related_id uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
  if related_id is null then return; end if;
  if related_id=current_id or not exists(select 1 from intracom.thread t where t.workspace_id=w
      and t.id=related_id and t.deleted_at is null and (t.department_id='HR')=(d='HR')) then
    raise exception 'Select another thread in the same audience' using errcode='22023';
  end if;
end $$;

CREATE OR REPLACE FUNCTION public.intracom_attachment_storage_allowed(p_path text,p_operation text)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  parts text[] := string_to_array(p_path,'/');
  w uuid;
  t uuid;
  owner_id uuid;
  attachment_id uuid;
  actor uuid;
  thread_row intracom.thread%rowtype;
BEGIN
  IF cardinality(parts) IS DISTINCT FROM 4
    OR p_operation IS NULL
    OR p_operation NOT IN ('upload','read') THEN
    RETURN false;
  END IF;

  w:=parts[1]::uuid;
  t:=parts[2]::uuid;
  owner_id:=parts[3]::uuid;
  attachment_id:=parts[4]::uuid;
  IF p_path IS DISTINCT FROM concat_ws('/',w,t,owner_id,attachment_id) THEN
    RETURN false;
  END IF;

  actor:=intracom.require_actor(w);
  IF p_operation='upload' AND actor IS DISTINCT FROM owner_id THEN
    RETURN false;
  END IF;

  SELECT * INTO thread_row FROM intracom.thread
    WHERE workspace_id=w AND id=t AND deleted_at IS NULL;
  IF NOT FOUND OR NOT intracom.can_read(w,actor,thread_row.department_id) THEN
    RETURN false;
  END IF;

  IF p_operation='upload' THEN
    RETURN 'attach'=ANY(intracom.thread_actions(w,actor,thread_row));
  END IF;

  IF EXISTS (
    SELECT 1 FROM intracom.attachment a
    WHERE a.workspace_id=w AND a.thread_id=t
      AND a.id=attachment_id AND a.object_path=p_path
  ) THEN
    RETURN true;
  END IF;

  -- An uploader may verify a pending object before its command is committed.
  RETURN actor=owner_id AND 'attach'=ANY(intracom.thread_actions(w,actor,thread_row));
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END
$function$;

CREATE OR REPLACE FUNCTION intracom.submit(w uuid, actor uuid, request_key uuid, thread_key uuid, expected_version bigint, action text, record jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  t intracom.thread%rowtype;
  receipt intracom.command_receipt%rowtype;
  identity jsonb;
  credit_identity jsonb;
  command jsonb;
  before_state jsonb;
  result jsonb;
  event_detail jsonb := '{}'::jsonb;
  at_time timestamptz;
  d text; s text; p text; owner uuid; target date;
  wait_on text; wait_for text; wait_since timestamptz;
  related_id uuid; quote_id uuid; reply_id uuid; credited uuid; outcome text;
  attachment_id uuid; file_name text; content_type text; size_bytes bigint; sha256 text; object_path text;
begin
  if request_key is null or action is null or jsonb_typeof(record) is distinct from 'object' then
    raise exception 'Request key, action and record are required' using errcode='22023';
  end if;
  identity:=intracom.actor_snapshot(w,actor);
  command:=jsonb_build_object('threadId',thread_key,'expectedVersion',expected_version,'action',action,'record',record);
  insert into intracom.command_receipt(workspace_id,actor_id,request_id,request)
    values(w,actor,request_key,command) on conflict do nothing;
  if not found then
    select * into strict receipt from intracom.command_receipt c
      where c.workspace_id=w and c.actor_id=actor and c.request_id=request_key;
    if receipt.request is distinct from command then
      raise exception 'Request key already used for a different command' using errcode='PT409';
    end if;
    return receipt.response || jsonb_build_object('replayed',true);
  end if;
  at_time:=clock_timestamp();
  if action='create' then
    if thread_key is not null or expected_version is not null then
      raise exception 'Create does not accept an existing thread or version' using errcode='22023';
    end if;
    d:=record->>'departmentId';
    owner:=nullif(record->>'ownerId','')::uuid;
    related_id:=nullif(record->>'relatedThreadId','')::uuid;
    perform intracom.require_department(w,d);
    perform intracom.require_owner(w,d,owner);
    perform intracom.require_related(w,d,null,related_id);
    insert into intracom.thread(workspace_id,department_id,publication_department_id,author_id,
      author_snapshot,thread_type,title,body,priority,owner_id,target_date,next_action,tags,mentions,
      related_thread_id,created_at,last_activity)
    values(w,d,d,actor,identity,record->>'type',btrim(record->>'title'),btrim(record->>'body'),
      coalesce(record->>'priority','Normal'),owner,nullif(record->>'targetDate','')::date,
      coalesce(record->>'nextAction',''),
      array(select distinct btrim(x) from jsonb_array_elements_text(coalesce(record->'tags','[]'::jsonb)) x where btrim(x)<>''),
      intracom.mention_ids(w,record->'mentions'),related_id,at_time,at_time) returning * into t;
  else
    select * into t from intracom.thread x where x.workspace_id=w and x.id=thread_key and x.deleted_at is null for update;
    if not found then raise exception 'Thread unavailable' using errcode='P0002'; end if;
    if expected_version is distinct from t.version then
      raise exception 'Thread version changed; refresh before retrying' using errcode='PT409';
    end if;
    at_time:=clock_timestamp();
    before_state:=to_jsonb(t);
    if action in ('reopen','request-reopen') then
      if t.status<>'Closed' or nullif(btrim(record->>'reason'),'') is null then
        raise exception 'A closed thread and reopening reason are required' using errcode='22023';
      end if;
      event_detail:=jsonb_build_object('reason',record->>'reason');
      if action='reopen' then
        owner:=case when record?'ownerId' then nullif(record->>'ownerId','')::uuid else t.owner_id end;
        perform intracom.require_owner(w,t.department_id,owner);
        target:=case when record?'targetDate' then nullif(record->>'targetDate','')::date else t.target_date end;
        update intracom.thread set status='Open',owner_id=owner,target_date=target
          where workspace_id=w and id=t.id;
      end if;
    elsif action='pin' then
      update intracom.thread set pinned=not pinned where workspace_id=w and id=t.id;
    else
      if t.status='Closed' then raise exception 'Closed threads are read-only' using errcode='22023'; end if;
      case action
      when 'rename' then
        if jsonb_typeof(record->'title') is distinct from 'string' or record - 'title' <> '{}'::jsonb
            or nullif(btrim(record->>'title'),'') is null then
          raise exception 'A non-empty discussion title is required' using errcode='22023';
        end if;
        update intracom.thread set title=btrim(record->>'title') where workspace_id=w and id=t.id;
      when 'edit' then
        insert into intracom.thread_revision values(w,t.id,t.version+1,t.body);
        update intracom.thread set body=btrim(record->>'body') where workspace_id=w and id=t.id;
      when 'reply' then
        quote_id:=nullif(record->>'quotedReplyId','')::uuid;
        if quote_id is not null and not exists(select 1 from intracom.reply r where r.workspace_id=w
            and r.thread_id=t.id and r.id=quote_id and r.hidden_at is null) then
          raise exception 'Select an existing visible reply' using errcode='22023';
        end if;
        insert into intracom.reply(workspace_id,thread_id,author_id,author_snapshot,publication_department_id,
          body,quoted_reply_id,mentions,created_at)
        values(w,t.id,actor,identity,t.department_id,btrim(record->>'body'),quote_id,
          intracom.mention_ids(w,record->'mentions'),at_time) returning id into reply_id;
        event_detail:=jsonb_build_object('replyId',reply_id);

      when 'attach' then
        if not ('attach'=any(intracom.thread_actions(w,actor,t))) then
          raise exception 'Attachment posting is not available for this discussion' using errcode='42501';
        end if;
        attachment_id:=nullif(record->>'attachmentId','')::uuid;
        file_name:=record->>'fileName';
        content_type:=lower(split_part(btrim(coalesce(record->>'contentType','')),';',1));
        size_bytes:=nullif(record->>'sizeBytes','')::bigint;
        sha256:=lower(coalesce(record->>'sha256',''));
        object_path:=record->>'objectPath';
        if attachment_id is null or file_name is null or char_length(file_name) not between 1 and 250
            or file_name in ('.','..') or position('/' in file_name)>0
            or position(chr(92) in file_name)>0 or file_name ~ '[[:cntrl:]]'
            or char_length(content_type) not between 1 and 200
            or content_type !~ '^[a-z0-9.+_-]+/[a-z0-9.+_-]+$'
            or size_bytes is null or size_bytes not between 0 and 20971520
            or sha256 !~ '^[0-9a-f]{64}$'
            or object_path is distinct from concat_ws('/',w,t.id,actor,attachment_id) then
          raise exception 'Invalid attachment metadata' using errcode='22023';
        end if;
        perform 1 from storage.objects o
          where o.bucket_id='intracom-attachments' and o.name=object_path
            and o.owner_id=actor::text
            and o.metadata->>'size'=size_bytes::text
            and lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=content_type
          for update;
        if not found then
          raise exception 'Verified attachment upload required' using errcode='22023';
        end if;
        insert into intracom.attachment(workspace_id,thread_id,id,uploader_id,uploader_snapshot,
          file_name,content_type,size_bytes,sha256,object_path,created_at)
        values(w,t.id,attachment_id,actor,identity,file_name,content_type,size_bytes,sha256,object_path,at_time);
        event_detail:=jsonb_build_object('attachmentId',attachment_id,'fileName',file_name,
          'contentType',content_type,'sizeBytes',size_bytes);
      when 'hide-reply' then
        reply_id:=nullif(record->>'replyId','')::uuid;
        if nullif(btrim(record->>'reason'),'') is null then
          raise exception 'A moderation reason is required' using errcode='22023';
        end if;
        update intracom.reply set hidden_at=at_time,hidden_by=actor,hidden_reason=btrim(record->>'reason')
          where workspace_id=w and thread_id=t.id and id=reply_id and hidden_at is null;
        if not found then raise exception 'Select a visible reply' using errcode='22023'; end if;
        event_detail:=jsonb_build_object('replyId',reply_id,'reason',record->>'reason');
      when 'update' then
        s:=coalesce(record->>'status',t.status);
        p:=coalesce(record->>'priority',t.priority);
        if s not in ('Open','In Progress','Waiting for Input') then
          raise exception 'Use the explicit close action' using errcode='22023';
        end if;
        owner:=case when record?'ownerId' then nullif(record->>'ownerId','')::uuid else t.owner_id end;
        perform intracom.require_owner(w,t.department_id,owner);
        target:=case when record?'targetDate' then nullif(record->>'targetDate','')::date else t.target_date end;
        wait_on:=case when s='Waiting for Input' then coalesce(record->>'waitingOn',t.waiting_on) end;
        wait_for:=case when s='Waiting for Input' then coalesce(record->>'waitingFor',t.waiting_for) end;
        wait_since:=case when s='Waiting for Input' then coalesce(t.waiting_since,at_time) end;
        update intracom.thread set status=s,priority=p,owner_id=owner,target_date=target,
          next_action=coalesce(record->>'nextAction',t.next_action),waiting_on=wait_on,
          waiting_for=wait_for,waiting_since=wait_since where workspace_id=w and id=t.id;
      when 'transfer' then
        d:=record->>'departmentId';
        perform intracom.require_department(w,d);
        if d=t.department_id or (d='HR')<>(t.department_id='HR') then
          raise exception 'Select another department in the same audience' using errcode='22023';
        end if;
        owner:=nullif(record->>'ownerId','')::uuid;
        perform intracom.require_owner(w,d,owner);
        update intracom.thread set department_id=d,owner_id=owner,status='Open',
          waiting_on=null,waiting_for=null,waiting_since=null,pinned=false where workspace_id=w and id=t.id;
      when 'request-close' then
        outcome:=record->>'outcome';
        if outcome is null or outcome not in ('Resolved','Decision Recorded','Discussion Completed','Duplicate','Withdrawn')
            or nullif(btrim(record->>'summary'),'') is null then
          raise exception 'Proposed outcome and summary are required' using errcode='22023';
        end if;
        event_detail:=jsonb_build_object('outcome',outcome,'summary',record->>'summary');
      when 'close' then
        outcome:=record->>'outcome';
        related_id:=nullif(record->>'duplicateThreadId','')::uuid;
        if outcome='Duplicate' then
          if related_id is null then raise exception 'Canonical duplicate reference is required' using errcode='22023'; end if;
          perform intracom.require_related(w,t.department_id,t.id,related_id);
        else related_id:=null; end if;
        if outcome in ('Resolved','Decision Recorded','Discussion Completed') then
          credited:=coalesce(nullif(record->>'creditedId','')::uuid,t.owner_id);
          credit_identity:=intracom.actor_snapshot(w,credited);
          if credited is distinct from t.owner_id and nullif(btrim(record->>'overrideReason'),'') is null then
            raise exception 'Attribution override reason is required' using errcode='22023';
          end if;
        else credited:=null; end if;
        insert into intracom.resolution(workspace_id,thread_id,version,outcome,summary,
          closer_id,credited_id,credited_snapshot,attribution_override_reason,duplicate_thread_id,closed_at)
        values(w,t.id,t.version+1,outcome,btrim(record->>'summary'),actor,credited,credit_identity,
          nullif(btrim(record->>'overrideReason'),''),related_id,at_time);
        update intracom.thread set status='Closed',waiting_on=null,waiting_for=null,waiting_since=null
          where workspace_id=w and id=t.id;
      else raise exception 'Unsupported lifecycle action' using errcode='22023';
      end case;
    end if;
    update intracom.thread set version=version+1,last_activity=at_time where workspace_id=w and id=t.id
      returning * into t;
  end if;
  insert into intracom.thread_event(workspace_id,thread_id,version,actor_id,actor_snapshot,event_kind,
    before_state,after_state,detail,recorded_at)
  values(w,t.id,t.version,actor,identity,action,before_state,to_jsonb(t),event_detail,at_time);
  result:=jsonb_build_object('contract','intracom-command-v1','workspaceId',w,'requestId',request_key,
    'threadId',t.id,'referenceNo',t.reference_no,'version',t.version,
    'status',t.status,'replyId',reply_id,'replayed',false);
  update intracom.command_receipt set response=result where workspace_id=w and actor_id=actor and request_id=request_key;
  return result;
end $function$
;

create function intracom.delete_threads(w uuid,u uuid,k uuid,t uuid,v bigint,a text,r jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
  targets jsonb;
  target jsonb;
  row_data intracom.thread%rowtype;
  anchor intracom.thread%rowtype;
  old_state jsonb;
  deleted_ids jsonb := '[]'::jsonb;
  result jsonb;
  at_time timestamptz := clock_timestamp();
  identity jsonb := intracom.actor_snapshot(w,u);
begin
  if t is null or v is null or v < 1 then
    raise exception 'A thread and current version are required' using errcode='22023';
  end if;
  if a='delete' and r='{}'::jsonb then
    targets:=jsonb_build_array(jsonb_build_object('id',t,'version',v));
  elsif a='delete-batch' and r - 'targets' = '{}'::jsonb and jsonb_typeof(r->'targets')='array' then
    targets:=r->'targets';
  else
    raise exception 'Invalid deletion payload' using errcode='22023';
  end if;
  if jsonb_array_length(targets) not between 1 and 50 then
    raise exception 'Select 1 to 50 discussions' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(targets) x
      where jsonb_typeof(x) is distinct from 'object'
        or x - 'id' - 'version' <> '{}'::jsonb
        or jsonb_typeof(x->'id') is distinct from 'string'
        or jsonb_typeof(x->'version') is distinct from 'number'
        or (x->>'version') !~ '^[1-9][0-9]*$') then
    raise exception 'Invalid deletion target' using errcode='22023';
  end if;
  if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(targets) x) <> jsonb_array_length(targets)
      or not exists(select 1 from jsonb_array_elements(targets) x
        where (x->>'id')::uuid=t and (x->>'version')::bigint=v) then
    raise exception 'Duplicate targets or invalid anchor' using errcode='22023';
  end if;
  -- Acquire locks in UUID order; a failed target rolls back the entire transaction.
  for target in select x from jsonb_array_elements(targets) x order by (x->>'id')::uuid loop
    select * into row_data from intracom.thread x
      where x.workspace_id=w and x.id=(target->>'id')::uuid and x.deleted_at is null for update;
    if not found or not coalesce(intracom.can_read(w,u,row_data.department_id),false) then
      raise exception 'Thread unavailable' using errcode='P0002';
    end if;
    if row_data.version is distinct from (target->>'version')::bigint then
      raise exception 'Thread version changed; refresh before retrying' using errcode='PT409';
    end if;
    if not coalesce('delete'=any(intracom.thread_actions(w,u,row_data)),false) then
      raise exception 'Action unavailable' using errcode='42501';
    end if;
    old_state:=to_jsonb(row_data);
    update intracom.thread set deleted_at=at_time,deleted_by=u,pinned=false,
      version=version+1,last_activity=at_time where workspace_id=w and id=row_data.id returning * into row_data;
    insert into intracom.thread_event(workspace_id,thread_id,version,actor_id,actor_snapshot,event_kind,
      before_state,after_state,detail,recorded_at)
    values(w,row_data.id,row_data.version,u,identity,'delete',old_state,to_jsonb(row_data),'{}'::jsonb,at_time);
    deleted_ids:=deleted_ids||jsonb_build_array(row_data.id);
    if row_data.id=t then anchor:=row_data; end if;
  end loop;
  result:=jsonb_build_object('contract','intracom-command-v1','workspaceId',w,'requestId',k,
    'threadId',t,'referenceNo',anchor.reference_no,'version',anchor.version,
    'status',anchor.status,'replyId',null,'replayed',false,'deletedThreadIds',deleted_ids);
  insert into intracom.command_receipt(workspace_id,actor_id,request_id,request,response)
  values(w,u,k,jsonb_build_object('threadId',t,'expectedVersion',v,'action',a,'record',r),result);
  return result;
end $$;
revoke all on function intracom.delete_threads(uuid,uuid,uuid,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;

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

  if a in ('delete','delete-batch') then
    return intracom.delete_threads(w,u,k,t,v,a,r);
  end if;

  if a='create' then
    d := r->>'departmentId';
    if not coalesce(intracom.can_post(w,u,d),false) then
      raise exception 'Posting membership required' using errcode='42501';
    end if;
  else
    select * into row_data from intracom.thread x
    where x.workspace_id=w and x.id=t and x.deleted_at is null for update;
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
      and t.deleted_at is null and t.department_id=any(coalesce(allowed,'{}'::text[]));

    select count(*) into total_count
    from intracom.notification_inbox i
    join intracom.thread t on t.workspace_id=i.workspace_id and t.id=i.thread_id
    where i.workspace_id=w and i.recipient_id=u
      and t.deleted_at is null and t.department_id=any(coalesce(allowed,'{}'::text[]))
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
        and t.deleted_at is null and t.department_id=any(coalesce(allowed,'{}'::text[]))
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

commit;
