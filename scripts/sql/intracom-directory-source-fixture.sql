-- Disposable TimeTracker directory contract shared by SQL and signed browser fixtures.
create table private.tt_department_catalog(workspace_id uuid not null,name text not null,primary key(workspace_id,name));
create table private.tt_employee_departments(workspace_id uuid not null,user_id uuid not null,department text not null,primary key(workspace_id,user_id));
