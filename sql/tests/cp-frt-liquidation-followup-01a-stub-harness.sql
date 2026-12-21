-- Stub harness for CP-FRT-LIQUIDATION-FOLLOWUP-01A. Run on an EMPTY scratch database only:
-- the stub section creates minimal stand-ins for the real FRT tables, then the migration, then the scenarios.
-- psql -d scratch -f this_file.sql  (after applying the migration between the two sections)

create role anon; create role authenticated; create role service_role;
create schema auth; create schema private;
create table public.workspaces(id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create table public.frt_memberships(workspace_id uuid, user_id uuid, role text);
create or replace function private.frt_current_role(p uuid) returns text language sql stable as $$ select role from public.frt_memberships where workspace_id=p and user_id=auth.uid() $$;
create or replace function private.frt_has_role(p uuid, variadic r text[]) returns boolean language sql stable as $$ select coalesce(private.frt_current_role(p)=any(r),false) $$;
create table public.frt_companies(id uuid primary key default gen_random_uuid(), workspace_id uuid, code text);
create table public.frt_requests(id uuid primary key default gen_random_uuid(), workspace_id uuid, company_id uuid, requestor_id uuid, voucher_no text, title text, total_amount numeric(14,2), status text, liquidation_status text default 'NOT_SUBMITTED', finance_approved_at timestamptz, archived_at timestamptz);
create table public.frt_bank_executions(id uuid primary key default gen_random_uuid(), workspace_id uuid, fund_request_id uuid, executed_at timestamptz);
create table public.frt_liquidations(id uuid primary key default gen_random_uuid(), workspace_id uuid, fund_request_id uuid, total_spent numeric(14,2));
create table public.frt_liquidation_submissions(id uuid primary key default gen_random_uuid(), workspace_id uuid, fund_request_id uuid);
create table public.frt_audit_logs(id bigserial primary key, workspace_id uuid, fund_request_id uuid, user_id uuid, action text, details jsonb default '{}', created_at timestamptz default now());

-- Apply the migration here, then run the scenarios below.

\set ON_ERROR_STOP 1
insert into workspaces values('00000000-0000-4000-8000-000000000001');
insert into frt_memberships values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000f1','FINANCE_APPROVER'),('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000a1','REQUESTOR');
insert into frt_companies(id,workspace_id,code) values('00000000-0000-4000-8000-0000000000c1','00000000-0000-4000-8000-000000000001','WASS');
-- r1 overdue 2 days 5h, partially spent; r2 due soon; r3 approved+settled (excluded); r4 overspent submitted; r5 no bank execution (excluded)
insert into frt_requests(id,workspace_id,company_id,voucher_no,title,total_amount,status,liquidation_status,finance_approved_at) values
('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000c1','V1','t1',1000,'DONE','SUBMITTED',now()),
('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000c1','V2','t2',500,'DONE','NOT_SUBMITTED',now()),
('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000c1','V3','t3',500,'DONE','APPROVED',now()),
('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000c1','V4','t4',500,'DONE','SUBMITTED',now()),
('00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-0000000000c1','V5','t5',500,'IN_PROGRESS','NOT_SUBMITTED',now());
insert into frt_bank_executions(workspace_id,fund_request_id,executed_at) values
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',now()-interval '5 days 5 hours'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012',now()-interval '60 hours'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013',now()-interval '10 days'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014',now()-interval '1 hour');
insert into frt_liquidations(workspace_id,fund_request_id,total_spent) values
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',400),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013',500),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014',650);
set test.uid='00000000-0000-4000-8000-0000000000f1';
select jsonb_pretty(frt_liquidation_followup_company('00000000-0000-4000-8000-000000000001','WASS')->'rows');
select frt_send_liquidation_reminders('00000000-0000-4000-8000-000000000001','WASS',array['00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000099']::uuid[]);
select frt_send_liquidation_reminders('00000000-0000-4000-8000-000000000001','WASS',array['00000000-0000-4000-8000-000000000011']::uuid[]);
select action,details from frt_audit_logs;
select frt_liquidation_followup_company('00000000-0000-4000-8000-000000000001','WASS')->'rows'->0->>'lastReminderAt' is not null as reminder_visible;
set test.uid='00000000-0000-4000-8000-0000000000a1';
\set ON_ERROR_STOP 0
select frt_liquidation_followup_company('00000000-0000-4000-8000-000000000001','WASS');
select frt_send_liquidation_reminders('00000000-0000-4000-8000-000000000001','WASS',array['00000000-0000-4000-8000-000000000011']::uuid[]);
