-- CP-INTRACOM-NATIVE-01A production migration.
-- Source: supabase/migration-candidates/intracom-directory-ga-canonical-fix.sql
-- Source Git blob: 9c254f3f3e3b3e3287973e477b699c5f37a51aab
-- Applied production ledger version: 20261208024930.
-- Projection correction only; shared DDA and TimeTracker source rows remain unchanged.
begin;

create or replace view intracom.directory_departments with (security_invoker=true) as
select d.workspace_id,d.id,
       case when d.id='GA' then 'General Administration'
            when d.id='HR' and exists(
              select 1 from private.tt_department_catalog c
              where c.workspace_id=d.workspace_id and c.name='General Administration'
            ) then 'HR'
            else d.name end as name,d.parent_id
from dda.department d
where not (
  d.id<>'GA'
  and lower(btrim(d.name))='general administration'
  and exists(select 1 from private.tt_department_catalog c
    where c.workspace_id=d.workspace_id and lower(btrim(c.name))='general administration')
)
union all
select c.workspace_id,'GA'::text,'General Administration'::text,null::text
from private.tt_department_catalog c
where lower(btrim(c.name))='general administration'
  and not exists(select 1 from dda.department d where d.workspace_id=c.workspace_id and d.id='GA');

create or replace view intracom.directory_people with (security_invoker=true) as
select m.workspace_id,p.id,coalesce(d.name,p.display_name) as name,
       department.id as department_id,d.company
from public.workspace_members m
join public.profiles p on p.id=m.user_id and p.status='active'
left join dda.person d on d.workspace_id=m.workspace_id and d.id=p.id
left join private.tt_employee_departments t on t.workspace_id=m.workspace_id and t.user_id=p.id
left join dda.department source_department on source_department.workspace_id=d.workspace_id
 and source_department.id=d.department_id
left join intracom.directory_departments department on department.workspace_id=m.workspace_id
 and department.id=case
   when t.department is null then
     case when lower(btrim(source_department.name))='general administration'
       and exists(select 1 from private.tt_department_catalog c where c.workspace_id=m.workspace_id
         and lower(btrim(c.name))='general administration')
       then 'GA' else d.department_id end
   else case t.department
     when 'Engineering' then 'ENG'
     when 'Finance and Accounting' then 'FIN'
     when 'General Administration' then 'GA'
     when 'HR' then 'HR'
     when 'Information Technology' then 'IT'
     when 'Materials and Logistics' then 'ML'
     when 'OJT' then 'OJT_PENDING'
     when 'Sales and Marketing' then 'SALES'
   end end
where m.active;

commit;
