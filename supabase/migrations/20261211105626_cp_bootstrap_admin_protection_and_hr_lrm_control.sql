-- CP-BOOTSTRAP-ADMIN-01:
-- Protect the two registered Bootstrap Administrator identities across normal
-- application role and membership mutation paths. Keep an owner-controlled
-- break-glass recovery path outside ordinary application role management.
-- TimeTracker leave review, filing-on-behalf, and balance administration remain HR-owned.

CREATE OR REPLACE FUNCTION private.apsyntra_bootstrap_profile_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator profile cannot be deleted'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND EXISTS (
       SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
       WHERE b.user_id = OLD.id
     )
     AND (
       NEW.id IS DISTINCT FROM OLD.id
       OR NEW.platform_role IS DISTINCT FROM 'admin_general_manager'
       OR NEW.status IS DISTINCT FROM 'active'
     ) THEN
    RAISE EXCEPTION 'Bootstrap Administrator platform role and active status are protected'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS apsyntra_bootstrap_profile_guard ON public.profiles;
CREATE TRIGGER apsyntra_bootstrap_profile_guard
BEFORE UPDATE OR DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_profile_guard();

CREATE OR REPLACE FUNCTION private.apsyntra_bootstrap_workspace_membership_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id = OLD.user_id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator workspace membership cannot be removed'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND EXISTS (
       SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
       WHERE b.user_id = OLD.user_id
     )
     AND (
       NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
       OR NEW.active IS DISTINCT FROM TRUE
     ) THEN
    RAISE EXCEPTION 'Bootstrap Administrator workspace membership cannot be moved or disabled'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
    WHERE b.user_id = NEW.user_id
  ) AND NEW.active IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'Bootstrap Administrator workspace membership must remain active'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS apsyntra_bootstrap_workspace_membership_guard ON public.workspace_members;
CREATE TRIGGER apsyntra_bootstrap_workspace_membership_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.workspace_members
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_workspace_membership_guard();

CREATE OR REPLACE FUNCTION private.apsyntra_bootstrap_registry_immutable()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  RAISE EXCEPTION 'Bootstrap Administrator identity registry is immutable through application operations'
    USING ERRCODE = '42501';
END;
$function$;

DROP TRIGGER IF EXISTS apsyntra_bootstrap_registry_immutable ON public.apsyntra_role_bootstrap_identities;
CREATE TRIGGER apsyntra_bootstrap_registry_immutable
BEFORE UPDATE OR DELETE ON public.apsyntra_role_bootstrap_identities
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_registry_immutable();

CREATE OR REPLACE FUNCTION private.apsyntra_bootstrap_application_membership_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_role text;
  v_enabled boolean;
  v_status text;
  v_client_code text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id = OLD.user_id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator application membership cannot be removed'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND EXISTS (
       SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
       WHERE b.user_id = OLD.user_id
     )
     AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'Bootstrap Administrator application membership identity cannot be changed'
      USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
    WHERE b.user_id = NEW.user_id
  ) THEN
    RETURN NEW;
  END IF;

  v_role := to_jsonb(NEW)->>'role';
  v_enabled := COALESCE((to_jsonb(NEW)->>'enabled')::boolean, FALSE);
  v_status := to_jsonb(NEW)->>'status';
  v_client_code := to_jsonb(NEW)->>'client_code';

  CASE TG_TABLE_NAME
    WHEN 'material_request_hub_memberships' THEN
      IF v_role IS DISTINCT FROM 'ADMIN'
         OR v_enabled IS DISTINCT FROM TRUE
         OR v_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Bootstrap Administrator Material Request Hub access must remain ADMIN and active'
          USING ERRCODE = '42501';
      END IF;
    WHEN 'material_tracker_memberships' THEN
      IF v_role IS DISTINCT FROM 'ADMIN'
         OR v_enabled IS DISTINCT FROM TRUE
         OR v_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Bootstrap Administrator Material Tracker access must remain ADMIN and active'
          USING ERRCODE = '42501';
      END IF;
    WHEN 'toolbox_issues_memberships' THEN
      IF v_role IS DISTINCT FROM 'admin'
         OR v_enabled IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Bootstrap Administrator Toolbox Issues access must remain admin and enabled'
          USING ERRCODE = '42501';
      END IF;
    WHEN 'fueltrans_memberships' THEN
      IF v_role IS DISTINCT FROM 'admin'
         OR v_enabled IS DISTINCT FROM TRUE
         OR v_status IS DISTINCT FROM 'active'
         OR v_client_code IS NOT NULL THEN
        RAISE EXCEPTION 'Bootstrap Administrator FuelTrans access must remain global admin and active'
          USING ERRCODE = '42501';
      END IF;
    ELSE
      RAISE EXCEPTION 'Unsupported Bootstrap Administrator membership guard target'
        USING ERRCODE = '22023';
  END CASE;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS apsyntra_bootstrap_guard_mrh_membership ON public.material_request_hub_memberships;
