-- CP-WS-DIRECTORY-SOURCE-07 (2026-12-30): every app reads employees from Teams.
--
-- Manage workspace -> Teams is the one place a person's name, job title and
-- department are kept (profiles, private.apsyntra_employee_job_titles,
-- private.tt_employee_departments + the department catalog). Three apps kept their
-- own copies, typed in separately:
--   * Employee Evaluation  public.employee_evaluation_employees (name, job_title,
--                          department, dda_department_id)
--   * WorkTracer           dda.person (name, position, department_id) and the
--                          dda.department list
--   * Fund Tracker         public.frt_memberships (display_name, email, department)
-- From now on those columns are a read-only projection of Teams:
--   1. Each Teams department is linked to the WorkTracer/Evaluation department it
--      corresponds to (private.apsyntra_directory_department_links). Both Engineering
--      teams link to the existing Engineering group, so Evaluation criteria
--      (keyed by department id) stay exactly as they are. Departments that map one to
--      one take the Teams name (e.g. "Finance and Accounting" -> "Finance &
--      Accounting"). Ids never change, so filed WorkTracer activities and evaluation
--      snapshots keep pointing at the same department.
--   2. Whenever Teams changes (department, job title, name/email, a department
--      rename, an Evaluation account link), the person's rows in the three apps are
--      updated in the same transaction. A problem in an app copy is logged in
--      private.apsyntra_directory_sync_issues and never blocks the Teams change.
--   3. Employee Evaluation refuses direct edits of the Teams-owned fields for
--      employees who have an account (EMPLOYEE_EVAL_TEAMS_MANAGED). Unlinked
--      directory records keep working as before.
--   4. One-time: details that existed only in Evaluation (a job title or department
--      missing in Teams) are copied into Teams first, so nothing is lost; then
--      everyone is synced once.
-- Records already filed (evaluations, WorkTracer activities, attendance, leave, OT,
-- fund requests) are not rewritten.
--
-- Apply by hand, in one transaction, after 20261230110000_cp_ws_teams_directory_02.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $gate$
BEGIN
 IF to_regclass('private.tt_department_catalog') IS NULL
  OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'private'
    AND table_name = 'tt_department_catalog' AND column_name = 'kind')
  OR to_regclass('private.tt_employee_departments') IS NULL
  OR to_regclass('private.tt_employee_department_audit') IS NULL
  OR to_regclass('private.apsyntra_employee_job_titles') IS NULL
  OR to_regclass('public.employee_evaluation_employees') IS NULL
  OR to_regclass('public.employee_evaluation_activity') IS NULL
  OR to_regclass('public.frt_memberships') IS NULL
  OR to_regclass('dda.department') IS NULL
  OR to_regclass('dda.person') IS NULL
  OR NOT EXISTS (SELECT 1 FROM public.apsyntra_role_bootstrap_identities)
 THEN
  RAISE EXCEPTION 'CP-WS-DIRECTORY-SOURCE-07 prerequisites missing (apply teams directory 02 first)'
   USING ERRCODE = '42501';
 END IF;
END
$gate$;

