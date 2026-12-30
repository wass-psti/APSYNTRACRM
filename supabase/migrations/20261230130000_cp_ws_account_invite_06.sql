-- CP-WS-ACCOUNT-INVITE-06 (2026-12-30): create employee accounts from Teams.
--
-- A System Admin adds an employee in Manage workspace -> Teams (name, work email,
-- department, job title, workspace role). The Edge Function
-- `apsyntra-account-invite` then:
--   1. calls apsyntra_account_invite_prepare_v1 with the System Admin's own JWT
--      (checks who may invite, that the email has no account, rate limit);
--   2. asks Supabase Auth to send its standard "invite user" email. This is the only
--      step that uses the server secret, and it runs on the server only;
--   3. calls apsyntra_account_invite_attach_v1 with the System Admin's JWT, linking
--      the new, still unconfirmed Auth user to the invitation.
-- The person opens the email, sets their own password, and their email is confirmed.
-- The existing confirmation trigger then calls private.ws02_provision_main_workspace,
-- which now first places invited people in the workspace they were invited to, with the
-- department, job title and role the System Admin chose, before any company or personal
-- workspace provisioning. Nobody else's provisioning changes.
--
-- OJT interns keep sharing the OJT login (they are added under OJT interns in Teams).
--
-- Apply by hand, in one transaction, after 20261230110000_cp_ws_teams_directory_02.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $gate$
BEGIN
 IF to_regprocedure('private.ws02_provision_main_workspace(uuid)') IS NULL
  OR to_regprocedure('private.ws02_try_company_provision(uuid)') IS NULL
  OR to_regprocedure('private.apsyntra_workspace_role_manager(uuid,uuid)') IS NULL
  OR to_regprocedure('public.is_platform_admin(uuid)') IS NULL
  OR to_regclass('private.ws02_new_account_admissions') IS NULL
  OR to_regclass('private.ws02_personal_workspaces') IS NULL
  OR to_regclass('private.tt_department_catalog') IS NULL
  OR to_regclass('private.tt_employee_departments') IS NULL
  OR to_regclass('private.tt_employee_department_audit') IS NULL
  OR to_regclass('private.apsyntra_employee_job_titles') IS NULL
  OR to_regclass('private.ws01_member_roles') IS NULL
  OR to_regclass('public.apsyntra_crm_platform_roles') IS NULL
  OR to_regclass('public.apsyntra_workspace_module_roles') IS NULL
 THEN
  RAISE EXCEPTION 'CP-WS-ACCOUNT-INVITE-06 prerequisites missing (apply teams directory 02 first)'
   USING ERRCODE = '42501';
 END IF;
END
$gate$;

