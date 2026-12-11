-- CP-WT-ENH-02A: additive multiple task owners candidate.
-- Apply only after disposable acceptance and separately authorized activation.
begin;
alter table dda.activity add column owner_ids uuid[];
-- Existing scalar owner_id remains the compatibility projection; NULL owner_ids
-- means an existing pre-upgrade row. An empty array uses the reporting employee.
alter table dda.activity add constraint dda_activity_owner_ids_projection_check
  check (owner_ids is null or owner_id is not distinct from owner_ids[1]);

create or replace function dda.activity_json(a dda.activity) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('id',a.id,'personId',a.person_id,'departmentId',a.department_id,
    'date',to_char(a.activity_date,'YYYY-MM-DD'),'title',a.title,'details',a.details,
    'status',a.status,'categoryId',a.category_id,
    'ownerId',a.owner_id,'ownerIds',coalesce(a.owner_ids,case when a.owner_id is null then array[]::uuid[] else array[a.owner_id] end),'dueDate',to_char(a.due_date,'YYYY-MM-DD'))
$$;

create or replace function dda.snapshot(w uuid) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object(
    'workspaceId',w,
    'taskManagementEnabled',true,
    'multiTaskOwnersEnabled',true,
    'revision',coalesce((select revision from dda.workspace_state where workspace_id=w),0),
    'directory',jsonb_build_object(
      'departments',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'parentId',d.parent_id,'short',d.abbreviation) order by d.name,d.id)
        from dda.department d where d.workspace_id=w),'[]'::jsonb),
      'people',coalesce((select jsonb_agg(dda.person_json(p) order by p.name,p.id)
        from dda.person p where p.workspace_id=w),'[]'::jsonb),
      'unassigned',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) order by u.name,u.id)
        from dda.unassigned_people(w) u),'[]'::jsonb)),
    'categories',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) order by c.name,c.id)
      from dda.category c where c.workspace_id=w),'[]'::jsonb),
    'records',coalesce((select jsonb_agg(dda.activity_json(a)||jsonb_build_object('assignmentHistory',coalesce((
        select jsonb_agg(jsonb_build_object('fromOwnerId',coalesce(e.before_record->>'ownerId',e.before_record->>'personId'),
          'toOwnerId',coalesce(e.after_record->>'ownerId',e.after_record->>'personId'),
          'fromOwnerIds',coalesce(nullif(e.before_record->'ownerIds','[]'::jsonb),jsonb_build_array(coalesce(e.before_record->>'ownerId',e.before_record->>'personId'))),
          'toOwnerIds',coalesce(nullif(e.after_record->'ownerIds','[]'::jsonb),jsonb_build_array(coalesce(e.after_record->>'ownerId',e.after_record->>'personId'))),'recordedAt',e.recorded_at)
          order by r.committed_revision)
        from dda.activity_event e join dda.command_receipt r using(workspace_id,request_id)
        where e.workspace_id=a.workspace_id and e.record_id=a.id::text and e.action='save-activity'
          and e.before_record is not null
          and coalesce(nullif(e.before_record->'ownerIds','[]'::jsonb),jsonb_build_array(coalesce(e.before_record->>'ownerId',e.before_record->>'personId'))) is distinct from coalesce(nullif(e.after_record->'ownerIds','[]'::jsonb),jsonb_build_array(coalesce(e.after_record->>'ownerId',e.after_record->>'personId')))
      ),'[]'::jsonb)) order by a.activity_date desc,a.id)
      from dda.activity a where a.workspace_id=w),'[]'::jsonb))
  from agt.workspace where id=w
$$;

