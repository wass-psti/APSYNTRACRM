-- CP-INTRACOM-NATIVE-01A production migration.
-- Source: supabase/migration-candidates/intracom-signed-rpc.sql
-- Source Git blob: 8294229530f20401ba575e867d91b07b2085a4b3
-- Applied production ledger version: 20261208024009.
-- Six signed RPC wrappers; no roster seeds or existing CRM role changes.
begin;
create table intracom.department_grant (
  workspace_id uuid not null, user_id uuid not null, department_id text not null,
  can_post boolean not null default false, can_moderate boolean not null default false,
  primary key(workspace_id,user_id,department_id),
  check(not can_moderate or can_post)
);
create table intracom.group_grant (
  workspace_id uuid not null,user_id uuid not null,
  can_moderate boolean not null default false,can_report boolean not null default false,
  primary key(workspace_id,user_id)
);
alter table intracom.department_grant enable row level security;
alter table intracom.group_grant enable row level security;
revoke all on intracom.department_grant,intracom.group_grant from public,anon,authenticated,service_role;
-- No roster seeds. Explicit approved INTRACOM grants only; group reading follows the guide.
create function intracom.require_actor(w uuid) returns uuid
language plpgsql stable security invoker set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not coalesce(private.wm_board_config_session_active(),false) then
   raise exception 'Signed CRM session required' using errcode='28000';
 end if;
 if w is distinct from '00000000-0000-4000-8000-000000000001'::uuid
   or public.current_workspace_id(u) is distinct from w then
   raise exception 'INTRACOM requires Work Management' using errcode='42501';
 end if;
 perform intracom.actor_snapshot(w,u);
 return u;
end $$;
create function intracom.can_read(w uuid,u uuid,d text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from dda.department x where x.workspace_id=w and x.id=d and x.id<>'OJT_PENDING')
   and (d<>'HR' or exists(select 1 from intracom.department_grant g
     join dda.person p on p.workspace_id=g.workspace_id and p.id=g.user_id
     where g.workspace_id=w and g.user_id=u and g.department_id='HR' and p.department_id in ('HR','IT')))
$$;
create function intracom.can_post(w uuid,u uuid,d text) returns boolean
language sql stable security invoker set search_path='' as $$
 select intracom.can_read(w,u,d) and exists(select 1 from intracom.department_grant g
   where g.workspace_id=w and g.user_id=u and g.department_id=d and g.can_post)
$$;
create function intracom.can_moderate(w uuid,u uuid,d text) returns boolean
language sql stable security invoker set search_path='' as $$
 select intracom.can_read(w,u,d) and (
   exists(select 1 from intracom.department_grant g where g.workspace_id=w and g.user_id=u and g.department_id=d and g.can_moderate)
   or (d<>'HR' and exists(select 1 from intracom.group_grant g where g.workspace_id=w and g.user_id=u and g.can_moderate)))
$$;
create function intracom.can_report(w uuid,u uuid) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from intracom.group_grant g where g.workspace_id=w and g.user_id=u and g.can_report)
$$;
create function intracom.visible_departments(w uuid,u uuid) returns text[]
language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(d.id order by d.id),'{}'::text[]) from dda.department d
 where d.workspace_id=w and intracom.can_read(w,u,d.id)
$$;
-- Separate approved HR posting permission also controls HR assignment, including IT support.
create function intracom.require_signed_owner(w uuid,d text,u uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
 if u is null then return; end if;
 perform intracom.actor_snapshot(w,u);
 if not intracom.can_post(w,u,d) then
   raise exception 'Select an eligible posting member' using errcode='22023';
 end if;
 if d<>'HR' then perform intracom.require_owner(w,d,u); end if;
end $$;
-- Preserve the existing core assignment check for group departments; HR IT posting
-- eligibility is explicit and checked again in the signed wrapper.
create or replace function intracom.require_owner(w uuid,d text,u uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
 if u is null then return; end if;
 perform intracom.actor_snapshot(w,u);
 if d='HR' then
   if not intracom.can_post(w,u,d) then raise exception 'Select an eligible HR owner' using errcode='22023'; end if;
 elsif not exists(select 1 from dda.person p where p.workspace_id=w and p.id=u and p.department_id=d) then
   raise exception 'Select an owner in the destination department' using errcode='22023';
 end if;
end $$;
create function intracom.thread_actions(w uuid,u uuid,t intracom.thread) returns text[]
language plpgsql stable security invoker set search_path='' as $$
declare moderator boolean:=intracom.can_moderate(w,u,t.department_id);
  author_or_owner boolean:=u=t.author_id or coalesce(u=t.owner_id,false);
  result text[]:='{}';
begin
 if t.status='Closed' then
   if t.department_id<>'HR' or intracom.can_post(w,u,t.department_id) then result:=array['request-reopen']; end if;
   if moderator then result:=result||array['reopen','pin']; end if;
 else
   if t.department_id<>'HR' or intracom.can_post(w,u,t.department_id) then result:=array['reply']; end if;
   if u=t.author_id and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id)) then result:=result||array['edit']; end if;
   if author_or_owner and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id)) then result:=result||array['request-close']; end if;
   if moderator or (u=t.owner_id and (t.department_id<>'HR' or intracom.can_post(w,u,t.department_id))) then result:=result||array['update']; end if;
   if moderator then result:=result||array['transfer','close','pin','hide-reply']; end if;
 end if;
 return result;
