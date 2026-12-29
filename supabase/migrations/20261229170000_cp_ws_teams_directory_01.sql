-- CP-WS-TEAMS-DIRECTORY-01: Manage workspace -> Teams is the one employee directory.
--
-- One record per employee for the whole workspace:
--   department  private.tt_employee_departments  (already read by TimeTracker, the Log,
--               Board bulk invitations and the Manage workspace people list)
--   job title   private.apsyntra_employee_job_titles  (new, free text, set by admins)
-- Departments still come from the existing catalog (private.tt_department_catalog).
--
-- 1. apsyntra_workspace_people_v1 gains additive keys: jobTitle per person,
--    departments (catalog names) and canManageTeams. The contract name is unchanged.
-- 2. apsyntra_workspace_employee_set_v1 lets a CRM administrator, or a TimeTracker
--    System Admin / IT Administrator, set an employee's department and job title from
--    Manage workspace. Department writes use the same catalog check, audit and revision
--    bump as timetracker_employee_department_set, so every app sees the same value.
-- Attendance logs keep the department they stored at clock-in; nothing is rewritten.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $gate$
BEGIN
  IF to_regclass('private.tt_employee_departments') IS NULL
     OR to_regclass('private.tt_employee_department_audit') IS NULL
     OR to_regclass('private.tt_department_catalog') IS NULL
     OR to_regclass('private.tt_department_catalog_state') IS NULL
     OR to_regprocedure('private.tt_department_catalog_init(uuid)') IS NULL
     OR to_regprocedure('public.apsyntra_crm_effective_role(uuid,uuid)') IS NULL
     OR to_regprocedure('public.current_workspace_id(uuid)') IS NULL
     OR to_regprocedure('public.module_role_for(text,uuid)') IS NULL
     OR to_regprocedure('public.apsyntra_workspace_people_v1(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Workspace Teams directory prerequisites are missing';
  END IF;
END;
$gate$;

CREATE TABLE IF NOT EXISTS private.apsyntra_employee_job_titles(
  workspace_id uuid NOT NULL,
  user_id uuid NOT NULL,
  job_title text NOT NULL CHECK (job_title=btrim(job_title) AND length(job_title) BETWEEN 1 AND 80
    AND job_title !~ '[[:cntrl:]]'),
  changed_by uuid,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS private.apsyntra_employee_profile_audit(
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  workspace_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  changed_by uuid NOT NULL,
  field text NOT NULL CHECK (field IN ('department','job_title')),
  previous_value text,
  value text,
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON private.apsyntra_employee_job_titles FROM PUBLIC,anon,authenticated;
REVOKE ALL ON private.apsyntra_employee_profile_audit FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.apsyntra_employee_profile_audit_immutable()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $f$
BEGIN
  RAISE EXCEPTION 'Employee profile audit rows are immutable' USING ERRCODE='42501';
END;
$f$;
DROP TRIGGER IF EXISTS apsyntra_employee_profile_audit_immutable ON private.apsyntra_employee_profile_audit;
CREATE TRIGGER apsyntra_employee_profile_audit_immutable
  BEFORE UPDATE OR DELETE ON private.apsyntra_employee_profile_audit
  FOR EACH ROW EXECUTE FUNCTION private.apsyntra_employee_profile_audit_immutable();

-- Who may edit the directory: CRM administrators and TimeTracker System Admin / IT Administrator.
CREATE OR REPLACE FUNCTION private.apsyntra_workspace_teams_manager(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
  SELECT p_actor IS NOT NULL AND p_workspace IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
    WHERE m.workspace_id=p_workspace AND m.user_id=p_actor AND m.active IS TRUE AND p.status='active')
  AND (public.apsyntra_crm_effective_role(p_actor,p_workspace)='admin'
       OR COALESCE(public.module_role_for('time-tracker',p_actor),'') IN ('System Admin','IT Administrator'));
$f$;
REVOKE ALL ON FUNCTION private.apsyntra_workspace_teams_manager(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.apsyntra_workspace_people_v1(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO ''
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
  'departments', coalesce((SELECT jsonb_agg(c.name ORDER BY lower(c.name))
                           FROM private.tt_department_catalog c WHERE c.workspace_id = p_workspace_id), '[]'::jsonb),
  'people', coalesce((
   SELECT jsonb_agg(jsonb_build_object(
     'id', p.id,
     'name', coalesce(nullif(btrim(p.display_name), ''), 'Employee'),
     'avatarPath', p.avatar_path,
     'department', (SELECT d.department FROM private.tt_employee_departments d
                    WHERE d.workspace_id = p_workspace_id AND d.user_id = p.id),
     'jobTitle', (SELECT j.job_title FROM private.apsyntra_employee_job_titles j
                  WHERE j.workspace_id = p_workspace_id AND j.user_id = p.id),
     'teams', coalesce((SELECT jsonb_agg(t.name ORDER BY t.name)
                        FROM private.apsyntra_org_team_members tm
                        JOIN private.apsyntra_org_teams t ON t.id = tm.team_id AND t.workspace_id = p_workspace_id
                        WHERE tm.workspace_id = p_workspace_id AND tm.user_id = p.id), '[]'::jsonb),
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

-- p_department NULL = leave unchanged. p_job_title NULL = leave unchanged, '' = clear.
CREATE OR REPLACE FUNCTION public.apsyntra_workspace_employee_set_v1(
  p_workspace_id uuid,p_user_id uuid,p_department text,p_job_title text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=''
AS $function$
DECLARE
  v_actor uuid:=auth.uid();
  v_before_dept text; v_before_title text; v_title text;
  v_dept_changed boolean:=false; v_title_changed boolean:=false;
BEGIN
  IF v_actor IS NULL OR p_workspace_id IS NULL
     OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(v_actor)
     OR NOT private.apsyntra_workspace_teams_manager(v_actor,p_workspace_id) THEN
    RAISE EXCEPTION 'Workspace Teams administration denied' USING ERRCODE='42501';
  END IF;
  IF p_user_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
    WHERE m.workspace_id=p_workspace_id AND m.user_id=p_user_id AND m.active IS TRUE AND p.status='active') THEN
    RAISE EXCEPTION 'Target must be an active workspace member' USING ERRCODE='22023';
  END IF;
  IF p_department IS NULL AND p_job_title IS NULL THEN
    RAISE EXCEPTION 'Nothing to change' USING ERRCODE='22023';
  END IF;

  IF p_department IS NOT NULL THEN
    PERFORM private.tt_department_catalog_init(p_workspace_id);
    -- Same serialization as timetracker_employee_department_set.
    PERFORM 1 FROM private.tt_department_catalog_state WHERE workspace_id=p_workspace_id FOR UPDATE;
    PERFORM 1 FROM private.tt_department_catalog
      WHERE workspace_id=p_workspace_id AND name=p_department FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Department is not in the current catalog' USING ERRCODE='22023';
    END IF;
    SELECT department INTO v_before_dept FROM private.tt_employee_departments
      WHERE workspace_id=p_workspace_id AND user_id=p_user_id FOR UPDATE;
    IF v_before_dept IS DISTINCT FROM p_department THEN
      INSERT INTO private.tt_employee_departments(workspace_id,user_id,department,changed_by,updated_at)
      VALUES (p_workspace_id,p_user_id,p_department,v_actor,clock_timestamp())
      ON CONFLICT(workspace_id,user_id) DO UPDATE SET
        department=EXCLUDED.department,changed_by=EXCLUDED.changed_by,updated_at=EXCLUDED.updated_at;
      INSERT INTO private.tt_employee_department_audit
        (workspace_id,target_user_id,changed_by,previous_department,department)
      VALUES (p_workspace_id,p_user_id,v_actor,v_before_dept,p_department);
      INSERT INTO private.apsyntra_employee_profile_audit
        (workspace_id,target_user_id,changed_by,field,previous_value,value)
      VALUES (p_workspace_id,p_user_id,v_actor,'department',v_before_dept,p_department);
      UPDATE private.tt_department_catalog_state SET revision=revision+1 WHERE workspace_id=p_workspace_id;
      v_dept_changed:=true;
    END IF;
  END IF;

  IF p_job_title IS NOT NULL THEN
    v_title:=nullif(regexp_replace(btrim(p_job_title),'\s+',' ','g'),'');
    IF v_title IS NOT NULL AND (length(v_title)>80 OR v_title ~ '[[:cntrl:]]') THEN
      RAISE EXCEPTION 'Job title must be 1-80 characters' USING ERRCODE='22023';
    END IF;
    SELECT job_title INTO v_before_title FROM private.apsyntra_employee_job_titles
      WHERE workspace_id=p_workspace_id AND user_id=p_user_id FOR UPDATE;
    IF v_before_title IS DISTINCT FROM v_title THEN
      IF v_title IS NULL THEN
        DELETE FROM private.apsyntra_employee_job_titles WHERE workspace_id=p_workspace_id AND user_id=p_user_id;
      ELSE
        INSERT INTO private.apsyntra_employee_job_titles(workspace_id,user_id,job_title,changed_by,updated_at)
        VALUES (p_workspace_id,p_user_id,v_title,v_actor,clock_timestamp())
        ON CONFLICT(workspace_id,user_id) DO UPDATE SET
          job_title=EXCLUDED.job_title,changed_by=EXCLUDED.changed_by,updated_at=EXCLUDED.updated_at;
      END IF;
      INSERT INTO private.apsyntra_employee_profile_audit
        (workspace_id,target_user_id,changed_by,field,previous_value,value)
      VALUES (p_workspace_id,p_user_id,v_actor,'job_title',v_before_title,v_title);
      v_title_changed:=true;
    END IF;
  END IF;

  RETURN jsonb_build_object('contract','apsyntra-workspace-employee-set-v1',
    'workspaceId',p_workspace_id,'actorId',v_actor,'userId',p_user_id,
    'department',(SELECT department FROM private.tt_employee_departments
                  WHERE workspace_id=p_workspace_id AND user_id=p_user_id),
    'jobTitle',(SELECT job_title FROM private.apsyntra_employee_job_titles
                WHERE workspace_id=p_workspace_id AND user_id=p_user_id),
    'departmentChanged',v_dept_changed,'jobTitleChanged',v_title_changed);
END;
$function$;
REVOKE ALL ON FUNCTION public.apsyntra_workspace_employee_set_v1(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_workspace_employee_set_v1(uuid,uuid,text,text) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
