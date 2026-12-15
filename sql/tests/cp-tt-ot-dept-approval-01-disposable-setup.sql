-- CP-TT-OT-DEPT-APPROVAL-01: standalone disposable acceptance harness.
-- NEVER run on production. It creates its own stand-ins for the platform
-- plumbing (auth.uid, workspace/role resolvers, attendance helpers) and then
-- loads the SHIPPED bodies of the five OT decision functions, so the approval
-- patches in 20261215120000 are exercised against the same text production has.
--
-- Usage, on a bare disposable PostgreSQL 16:
--   createdb ot_dept_check
--   psql -v ON_ERROR_STOP=1 -d ot_dept_check \
--     -f sql/tests/cp-tt-ot-dept-approval-01-disposable-setup.sql
--   -- then load the current OT function bodies, e.g. from
--   -- supabase/baselines/production-schema-snapshot-20261202.sql plus the
--   -- post-baseline OT migrations, and apply the migration under test:
--   psql -v ON_ERROR_STOP=1 -d ot_dept_check \
--     -f supabase/migrations/20261215120000_cp_tt_ot_department_approval_authority.sql
--   psql -v ON_ERROR_STOP=1 -d ot_dept_check \
--     -f sql/tests/cp-tt-ot-dept-approval-01-disposable-acceptance.sql
--
-- Roles: CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
-- Actor identity is switched with set_config('harness.uid',…) and the active
-- workspace with set_config('harness.ws',…).
-- Minimal stand-ins so the real OT function bodies compile and run.
CREATE SCHEMA IF NOT EXISTS private;
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(
 id uuid PRIMARY KEY, email text, display_name text,
 platform_role text, status text DEFAULT 'active');
CREATE TABLE public.workspace_members(
 workspace_id uuid, user_id uuid, active boolean DEFAULT true);
CREATE TABLE public.work_boards(
 id uuid PRIMARY KEY, workspace_id uuid, name text, description text,
 status text, archived_at timestamptz, trashed_at timestamptz);
CREATE TABLE public.module_state_entries(
 workspace_id uuid, module_id text, state_key text, scope text,
 owner_key text, value text);
CREATE TABLE public.timetracker_ot_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid, owner_id uuid, ot_date date,
 start_time time, end_time time, duration_minutes integer, reason text,
 status text DEFAULT 'Submitted', submitted_by uuid, submitted_at timestamptz DEFAULT now(),
 submission_source text DEFAULT 'employee', ot_policy text DEFAULT 'duration-v1',
 decided_by uuid, decided_at timestamptz,
 attendance_record_id uuid, attendance_clock_in_at timestamptz,
 interval_start_at timestamptz, interval_end_at timestamptz);
CREATE TABLE public.timetracker_ot_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid, request_id uuid, actor_id uuid, event text,
 details jsonb DEFAULT '{}'::jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE private.tt_employee_departments(
 workspace_id uuid, user_id uuid, department text,
 PRIMARY KEY(workspace_id,user_id));
CREATE TABLE private.tt_department_catalog(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid, name text);
CREATE TABLE private.tt_auto_clockout_sessions(
 workspace_id uuid, board_id uuid, employee_id uuid, record_id uuid,
 status text, last_evaluated_at timestamptz, updated_at timestamptz);

-- Session identity, driven by a GUC so the harness can switch actors.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('harness.uid',true),'')::uuid $$;

CREATE FUNCTION public.current_workspace_id(p_user uuid)
 RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('harness.ws',true),'')::uuid $$;

CREATE FUNCTION public.has_module_access(p_module text,p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;

CREATE TABLE private.harness_roles(user_id uuid PRIMARY KEY, role text);

-- Global module role, taken from the same store as the scoped role here.
CREATE FUNCTION public.module_role_for(p_module text,p_user uuid)
 RETURNS text LANGUAGE sql STABLE AS
$$ SELECT r.role FROM private.harness_roles r WHERE r.user_id=p_user $$;

CREATE FUNCTION private.tt_role_in_workspace(p_user uuid,p_workspace uuid)
 RETURNS text LANGUAGE sql STABLE AS
$$ SELECT r.role FROM private.harness_roles r WHERE r.user_id=p_user $$;

CREATE FUNCTION public.is_platform_admin(p_user uuid)
 RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT COALESCE((SELECT p.platform_role='admin_general_manager'
    FROM public.profiles p WHERE p.id=p_user),false) $$;

CREATE FUNCTION public.apsyntra_role_is_bootstrap()
 RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT COALESCE(current_setting('harness.bootstrap',true)='on',false) $$;

-- The scope gate is replaced wholesale: board plumbing is not under test.
CREATE FUNCTION public.timetracker_ot_require_scope(p_board_id uuid)
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS
$$ BEGIN
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Signed OT application access required' USING ERRCODE='42501'; END IF;
 RETURN public.current_workspace_id(auth.uid());
END $$;

CREATE FUNCTION private.tt_ot_select_attendance_record(
 p_state jsonb,p_owner uuid,p_date date) RETURNS jsonb
 LANGUAGE sql STABLE AS $$ SELECT NULL::jsonb $$;
CREATE FUNCTION private.tt_auto_clockout_employee_eligible(
 p_ws uuid,p_board uuid,p_user uuid) RETURNS boolean
 LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION private.tt_ot_attendance_adjust(
 p_ws uuid,p_board uuid,p_actor uuid,p_owner uuid,p_request uuid,
 p_date date,p_minutes integer,p_record uuid,p_mode text,p_strict boolean)
 RETURNS jsonb LANGUAGE sql VOLATILE AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION private.tt_duration_ot_completed_credit(
 p_state jsonb,p_owner uuid,p_date date,p_record uuid,
 p_clock_in timestamptz,p_minutes integer,p_decided timestamptz)
 RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
CREATE FUNCTION private.tt_duration_ot_matching_records(
 p_state jsonb,p_owner uuid,p_date date) RETURNS TABLE(id uuid)
 LANGUAGE sql STABLE AS $$ SELECT NULL::uuid WHERE false $$;
CREATE FUNCTION private.tt_ojt_ot_rows(p_ws uuid,p_board uuid,p_flag boolean)
 RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '[]'::jsonb $$;
CREATE FUNCTION private.tt_ojt_active_interns(p_ws uuid,p_board uuid)
 RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '[]'::jsonb $$;