end $$;
create function intracom.signed_directory(w uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=intracom.require_actor(w); allowed text[]:=intracom.visible_departments(w,u);
 result jsonb; people jsonb; departments jsonb;
begin
 result:=intracom.read_directory(w,u,allowed);
 select coalesce(jsonb_agg(x||jsonb_build_object('canPost',intracom.can_post(w,u,x->>'id'),
   'canModerate',intracom.can_moderate(w,u,x->>'id'))),'[]'::jsonb)
 into departments from jsonb_array_elements(result->'departments') x;
 select coalesce(jsonb_agg(x||jsonb_build_object('eligibleDepartments',
   (select coalesce(jsonb_agg(d),'[]'::jsonb) from unnest(allowed) d
      where intracom.can_post(w,(x->>'id')::uuid,d) and
       (d='HR' or x->>'departmentId'=d)),
   'hrReadable',case when 'HR'=any(allowed) then intracom.can_read(w,(x->>'id')::uuid,'HR') else false end)),'[]'::jsonb)
 into people from jsonb_array_elements(result->'people') x;
 return result||jsonb_build_object('departments',departments,'people',people,'canReport',intracom.can_report(w,u));
end $$;
create function intracom.signed_list(w uuid,f jsonb,n integer,c jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=intracom.require_actor(w); allowed text[]:=intracom.visible_departments(w,u);
begin
 -- Group feed can be narrowed server-side; never trust client-supplied audience.
 if coalesce(f->>'groupOnly','false')='true' then allowed:=array_remove(allowed,'HR'); end if;
 return intracom.list_threads(w,u,allowed,f,n,c);
end $$;
create function intracom.signed_detail(w uuid,t uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=intracom.require_actor(w); allowed text[]:=intracom.visible_departments(w,u);
 result jsonb; row_data intracom.thread%rowtype;
begin
 result:=intracom.read_thread(w,u,allowed,t);
 select * into strict row_data from intracom.thread x where x.workspace_id=w and x.id=t;
 return result||jsonb_build_object('actions',intracom.thread_actions(w,u,row_data),
   'canReassign',intracom.can_moderate(w,u,row_data.department_id));
end $$;
create function intracom.signed_submit(w uuid,k uuid,t uuid,v bigint,a text,r jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare u uuid:=intracom.require_actor(w); row_data intracom.thread%rowtype;
 d text; dest text; recipient uuid; owner uuid; prior intracom.command_receipt%rowtype;
begin
 if jsonb_typeof(r) is distinct from 'object' or k is null then raise exception 'Invalid command' using errcode='22023'; end if;
 -- Serialize identical request keys before inspecting the current row. Receipt
 -- replay requires a currently active actor and current visibility.
 perform pg_advisory_xact_lock(hashtextextended(w::text||u::text||k::text,0));
 select * into prior from intracom.command_receipt c where c.workspace_id=w and c.actor_id=u and c.request_id=k;
 if found then
   if prior.request is distinct from jsonb_build_object('threadId',t,'expectedVersion',v,'action',a,'record',r) then
     raise exception 'Request key already used for a different command' using errcode='PT409';
   end if;
   select * into row_data from intracom.thread x where x.workspace_id=w and x.id=(prior.response->>'threadId')::uuid for update;
   if not found or not intracom.can_read(w,u,row_data.department_id) then raise exception 'Thread unavailable' using errcode='P0002'; end if;
   return prior.response||jsonb_build_object('replayed',true);
 end if;
 if a='create' then
   d:=r->>'departmentId';
   if not coalesce(intracom.can_post(w,u,d),false) then raise exception 'Posting membership required' using errcode='42501'; end if;
 else
   select * into row_data from intracom.thread x where x.workspace_id=w and x.id=t for update;
   if not found or not intracom.can_read(w,u,row_data.department_id) then raise exception 'Thread unavailable' using errcode='P0002'; end if;
   d:=row_data.department_id;
   if v is distinct from row_data.version then raise exception 'Thread version changed; refresh before retrying' using errcode='PT409'; end if;
   if not coalesce(a=any(intracom.thread_actions(w,u,row_data)),false) then raise exception 'Action unavailable' using errcode='42501'; end if;
   if a='update' and r?'ownerId' and nullif(r->>'ownerId','')::uuid is distinct from row_data.owner_id and not intracom.can_moderate(w,u,d) then
     raise exception 'Assignment requires moderator' using errcode='42501';
   end if;
 end if;
 dest:=case when a='transfer' then r->>'departmentId' else d end;
 if a='transfer' and (not coalesce(intracom.can_read(w,u,dest),false) or (dest='HR')<>(d='HR')) then
   raise exception 'Select another department in the same audience' using errcode='22023';
 end if;
 if a in ('create','update','transfer','reopen') and r?'ownerId' then
   owner:=nullif(r->>'ownerId','')::uuid;perform intracom.require_signed_owner(w,dest,owner);
 end if;
 if a in ('create','reply') then
   foreach recipient in array intracom.mention_ids(w,r->'mentions') loop
     if not intracom.can_read(w,recipient,d) then raise exception 'Mention recipient unavailable' using errcode='22023'; end if;
   end loop;
 end if;
 if a='close' and nullif(r->>'creditedId','') is not null and not intracom.can_read(w,(r->>'creditedId')::uuid,d) then
   raise exception 'Credited employee unavailable' using errcode='22023';
 end if;
 return intracom.submit(w,u,k,t,v,a,r);
end $$;
create function intracom.signed_toolbox(w uuid,d text,u_filter uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=intracom.require_actor(w);
begin return intracom.toolbox_counts(w,u,intracom.visible_departments(w,u),d,u_filter); end $$;
create function intracom.signed_participation(w uuid,s date,e date,d text,c text,o text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=intracom.require_actor(w);
begin
 if not intracom.can_report(w,u) then raise exception 'Reporting permission required' using errcode='42501'; end if;
 return intracom.participation(w,u,s,e,d,c,o);
end $$;

create function public.intracom_directory_v1(p_workspace_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select intracom.signed_directory(p_workspace_id)$$;
create function public.intracom_list_v1(p_workspace_id uuid,p_filter jsonb,p_limit integer,p_cursor jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$select intracom.signed_list(p_workspace_id,p_filter,p_limit,p_cursor)$$;
create function public.intracom_detail_v1(p_workspace_id uuid,p_thread_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select intracom.signed_detail(p_workspace_id,p_thread_id)$$;
create function public.intracom_submit_v1(p_workspace_id uuid,p_request_id uuid,p_thread_id uuid,p_expected_version bigint,p_action text,p_record jsonb) returns jsonb
language sql volatile security invoker set search_path='' as $$select intracom.signed_submit(p_workspace_id,p_request_id,p_thread_id,p_expected_version,p_action,p_record)$$;
create function public.intracom_toolbox_v1(p_workspace_id uuid,p_department_id text,p_owner_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select intracom.signed_toolbox(p_workspace_id,p_department_id,p_owner_id)$$;
create function public.intracom_participation_v1(p_workspace_id uuid,p_start date,p_end date,p_department_id text,p_company text,p_office text) returns jsonb
language sql stable security invoker set search_path='' as $$select intracom.signed_participation(p_workspace_id,p_start,p_end,p_department_id,p_company,p_office)$$;
revoke all on all functions in schema intracom from public,anon,authenticated,service_role;
revoke all on function public.intracom_directory_v1(uuid),public.intracom_list_v1(uuid,jsonb,integer,jsonb),
 public.intracom_detail_v1(uuid,uuid),public.intracom_submit_v1(uuid,uuid,uuid,bigint,text,jsonb),
 public.intracom_toolbox_v1(uuid,text,uuid),public.intracom_participation_v1(uuid,date,date,text,text,text)
 from public,anon,authenticated,service_role;
grant usage on schema intracom to authenticated;
grant execute on function intracom.signed_directory(uuid),intracom.signed_list(uuid,jsonb,integer,jsonb),
 intracom.signed_detail(uuid,uuid),intracom.signed_submit(uuid,uuid,uuid,bigint,text,jsonb),
 intracom.signed_toolbox(uuid,text,uuid),intracom.signed_participation(uuid,date,date,text,text,text),
 public.intracom_directory_v1(uuid),public.intracom_list_v1(uuid,jsonb,integer,jsonb),
 public.intracom_detail_v1(uuid,uuid),public.intracom_submit_v1(uuid,uuid,uuid,bigint,text,jsonb),
 public.intracom_toolbox_v1(uuid,text,uuid),public.intracom_participation_v1(uuid,date,date,text,text,text)
 to authenticated;
commit;
