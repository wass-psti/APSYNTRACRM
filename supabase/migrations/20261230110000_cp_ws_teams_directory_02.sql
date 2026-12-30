-- CP-WS-TEAMS-DIRECTORY-02 (2026-12-30): Manage workspace -> Teams is the one place
-- for every employee's department, job title and workspace role.
--
-- 1. Department list. The catalog (private.tt_department_catalog, already read by
--    TimeTracker, the Log, Board invites and Teams) is renamed to the company list:
--      Engineering (iFAB), Engineering (RND), Information Technology,
--      Sales & Marketing, Finance & Accounting, Human Resources (HR),
--      Materials & Logistics, General Administrator (CEO),
--      On-The-Job Training (Intern).
--    Everyone in "Engineering" moves to "Engineering (iFAB)" (admins move RND people
--    in Teams). Renames carry the assignments and OT approval authority with them and
--    are audited per employee. Records already filed (attendance, leave, OT) keep the
--    department they were filed under.
-- 2. Internship flag. The OJT shared login was eligible only while its department was
--    literally 'OJT'. The catalog now marks the internship department with
--    kind = 'internship' and private.tt_ojt_eligible_shared checks that flag, so the
--    department can be renamed safely.
-- 3. Department add / rename / delete from Teams (apsyntra_workspace_department_mutate_v1),
--    with the same revision and confirmation rules as TimeTracker, plus cascades.
-- 4. Workspace roles: Owner / Admin / Member / Viewer per employee, stored where access
--    is already enforced:
--      Owner  = ws01 relation 'owner' + CRM tier 'admin'
--      Admin  = ws01 relation 'member' + CRM tier 'admin'
--      Member = ws01 relation 'member' + CRM tier 'employee' (an existing 'supervisor'
--               ceiling is kept)
--      Viewer = ws01 relation 'member' + CRM tier 'viewer' (read-only everywhere: the
--               CRM tier is the ceiling every board and app role is capped by)
--    System Admins (platform) and bootstrap administrators are shown as locked.
-- 5. The separate org Teams are merged into departments: people with no department get
--    the department their org team maps to.
--
-- Apply by hand, in one transaction, after 20261229170000_cp_ws_teams_directory_01.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $gate$
BEGIN
 IF to_regclass('private.tt_department_catalog') IS NULL
  OR to_regclass('private.tt_department_catalog_state') IS NULL
  OR to_regclass('private.tt_department_catalog_audit') IS NULL
  OR to_regclass('private.tt_employee_departments') IS NULL
  OR to_regclass('private.tt_employee_department_audit') IS NULL
  OR to_regclass('private.tt_ot_approval_authority') IS NULL
  OR to_regclass('private.apsyntra_employee_job_titles') IS NULL
  OR to_regclass('private.apsyntra_org_teams') IS NULL
  OR to_regclass('private.apsyntra_org_team_members') IS NULL
  OR to_regclass('private.ws01_member_roles') IS NULL
  OR to_regclass('public.apsyntra_crm_platform_roles') IS NULL
  OR to_regclass('public.apsyntra_role_change_requests') IS NULL
  OR to_regclass('public.apsyntra_role_change_audit') IS NULL
  OR to_regprocedure('private.apsyntra_workspace_teams_manager(uuid,uuid)') IS NULL
  OR to_regprocedure('private.tt_ojt_eligible_shared(uuid,uuid)') IS NULL
  OR to_regprocedure('public.apsyntra_crm_effective_role(uuid,uuid)') IS NULL
  OR to_regprocedure('public.apsyntra_workspace_employee_set_v1(uuid,uuid,text,text)') IS NULL
 THEN
  RAISE EXCEPTION 'CP-WS-TEAMS-DIRECTORY-02 prerequisites missing (apply directory 01 first)'
   USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.apsyntra_role_bootstrap_identities) THEN
  RAISE EXCEPTION 'A bootstrap administrator is required to attribute the one-time rename'
   USING ERRCODE = '42501';
 END IF;
