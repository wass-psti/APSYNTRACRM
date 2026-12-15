-- CP-TT-GEOFENCE-01: standalone disposable acceptance harness.
-- NEVER run on production. It creates stand-ins for the platform plumbing
-- (auth.uid, workspace/role resolvers, the raw attendance write engine) so the
-- SHIPPED body of timetracker_attendance_commit_v2 and the workspace-wide
-- shared read can be exercised against the migrations under test.
--
-- Usage, on a bare disposable PostgreSQL 16:
--   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
--   psql -v ON_ERROR_STOP=1 -f sql/tests/cp-tt-geofence-01-disposable-setup.sql
--   -- load the current bodies of timetracker_attendance_commit_v2 and
--   -- timetracker_shared_read_snapshot (baseline + post-baseline OT migrations)
--   psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261215140000_cp_tt_ot_shared_read_filed_at.sql
--   psql -v ON_ERROR_STOP=1 -f supabase/migrations/20261215150000_cp_tt_geofence_01_sites_and_enforcement.sql
--   psql -v ON_ERROR_STOP=1 -f sql/tests/cp-tt-geofence-01-disposable-acceptance.sql
--
-- The fixture below must be loaded BEFORE the migrations, so the seed has a
-- workspace to find. Actor identity switches with set_config('harness.uid',…)
-- and the active workspace with set_config('harness.ws',…).
-- Stand-ins so the shipped attendance/shared-read bodies compile and run.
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
 duration_minutes integer, reason text, status text DEFAULT 'Submitted',
 submitted_by uuid, submitted_at timestamptz DEFAULT now(),
 submission_source text DEFAULT 'employee', ot_policy text DEFAULT 'duration-v1',
 decided_by uuid, decided_at timestamptz,
 attendance_record_id uuid, attendance_clock_in_at timestamptz);
CREATE TABLE public.timetracker_attendance_mutation_audit(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid, board_id uuid, actor_id uuid, record_id text, action text,
 revision bigint, committed_at timestamptz, offsite_note_supplied boolean);
CREATE TABLE private.tt_employee_departments(
 workspace_id uuid, user_id uuid, department text,
 PRIMARY KEY(workspace_id,user_id));
CREATE TABLE private.tt_department_catalog(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid, name text);
CREATE TABLE private.tt_ojt_attendance(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid, board_id uuid,
 intern_id uuid, intern_name text, clock_in_at timestamptz, clock_out_at timestamptz,
 location text, work_note text);
CREATE TABLE private.tt_ojt_interns(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid,
 shared_user_id uuid, name text, active boolean DEFAULT true);
CREATE TABLE private.tt_ojt_shared(
 workspace_id uuid, shared_user_id uuid, enabled boolean DEFAULT true);
CREATE TABLE auth.users(id uuid PRIMARY KEY, email text);

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('harness.uid',true),'')::uuid $$;

CREATE TABLE private.harness_roles(user_id uuid PRIMARY KEY, role text);

CREATE FUNCTION public.module_role_for(p_module text,p_user uuid)
 RETURNS text LANGUAGE sql STABLE AS
$$ SELECT r.role FROM private.harness_roles r WHERE r.user_id=p_user $$;
CREATE FUNCTION private.tt_role_in_workspace(p_user uuid,p_workspace uuid)
 RETURNS text LANGUAGE sql STABLE AS
$$ SELECT r.role FROM private.harness_roles r WHERE r.user_id=p_user $$;
CREATE FUNCTION public.is_platform_admin(p_user uuid) RETURNS boolean
 LANGUAGE sql STABLE AS
$$ SELECT COALESCE((SELECT p.platform_role='admin_general_manager'
    FROM public.profiles p WHERE p.id=p_user),false) $$;
CREATE FUNCTION public.apsyntra_role_is_bootstrap() RETURNS boolean
 LANGUAGE sql STABLE AS
$$ SELECT COALESCE(current_setting('harness.bootstrap',true)='on',false) $$;
CREATE FUNCTION public.current_workspace_id(p_user uuid) RETURNS uuid
 LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('harness.ws',true),'')::uuid $$;
CREATE FUNCTION public.has_module_access(p_module text,p_user uuid) RETURNS boolean
 LANGUAGE sql STABLE AS $$ SELECT true $$;

CREATE FUNCTION public.timetracker_ot_require_scope(p_board_id uuid)
 RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS
$$ BEGIN
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Signed OT application access required' USING ERRCODE='42501'; END IF;
 RETURN public.current_workspace_id(auth.uid());
END $$;

