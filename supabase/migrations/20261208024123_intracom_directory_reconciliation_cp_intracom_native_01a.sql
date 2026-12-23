-- CP-INTRACOM-NATIVE-01A production migration.
-- Source: supabase/migration-candidates/intracom-directory-reconciliation.sql
-- Source Git blob: fc513442b0a2bd3cc22b4e0184bc34be0a789e95
-- Applied production ledger version: 20261208024123.
-- TimeTracker-first UUID projection; no DDA or TimeTracker source-row updates.
begin;

-- Retain canonical DDA IDs. General Administration is an INTRACOM-only
-- department, available when the TimeTracker catalog explicitly contains it.
create view intracom.directory_departments with (security_invoker=true) as
select d.workspace_id,d.id,
       case when d.id='HR' and exists(
         select 1 from private.tt_department_catalog c
         where c.workspace_id=d.workspace_id and c.name='General Administration'
       ) then 'HR' else d.name end as name,d.parent_id
from dda.department d
union all
select c.workspace_id,'GA'::text,'General Administration'::text,null::text
from private.tt_department_catalog c
where c.name='General Administration'
  and not exists(select 1 from dda.department d where d.workspace_id=c.workspace_id and d.id='GA');

-- UUID join, never display-name matching. A known TimeTracker assignment wins.
-- An absent assignment falls back to DDA; an unknown assigned label remains
-- unmapped instead of silently reverting to a conflicting placement.
create view intracom.directory_people with (security_invoker=true) as
select m.workspace_id,p.id,coalesce(d.name,p.display_name) as name,
       department.id as department_id,d.company
from public.workspace_members m
join public.profiles p on p.id=m.user_id and p.status='active'
left join dda.person d on d.workspace_id=m.workspace_id and d.id=p.id
left join private.tt_employee_departments t on t.workspace_id=m.workspace_id and t.user_id=p.id
left join intracom.directory_departments department on department.workspace_id=m.workspace_id
 and department.id=case when t.department is null then d.department_id
   else case t.department
     when 'Engineering' then 'ENG'
     when 'Finance and Accounting' then 'FIN'
     when 'General Administration' then 'GA'
     when 'HR' then 'HR'
     when 'Information Technology' then 'IT'
     when 'Materials and Logistics' then 'ML'
     when 'Sales and Marketing' then 'SALES'
     when 'OJT' then 'OJT_PENDING'
   end end
where m.active;

revoke all on intracom.directory_departments,intracom.directory_people from public,anon,authenticated,service_role;
create or replace function intracom.actor_snapshot(w uuid,u uuid) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
  select jsonb_build_object('id',p.id,'name',coalesce(nullif(btrim(p.display_name),''),d.name),
    'company',nullif(d.company,''),'office',null,'departmentId',d.department_id)
    into result
  from public.profiles p
  join public.workspace_members m on m.user_id=p.id and m.workspace_id=w and m.active
  left join intracom.directory_people d on d.workspace_id=w and d.id=p.id
  where p.id=u and p.status='active';
  if result is null then raise exception 'Active workspace identity required' using errcode='42501'; end if;
  return result;
end $$;

create or replace function intracom.require_department(w uuid,d text) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
  if not exists(select 1 from intracom.directory_departments x where x.workspace_id=w and x.id=d) then
    raise exception 'Select an existing INTRACOM department' using errcode='22023';
  end if;
end $$;

create or replace function intracom.read_directory(p_workspace_id uuid,p_actor_id uuid,p_department_ids text[])
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare identity jsonb; departments jsonb; people jsonb;
begin
  identity:=intracom.actor_snapshot(p_workspace_id,p_actor_id);
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'parentId',d.parent_id)
    order by d.name,d.id),'[]'::jsonb) into departments
  from intracom.directory_departments d where d.workspace_id=p_workspace_id
    and d.id=any(coalesce(p_department_ids,'{}'::text[]));
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,
    'name',coalesce(nullif(btrim(p.display_name),''),d.name),
    'departmentId',case when d.department_id=any(coalesce(p_department_ids,'{}'::text[])) then d.department_id end,
    'company',nullif(d.company,''),'office',null) order by coalesce(p.display_name,d.name),p.id),'[]'::jsonb)
    into people
  from public.profiles p join public.workspace_members m on m.user_id=p.id and m.workspace_id=p_workspace_id and m.active
  left join intracom.directory_people d on d.workspace_id=p_workspace_id and d.id=p.id
  where p.status='active';
  return jsonb_build_object('contract','intracom-directory-v1','workspaceId',p_workspace_id,
    'actor',identity,'departments',departments,'people',people,'officeAvailable',false);
end $$;

create or replace function intracom.can_read(w uuid,u uuid,d text) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from intracom.directory_departments x where x.workspace_id=w and x.id=d and x.id<>'OJT_PENDING')
   and (d<>'HR' or exists(select 1 from intracom.department_grant g
     join intracom.directory_people p on p.workspace_id=g.workspace_id and p.id=g.user_id
     where g.workspace_id=w and g.user_id=u and g.department_id='HR' and p.department_id in ('HR','IT')))
$$;

create or replace function intracom.visible_departments(w uuid,u uuid) returns text[]
language sql stable security invoker set search_path='' as $$
 select coalesce(array_agg(d.id order by d.id),'{}'::text[]) from intracom.directory_departments d
 where d.workspace_id=w and intracom.can_read(w,u,d.id)
$$;

create or replace function intracom.require_owner(w uuid,d text,u uuid) returns void
language plpgsql stable security invoker set search_path='' as $$
begin
 if u is null then return; end if;
 perform intracom.actor_snapshot(w,u);
 if d='HR' then
   if not intracom.can_post(w,u,d) then raise exception 'Select an eligible HR owner' using errcode='22023'; end if;
 elsif not exists(select 1 from intracom.directory_people p where p.workspace_id=w and p.id=u and p.department_id=d) then
   raise exception 'Select an owner in the destination department' using errcode='22023';
 end if;
end $$;
commit;
