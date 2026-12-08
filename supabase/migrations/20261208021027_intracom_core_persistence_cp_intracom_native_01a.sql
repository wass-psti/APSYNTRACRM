-- CP-INTRACOM-NATIVE-01A production migration.
-- Source: supabase/migration-candidates/intracom-core-persistence.sql
-- Source Git blob: 5ec39d00d66651b3cbf011d24bdde68af57c87b3
-- Applied in the APSYNTRACRM production migration ledger as 20261208021027.
-- Additive private persistence only; no public RPCs or client grants.
begin;
create schema intracom;
revoke all on schema intracom from public, anon, authenticated, service_role;

create table intracom.thread (
  workspace_id uuid not null,
  id uuid not null default gen_random_uuid(),
  reference_no bigint generated always as identity,
  department_id text not null,
  publication_department_id text not null,
  author_id uuid not null,
  author_snapshot jsonb not null,
  thread_type text not null check (thread_type in ('Topic','Issue','Request','Decision')),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  status text not null default 'Open' check (status in ('Open','In Progress','Waiting for Input','Closed')),
  priority text not null default 'Normal' check (priority in ('Low','Normal','High')),
  owner_id uuid,
  target_date date,
  next_action text not null default '',
  waiting_on text,
  waiting_for text,
  waiting_since timestamptz,
  tags text[] not null default '{}',
  mentions uuid[] not null default '{}',
  related_thread_id uuid,
  pinned boolean not null default false,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  last_activity timestamptz not null default now(),
  primary key (workspace_id,id),
  unique (reference_no),
  foreign key (workspace_id,related_thread_id) references intracom.thread(workspace_id,id),
  check (related_thread_id is distinct from id),
  check (status <> 'In Progress' or thread_type <> 'Issue' or owner_id is not null),
  check ((status = 'Waiting for Input' and nullif(btrim(waiting_on),'') is not null
          and nullif(btrim(waiting_for),'') is not null and waiting_since is not null)
      or (status <> 'Waiting for Input' and waiting_on is null and waiting_for is null and waiting_since is null))
);
create index intracom_thread_department_status on intracom.thread(workspace_id,department_id,status,last_activity desc,id);
create index intracom_thread_owner on intracom.thread(workspace_id,owner_id,last_activity desc,id);
create index intracom_thread_recent on intracom.thread(workspace_id,last_activity desc,id);

-- Canonical DDA and CRM IDs are validated on commands rather than cascading
-- shared-directory deletes into historical discussion/attribution records.
create table intracom.reply (
  workspace_id uuid not null,
  thread_id uuid not null,
  id uuid not null default gen_random_uuid(),
  author_id uuid not null,
  author_snapshot jsonb not null,
  publication_department_id text not null,
  body text not null check (btrim(body) <> ''),
  quoted_reply_id uuid,
  mentions uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  hidden_by uuid,
  hidden_reason text,
  primary key (workspace_id,thread_id,id),
  foreign key (workspace_id,thread_id) references intracom.thread(workspace_id,id),
  foreign key (workspace_id,thread_id,quoted_reply_id) references intracom.reply(workspace_id,thread_id,id),
  check (quoted_reply_id is distinct from id),
  check ((hidden_at is null and hidden_by is null and hidden_reason is null) or
         (hidden_at is not null and hidden_by is not null and nullif(btrim(hidden_reason),'') is not null))
);
create index intracom_reply_chronological on intracom.reply(workspace_id,thread_id,created_at,id);