create or replace function dda.mutate(w uuid, actor uuid, request_key uuid, expected bigint, action text, record jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  rev bigint;
  input jsonb;
  receipt dda.command_receipt%rowtype;
  previous dda.activity%rowtype;
  updated dda.activity%rowtype;
  cat dda.category%rowtype;
  record_id uuid;
  record_key text;
  parent_key text;
  dept dda.department%rowtype;
  subject dda.person%rowtype;
  source_name text;
  head_flag boolean;
  replaced_head dda.person%rowtype;
  person_id uuid;
  department_id text;
  activity_date date;
  task_owner uuid;
  task_owners uuid[];
  task_due date;
  before_value jsonb;
  after_value jsonb;
begin
  if w is null or actor is null or request_key is null or expected is null or expected<0 or
     action is null or jsonb_typeof(record) is distinct from 'object' then
    raise exception 'Invalid DDA command';
  end if;
  -- The signed RPC boundary supplies the authenticated CRM actor.
  -- Activity subjects, unlike actors, must exist in the workforce directory.
  insert into dda.workspace_state(workspace_id) values(w) on conflict do nothing;
  select revision into strict rev from dda.workspace_state where workspace_id=w for update;
  input:=jsonb_build_object('actor',actor,'expectedRevision',expected,'action',action,'record',record);
  select * into receipt from dda.command_receipt where workspace_id=w and request_id=request_key;
  if found then
    if receipt.command<>input then raise exception 'DDA request ID reused with different input'; end if;
    if receipt.rejection_reason is not null then raise exception 'DDA command already rejected'; end if;
    return dda.snapshot(w)||jsonb_build_object('acknowledgedRequestId',request_key,'acknowledgedRevision',receipt.committed_revision,'replayed',true);
  end if;
  if rev<>expected then raise exception 'DDA revision conflict'; end if;
  record_key:=nullif(btrim(record->>'id'),'');
  if record_key is null then raise exception 'Missing DDA record ID'; end if;
  if action<>'save-department' then record_id:=record_key::uuid; end if;

  if action='save-activity' then
    select * into previous from dda.activity a where a.workspace_id=w and a.id=record_id;
    person_id:=(record->>'personId')::uuid;
    activity_date:=(record->>'date')::date;
    if activity_date is null or to_char(activity_date,'YYYY-MM-DD') is distinct from record->>'date' then
      raise exception 'Invalid DDA activity date';
    end if;
    if previous.id is not null then
      if previous.person_id is distinct from person_id or previous.activity_date is distinct from activity_date then
        raise exception 'DDA activity identity and date cannot change';
      end if;
      department_id:=previous.department_id;
      before_value:=dda.activity_json(previous);
    else
      select p.department_id into strict department_id from dda.person p where p.workspace_id=w and p.id=person_id;
    end if;
    if department_id is distinct from record->>'departmentId' then raise exception 'DDA department mismatch'; end if;
    -- Missing keys are legacy edits: keep the committed task fields.
    task_owners:=coalesce(previous.owner_ids,case when previous.owner_id is null then array[]::uuid[] else array[previous.owner_id] end);
    if record ? 'ownerIds' then
      if jsonb_typeof(record->'ownerIds') is distinct from 'array' then raise exception 'Invalid DDA task owners' using errcode='23514'; end if;
      if exists(select 1 from jsonb_array_elements(record->'ownerIds') item where jsonb_typeof(item) is distinct from 'string') then
        raise exception 'Invalid DDA task owner identity' using errcode='23514';
      end if;
      select array(select value::uuid from jsonb_array_elements_text(record->'ownerIds') order by value::uuid) into task_owners;
    elsif record ? 'ownerId' and nullif(record->>'ownerId','')::uuid is distinct from previous.owner_id then
      task_owner:=nullif(record->>'ownerId','')::uuid;
      task_owners:=case when task_owner is null then array[]::uuid[] else array[task_owner] end;
    end if;
    if cardinality(task_owners)<>(select count(distinct id) from unnest(task_owners) id) or
       exists(select 1 from unnest(task_owners) as owners(owner_id) where not exists(select 1 from dda.person p where p.workspace_id=w and p.id=owners.owner_id)) then
      raise exception 'Invalid DDA task owners' using errcode='23514';
    end if;
    task_owner:=task_owners[1];
    task_due:=case when record ? 'dueDate' then nullif(record->>'dueDate','')::date else previous.due_date end;
    if record ? 'dueDate' and task_due is not null and to_char(task_due,'YYYY-MM-DD') is distinct from record->>'dueDate' then
      raise exception 'Invalid DDA activity date';
    end if;
    insert into dda.activity(workspace_id,id,person_id,department_id,activity_date,title,details,status,category_id,owner_id,owner_ids,due_date)
      values(w,record_id,person_id,department_id,activity_date,btrim(record->>'title'),btrim(coalesce(record->>'details','')),
        record->>'status',nullif(record->>'categoryId','')::uuid,task_owner,task_owners,task_due)
      on conflict (workspace_id,id) do update set title=excluded.title,details=excluded.details,status=excluded.status,category_id=excluded.category_id,owner_id=excluded.owner_id,owner_ids=excluded.owner_ids,due_date=excluded.due_date
      returning * into updated;
    after_value:=dda.activity_json(updated);
  elsif action='delete-activity' then
    delete from dda.activity a where a.workspace_id=w and a.id=record_id returning * into previous;
    if not found then raise exception 'DDA activity not found'; end if;
    before_value:=dda.activity_json(previous);
  elsif action='save-category' then
    select * into cat from dda.category c where c.workspace_id=w and c.id=record_id;
    if found then before_value:=jsonb_build_object('id',cat.id,'name',cat.name); end if;
    insert into dda.category(workspace_id,id,name) values(w,record_id,btrim(record->>'name'))
      on conflict (workspace_id,id) do update set name=excluded.name returning * into cat;
    after_value:=jsonb_build_object('id',cat.id,'name',cat.name);
  elsif action='save-department' then
    parent_key:=nullif(record->>'parentId','');
    select * into dept from dda.department d where d.workspace_id=w and d.id=record_key;
    if found then
      before_value:=jsonb_build_object('id',dept.id,'name',dept.name,'parentId',dept.parent_id,'short',dept.abbreviation);
    else
      -- New department IDs are generated by the client, never source codes.
      perform record_key::uuid;
    end if;
    if parent_key is not null and (parent_key=record_key or
       not exists(select 1 from dda.department d where d.workspace_id=w and d.id=parent_key and d.parent_id is null) or
       exists(select 1 from dda.department d where d.workspace_id=w and d.parent_id=record_key)) then
      raise exception 'Invalid DDA department hierarchy';
    end if;
    insert into dda.department(workspace_id,id,name,parent_id,abbreviation) values(w,record_key,btrim(record->>'name'),parent_key,btrim(coalesce(record->>'short',dept.abbreviation,'')))
      on conflict(workspace_id,id) do update set name=excluded.name,parent_id=excluded.parent_id,abbreviation=excluded.abbreviation returning * into dept;
    after_value:=jsonb_build_object('id',dept.id,'name',dept.name,'parentId',dept.parent_id,'short',dept.abbreviation);
  elsif action='save-person' then
    select * into subject from dda.person d where d.workspace_id=w and d.id=record_id;
    if found then
      before_value:=dda.person_json(subject);
    else
      select u.name into strict source_name from dda.unassigned_people(w) u where u.id=record_id;
      if btrim(record->>'name') is distinct from source_name then raise exception 'DDA source name changed'; end if;
    end if;
    if record ? 'isHead' and jsonb_typeof(record->'isHead') is distinct from 'boolean' then raise exception 'Invalid DDA supervisor value'; end if;
    head_flag:=coalesce((record->>'isHead')::boolean,subject.is_head and subject.department_id=record->>'departmentId',false);
    if head_flag then
      update dda.person p set is_head=false where p.workspace_id=w and p.department_id=record->>'departmentId' and p.id<>record_id and p.is_head returning * into replaced_head;
      if found then before_value:=coalesce(before_value,'{}'::jsonb)||jsonb_build_object('replacedSupervisorId',replaced_head.id); end if;
    end if;
    insert into dda.person(workspace_id,id,name,department_id,employee_id,position,company,is_head)
      values(w,record_id,btrim(record->>'name'),record->>'departmentId',btrim(coalesce(record->>'employeeId',subject.employee_id,'')),btrim(coalesce(record->>'position',subject.position,'')),btrim(coalesce(record->>'company',subject.company,'')),head_flag)
      on conflict(workspace_id,id) do update set name=excluded.name,department_id=excluded.department_id,employee_id=excluded.employee_id,position=excluded.position,company=excluded.company,is_head=excluded.is_head returning * into subject;
    after_value:=dda.person_json(subject);
  else
    raise exception 'Unknown DDA command';
  end if;
  rev:=rev+1;
  update dda.workspace_state set revision=rev where workspace_id=w;
  insert into dda.command_receipt(workspace_id,request_id,command,committed_revision) values(w,request_key,input,rev);
  insert into dda.activity_event(workspace_id,request_id,record_id,actor_id,action,before_record,after_record)
    values(w,request_key,record_key,actor,action,before_value,after_value);
  return dda.snapshot(w)||jsonb_build_object('acknowledgedRequestId',request_key,'acknowledgedRevision',rev,'replayed',false);
end $$;
commit;
