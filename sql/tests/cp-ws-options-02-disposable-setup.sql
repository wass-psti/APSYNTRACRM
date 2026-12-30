-- CP-WS-OPTIONS-02 disposable harness, part 2 (PostgreSQL 16). Never run on production.
-- Order: cp-ws-mgmt-01-disposable-setup.sql, 20261229200000, this file,
-- 20261230100000, 20261230200000 (twice), cp-ws-options-02-disposable-acceptance.sql.
CREATE SCHEMA cron;
CREATE TABLE cron.job(jobid bigserial,jobname text);
CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE sql AS $$ INSERT INTO cron.job(jobname) VALUES($1) RETURNING jobid $$;
CREATE FUNCTION cron.unschedule(bigint) RETURNS boolean LANGUAGE sql AS $$ DELETE FROM cron.job WHERE jobid=$1; SELECT true $$;
ALTER TABLE public.profiles ADD display_name text;
CREATE TABLE public.apsyntra_role_bootstrap_identities(user_id uuid);
CREATE TABLE public.work_boards(id uuid DEFAULT gen_random_uuid(),workspace_id uuid);
CREATE TABLE private.ws02d_invitations(workspace_id uuid,state text,revoked_by uuid,revoked_at timestamptz);
CREATE TABLE private.ws02_personal_workspaces(user_id uuid,workspace_id uuid);
CREATE FUNCTION private.apsyntra_bootstrap_workspace_membership_guard() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER g BEFORE INSERT OR DELETE OR UPDATE ON public.workspace_members FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_workspace_membership_guard();
INSERT INTO public.workspaces VALUES('00000000-0000-4000-8000-000000000001','Main'),
 ('d0000000-0000-4000-8000-000000000001','Team'),('d0000000-0000-4000-8000-000000000002','Personal'),('d0000000-0000-4000-8000-000000000003','Old open');
-- 1 System Admin (built in), 2 CRM Admin, 3 employee owner, 4 employee, 5 outsider (not in the company)
INSERT INTO public.profiles(id) VALUES('a0000000-0000-4000-8000-000000000004'),('a0000000-0000-4000-8000-000000000005');
INSERT INTO auth.users(id) VALUES('a0000000-0000-4000-8000-000000000004'),('a0000000-0000-4000-8000-000000000005');
DELETE FROM private.ws01_session_choices;
UPDATE auth.sessions SET user_id='a0000000-0000-4000-8000-000000000004' WHERE id='50000000-0000-4000-8000-000000000004';
UPDATE auth.sessions SET user_id='a0000000-0000-4000-8000-000000000005' WHERE id='50000000-0000-4000-8000-000000000005';
INSERT INTO public.workspace_members(workspace_id,user_id,created_at)
 SELECT '00000000-0000-4000-8000-000000000001',('a0000000-0000-4000-8000-00000000000'||n)::uuid,'2020-01-01' FROM generate_series(1,4) n;
INSERT INTO public.workspace_members(workspace_id,user_id) VALUES
 ('d0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003'),
 ('d0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001'),
 ('d0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000005');
INSERT INTO private.ws01_member_roles VALUES('d0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000003','owner');
INSERT INTO private.ws02_personal_workspaces VALUES('a0000000-0000-4000-8000-000000000005','d0000000-0000-4000-8000-000000000002');
INSERT INTO private.ws01_workspace_policy VALUES('d0000000-0000-4000-8000-000000000003','open','a0000000-0000-4000-8000-000000000001');
INSERT INTO public.apsyntra_role_bootstrap_identities VALUES('a0000000-0000-4000-8000-000000000001');