create table intracom.thread_event (
  workspace_id uuid not null,
  thread_id uuid not null,
  version bigint not null check (version > 0),
  actor_id uuid not null,
  actor_snapshot jsonb not null,
  event_kind text not null,
  before_state jsonb,
  after_state jsonb not null,
  detail jsonb not null default '{}',
  recorded_at timestamptz not null default now(),
  primary key (workspace_id,thread_id,version),
  foreign key (workspace_id,thread_id) references intracom.thread(workspace_id,id)
);
create table intracom.thread_revision (
  workspace_id uuid not null,
  thread_id uuid not null,
  version bigint not null,
  previous_body text not null,
  primary key (workspace_id,thread_id,version),
  foreign key (workspace_id,thread_id,version) references intracom.thread_event(workspace_id,thread_id,version) deferrable initially deferred
);
create table intracom.resolution (
  workspace_id uuid not null,
  thread_id uuid not null,
  version bigint not null,
  outcome text not null check (outcome in ('Resolved','Decision Recorded','Discussion Completed','Duplicate','Withdrawn')),
  summary text not null check (btrim(summary) <> ''),
  closer_id uuid not null,
  credited_id uuid,
  credited_snapshot jsonb,
  attribution_override_reason text,
  duplicate_thread_id uuid,
  closed_at timestamptz not null default now(),
  primary key (workspace_id,thread_id,version),
  foreign key (workspace_id,thread_id,version) references intracom.thread_event(workspace_id,thread_id,version) deferrable initially deferred,
  foreign key (workspace_id,duplicate_thread_id) references intracom.thread(workspace_id,id),
  check (duplicate_thread_id is distinct from thread_id),
  check ((outcome='Duplicate') = (duplicate_thread_id is not null)),
  check ((outcome in ('Resolved','Decision Recorded','Discussion Completed')) = (credited_id is not null)),
  check ((credited_id is null) = (credited_snapshot is null))
);
create table intracom.command_receipt (
  workspace_id uuid not null,
  actor_id uuid not null,
  request_id uuid not null,
  request jsonb not null,
  response jsonb,
  created_at timestamptz not null default now(),
  primary key (workspace_id,actor_id,request_id)
);

-- Internal identity and directory validation. These are not a substitute for
-- the future signed session, posting, moderation and restricted-HR boundary.
create function intracom.actor_snapshot(w uuid,u uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  select jsonb_build_object('id',p.id,'name',coalesce(nullif(btrim(p.display_name),''),d.name),
    'company',nullif(d.company,''),'office',null,'departmentId',d.department_id)
    into result
  from public.profiles p
  join public.workspace_members m on m.user_id=p.id and m.workspace_id=w and m.active
  left join dda.person d on d.workspace_id=w and d.id=p.id
  where p.id=u and p.status='active';
  if result is null then raise exception 'Active workspace identity required' using errcode='42501'; end if;
  return result;
end $$;
create function intracom.require_department(w uuid,d text) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
  if not exists(select 1 from dda.department x where x.workspace_id=w and x.id=d) then
    raise exception 'Select an existing DDA department' using errcode='22023';
  end if;
end $$;
create function intracom.require_owner(w uuid,d text,u uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
  if u is null then return; end if;
  perform intracom.actor_snapshot(w,u);
  if not exists(select 1 from dda.person p where p.workspace_id=w and p.id=u and p.department_id=d) then
    raise exception 'Select an owner in the destination department' using errcode='22023';
  end if;
end $$;
create function intracom.require_related(w uuid,d text,current_id uuid,related_id uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
  if related_id is null then return; end if;
  if related_id=current_id or not exists(select 1 from intracom.thread t where t.workspace_id=w
      and t.id=related_id and (t.department_id='HR')=(d='HR')) then
    raise exception 'Select another thread in the same audience' using errcode='22023';
  end if;
end $$;
create function intracom.mention_ids(w uuid,items jsonb) returns uuid[]
language plpgsql stable security invoker set search_path='' as $$
declare ids uuid[]; u uuid;
begin
  if items is null or items='null'::jsonb then return '{}'::uuid[]; end if;
  if jsonb_typeof(items)<>'array' then raise exception 'Mentions must be an array' using errcode='22023'; end if;
  select coalesce(array_agg(distinct x::uuid),'{}'::uuid[]) into ids from jsonb_array_elements_text(items) x;
  foreach u in array ids loop perform intracom.actor_snapshot(w,u); end loop;
  return ids;
end $$;

-- Atomic internal lifecycle transaction. Only the database owner can call it
-- at this stage. The future API derives actor from auth.uid() and checks
-- action/audience authority before invoking it, never trusting browser IDs.
create function intracom.submit(w uuid,actor uuid,request_key uuid,thread_key uuid,
  expected_version bigint,action text,record jsonb) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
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
    select * into t from intracom.thread x where x.workspace_id=w and x.id=thread_key for update;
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
end $$;

-- Private candidate only; no public RPCs, data grants, or seeded memberships.
alter table intracom.thread enable row level security;
alter table intracom.reply enable row level security;
alter table intracom.thread_event enable row level security;
alter table intracom.thread_revision enable row level security;
alter table intracom.resolution enable row level security;
alter table intracom.command_receipt enable row level security;
revoke all on all tables in schema intracom from public, anon, authenticated, service_role;
revoke all on all sequences in schema intracom from public, anon, authenticated, service_role;
revoke all on all functions in schema intracom from public, anon, authenticated, service_role;
commit;