CREATE TRIGGER apsyntra_bootstrap_guard_mrh_membership
BEFORE INSERT OR UPDATE OR DELETE ON public.material_request_hub_memberships
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_application_membership_guard();

DROP TRIGGER IF EXISTS apsyntra_bootstrap_guard_material_tracker_membership ON public.material_tracker_memberships;
CREATE TRIGGER apsyntra_bootstrap_guard_material_tracker_membership
BEFORE INSERT OR UPDATE OR DELETE ON public.material_tracker_memberships
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_application_membership_guard();

DROP TRIGGER IF EXISTS apsyntra_bootstrap_guard_toolbox_membership ON public.toolbox_issues_memberships;
CREATE TRIGGER apsyntra_bootstrap_guard_toolbox_membership
BEFORE INSERT OR UPDATE OR DELETE ON public.toolbox_issues_memberships
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_application_membership_guard();

DROP TRIGGER IF EXISTS apsyntra_bootstrap_guard_fueltrans_membership ON public.fueltrans_memberships;
CREATE TRIGGER apsyntra_bootstrap_guard_fueltrans_membership
BEFORE INSERT OR UPDATE OR DELETE ON public.fueltrans_memberships
FOR EACH ROW EXECUTE FUNCTION private.apsyntra_bootstrap_application_membership_guard();

CREATE OR REPLACE FUNCTION private.project_leads_bootstrap_user_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_admin_role_id uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1
      FROM project_leads.crm_membership m
      JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = m.crm_user_id
      WHERE m.project_user_id = OLD.id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator Project Leads identity cannot be deleted'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.id IS DISTINCT FROM OLD.id
     AND EXISTS (
       SELECT 1
       FROM project_leads.crm_membership m
       JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = m.crm_user_id
       WHERE m.project_user_id = OLD.id
     ) THEN
    RAISE EXCEPTION 'Bootstrap Administrator Project Leads identity cannot be reassigned'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM project_leads.crm_membership m
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = m.crm_user_id
    WHERE m.project_user_id = NEW.id
  ) THEN
    SELECT r.id INTO v_admin_role_id
    FROM project_leads.roles r
    WHERE r.key = 'admin'
      AND r."isActive" IS TRUE
      AND r."archivedAt" IS NULL
    LIMIT 1;

    IF v_admin_role_id IS NULL
       OR NEW."roleId" IS DISTINCT FROM v_admin_role_id
       OR NEW.status::text IS DISTINCT FROM 'ACTIVE'
       OR NEW."archivedAt" IS NOT NULL THEN
      RAISE EXCEPTION 'Bootstrap Administrator Project Leads role must remain active admin'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION private.project_leads_bootstrap_membership_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id = OLD.crm_user_id
    ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator Project Leads membership cannot be removed'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE'
     AND EXISTS (
       SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
       WHERE b.user_id = OLD.crm_user_id
     )
     AND (
       NEW.crm_user_id IS DISTINCT FROM OLD.crm_user_id
       OR NEW.project_user_id IS DISTINCT FROM OLD.project_user_id
       OR NEW.workspace_id IS DISTINCT FROM OLD.workspace_id
     ) THEN
    RAISE EXCEPTION 'Bootstrap Administrator Project Leads membership identity cannot be changed'
      USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
    WHERE b.user_id = NEW.crm_user_id
  ) THEN
    IF NEW.enabled IS DISTINCT FROM TRUE
       OR NOT EXISTS (
         SELECT 1
         FROM project_leads.users u
         JOIN project_leads.roles r ON r.id = u."roleId"
         WHERE u.id = NEW.project_user_id
           AND r.key = 'admin'
           AND r."isActive" IS TRUE
           AND r."archivedAt" IS NULL
           AND u.status::text = 'ACTIVE'
           AND u."archivedAt" IS NULL
       ) THEN
      RAISE EXCEPTION 'Bootstrap Administrator Project Leads membership must remain enabled with admin role'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS project_leads_bootstrap_user_guard ON project_leads.users;