END $gate$;

-- ---------------------------------------------------------------------------
-- 1. Catalog columns: kind (department | internship) and display position
-- ---------------------------------------------------------------------------
ALTER TABLE private.tt_department_catalog
 ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'department',
 ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 1000;
ALTER TABLE private.tt_department_catalog DROP CONSTRAINT IF EXISTS tt_department_catalog_kind_check;
ALTER TABLE private.tt_department_catalog ADD CONSTRAINT tt_department_catalog_kind_check
 CHECK (kind IN ('department','internship'));
CREATE UNIQUE INDEX IF NOT EXISTS tt_department_catalog_one_internship
 ON private.tt_department_catalog (workspace_id) WHERE kind = 'internship';

-- The company list, in display order.
CREATE TABLE IF NOT EXISTS private.apsyntra_department_standard (
 position integer PRIMARY KEY,
 name text NOT NULL UNIQUE,
 kind text NOT NULL CHECK (kind IN ('department','internship')),
 legacy_name text
);
ALTER TABLE private.apsyntra_department_standard ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.apsyntra_department_standard FROM PUBLIC, anon, authenticated;
INSERT INTO private.apsyntra_department_standard (position, name, kind, legacy_name) VALUES
 (10, 'Engineering (iFAB)', 'department', 'Engineering'),
 (20, 'Engineering (RND)', 'department', NULL),
 (30, 'Information Technology', 'department', 'Information Technology'),
 (40, 'Sales & Marketing', 'department', 'Sales and Marketing'),
 (50, 'Finance & Accounting', 'department', 'Finance and Accounting'),
 (60, 'Human Resources (HR)', 'department', 'HR'),
 (70, 'Materials & Logistics', 'department', 'Materials and Logistics'),
 (80, 'General Administrator (CEO)', 'department', 'General Administration'),
 (90, 'On-The-Job Training (Intern)', 'internship', 'OJT')
ON CONFLICT (position) DO UPDATE SET name = excluded.name, kind = excluded.kind, legacy_name = excluded.legacy_name;