-- The raw write engine is out of scope here: record what it was asked to do.
CREATE TABLE public.harness_writes(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 action text, location text, department text, geo jsonb, at timestamptz DEFAULT now());
CREATE FUNCTION public.timetracker_commit_attendance_raw_gps03(
 p_action text,p_record_id text,p_location text,p_department text,
 p_geo jsonb,p_note text,p_policy jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SET search_path='' AS
$$ DECLARE v_id text:=pg_catalog.gen_random_uuid()::text;
BEGIN
 INSERT INTO public.harness_writes(action,location,department,geo)
 VALUES(p_action,p_location,p_department,p_geo);
 RETURN pg_catalog.jsonb_build_object(
  'state_key','timetracker.attendance.v1','action',p_action,'revision','1',
  'committed_at',pg_catalog.to_char(pg_catalog.clock_timestamp() AT TIME ZONE 'UTC',
    'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
  'record',pg_catalog.jsonb_build_object('id',v_id,
   'ownerId','cloud:'||auth.uid()::text,
   'clockIn',pg_catalog.jsonb_build_object('timestamp',
     pg_catalog.to_char(pg_catalog.clock_timestamp() AT TIME ZONE 'UTC',
      'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'location',p_location,
     'department',p_department,'geo',p_geo)));
END $$;
CREATE FUNCTION private.tt_board_projection_upsert(
 p_board uuid,p_workspace uuid,p_actor uuid,p_record jsonb,
 p_revision bigint,p_action text) RETURNS void
LANGUAGE sql VOLATILE SET search_path='' AS $$ SELECT $$;

-- --------------------------------------------------------------------
-- Fixture: a workspace that looks like the live one.
CREATE TABLE public.fx(k text PRIMARY KEY, v uuid);
INSERT INTO public.fx(k,v) VALUES
 ('ws',gen_random_uuid()),('board',gen_random_uuid()),
 ('mervin',gen_random_uuid()),('office_emp',gen_random_uuid()),
 ('field_unassigned',gen_random_uuid()),('admin',gen_random_uuid()),
 ('ws2',gen_random_uuid()),('board2',gen_random_uuid()),('emp2',gen_random_uuid());

INSERT INTO public.workspaces(id) SELECT v FROM public.fx WHERE k IN ('ws','ws2');

INSERT INTO public.profiles(id,email,display_name,platform_role,status)
SELECT v,k||'@fx.test',
 CASE k WHEN 'mervin' THEN 'Mervin Premacio'
        WHEN 'office_emp' THEN 'Office Worker'
        WHEN 'field_unassigned' THEN 'Unpinned Field Worker'
        WHEN 'admin' THEN 'System Administrator'
        ELSE 'Other Workspace Worker' END,
 'employee','active'
FROM public.fx WHERE k NOT IN ('ws','board','ws2','board2');
INSERT INTO auth.users(id,email) SELECT id,email FROM public.profiles;

INSERT INTO public.workspace_members(workspace_id,user_id,active)
SELECT (SELECT v FROM public.fx WHERE k='ws'),v,true
FROM public.fx WHERE k IN ('mervin','office_emp','field_unassigned','admin');
INSERT INTO public.workspace_members(workspace_id,user_id,active)
SELECT (SELECT v FROM public.fx WHERE k='ws2'),v,true
FROM public.fx WHERE k='emp2';

INSERT INTO private.harness_roles(user_id,role)
SELECT v,CASE k WHEN 'admin' THEN 'System Admin' ELSE 'Employee' END
FROM public.fx WHERE k NOT IN ('ws','board','ws2','board2');

INSERT INTO public.work_boards(id,workspace_id,name,description,status) VALUES
 ((SELECT v FROM public.fx WHERE k='board'),(SELECT v FROM public.fx WHERE k='ws'),
  'TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1] b','active'),
 ((SELECT v FROM public.fx WHERE k='board2'),(SELECT v FROM public.fx WHERE k='ws2'),
  'TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1] b','active');

INSERT INTO private.tt_department_catalog(workspace_id,name)
SELECT w.v,n FROM (SELECT v FROM public.fx WHERE k IN ('ws','ws2')) w,
 unnest(ARRAY['Engineering','Information Technology','HR']) n;

INSERT INTO private.tt_employee_departments(workspace_id,user_id,department)
SELECT (SELECT v FROM public.fx WHERE k='ws'),v,'Engineering'
FROM public.fx WHERE k IN ('mervin','office_emp','field_unassigned','admin');
-- ws2 has departments, so it is a seed candidate too; it gets the same sites.
INSERT INTO private.tt_employee_departments(workspace_id,user_id,department)
SELECT (SELECT v FROM public.fx WHERE k='ws2'),v,'Engineering'
FROM public.fx WHERE k='emp2';

INSERT INTO public.module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value)
SELECT v,'time-tracker','timetracker.attendance.v1','shared','*','{"version":1,"records":[]}'
FROM public.fx WHERE k IN ('ws','ws2');