CREATE TRIGGER project_leads_bootstrap_user_guard
BEFORE UPDATE OR DELETE ON project_leads.users
FOR EACH ROW EXECUTE FUNCTION private.project_leads_bootstrap_user_guard();

DROP TRIGGER IF EXISTS project_leads_bootstrap_membership_guard ON project_leads.crm_membership;
CREATE TRIGGER project_leads_bootstrap_membership_guard
BEFORE INSERT OR UPDATE OR DELETE ON project_leads.crm_membership
FOR EACH ROW EXECUTE FUNCTION private.project_leads_bootstrap_membership_guard();

DO $function$
DECLARE
  v_workspace_id uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_admin_role_id uuid;
  v_target_count integer;
  v_membership_count integer;
  v_final_count integer;
BEGIN
  SELECT r.id INTO v_admin_role_id
  FROM project_leads.roles r
  WHERE r.key = 'admin'
    AND r."isActive" IS TRUE
    AND r."archivedAt" IS NULL
  LIMIT 1;

  IF v_admin_role_id IS NULL THEN
    RAISE EXCEPTION 'Active Project Leads admin role is unavailable';
  END IF;

  SELECT count(DISTINCT p.id) INTO v_target_count
  FROM public.profiles p
  JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
  JOIN public.workspace_members wm
    ON wm.user_id = p.id
   AND wm.workspace_id = v_workspace_id
   AND wm.active IS TRUE
  WHERE lower(p.email) IN (
    'asenagan@watchdogautomation.com.ph',
    'lmsenagan@watchdogautomation.com.ph'
  )
    AND p.status = 'active'
    AND p.platform_role = 'admin_general_manager';

  IF v_target_count <> 2 THEN
    RAISE EXCEPTION 'Both named Bootstrap Administrators must be active Work Management members';
  END IF;

  SELECT count(DISTINCT m.crm_user_id) INTO v_membership_count
  FROM project_leads.crm_membership m
  JOIN public.profiles p ON p.id = m.crm_user_id
  JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
  WHERE m.workspace_id = v_workspace_id
    AND lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    );

  IF v_membership_count <> 2 THEN
    RAISE EXCEPTION 'Both Bootstrap Administrators require an existing Project Leads identity mapping';
  END IF;

  UPDATE project_leads.users u
  SET "roleId" = v_admin_role_id,
      "updatedAt" = clock_timestamp(),
      version = version + 1
  FROM project_leads.crm_membership m
  JOIN public.profiles p ON p.id = m.crm_user_id
  JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
  WHERE m.workspace_id = v_workspace_id
    AND m.project_user_id = u.id
    AND lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    )
    AND (
      u."roleId" IS DISTINCT FROM v_admin_role_id
      OR u.status::text IS DISTINCT FROM 'ACTIVE'
      OR u."archivedAt" IS NOT NULL
    );

  UPDATE project_leads.crm_membership m
  SET enabled = TRUE,
      revision = revision + 1
  FROM public.profiles p
  JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
  WHERE m.crm_user_id = p.id
    AND m.workspace_id = v_workspace_id
    AND lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    )
    AND m.enabled IS DISTINCT FROM TRUE;

  SELECT count(DISTINCT m.crm_user_id) INTO v_final_count
  FROM project_leads.crm_membership m
  JOIN project_leads.users u ON u.id = m.project_user_id
  JOIN project_leads.roles r ON r.id = u."roleId"
  JOIN public.profiles p ON p.id = m.crm_user_id
  JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
  WHERE m.workspace_id = v_workspace_id
    AND m.enabled IS TRUE
    AND r.key = 'admin'
    AND r."isActive" IS TRUE
    AND r."archivedAt" IS NULL
    AND u.status::text = 'ACTIVE'
    AND u."archivedAt" IS NULL
    AND lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    );

  IF v_final_count <> 2 THEN
    RAISE EXCEPTION 'Project Leads Bootstrap Administrator reconciliation did not verify';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION private.tt_lrm_is_hr(p_workspace uuid, p_user uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p_user IS NOT NULL
     AND private.tt_lrm_is_employee(p_workspace, p_user)
     AND private.tt_role_in_workspace(p_user, p_workspace) = 'HR'
$function$;

CREATE OR REPLACE FUNCTION private.tt_lrm_request_hr_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.employee_id IS DISTINCT FROM v_actor
       AND NOT private.tt_lrm_is_hr(NEW.workspace_id, v_actor) THEN
      RAISE EXCEPTION 'Only HR may submit leave requests on behalf of another employee'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
       OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
       OR NEW.review_comment IS DISTINCT FROM OLD.review_comment THEN
      IF NEW.status = 'Cancelled'
         AND OLD.status = 'Pending'
         AND OLD.employee_id = v_actor
         AND NEW.reviewed_by = v_actor THEN
        RETURN NEW;
      END IF;

      IF OLD.employee_id = v_actor
         OR NOT private.tt_lrm_is_hr(OLD.workspace_id, v_actor) THEN
        RAISE EXCEPTION 'Only HR may review leave requests; employees may cancel only their own pending requests'
          USING ERRCODE = '42501';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS tt_lrm_hr_request_guard ON private.tt_lrm_requests;
CREATE TRIGGER tt_lrm_hr_request_guard
BEFORE INSERT OR UPDATE ON private.tt_lrm_requests
FOR EACH ROW EXECUTE FUNCTION private.tt_lrm_request_hr_guard();

CREATE OR REPLACE FUNCTION private.tt_lrm_balance_hr_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_workspace uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_workspace := OLD.workspace_id;
  ELSE
    v_workspace := NEW.workspace_id;
  END IF;

  IF NOT private.tt_lrm_is_hr(v_workspace, auth.uid()) THEN
    RAISE EXCEPTION 'Only HR may adjust or administer leave balances'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS tt_lrm_hr_balance_guard ON private.tt_lrm_balances;
CREATE TRIGGER tt_lrm_hr_balance_guard
BEFORE INSERT OR UPDATE OR DELETE ON private.tt_lrm_balances
FOR EACH ROW EXECUTE FUNCTION private.tt_lrm_balance_hr_guard();

CREATE OR REPLACE FUNCTION private.tt_lrm_ledger_hr_insert_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT private.tt_lrm_is_hr(NEW.workspace_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only HR may record leave-credit ledger entries'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS tt_lrm_hr_ledger_insert_guard ON private.tt_lrm_ledger;
CREATE TRIGGER tt_lrm_hr_ledger_insert_guard
BEFORE INSERT ON private.tt_lrm_ledger
FOR EACH ROW EXECUTE FUNCTION private.tt_lrm_ledger_hr_insert_guard();

CREATE OR REPLACE FUNCTION private.tt_lrm_notify_reviewers(
  p_workspace uuid,
  p_request uuid,
  p_event text,
  p_message text
)
RETURNS void
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
  INSERT INTO private.tt_lrm_notifications(
    workspace_id, recipient_id, request_id, event, message
  )
  SELECT p_workspace, m.user_id, p_request, p_event, p_message
  FROM public.workspace_members m
  WHERE m.workspace_id = p_workspace
    AND m.active IS TRUE
    AND m.user_id <> auth.uid()
    AND private.tt_lrm_is_employee(p_workspace, m.user_id)
    AND private.tt_role_in_workspace(m.user_id, p_workspace) = 'HR'
  GROUP BY m.user_id
$function$;

CREATE OR REPLACE FUNCTION public.timetracker_lrm_snapshot(p_workspace uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_role text := private.tt_lrm_role(p_workspace);
  v_review boolean := v_role = 'HR';
BEGIN
  RETURN jsonb_build_object(
    'contract', 'tt-lrm-1',
    'workspace_id', p_workspace,
    'actor_id', v_actor,
    'role', v_role,
    'can_review', v_review,
    'visibility', 'workspace',
    'today', (now() AT TIME ZONE 'Asia/Manila')::date,
    'profile', (
      SELECT jsonb_build_object('id', p.id, 'name', p.display_name, 'department', d.department)
      FROM public.profiles p
      LEFT JOIN private.tt_employee_departments d
        ON d.user_id = p.id AND d.workspace_id = p_workspace
      WHERE p.id = v_actor
    ),
    'types', (
      SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name)
      FROM private.tt_lrm_types t
    ),
    'employees', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object('id', p.id, 'name', p.display_name, 'department', d.department)
        ORDER BY p.display_name
      )
      FROM public.profiles p
      LEFT JOIN private.tt_employee_departments d
        ON d.user_id = p.id AND d.workspace_id = p_workspace
      WHERE private.tt_lrm_is_employee(p_workspace, p.id)
    ), '[]'::jsonb),
    'requests', coalesce((
      SELECT jsonb_agg(to_jsonb(r) ORDER BY r.submitted_at DESC)
      FROM private.tt_lrm_requests r
      WHERE r.workspace_id = p_workspace
    ), '[]'::jsonb),
    'balances', coalesce((
      SELECT jsonb_agg(to_jsonb(b) || jsonb_build_object('remaining', b.allocated - b.used))
      FROM private.tt_lrm_balances b
      WHERE b.workspace_id = p_workspace
        AND (v_review OR b.employee_id = v_actor)
    ), '[]'::jsonb),
    'history', coalesce((
      SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC)
      FROM private.tt_lrm_history h
      JOIN private.tt_lrm_requests r
        ON r.id = h.request_id AND r.workspace_id = h.workspace_id
      WHERE h.workspace_id = p_workspace
    ), '[]'::jsonb),
    'ledger', coalesce((
      SELECT jsonb_agg(to_jsonb(l) ORDER BY l.created_at DESC)
      FROM private.tt_lrm_ledger l
      WHERE l.workspace_id = p_workspace
        AND (v_review OR l.employee_id = v_actor)
    ), '[]'::jsonb),
    'notifications', coalesce((
      SELECT jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC)
      FROM private.tt_lrm_notifications n
      WHERE n.workspace_id = p_workspace
        AND n.recipient_id = v_actor
    ), '[]'::jsonb)
  );