CREATE TABLE IF NOT EXISTS private.apsyntra_account_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 email text NOT NULL CHECK (email = lower(btrim(email)) AND length(email) BETWEEN 3 AND 254
   AND email ~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$'),
 display_name text NOT NULL CHECK (display_name = btrim(display_name) AND length(display_name) BETWEEN 2 AND 120
   AND display_name !~ '[[:cntrl:]]'),
 department text CHECK (department IS NULL OR (department = btrim(department) AND length(department) BETWEEN 1 AND 80)),
 job_title text CHECK (job_title IS NULL OR (job_title = btrim(job_title) AND length(job_title) BETWEEN 1 AND 80
   AND job_title !~ '[[:cntrl:]]')),
 workspace_role text NOT NULL DEFAULT 'member' CHECK (workspace_role IN ('admin','member','viewer')),
 user_id uuid,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','cancelled')),
 invited_by uuid NOT NULL,
 send_count integer NOT NULL DEFAULT 0 CHECK (send_count >= 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 last_sent_at timestamptz,
 accepted_at timestamptz,
 cancelled_at timestamptz,
 cancelled_by uuid
);
-- One open invitation per email address.
CREATE UNIQUE INDEX IF NOT EXISTS apsyntra_account_invites_one_pending
 ON private.apsyntra_account_invites (email) WHERE status = 'pending';
CREATE UNIQUE INDEX IF NOT EXISTS apsyntra_account_invites_one_open_user
 ON private.apsyntra_account_invites (user_id) WHERE status IN ('pending','accepted') AND user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS apsyntra_account_invites_workspace
 ON private.apsyntra_account_invites (workspace_id, created_at DESC);
ALTER TABLE private.apsyntra_account_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_account_invites FROM PUBLIC, anon, authenticated;

-- CP-WS-DELETE-01 may or may not be applied yet; read its trash table only if present.
CREATE OR REPLACE FUNCTION private.apsyntra_account_workspace_deleted(p_workspace uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE v boolean := false;
BEGIN
 IF to_regclass('private.ws_mgmt_deleted_workspaces') IS NOT NULL THEN
  EXECUTE 'SELECT EXISTS (SELECT 1 FROM private.ws_mgmt_deleted_workspaces WHERE workspace_id = $1)'
   INTO v USING p_workspace;
 END IF;
 RETURN coalesce(v, false);
END
$f$;

-- Only an active platform System Admin who is an active owner/admin of the workspace.
CREATE OR REPLACE FUNCTION private.apsyntra_account_inviter(p_actor uuid, p_workspace uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
 SELECT p_actor IS NOT NULL
  AND public.is_platform_admin(p_actor)
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_actor AND p.status = 'active')
  AND private.apsyntra_workspace_role_manager(p_actor, p_workspace)
  AND NOT private.apsyntra_account_workspace_deleted(p_workspace);
$f$;

CREATE OR REPLACE FUNCTION private.apsyntra_account_invite_json(i private.apsyntra_account_invites)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
 SELECT jsonb_build_object('id', i.id, 'workspaceId', i.workspace_id, 'email', i.email,
  'displayName', i.display_name, 'department', i.department, 'jobTitle', i.job_title,
  'workspaceRole', i.workspace_role, 'userId', i.user_id, 'status', i.status,
  'sendCount', i.send_count, 'createdAt', i.created_at, 'lastSentAt', i.last_sent_at,
  'acceptedAt', i.accepted_at, 'cancelledAt', i.cancelled_at);
$f$;

-- Step 1 (System Admin JWT, via the Edge Function). Returns the invitation to send.
CREATE OR REPLACE FUNCTION public.apsyntra_account_invite_prepare_v1(
 p_workspace_id uuid, p_email text, p_display_name text, p_department text,
 p_job_title text, p_workspace_role text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE
 actor uuid := auth.uid();
 v_email text := lower(btrim(coalesce(p_email, '')));
 v_name text := btrim(coalesce(p_display_name, ''));
 v_dept text := nullif(btrim(coalesce(p_department, '')), '');
 v_title text := nullif(btrim(coalesce(p_job_title, '')), '');
 v_role text := coalesce(nullif(btrim(coalesce(p_workspace_role, '')), ''), 'member');
 v_invite private.apsyntra_account_invites;
 v_auth_user uuid;
BEGIN
 IF NOT private.apsyntra_account_inviter(actor, p_workspace_id) THEN
  RAISE EXCEPTION 'Account invitation denied' USING ERRCODE = '42501';
 END IF;
 IF v_email !~ '^[^[:space:]@,;<>]+@[^[:space:]@,;<>]+\.[^[:space:]@,;<>]+$' OR length(v_email) > 254 THEN
  RAISE EXCEPTION 'Enter a valid work email address' USING ERRCODE = '22023';
 END IF;
 IF length(v_name) < 2 OR length(v_name) > 120 OR v_name ~ '[[:cntrl:]]' THEN
  RAISE EXCEPTION 'Enter the employee''s full name (2-120 characters)' USING ERRCODE = '22023';
 END IF;
 IF v_role NOT IN ('admin','member','viewer') THEN
  RAISE EXCEPTION 'Choose Admin, Member or Viewer' USING ERRCODE = '22023';
 END IF;
 IF v_title IS NOT NULL AND (length(v_title) > 80 OR v_title ~ '[[:cntrl:]]') THEN
  RAISE EXCEPTION 'Job title must be 80 characters or fewer' USING ERRCODE = '22023';
 END IF;
 IF v_dept IS NOT NULL AND NOT EXISTS (SELECT 1 FROM private.tt_department_catalog c
   WHERE c.workspace_id = p_workspace_id AND c.name = v_dept AND c.kind = 'department') THEN
  RAISE EXCEPTION 'Choose a department from Teams' USING ERRCODE = '22023';
 END IF;

 SELECT * INTO v_invite FROM private.apsyntra_account_invites
  WHERE email = v_email AND status = 'pending' FOR UPDATE;
 SELECT u.id INTO v_auth_user FROM auth.users u WHERE lower(u.email) = v_email;

 IF v_invite.id IS NOT NULL THEN
  IF v_invite.workspace_id <> p_workspace_id THEN
   RAISE EXCEPTION 'This email already has an open invitation to another workspace' USING ERRCODE = '23505';
  END IF;
  -- Resend: the open invitation keeps its details; a confirmed account is never re-sent.
  IF v_auth_user IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u
    WHERE u.id = v_auth_user AND u.email_confirmed_at IS NOT NULL) THEN
   RAISE EXCEPTION 'This person already set up their account' USING ERRCODE = '23505';
  END IF;
  IF v_invite.last_sent_at > now() - interval '2 minutes' THEN
   RAISE EXCEPTION 'Invitation was sent moments ago; wait before resending' USING ERRCODE = 'P0001';
  END IF;
  RETURN private.apsyntra_account_invite_json(v_invite) || jsonb_build_object('resend', true);
 END IF;

 IF v_auth_user IS NOT NULL THEN
  RAISE EXCEPTION 'This email already has an APSYNTRA account; invite them to the workspace instead'
   USING ERRCODE = '23505';
 END IF;
 IF (SELECT count(*) FROM private.apsyntra_account_invites
   WHERE invited_by = actor AND created_at > now() - interval '24 hours') >= 50 THEN
  RAISE EXCEPTION 'Invitation limit reached for today' USING ERRCODE = 'P0001';
 END IF;

 INSERT INTO private.apsyntra_account_invites
  (workspace_id, email, display_name, department, job_title, workspace_role, invited_by)
 VALUES (p_workspace_id, v_email, v_name, v_dept, v_title, v_role, actor)
 RETURNING * INTO v_invite;
 RETURN private.apsyntra_account_invite_json(v_invite) || jsonb_build_object('resend', false);
END
$f$;

-- Step 3 (System Admin JWT, via the Edge Function): link the Auth user Supabase just
-- created or re-sent to. Only a recent, unconfirmed, invited user with that email.
CREATE OR REPLACE FUNCTION public.apsyntra_account_invite_attach_v1(p_invite_id uuid, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE
 actor uuid := auth.uid();
 v_invite private.apsyntra_account_invites;
BEGIN
 SELECT * INTO v_invite FROM private.apsyntra_account_invites WHERE id = p_invite_id FOR UPDATE;
 IF v_invite.id IS NULL OR v_invite.status <> 'pending'
  OR NOT private.apsyntra_account_inviter(actor, v_invite.workspace_id) THEN
  RAISE EXCEPTION 'Account invitation denied' USING ERRCODE = '42501';
 END IF;
 IF v_invite.user_id IS NOT NULL AND v_invite.user_id <> p_user_id THEN
  RAISE EXCEPTION 'Invitation is linked to a different account' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM auth.users u
   WHERE u.id = p_user_id AND lower(u.email) = v_invite.email
     AND u.email_confirmed_at IS NULL AND u.invited_at IS NOT NULL
     AND coalesce(u.is_anonymous, false) IS FALSE
     AND (v_invite.user_id = p_user_id OR u.invited_at > now() - interval '15 minutes')) THEN
  RAISE EXCEPTION 'Invited account could not be verified' USING ERRCODE = '42501';
 END IF;
 UPDATE private.apsyntra_account_invites
  SET user_id = p_user_id, send_count = send_count + 1, last_sent_at = now()
  WHERE id = p_invite_id RETURNING * INTO v_invite;
 RETURN private.apsyntra_account_invite_json(v_invite);
END
$f$;

-- Cancel an invitation the person has not accepted. The Edge Function then removes the
-- unconfirmed Auth user (it has no data of its own) so the emailed link stops working.
CREATE OR REPLACE FUNCTION public.apsyntra_account_invite_cancel_v1(p_invite_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE
 actor uuid := auth.uid();
 v_invite private.apsyntra_account_invites;
BEGIN
 SELECT * INTO v_invite FROM private.apsyntra_account_invites WHERE id = p_invite_id FOR UPDATE;
 IF v_invite.id IS NULL OR NOT private.apsyntra_account_inviter(actor, v_invite.workspace_id) THEN
  RAISE EXCEPTION 'Account invitation denied' USING ERRCODE = '42501';
 END IF;
 IF v_invite.status <> 'pending' OR (v_invite.user_id IS NOT NULL AND EXISTS (
   SELECT 1 FROM auth.users u WHERE u.id = v_invite.user_id AND u.email_confirmed_at IS NOT NULL)) THEN
  RAISE EXCEPTION 'Only an invitation that was not accepted can be cancelled' USING ERRCODE = '23514';
 END IF;
 UPDATE private.apsyntra_account_invites
  SET status = 'cancelled', cancelled_at = now(), cancelled_by = actor
  WHERE id = p_invite_id RETURNING * INTO v_invite;
 RETURN private.apsyntra_account_invite_json(v_invite);
END
$f$;

-- Teams list (System Admins): open invitations and the last 30 days of outcomes.
CREATE OR REPLACE FUNCTION public.apsyntra_account_invites_v1(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE actor uuid := auth.uid();
BEGIN
 IF NOT private.apsyntra_account_inviter(actor, p_workspace_id) THEN
  RAISE EXCEPTION 'Account invitation denied' USING ERRCODE = '42501';
 END IF;
 RETURN jsonb_build_object('contract', 'apsyntra-account-invites-v1', 'workspaceId', p_workspace_id,
  'invites', coalesce((SELECT jsonb_agg(private.apsyntra_account_invite_json(i) ORDER BY i.created_at DESC)
    FROM private.apsyntra_account_invites i
    WHERE i.workspace_id = p_workspace_id
      AND (i.status = 'pending' OR coalesce(i.accepted_at, i.cancelled_at) > now() - interval '30 days')), '[]'::jsonb));
END
$f$;

-- On email confirmation: place an invited person in the workspace they were invited to.
-- Returns NULL when there is no invitation, so the existing provisioning continues.
CREATE OR REPLACE FUNCTION private.apsyntra_account_invite_provision(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE
 v_invite private.apsyntra_account_invites;
 v_tier text;
BEGIN
 SELECT * INTO v_invite FROM private.apsyntra_account_invites
  WHERE user_id = p_user_id AND status IN ('pending','accepted')
  ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF v_invite.id IS NULL THEN RETURN NULL; END IF;
 IF v_invite.status = 'accepted' THEN
  RETURN jsonb_build_object('schemaVersion', 1, 'workspaceId', v_invite.workspace_id, 'idempotent', true,
   'membershipActive', EXISTS (SELECT 1 FROM public.workspace_members m
     WHERE m.workspace_id = v_invite.workspace_id AND m.user_id = p_user_id AND m.active));
 END IF;
 -- A workspace deleted (or emptied of its inviter) since the invitation falls back to
 -- the ordinary provisioning instead of failing the person's confirmation.
 IF NOT EXISTS (SELECT 1 FROM public.workspaces w WHERE w.id = v_invite.workspace_id)
  OR private.apsyntra_account_workspace_deleted(v_invite.workspace_id) THEN
  RETURN NULL;
 END IF;
 v_tier := CASE v_invite.workspace_role WHEN 'admin' THEN 'admin' WHEN 'viewer' THEN 'viewer' ELSE 'employee' END;

 INSERT INTO public.workspace_members (workspace_id, user_id, active)
 VALUES (v_invite.workspace_id, p_user_id, true)
 ON CONFLICT (workspace_id, user_id) DO NOTHING;
 INSERT INTO private.ws01_member_roles (workspace_id, user_id, relation)
 VALUES (v_invite.workspace_id, p_user_id, 'member')
 ON CONFLICT DO NOTHING;
 INSERT INTO public.apsyntra_crm_platform_roles (workspace_id, user_id, role, assigned_by, updated_at)
 VALUES (v_invite.workspace_id, p_user_id, v_tier, v_invite.invited_by, now())
 ON CONFLICT (workspace_id, user_id) DO NOTHING;
 -- Workspaces running TimeTracker give new employees the ordinary Employee role,
 -- exactly as company provisioning does. Other app roles are set in Teams.
 IF EXISTS (SELECT 1 FROM private.tt_department_catalog c WHERE c.workspace_id = v_invite.workspace_id) THEN
  INSERT INTO public.apsyntra_workspace_module_roles (workspace_id, user_id, module_id, role, enabled, assigned_by, updated_at)
  VALUES (v_invite.workspace_id, p_user_id, 'time-tracker', 'Employee', true, v_invite.invited_by, now())
  ON CONFLICT DO NOTHING;
 END IF;
 IF v_invite.department IS NOT NULL AND EXISTS (SELECT 1 FROM private.tt_department_catalog c
   WHERE c.workspace_id = v_invite.workspace_id AND c.name = v_invite.department) THEN
  INSERT INTO private.tt_employee_departments (workspace_id, user_id, department, changed_by, updated_at)
  VALUES (v_invite.workspace_id, p_user_id, v_invite.department, v_invite.invited_by, now())
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  INSERT INTO private.tt_employee_department_audit (workspace_id, target_user_id, changed_by, previous_department, department, changed_at)
  VALUES (v_invite.workspace_id, p_user_id, v_invite.invited_by, NULL, v_invite.department, now());
 END IF;
 IF v_invite.job_title IS NOT NULL THEN
  INSERT INTO private.apsyntra_employee_job_titles (workspace_id, user_id, job_title, changed_by, updated_at)
  VALUES (v_invite.workspace_id, p_user_id, v_invite.job_title, v_invite.invited_by, now())
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
 END IF;
 UPDATE private.apsyntra_account_invites SET status = 'accepted', accepted_at = now() WHERE id = v_invite.id;
 RETURN jsonb_build_object('schemaVersion', 1, 'workspaceId', v_invite.workspace_id,
  'idempotent', false, 'membershipActive', true);
END
$f$;

-- Unchanged from production except the marked invitation step.
CREATE OR REPLACE FUNCTION private.ws02_provision_main_workspace(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_existing uuid;
 v_workspace uuid;
 v_profile text;
 v_active boolean;
BEGIN
 IF p_user_id IS NULL
  OR NOT EXISTS (
   SELECT 1 FROM private.ws02_new_account_admissions a
   WHERE a.user_id=p_user_id
  )
  OR NOT EXISTS (
   SELECT 1 FROM auth.users u
   WHERE u.id=p_user_id AND u.email_confirmed_at IS NOT NULL
    AND u.is_anonymous IS FALSE
  )
 THEN RAISE EXCEPTION 'Main Workspace provisioning denied'
  USING ERRCODE='42501'; END IF;

 -- Row lock serializes concurrent verification/recovery for this one account.
 SELECT p.status INTO v_profile FROM public.profiles p
 WHERE p.id=p_user_id FOR UPDATE;
 IF v_profile IS DISTINCT FROM 'active' THEN
  RAISE EXCEPTION 'Active verified profile required'
   USING ERRCODE='42501';
 END IF;

 SELECT l.workspace_id INTO v_existing
 FROM private.ws02_personal_workspaces l
 WHERE l.user_id=p_user_id;
 IF FOUND THEN
  -- Never reactivate an intentionally removed workspace membership.
  SELECT m.active INTO v_active FROM public.workspace_members m
  WHERE m.workspace_id=v_existing AND m.user_id=p_user_id;
  RETURN pg_catalog.jsonb_build_object('schemaVersion',1,
   'workspaceId',v_existing,'idempotent',true,
   'membershipActive',coalesce(v_active,false));
 END IF;

 -- CP-WS-ACCOUNT-INVITE-06: people a System Admin invited from Teams join that workspace.
 DECLARE invite_result jsonb;
 BEGIN
  invite_result:=private.apsyntra_account_invite_provision(p_user_id);
  IF invite_result IS NOT NULL THEN RETURN invite_result; END IF;
 END;

 DECLARE company_result jsonb;
 BEGIN
  company_result:=private.ws02_try_company_provision(p_user_id);
  IF company_result IS NOT NULL THEN RETURN company_result; END IF;
 END;
 v_workspace:=gen_random_uuid();
 INSERT INTO public.workspaces(id,name)
 VALUES(v_workspace,'Main Workspace');
 INSERT INTO public.workspace_members(workspace_id,user_id,active)
 VALUES(v_workspace,p_user_id,true);
 INSERT INTO private.ws01_workspace_policy(workspace_id,privacy,created_by)
 VALUES(v_workspace,'closed',p_user_id);
 INSERT INTO private.ws01_member_roles(workspace_id,user_id,relation)
 VALUES(v_workspace,p_user_id,'owner');
 INSERT INTO private.ws02_personal_workspaces(user_id,workspace_id)
 VALUES(p_user_id,v_workspace);
 INSERT INTO private.ws02_provision_events(workspace_id,user_id,action)
 VALUES(v_workspace,p_user_id,'workspace.main.provisioned');
 RETURN pg_catalog.jsonb_build_object('schemaVersion',1,
  'workspaceId',v_workspace,'idempotent',false,'membershipActive',true);
END $function$;

REVOKE ALL ON FUNCTION private.apsyntra_account_inviter(uuid,uuid),
 private.apsyntra_account_workspace_deleted(uuid),
 private.apsyntra_account_invite_json(private.apsyntra_account_invites),
 private.apsyntra_account_invite_provision(uuid),
 private.ws02_provision_main_workspace(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apsyntra_account_invite_prepare_v1(uuid,text,text,text,text,text),
 public.apsyntra_account_invite_attach_v1(uuid,uuid),
 public.apsyntra_account_invite_cancel_v1(uuid),
 public.apsyntra_account_invites_v1(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_account_invite_prepare_v1(uuid,text,text,text,text,text),
 public.apsyntra_account_invite_attach_v1(uuid,uuid),
 public.apsyntra_account_invite_cancel_v1(uuid),
 public.apsyntra_account_invites_v1(uuid) TO authenticated;

COMMIT;
