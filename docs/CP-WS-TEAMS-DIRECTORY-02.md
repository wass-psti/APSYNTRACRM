# CP-WS-TEAMS-DIRECTORY-02 — Teams is the one employee directory

Manage workspace → Teams now holds, for every employee, their department, job title and workspace role.

## What changes
- **Department list** is the company list: Engineering (iFAB), Engineering (RND), Information Technology, Sales & Marketing, Finance & Accounting, Human Resources (HR), Materials & Logistics, General Administrator (CEO), On-The-Job Training (Intern).
  - The 21 people in "Engineering" move to "Engineering (iFAB)"; admins move RND people in Teams.
  - Other old names are renamed in place, for example "HR" → "Human Resources (HR)" and "OJT" → "On-The-Job Training (Intern)".
  - Each employee's assignment is audited, and OT approval authority follows the new name.
  - Attendance, leave and OT records already filed keep the department they were filed under.
- **Departments panel** (Teams managers: CRM Admins, TimeTracker System Admin / IT Administrator): add, rename and delete.
  - Deleting asks for confirmation with the number of people affected.
  - The internship department can be renamed but not deleted: the OJT shared login depends on it.
- **Internship flag:** the OJT shared login used to require the department name to be exactly "OJT". It now follows a flag on the catalog row, so renaming is safe.
- **Workspace roles** (Owner / Admin / Member / Viewer), set by Owners and Admins. A role saves as soon as it is chosen. They are stored where access is already enforced:
  | Role | Workspace relation | CRM tier (the ceiling for every board and app role) |
  |---|---|---|
  | Owner | owner | admin |
  | Admin | member | admin |
  | Member | member | employee (an existing supervisor ceiling is kept) |
  | Viewer | member | viewer: read-only everywhere |
  - Only an Owner changes who is an Owner. Nobody changes their own role.
  - System Admins and bootstrap administrators are shown locked.
  - Every change is audited in `apsyntra_role_change_requests` / `apsyntra_role_change_audit`.
- **Org Teams merged:** people with no department get the one their org team maps to. The old Teams page address (`#/user-role-management`) opens Manage workspace → Teams.

## Apply (Supabase SQL editor, production)

### Preflight
```sql
select to_regprocedure('public.apsyntra_workspace_employee_set_v1(uuid,uuid,text,text)') is not null as directory_01,
       (select count(*) from public.apsyntra_role_bootstrap_identities) > 0 as has_bootstrap_admin,
       (select count(*) from private.tt_employee_departments where department = 'Engineering') as engineering_now,
       (select count(*) from private.tt_employee_departments where department = 'OJT') as ojt_now;
-- expect true, true, 21, 1 (today's numbers)
```

### Apply
Run `supabase/migrations/20261230110000_cp_ws_teams_directory_02.sql` in full. It is one transaction and safe to re-run.

### Verify
```sql
select string_agg(name || case when kind = 'internship' then ' [internship]' else '' end, ' | ' order by position)
from private.tt_department_catalog where workspace_id = '00000000-0000-4000-8000-000000000001';
-- expect the 9 names in order, the last marked [internship]

select department, count(*) from private.tt_employee_departments
where workspace_id = '00000000-0000-4000-8000-000000000001' group by 1 order by 1;
-- expect Engineering (iFAB) = 21 and no old names

select private.tt_ojt_eligible_shared('00000000-0000-4000-8000-000000000001',
       'd613280d-907b-418f-b872-c0f6dd53e580') as ojt_login_still_eligible;   -- expect true

select to_regprocedure('public.apsyntra_workspace_role_set_v1(uuid,uuid,text)') is not null as roles_rpc,
       to_regprocedure('public.apsyntra_workspace_department_mutate_v1(uuid,text,uuid,text,bigint,integer)') is not null as dept_rpc,
       has_function_privilege('anon','public.apsyntra_workspace_role_set_v1(uuid,uuid,text)','execute') as anon_roles;
-- expect true, true, false
```

### Rollback
Departments can be renamed back from Teams; the rename carries assignments and OT authority. Roles are ordinary rows, so set them back from Teams.