END;
$function$;

REVOKE ALL ON FUNCTION private.apsyntra_bootstrap_profile_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.apsyntra_bootstrap_workspace_membership_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.apsyntra_bootstrap_registry_immutable() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.apsyntra_bootstrap_application_membership_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.project_leads_bootstrap_user_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.project_leads_bootstrap_membership_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.tt_lrm_is_hr(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.tt_lrm_request_hr_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.tt_lrm_balance_hr_guard() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION private.tt_lrm_ledger_hr_insert_guard() FROM PUBLIC, anon, authenticated, service_role;

DO $function$
DECLARE
  v_user record;
  v_workspace uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_viewer_role_id uuid;
  v_hr_user_id uuid;
  v_admin_count integer;
BEGIN
  SELECT r.id INTO v_viewer_role_id
  FROM project_leads.roles r
  WHERE r.key = 'viewer'
    AND r."isActive" IS TRUE
    AND r."archivedAt" IS NULL
  LIMIT 1;

  IF v_viewer_role_id IS NULL THEN
    RAISE EXCEPTION 'Project Leads viewer role is unavailable for guard verification';
  END IF;

  SELECT p.id INTO v_hr_user_id
  FROM public.profiles p
  WHERE lower(p.email) = 'melimbaga@watchdogautomation.com.ph'
    AND p.status = 'active'
  LIMIT 1;

  IF v_hr_user_id IS NULL
     OR NOT private.tt_lrm_is_hr(v_workspace, v_hr_user_id) THEN
    RAISE EXCEPTION 'Existing Work Management HR identity did not retain HR leave authority';
  END IF;

  FOR v_user IN
    SELECT p.id
    FROM public.profiles p
    JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
    WHERE lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    )
  LOOP
    IF private.tt_lrm_is_hr(v_workspace, v_user.id) THEN
      RAISE EXCEPTION 'Bootstrap Administrator unexpectedly has HR leave authority';
    END IF;

    BEGIN
      UPDATE public.profiles
      SET platform_role = 'employee'
      WHERE id = v_user.id;
      RAISE EXCEPTION 'Bootstrap profile demotion guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE public.workspace_members
      SET active = FALSE
      WHERE user_id = v_user.id AND workspace_id = v_workspace;
      RAISE EXCEPTION 'Bootstrap workspace membership guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE public.material_request_hub_memberships
      SET enabled = FALSE
      WHERE user_id = v_user.id;
      RAISE EXCEPTION 'Bootstrap Material Request Hub guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE public.material_tracker_memberships
      SET enabled = FALSE
      WHERE user_id = v_user.id;
      RAISE EXCEPTION 'Bootstrap Material Tracker guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE public.toolbox_issues_memberships
      SET enabled = FALSE
      WHERE user_id = v_user.id;
      RAISE EXCEPTION 'Bootstrap Toolbox Issues guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE public.fueltrans_memberships
      SET enabled = FALSE
      WHERE user_id = v_user.id;
      RAISE EXCEPTION 'Bootstrap FuelTrans guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE project_leads.users u
      SET "roleId" = v_viewer_role_id
      FROM project_leads.crm_membership m
      WHERE m.project_user_id = u.id
        AND m.crm_user_id = v_user.id
        AND m.workspace_id = v_workspace;
      RAISE EXCEPTION 'Bootstrap Project Leads role guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      UPDATE project_leads.crm_membership
      SET enabled = FALSE
      WHERE crm_user_id = v_user.id AND workspace_id = v_workspace;
      RAISE EXCEPTION 'Bootstrap Project Leads membership guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;

    BEGIN
      DELETE FROM public.apsyntra_role_bootstrap_identities
      WHERE user_id = v_user.id;
      RAISE EXCEPTION 'Bootstrap identity registry guard failed for %', v_user.id;
    EXCEPTION WHEN SQLSTATE '42501' THEN
      NULL;
    END;
  END LOOP;

  SELECT count(DISTINCT m.crm_user_id) INTO v_admin_count
  FROM project_leads.crm_membership m
  JOIN project_leads.users u ON u.id = m.project_user_id
  JOIN project_leads.roles r ON r.id = u."roleId"
  JOIN public.profiles p ON p.id = m.crm_user_id
  JOIN public.apsyntra_role_bootstrap_identities b ON b.user_id = p.id
  WHERE m.workspace_id = v_workspace
    AND m.enabled IS TRUE
    AND r.key = 'admin'
    AND r."isActive" IS TRUE
    AND r."archivedAt" IS NULL
    AND u.status::text = 'ACTIVE'
    AND u."archivedAt" IS NULL
    AND lower(p.email) IN (
      'asenagan@watchdogautomation.com.ph',
      'lmsenagan@watchdogautomation.com.ph'
    );

  IF v_admin_count <> 2 THEN
    RAISE EXCEPTION 'Both Bootstrap Administrators must finish with active Project Leads Admin access';
  END IF;
END;
$function$;