CREATE TABLE IF NOT EXISTS private.apsyntra_directory_department_links (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 catalog_id uuid NOT NULL,
 dda_department_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (workspace_id, catalog_id)
);
CREATE TABLE IF NOT EXISTS private.apsyntra_directory_sync_issues (
 id bigserial PRIMARY KEY,
 workspace_id uuid,
 user_id uuid,
 target text NOT NULL,
 message text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.apsyntra_directory_department_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.apsyntra_directory_sync_issues ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.apsyntra_directory_department_links, private.apsyntra_directory_sync_issues
 FROM PUBLIC, anon, authenticated;

-- 1. Links between the Teams catalog and the existing WorkTracer/Evaluation list.
WITH map(teams_name, dda_id) AS (VALUES
 ('Engineering (iFAB)', 'ENG'), ('Engineering (RND)', 'ENG'), ('Information Technology', 'IT'),
 ('Sales & Marketing', 'SALES'), ('Finance & Accounting', 'FIN'), ('Human Resources (HR)', 'HR'),
 ('Materials & Logistics', 'ML'), ('On-The-Job Training (Intern)', 'OJT_PENDING'))
INSERT INTO private.apsyntra_directory_department_links (workspace_id, catalog_id, dda_department_id)
SELECT c.workspace_id, c.id, d.id
FROM private.tt_department_catalog c
JOIN map ON map.teams_name = c.name
JOIN dda.department d ON d.workspace_id = c.workspace_id AND d.id = map.dda_id
ON CONFLICT DO NOTHING;
-- General Administration has a generated id; find it by its name.
INSERT INTO private.apsyntra_directory_department_links (workspace_id, catalog_id, dda_department_id)
SELECT c.workspace_id, c.id, (SELECT d.id FROM dda.department d WHERE d.workspace_id = c.workspace_id
  AND d.name IN ('General Administration', 'General Administrator (CEO)') ORDER BY d.id LIMIT 1)
FROM private.tt_department_catalog c
WHERE c.name = 'General Administrator (CEO)'
  AND EXISTS (SELECT 1 FROM dda.department d WHERE d.workspace_id = c.workspace_id
    AND d.name IN ('General Administration', 'General Administrator (CEO)'))
ON CONFLICT DO NOTHING;

-- The WorkTracer/Evaluation department for a Teams department. A Teams department
-- added later gets its own WorkTracer department (where WorkTracer runs).
CREATE OR REPLACE FUNCTION private.apsyntra_directory_dda_department(p_workspace uuid, p_department text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE v_catalog uuid; v_dda text;
BEGIN
 IF p_department IS NULL THEN RETURN NULL; END IF;
 SELECT c.id INTO v_catalog FROM private.tt_department_catalog c
  WHERE c.workspace_id = p_workspace AND c.name = p_department;
 IF v_catalog IS NULL THEN RETURN NULL; END IF;
 SELECT l.dda_department_id INTO v_dda FROM private.apsyntra_directory_department_links l
  WHERE l.workspace_id = p_workspace AND l.catalog_id = v_catalog;
 IF v_dda IS NOT NULL THEN RETURN v_dda; END IF;
 IF NOT EXISTS (SELECT 1 FROM dda.department d WHERE d.workspace_id = p_workspace) THEN RETURN NULL; END IF;
 v_dda := 'TEAMS-' || replace(v_catalog::text, '-', '');
 INSERT INTO dda.department (workspace_id, id, name, parent_id, abbreviation)
 VALUES (p_workspace, v_dda, left(p_department, 120), NULL, '')
 ON CONFLICT DO NOTHING;
 INSERT INTO private.apsyntra_directory_department_links (workspace_id, catalog_id, dda_department_id)
 VALUES (p_workspace, v_catalog, v_dda) ON CONFLICT DO NOTHING;
 RETURN v_dda;
END
$f$;

-- One-to-one links carry the Teams name; a shared group (Engineering) keeps its name.
CREATE OR REPLACE FUNCTION private.apsyntra_directory_dda_names(p_workspace uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE n integer;
BEGIN
 UPDATE dda.department d SET name = left(x.name, 120)
 FROM (SELECT l.dda_department_id, min(c.name) AS name
   FROM private.apsyntra_directory_department_links l
   JOIN private.tt_department_catalog c ON c.workspace_id = l.workspace_id AND c.id = l.catalog_id
   WHERE l.workspace_id = p_workspace
   GROUP BY l.dda_department_id HAVING count(*) = 1) x
 WHERE d.workspace_id = p_workspace AND d.id = x.dda_department_id AND d.name IS DISTINCT FROM left(x.name, 120);
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END
$f$;

-- 2. Project one person's Teams details into the app copies.
CREATE OR REPLACE FUNCTION private.apsyntra_directory_sync_person(p_workspace uuid, p_user uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE
 v_name text; v_email text; v_title text; v_dept text; v_dda text; v_dda_name text;
 v_row public.employee_evaluation_employees;
BEGIN
 IF p_workspace IS NULL OR p_user IS NULL THEN RETURN; END IF;
 SELECT nullif(btrim(p.display_name), ''), lower(nullif(btrim(p.email), '')) INTO v_name, v_email
  FROM public.profiles p WHERE p.id = p_user;
 SELECT j.job_title INTO v_title FROM private.apsyntra_employee_job_titles j
  WHERE j.workspace_id = p_workspace AND j.user_id = p_user;
 SELECT d.department INTO v_dept FROM private.tt_employee_departments d
  WHERE d.workspace_id = p_workspace AND d.user_id = p_user;
 v_dda := private.apsyntra_directory_dda_department(p_workspace, v_dept);
 IF v_dda IS NOT NULL THEN
  SELECT d.name INTO v_dda_name FROM dda.department d WHERE d.workspace_id = p_workspace AND d.id = v_dda;
 END IF;
 PERFORM set_config('apsyntra.directory_sync', 'on', true);

 BEGIN
  FOR v_row IN SELECT * FROM public.employee_evaluation_employees e
    WHERE e.workspace_id = p_workspace AND e.auth_user_id = p_user FOR UPDATE
  LOOP
   IF coalesce(v_name, v_row.name) IS DISTINCT FROM v_row.name
    OR coalesce(v_title, v_row.job_title) IS DISTINCT FROM v_row.job_title
    OR coalesce(v_dda_name, v_row.department) IS DISTINCT FROM v_row.department
    OR coalesce(v_dda, v_row.dda_department_id) IS DISTINCT FROM v_row.dda_department_id THEN
    UPDATE public.employee_evaluation_employees e
     SET name = coalesce(v_name, e.name), job_title = coalesce(v_title, e.job_title),
         department = coalesce(v_dda_name, e.department), dda_department_id = coalesce(v_dda, e.dda_department_id),
         revision = e.revision + 1, updated_at = clock_timestamp()
     WHERE e.id = v_row.id;
    INSERT INTO public.employee_evaluation_activity (workspace_id, action, entity_type, entity_id, summary, actor_user_id, metadata)
    VALUES (p_workspace, 'UPDATE', 'employee', v_row.id::text, 'Updated from Manage workspace -> Teams',
     coalesce(auth.uid(), p_user), jsonb_build_object('source', 'teams', 'previousRevision', v_row.revision,
      'previousName', v_row.name, 'previousJobTitle', v_row.job_title, 'previousDepartment', v_row.department,
      'previousDepartmentId', v_row.dda_department_id));
   END IF;
  END LOOP;
 EXCEPTION WHEN OTHERS THEN
  INSERT INTO private.apsyntra_directory_sync_issues (workspace_id, user_id, target, message)
  VALUES (p_workspace, p_user, 'employee-evaluation', SQLERRM);
 END;

 BEGIN
  UPDATE dda.person x
   SET name = coalesce(left(v_name, 160), x.name), position = coalesce(left(v_title, 120), x.position),
       department_id = coalesce(v_dda, x.department_id)
   WHERE x.workspace_id = p_workspace AND x.id = p_user
     AND (coalesce(left(v_name, 160), x.name) IS DISTINCT FROM x.name
       OR coalesce(left(v_title, 120), x.position) IS DISTINCT FROM x.position
       OR coalesce(v_dda, x.department_id) IS DISTINCT FROM x.department_id);
 EXCEPTION WHEN OTHERS THEN
  INSERT INTO private.apsyntra_directory_sync_issues (workspace_id, user_id, target, message)
  VALUES (p_workspace, p_user, 'worktracer', SQLERRM);
 END;

 BEGIN
  UPDATE public.frt_memberships f
   SET display_name = coalesce(v_name, f.display_name), email = coalesce(v_email, f.email),
       department = coalesce(v_dept, f.department), updated_at = now()
   WHERE f.workspace_id = p_workspace AND f.user_id = p_user
     AND (coalesce(v_name, f.display_name) IS DISTINCT FROM f.display_name
       OR coalesce(v_email, f.email) IS DISTINCT FROM f.email
       OR coalesce(v_dept, f.department) IS DISTINCT FROM f.department);
 EXCEPTION WHEN OTHERS THEN
  INSERT INTO private.apsyntra_directory_sync_issues (workspace_id, user_id, target, message)
  VALUES (p_workspace, p_user, 'fund-tracker', SQLERRM);
 END;

 PERFORM set_config('apsyntra.directory_sync', '', true);
END
$f$;

-- Triggers on the Teams sources.
CREATE OR REPLACE FUNCTION private.apsyntra_directory_sync_row()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
BEGIN
 PERFORM private.apsyntra_directory_sync_person(NEW.workspace_id, NEW.user_id);
 RETURN NULL;
END
$f$;
CREATE OR REPLACE FUNCTION private.apsyntra_directory_sync_profile()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
DECLARE w uuid;
BEGIN
 FOR w IN SELECT m.workspace_id FROM public.workspace_members m WHERE m.user_id = NEW.id AND m.active LOOP
  PERFORM private.apsyntra_directory_sync_person(w, NEW.id);
 END LOOP;
 RETURN NULL;
END
$f$;
CREATE OR REPLACE FUNCTION private.apsyntra_directory_sync_catalog()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
BEGIN
 PERFORM private.apsyntra_directory_dda_names(NEW.workspace_id);
 RETURN NULL;
END
$f$;
CREATE OR REPLACE FUNCTION private.apsyntra_directory_sync_evaluation_link()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
BEGIN
 IF NEW.auth_user_id IS NOT NULL THEN
  PERFORM private.apsyntra_directory_sync_person(NEW.workspace_id, NEW.auth_user_id);
 END IF;
 RETURN NULL;
END
$f$;

-- 3. Evaluation: Teams-owned fields of account-linked employees change only via Teams.
CREATE OR REPLACE FUNCTION private.apsyntra_directory_evaluation_guard()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $f$
BEGIN
 IF OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id IS NOT DISTINCT FROM OLD.auth_user_id
  AND coalesce(current_setting('apsyntra.directory_sync', true), '') <> 'on'
  AND (NEW.name IS DISTINCT FROM OLD.name OR NEW.job_title IS DISTINCT FROM OLD.job_title
    OR NEW.department IS DISTINCT FROM OLD.department OR NEW.dda_department_id IS DISTINCT FROM OLD.dda_department_id) THEN
  RAISE EXCEPTION 'EMPLOYEE_EVAL_TEAMS_MANAGED' USING ERRCODE = '42501',
   HINT = 'Name, position and department are set in Manage workspace -> Teams.';
 END IF;
 RETURN NEW;
END
$f$;

REVOKE ALL ON FUNCTION private.apsyntra_directory_dda_department(uuid,text), private.apsyntra_directory_dda_names(uuid),
 private.apsyntra_directory_sync_person(uuid,uuid), private.apsyntra_directory_sync_row(),
 private.apsyntra_directory_sync_profile(), private.apsyntra_directory_sync_catalog(),
 private.apsyntra_directory_sync_evaluation_link(), private.apsyntra_directory_evaluation_guard()
 FROM PUBLIC, anon, authenticated;

-- 4. One-time: keep details that existed only in Evaluation, by copying them into Teams.
DO $backfill$
DECLARE v_actor uuid; n_titles integer; n_depts integer;
BEGIN
 SELECT b.user_id INTO v_actor FROM public.apsyntra_role_bootstrap_identities b
  JOIN public.profiles p ON p.id = b.user_id ORDER BY b.user_id LIMIT 1;

 INSERT INTO private.apsyntra_employee_job_titles (workspace_id, user_id, job_title, changed_by, updated_at)
 SELECT e.workspace_id, e.auth_user_id, left(btrim(e.job_title), 80), v_actor, now()
 FROM public.employee_evaluation_employees e
 JOIN public.workspace_members m ON m.workspace_id = e.workspace_id AND m.user_id = e.auth_user_id AND m.active
 WHERE e.auth_user_id IS NOT NULL AND nullif(btrim(e.job_title), '') IS NOT NULL
   AND btrim(e.job_title) !~ '[[:cntrl:]]'
   AND NOT EXISTS (SELECT 1 FROM private.apsyntra_employee_job_titles j
     WHERE j.workspace_id = e.workspace_id AND j.user_id = e.auth_user_id)
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n_titles = ROW_COUNT;

 WITH pick AS (
  SELECT DISTINCT ON (e.workspace_id, e.auth_user_id) e.workspace_id, e.auth_user_id, c.name
  FROM public.employee_evaluation_employees e
  JOIN public.workspace_members m ON m.workspace_id = e.workspace_id AND m.user_id = e.auth_user_id AND m.active
  JOIN private.apsyntra_directory_department_links l ON l.workspace_id = e.workspace_id AND l.dda_department_id = e.dda_department_id
  JOIN private.tt_department_catalog c ON c.workspace_id = l.workspace_id AND c.id = l.catalog_id
  WHERE e.auth_user_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM private.tt_employee_departments d
      WHERE d.workspace_id = e.workspace_id AND d.user_id = e.auth_user_id)
  ORDER BY e.workspace_id, e.auth_user_id, c.position NULLS LAST, c.name),
 ins AS (
  INSERT INTO private.tt_employee_departments (workspace_id, user_id, department, changed_by, updated_at)
  SELECT workspace_id, auth_user_id, name, v_actor, now() FROM pick
  ON CONFLICT DO NOTHING RETURNING workspace_id, user_id, department)
 INSERT INTO private.tt_employee_department_audit (workspace_id, target_user_id, changed_by, previous_department, department, changed_at)
 SELECT workspace_id, user_id, v_actor, NULL, department, now() FROM ins;
 GET DIAGNOSTICS n_depts = ROW_COUNT;
 RAISE NOTICE 'CP-WS-DIRECTORY-SOURCE-07: copied % job title(s) and % department(s) from Evaluation into Teams', n_titles, n_depts;
END
$backfill$;

DROP TRIGGER IF EXISTS apsyntra_directory_sync ON private.tt_employee_departments;
CREATE TRIGGER apsyntra_directory_sync AFTER INSERT OR UPDATE ON private.tt_employee_departments
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_directory_sync_row();
DROP TRIGGER IF EXISTS apsyntra_directory_sync ON private.apsyntra_employee_job_titles;
CREATE TRIGGER apsyntra_directory_sync AFTER INSERT OR UPDATE ON private.apsyntra_employee_job_titles
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_directory_sync_row();
DROP TRIGGER IF EXISTS apsyntra_directory_sync ON public.profiles;
CREATE TRIGGER apsyntra_directory_sync AFTER UPDATE OF display_name, email ON public.profiles
 FOR EACH ROW WHEN (OLD.display_name IS DISTINCT FROM NEW.display_name OR OLD.email IS DISTINCT FROM NEW.email)
 EXECUTE FUNCTION private.apsyntra_directory_sync_profile();
DROP TRIGGER IF EXISTS apsyntra_directory_sync ON private.tt_department_catalog;
CREATE TRIGGER apsyntra_directory_sync AFTER INSERT OR UPDATE OF name ON private.tt_department_catalog
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_directory_sync_catalog();
DROP TRIGGER IF EXISTS apsyntra_directory_sync_link ON public.employee_evaluation_employees;
CREATE TRIGGER apsyntra_directory_sync_link AFTER INSERT OR UPDATE OF auth_user_id ON public.employee_evaluation_employees
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_directory_sync_evaluation_link();
DROP TRIGGER IF EXISTS apsyntra_directory_guard ON public.employee_evaluation_employees;
CREATE TRIGGER apsyntra_directory_guard BEFORE UPDATE ON public.employee_evaluation_employees
 FOR EACH ROW EXECUTE FUNCTION private.apsyntra_directory_evaluation_guard();

-- 5. Names, then everyone once.
DO $sync$
DECLARE w uuid; r record; n integer := 0;
BEGIN
 FOR w IN SELECT DISTINCT l.workspace_id FROM private.apsyntra_directory_department_links l LOOP
  PERFORM private.apsyntra_directory_dda_names(w);
 END LOOP;
 FOR r IN SELECT m.workspace_id, m.user_id FROM public.workspace_members m
   WHERE m.active AND (EXISTS (SELECT 1 FROM public.employee_evaluation_employees e WHERE e.workspace_id = m.workspace_id AND e.auth_user_id = m.user_id)
     OR EXISTS (SELECT 1 FROM dda.person x WHERE x.workspace_id = m.workspace_id AND x.id = m.user_id)
     OR EXISTS (SELECT 1 FROM public.frt_memberships f WHERE f.workspace_id = m.workspace_id AND f.user_id = m.user_id)) LOOP
  PERFORM private.apsyntra_directory_sync_person(r.workspace_id, r.user_id);
  n := n + 1;
 END LOOP;
 RAISE NOTICE 'CP-WS-DIRECTORY-SOURCE-07: synced % people', n;
END
$sync$;

COMMIT;