-- ---------------------------------------------------------------------------
-- 2. Rename cascade: catalog row, employee assignments (audited), OT authority
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.apsyntra_department_rename(
 p_workspace uuid, p_department_id uuid, p_new_name text, p_actor uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE v_old text; v_count integer := 0;
BEGIN
 SELECT name INTO v_old FROM private.tt_department_catalog
 WHERE workspace_id = p_workspace AND id = p_department_id FOR UPDATE;
 IF v_old IS NULL THEN
  RAISE EXCEPTION 'Department no longer exists; refresh the list' USING ERRCODE = 'P0002';
 END IF;
 IF v_old = p_new_name THEN RETURN 0; END IF;
 IF EXISTS (SELECT 1 FROM private.tt_department_catalog c
   WHERE c.workspace_id = p_workspace AND c.id <> p_department_id
     AND lower(btrim(c.name)) = lower(btrim(p_new_name))) THEN
  RAISE EXCEPTION 'A department with that name already exists' USING ERRCODE = '23505';
 END IF;
 INSERT INTO private.tt_employee_department_audit
  (workspace_id, target_user_id, changed_by, previous_department, department)
 SELECT p_workspace, d.user_id, p_actor, v_old, p_new_name
 FROM private.tt_employee_departments d
 WHERE d.workspace_id = p_workspace AND d.department = v_old;
 UPDATE private.tt_employee_departments
 SET department = p_new_name, changed_by = p_actor, updated_at = clock_timestamp()
 WHERE workspace_id = p_workspace AND department = v_old;
 GET DIAGNOSTICS v_count = ROW_COUNT;
 -- OT approval authority is keyed by department name; carry it to the new name.
 UPDATE private.tt_ot_approval_authority
 SET department = p_new_name, changed_by = p_actor, updated_at = clock_timestamp()
 WHERE workspace_id = p_workspace AND scope = 'department' AND department = v_old;
 UPDATE private.tt_department_catalog
 SET name = p_new_name, changed_by = p_actor, updated_at = clock_timestamp()
 WHERE workspace_id = p_workspace AND id = p_department_id;
 RETURN v_count;
END $f$;
REVOKE ALL ON FUNCTION private.apsyntra_department_rename(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. One-time move to the company list (every workspace that has a catalog)
-- ---------------------------------------------------------------------------
DO $rename$
DECLARE
 v_actor uuid := (SELECT b.user_id FROM public.apsyntra_role_bootstrap_identities b
                  JOIN public.profiles p ON p.id = b.user_id ORDER BY b.user_id LIMIT 1);
 s record; ws record; v_id uuid; v_revision bigint; v_moved integer;
BEGIN
 FOR ws IN SELECT DISTINCT workspace_id FROM private.tt_department_catalog LOOP
  PERFORM 1 FROM private.tt_department_catalog_state WHERE workspace_id = ws.workspace_id FOR UPDATE;
  FOR s IN SELECT * FROM private.apsyntra_department_standard ORDER BY position LOOP
   v_id := NULL;
   SELECT id INTO v_id FROM private.tt_department_catalog
   WHERE workspace_id = ws.workspace_id AND lower(btrim(name)) = lower(s.name);
   IF v_id IS NULL AND s.legacy_name IS NOT NULL THEN
    SELECT id INTO v_id FROM private.tt_department_catalog
    WHERE workspace_id = ws.workspace_id AND lower(btrim(name)) = lower(s.legacy_name);
    IF v_id IS NOT NULL THEN
     v_moved := private.apsyntra_department_rename(ws.workspace_id, v_id, s.name, v_actor);
     INSERT INTO private.tt_department_catalog_audit
      (workspace_id, actor_id, department_id, action, previous_name, name, affected_employees, revision)
     SELECT ws.workspace_id, v_actor, v_id, 'rename', s.legacy_name, s.name, v_moved,
            coalesce((SELECT revision FROM private.tt_department_catalog_state st WHERE st.workspace_id = ws.workspace_id), 0);
    END IF;
   END IF;
   IF v_id IS NULL THEN
    INSERT INTO private.tt_department_catalog (workspace_id, name, created_by, changed_by)
    VALUES (ws.workspace_id, s.name, v_actor, v_actor) RETURNING id INTO v_id;
    INSERT INTO private.tt_department_catalog_audit
     (workspace_id, actor_id, department_id, action, previous_name, name, affected_employees, revision)
    SELECT ws.workspace_id, v_actor, v_id, 'add', NULL, s.name, 0,
           coalesce((SELECT revision FROM private.tt_department_catalog_state st WHERE st.workspace_id = ws.workspace_id), 0);
   END IF;
   UPDATE private.tt_department_catalog SET kind = s.kind, position = s.position
   WHERE workspace_id = ws.workspace_id AND id = v_id;
  END LOOP;
  UPDATE private.tt_department_catalog_state SET revision = revision + 1
  WHERE workspace_id = ws.workspace_id RETURNING revision INTO v_revision;
 END LOOP;
END $rename$;

-- New workspaces start with the company list.
CREATE OR REPLACE FUNCTION private.tt_department_catalog_init(p_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
 INSERT INTO private.tt_department_catalog_state(workspace_id)
 VALUES(p_workspace_id) ON CONFLICT(workspace_id) DO NOTHING;
 IF FOUND THEN
  INSERT INTO private.tt_department_catalog(workspace_id, name, kind, position)
   SELECT p_workspace_id, s.name, s.kind, s.position FROM private.apsyntra_department_standard s
  ON CONFLICT DO NOTHING;
  -- Preserve any current legacy mapping even if it differs from the defaults.
  INSERT INTO private.tt_department_catalog(workspace_id, name)
   SELECT p_workspace_id, d.department FROM (
    SELECT DISTINCT department FROM private.tt_employee_departments
    WHERE workspace_id = p_workspace_id
   ) AS d
   WHERE NOT EXISTS (
    SELECT 1 FROM private.tt_department_catalog c
    WHERE c.workspace_id = p_workspace_id
      AND pg_catalog.lower(c.name) = pg_catalog.lower(d.department)
   )
  ON CONFLICT DO NOTHING;
 END IF;
END;
$function$;
REVOKE ALL ON FUNCTION private.tt_department_catalog_init(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. OJT shared login: eligibility follows the internship flag, not the name
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.tt_ojt_eligible_shared(p_workspace_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT p_user_id='d613280d-907b-418f-b872-c0f6dd53e580'::uuid
  AND EXISTS(
   SELECT 1 FROM auth.users u
   JOIN public.profiles p ON p.id=u.id
   JOIN public.workspace_members m ON m.user_id=u.id
   JOIN private.tt_employee_departments d
    ON d.workspace_id=m.workspace_id AND d.user_id=u.id
   JOIN private.tt_department_catalog c
    ON c.workspace_id=d.workspace_id AND c.name=d.department AND c.kind='internship'
   WHERE u.id=p_user_id
    AND pg_catalog.lower(u.email)='ojt@watchdogautomation.com.ph'
    AND u.email_confirmed_at IS NOT NULL
    AND p.status='active'
    AND m.workspace_id=p_workspace_id AND m.active
  )
  AND public.module_role_for('time-tracker',p_user_id)='Employee'
$function$;
REVOKE ALL ON FUNCTION private.tt_ojt_eligible_shared(uuid,uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Merge org Teams into departments for people who have no department yet
-- ---------------------------------------------------------------------------
DO $merge$
DECLARE
 v_actor uuid := (SELECT b.user_id FROM public.apsyntra_role_bootstrap_identities b
                  JOIN public.profiles p ON p.id = b.user_id ORDER BY b.user_id LIMIT 1);
 r record;
BEGIN
 FOR r IN
  SELECT DISTINCT ON (tm.workspace_id, tm.user_id) tm.workspace_id, tm.user_id, c.name AS department
  FROM private.apsyntra_org_team_members tm
  JOIN private.apsyntra_org_teams t ON t.id = tm.team_id AND t.workspace_id = tm.workspace_id
  JOIN public.workspace_members m ON m.workspace_id = tm.workspace_id AND m.user_id = tm.user_id AND m.active
  JOIN private.tt_department_catalog c ON c.workspace_id = tm.workspace_id AND c.name = CASE lower(btrim(t.name))
    WHEN 'engineering' THEN 'Engineering (iFAB)'
    WHEN 'information technology' THEN 'Information Technology'
    WHEN 'finance' THEN 'Finance & Accounting'
    WHEN 'hr/admin' THEN 'Human Resources (HR)'
    WHEN 'materials & logistics' THEN 'Materials & Logistics'
    WHEN 'sales & marketing' THEN 'Sales & Marketing'
    WHEN 'general administration' THEN 'General Administrator (CEO)'
    WHEN 'ojt' THEN 'On-The-Job Training (Intern)'
    ELSE NULL END
  WHERE NOT EXISTS (SELECT 1 FROM private.tt_employee_departments d
                    WHERE d.workspace_id = tm.workspace_id AND d.user_id = tm.user_id)
  ORDER BY tm.workspace_id, tm.user_id, t.name
 LOOP
  INSERT INTO private.tt_employee_departments (workspace_id, user_id, department, changed_by, updated_at)
  VALUES (r.workspace_id, r.user_id, r.department, v_actor, clock_timestamp())
  ON CONFLICT (workspace_id, user_id) DO NOTHING;
  INSERT INTO private.tt_employee_department_audit
   (workspace_id, target_user_id, changed_by, previous_department, department)
  VALUES (r.workspace_id, r.user_id, v_actor, NULL, r.department);
 END LOOP;
END $merge$;

-- ---------------------------------------------------------------------------
-- 6. Workspace roles
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.apsyntra_workspace_role_of(p_user uuid, p_workspace uuid)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
 SELECT CASE
  WHEN EXISTS (SELECT 1 FROM private.ws01_member_roles r
    WHERE r.workspace_id = p_workspace AND r.user_id = p_user AND r.relation = 'owner') THEN 'owner'
  WHEN public.apsyntra_crm_effective_role(p_user, p_workspace) = 'admin' THEN 'admin'
  WHEN public.apsyntra_crm_effective_role(p_user, p_workspace) = 'viewer' THEN 'viewer'
  ELSE 'member' END;
$f$;
-- Roles that cannot be changed from Teams: platform System Admins and bootstrap administrators.
CREATE OR REPLACE FUNCTION private.apsyntra_workspace_role_locked(p_user uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
 SELECT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = p_user AND p.platform_role = 'admin_general_manager')
     OR EXISTS (SELECT 1 FROM public.apsyntra_role_bootstrap_identities b WHERE b.user_id = p_user);
$f$;
-- Who may change workspace roles: workspace owners and CRM Admins of this workspace.
CREATE OR REPLACE FUNCTION private.apsyntra_workspace_role_manager(p_actor uuid, p_workspace uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $f$
 SELECT p_actor IS NOT NULL AND EXISTS (
   SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id = m.user_id
   WHERE m.workspace_id = p_workspace AND m.user_id = p_actor AND m.active AND p.status = 'active')
  AND private.apsyntra_workspace_role_of(p_actor, p_workspace) IN ('owner','admin');
$f$;
REVOKE ALL ON FUNCTION private.apsyntra_workspace_role_of(uuid,uuid), private.apsyntra_workspace_role_locked(uuid),
 private.apsyntra_workspace_role_manager(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.apsyntra_workspace_role_set_v1(p_workspace_id uuid, p_user_id uuid, p_role text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
 v_actor uuid := auth.uid();
 v_before text; v_tier text; v_new_tier text; v_relation text; v_change uuid;
BEGIN
 IF v_actor IS NULL OR p_workspace_id IS NULL
  OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(v_actor)
  OR NOT private.apsyntra_workspace_role_manager(v_actor, p_workspace_id) THEN
  RAISE EXCEPTION 'Workspace role administration denied' USING ERRCODE = '42501';
 END IF;
 IF p_role IS NULL OR p_role NOT IN ('owner','admin','member','viewer') THEN
  RAISE EXCEPTION 'Choose Owner, Admin, Member or Viewer' USING ERRCODE = '22023';
 END IF;
 IF p_user_id IS NULL OR p_user_id = v_actor THEN
  RAISE EXCEPTION 'You cannot change your own workspace role' USING ERRCODE = '42501';
 END IF;
 IF private.apsyntra_workspace_role_locked(p_user_id) THEN
  RAISE EXCEPTION 'System Admin roles are managed by the platform' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id = m.user_id
   WHERE m.workspace_id = p_workspace_id AND m.user_id = p_user_id AND m.active AND p.status = 'active') THEN
  RAISE EXCEPTION 'Target must be an active workspace member' USING ERRCODE = '22023';
 END IF;
 -- Only an owner can make or unmake owners.
 v_before := private.apsyntra_workspace_role_of(p_user_id, p_workspace_id);
 IF (p_role = 'owner' OR v_before = 'owner')
  AND private.apsyntra_workspace_role_of(v_actor, p_workspace_id) <> 'owner'
  AND NOT private.apsyntra_workspace_role_locked(v_actor) THEN
  RAISE EXCEPTION 'Only a workspace owner can change who is an owner' USING ERRCODE = '42501';
 END IF;
 IF v_before = p_role THEN
  RETURN pg_catalog.jsonb_build_object('contract','apsyntra-workspace-role-set-v1','workspaceId',p_workspace_id,
   'userId',p_user_id,'role',p_role,'changed',false);
 END IF;

 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  p_workspace_id::text || ':' || p_user_id::text || ':apsyntra-crm-platform', 0));
 SELECT a.role INTO v_tier FROM public.apsyntra_crm_platform_roles a
 WHERE a.workspace_id = p_workspace_id AND a.user_id = p_user_id FOR UPDATE;
 v_new_tier := CASE p_role
  WHEN 'owner' THEN 'admin' WHEN 'admin' THEN 'admin' WHEN 'viewer' THEN 'viewer'
  ELSE CASE WHEN v_tier = 'supervisor' THEN 'supervisor' ELSE 'employee' END END;
 v_relation := CASE WHEN p_role = 'owner' THEN 'owner' ELSE 'member' END;

 INSERT INTO public.apsyntra_crm_platform_roles (workspace_id, user_id, role, assigned_by, updated_at)
 VALUES (p_workspace_id, p_user_id, v_new_tier, v_actor, clock_timestamp())
 ON CONFLICT (workspace_id, user_id) DO UPDATE
  SET role = excluded.role, assigned_by = excluded.assigned_by, updated_at = clock_timestamp();
 INSERT INTO private.ws01_member_roles (workspace_id, user_id, relation)
 VALUES (p_workspace_id, p_user_id, v_relation)
 ON CONFLICT (workspace_id, user_id) DO UPDATE SET relation = excluded.relation
 WHERE private.ws01_member_roles.relation <> 'collaborator' OR excluded.relation = 'owner';

 INSERT INTO public.apsyntra_role_change_requests (workspace_id, proposed_by, operation, payload, status)
 VALUES (p_workspace_id, v_actor, 'assignment.assign',
  pg_catalog.jsonb_build_object('scope','workspace-role','targetUserId',p_user_id,
   'before',v_before,'after',p_role,'crmTierBefore',v_tier,'crmTierAfter',v_new_tier), 'applied')
 RETURNING id INTO v_change;
 INSERT INTO public.apsyntra_role_change_audit (change_id, workspace_id, actor_id, event, detail)
 VALUES (v_change, p_workspace_id, v_actor, 'applied',
  pg_catalog.jsonb_build_object('targetUserId',p_user_id,'scope','workspace-role',
   'before',v_before,'after',p_role,'applied',true));

 RETURN pg_catalog.jsonb_build_object('contract','apsyntra-workspace-role-set-v1','workspaceId',p_workspace_id,
  'userId',p_user_id,'role',private.apsyntra_workspace_role_of(p_user_id, p_workspace_id),'changed',true,
  'changeId',v_change);
END;
$function$;
REVOKE ALL ON FUNCTION public.apsyntra_workspace_role_set_v1(uuid,uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_workspace_role_set_v1(uuid,uuid,text) TO authenticated;

-- ---------------------------------------------------------------------------
-- 7. Department add / rename / delete from Teams
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apsyntra_workspace_department_mutate_v1(
 p_workspace_id uuid, p_action text, p_department_id uuid, p_name text,
 p_expected_revision bigint, p_expected_count integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
 v_actor uuid := auth.uid(); v_revision bigint; v_id uuid; v_old text; v_kind text;
 v_name text; v_count integer := 0;
BEGIN
 IF v_actor IS NULL OR p_workspace_id IS NULL
  OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(v_actor)
  OR NOT private.apsyntra_workspace_teams_manager(v_actor, p_workspace_id) THEN
  RAISE EXCEPTION 'Workspace Teams administration denied' USING ERRCODE = '42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('add','rename','delete') THEN
  RAISE EXCEPTION 'Unsupported department action' USING ERRCODE = '22023';
 END IF;
 PERFORM private.tt_department_catalog_init(p_workspace_id);
 SELECT revision INTO v_revision FROM private.tt_department_catalog_state
 WHERE workspace_id = p_workspace_id FOR UPDATE;
 IF v_revision IS DISTINCT FROM p_expected_revision THEN
  RAISE EXCEPTION 'Departments changed in another tab; refresh and try again' USING ERRCODE = '40001';
 END IF;
 IF p_action IN ('add','rename') THEN
  v_name := pg_catalog.regexp_replace(pg_catalog.btrim(coalesce(p_name,'')), '\s+', ' ', 'g');
  IF pg_catalog.length(v_name) NOT BETWEEN 2 AND 60 OR v_name ~ '[[:cntrl:]<>]' THEN
   RAISE EXCEPTION 'Department name must be 2 to 60 characters' USING ERRCODE = '22023';
  END IF;
 END IF;

 IF p_action = 'add' THEN
  IF EXISTS (SELECT 1 FROM private.tt_department_catalog c
    WHERE c.workspace_id = p_workspace_id AND lower(btrim(c.name)) = lower(v_name)) THEN
   RAISE EXCEPTION 'A department with that name already exists' USING ERRCODE = '23505';
  END IF;
  INSERT INTO private.tt_department_catalog (workspace_id, name, created_by, changed_by, position)
  VALUES (p_workspace_id, v_name, v_actor, v_actor,
   coalesce((SELECT max(position) FROM private.tt_department_catalog WHERE workspace_id = p_workspace_id), 0) + 10)
  RETURNING id INTO v_id;
 ELSE
  SELECT id, name, kind INTO v_id, v_old, v_kind FROM private.tt_department_catalog
  WHERE workspace_id = p_workspace_id AND id = p_department_id FOR UPDATE;
  IF v_id IS NULL THEN
   RAISE EXCEPTION 'Department no longer exists; refresh the list' USING ERRCODE = 'P0002';
  END IF;
  SELECT count(*)::integer INTO v_count FROM private.tt_employee_departments
  WHERE workspace_id = p_workspace_id AND department = v_old;
  IF p_action = 'rename' THEN
   IF v_name = v_old THEN
    RAISE EXCEPTION 'Enter a different department name' USING ERRCODE = '22023';
   END IF;
   PERFORM private.apsyntra_department_rename(p_workspace_id, v_id, v_name, v_actor);
  ELSE
   IF v_kind = 'internship' THEN
    RAISE EXCEPTION 'The internship department is used by the OJT login and cannot be deleted'
     USING ERRCODE = '42501';
   END IF;
   IF p_expected_count IS NULL OR p_expected_count <> v_count THEN
    RAISE EXCEPTION 'The number of people in this department changed; confirm again' USING ERRCODE = '40001';
   END IF;
   -- Confirmed delete unassigns affected employees; filed records keep their department.
   INSERT INTO private.tt_employee_department_audit
    (workspace_id, target_user_id, changed_by, previous_department, department)
   SELECT p_workspace_id, d.user_id, v_actor, v_old, NULL
   FROM private.tt_employee_departments d WHERE d.workspace_id = p_workspace_id AND d.department = v_old;
   DELETE FROM private.tt_employee_departments WHERE workspace_id = p_workspace_id AND department = v_old;
   DELETE FROM private.tt_ot_approval_authority
   WHERE workspace_id = p_workspace_id AND scope = 'department' AND department = v_old;
   DELETE FROM private.tt_department_catalog WHERE workspace_id = p_workspace_id AND id = v_id;
  END IF;
 END IF;

 UPDATE private.tt_department_catalog_state SET revision = revision + 1
 WHERE workspace_id = p_workspace_id RETURNING revision INTO v_revision;
 INSERT INTO private.tt_department_catalog_audit
  (workspace_id, actor_id, department_id, action, previous_name, name, affected_employees, revision)
 VALUES (p_workspace_id, v_actor, v_id, p_action, v_old,
  CASE WHEN p_action = 'delete' THEN NULL ELSE v_name END, v_count, v_revision);
 RETURN pg_catalog.jsonb_build_object('contract','apsyntra-workspace-department-mutate-v1',
  'workspaceId',p_workspace_id,'action',p_action,'departmentId',v_id,
  'revision',v_revision,'affectedEmployees',v_count);
END;
$function$;
REVOKE ALL ON FUNCTION public.apsyntra_workspace_department_mutate_v1(uuid,text,uuid,text,bigint,integer)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_workspace_department_mutate_v1(uuid,text,uuid,text,bigint,integer) TO authenticated;

-- ---------------------------------------------------------------------------
-- 8. People read: roles, locked flags and the department catalog (additive keys)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apsyntra_workspace_people_v1(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
 actor uuid := auth.uid();
BEGIN
 IF actor IS NULL THEN
  RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
 END IF;
 IF p_workspace_id IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) THEN
  RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id = m.user_id
   WHERE m.workspace_id = p_workspace_id AND m.user_id = actor AND m.active IS TRUE AND p.status = 'active') THEN
  RAISE EXCEPTION 'Workspace access denied' USING ERRCODE = '42501';
 END IF;

 RETURN jsonb_build_object(
  'contract', 'apsyntra-workspace-people-v1',
  'workspaceId', p_workspace_id,
  'workspaceName', (SELECT w.name FROM public.workspaces w WHERE w.id = p_workspace_id),
  'canManageTeams', private.apsyntra_workspace_teams_manager(actor, p_workspace_id),
  'canManageRoles', private.apsyntra_workspace_role_manager(actor, p_workspace_id),
  'actorRole', private.apsyntra_workspace_role_of(actor, p_workspace_id),
  'departments', coalesce((SELECT jsonb_agg(c.name ORDER BY c.position, lower(c.name))
                           FROM private.tt_department_catalog c WHERE c.workspace_id = p_workspace_id), '[]'::jsonb),
  'departmentCatalog', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'kind', c.kind,
      'count', (SELECT count(*) FROM private.tt_employee_departments d
                WHERE d.workspace_id = p_workspace_id AND d.department = c.name))
     ORDER BY c.position, lower(c.name))
    FROM private.tt_department_catalog c WHERE c.workspace_id = p_workspace_id), '[]'::jsonb),
  'catalogRevision', (SELECT s.revision FROM private.tt_department_catalog_state s WHERE s.workspace_id = p_workspace_id),
  'people', coalesce((
   SELECT jsonb_agg(jsonb_build_object(
     'id', p.id,
     'name', coalesce(nullif(btrim(p.display_name), ''), 'Employee'),
     'avatarPath', p.avatar_path,
     'department', (SELECT d.department FROM private.tt_employee_departments d
                    WHERE d.workspace_id = p_workspace_id AND d.user_id = p.id),
     'jobTitle', (SELECT j.job_title FROM private.apsyntra_employee_job_titles j
                  WHERE j.workspace_id = p_workspace_id AND j.user_id = p.id),
     'teams', '[]'::jsonb,
     'workspaceRole', private.apsyntra_workspace_role_of(p.id, p_workspace_id),
     'roleLocked', private.apsyntra_workspace_role_locked(p.id),
     'systemAdmin', p.platform_role = 'admin_general_manager',
     'admin', public.apsyntra_crm_effective_role(p.id, p_workspace_id) = 'admin')
    ORDER BY lower(coalesce(nullif(btrim(p.display_name), ''), 'Employee')), p.id)
   FROM public.workspace_members m
   JOIN public.profiles p ON p.id = m.user_id AND p.status = 'active'
   WHERE m.workspace_id = p_workspace_id AND m.active IS TRUE), '[]'::jsonb),
  'boardCreators', coalesce((
   SELECT jsonb_object_agg(b.id::text, b.created_by)
   FROM public.work_boards b
   WHERE b.workspace_id = p_workspace_id AND b.archived_at IS NULL AND b.trashed_at IS NULL
     AND b.created_by IS NOT NULL AND public.work_board_access(b.id, 'view')), '{}'::jsonb)
 );
END;
$function$;
REVOKE ALL ON FUNCTION public.apsyntra_workspace_people_v1(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_workspace_people_v1(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
