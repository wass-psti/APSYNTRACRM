-- Disposable extensions to existing board-provision test fixture. Production
-- pre-change function definitions are captured verbatim, without production rows.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('cp_test.actor',true),'')::uuid$$;
CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object('session_id',nullif(current_setting('cp_test.session',true),''))$$;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
ALTER TABLE public.profiles ADD COLUMN platform_role text NOT NULL DEFAULT 'employee';
CREATE TABLE private.ws02_personal_workspaces(user_id uuid,workspace_id uuid);
CREATE TABLE private.ws01_member_roles(user_id uuid,workspace_id uuid,relation text);
CREATE TABLE public.toolbox_issues_memberships(workspace_id uuid,user_id uuid,role text,enabled boolean,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.material_request_hub_memberships(workspace_id uuid,user_id uuid,role text,enabled boolean,status text,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.tool_traceability_memberships(workspace_id uuid,user_id uuid,role text,enabled boolean,status text,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.fueltrans_memberships(workspace_id uuid,user_id uuid,role text,enabled boolean,status text,client_code text,PRIMARY KEY(workspace_id,user_id));
CREATE FUNCTION public.current_workspace_id(p_user uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT w.workspace_id FROM public.workspace_members w WHERE w.user_id=p_user AND w.active
 AND w.workspace_id=nullif(current_setting('cp_test.workspace',true),'')::uuid $$;
CREATE FUNCTION public.apsyntra_role_is_bootstrap() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT false$$;
CREATE FUNCTION public.apsyntra_charter_current_role(p_user uuid,p_workspace uuid) RETURNS text LANGUAGE sql STABLE AS $$
 SELECT role FROM public.apsyntra_workspace_module_roles WHERE user_id=p_user AND workspace_id=p_workspace AND module_id='charter-navigator' AND enabled $$;
CREATE OR REPLACE FUNCTION public.apsyntra_crm_effective_role(p_user uuid,p_workspace uuid) RETURNS text LANGUAGE sql AS $$
 SELECT coalesce(public.apsyntra_crm_explicit_role(p_user,p_workspace),'employee') $$;
CREATE OR REPLACE FUNCTION public.apsyntra_crm_role_rank(p_role text) RETURNS integer LANGUAGE sql AS $$
 SELECT CASE p_role WHEN 'viewer' THEN 0 WHEN 'employee' THEN 1 WHEN 'supervisor' THEN 2 WHEN 'admin' THEN 3 ELSE NULL END $$;

CREATE OR REPLACE FUNCTION public.apsyntra_scoped_module_role(p_module_id text, p_user_id uuid, p_workspace_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT CASE
  WHEN p_module_id='fund-released-tracker' AND EXISTS (
   SELECT 1 FROM public.frt_memberships f
   WHERE f.workspace_id=p_workspace_id AND f.user_id=p_user_id
  ) THEN (
   SELECT CASE WHEN f.enabled IS TRUE AND f.status='active'
     THEN f.role ELSE NULL END
   FROM public.frt_memberships f
   WHERE f.workspace_id=p_workspace_id AND f.user_id=p_user_id
  )
  WHEN EXISTS (
   SELECT 1 FROM public.apsyntra_workspace_module_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id
     AND s.module_id=p_module_id
  ) THEN (
   SELECT CASE WHEN s.enabled THEN s.role ELSE NULL END
   FROM public.apsyntra_workspace_module_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id
     AND s.module_id=p_module_id
  )
  ELSE (
   SELECT m.role FROM public.module_role_assignments m
   WHERE m.user_id=p_user_id AND m.module_id=p_module_id
     AND m.enabled IS TRUE
  )
 END
 WHERE p_user_id IS NOT NULL AND p_workspace_id IS NOT NULL
  AND EXISTS (
   SELECT 1 FROM public.workspace_members wm
   JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
   WHERE wm.workspace_id=p_workspace_id AND wm.user_id=p_user_id
     AND wm.active IS TRUE
  );
$function$;

CREATE OR REPLACE FUNCTION public.module_role_for(p_module_id text, p_user_id uuid DEFAULT auth.uid())
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT CASE WHEN public.apsyntra_crm_explicit_role(
    p_user_id,public.current_workspace_id(p_user_id)) IS NOT NULL
   AND p_module_id IN ('time-tracker','fueltrack-plus','tradelink',
     'toolbox-issues','fund-released-tracker','fueltrans','order-intake',
     'tool-traceability','material-request-hub','aps-aims','employee-eval','charter-navigator')
   AND (public.apsyntra_crm_module_role_rank(p_module_id,
     CASE WHEN public.is_platform_admin(p_user_id) THEN
       CASE p_module_id
       WHEN 'time-tracker' THEN 'System Admin'
       WHEN 'fueltrack-plus' THEN 'Admin'
       WHEN 'tradelink' THEN 'General Manager'
       WHEN 'fund-released-tracker' THEN 'GENERAL_MANAGER'
       WHEN 'tool-traceability' THEN 'ADMIN'
       WHEN 'toolbox-issues' THEN 'admin'
       WHEN 'material-request-hub' THEN 'ADMIN'
       WHEN 'aps-aims' THEN 'Administrator'
       WHEN 'employee-eval' THEN 'admin'
       ELSE 'Admin' END
      ELSE (SELECT (CASE WHEN p_module_id='charter-navigator' THEN public.apsyntra_charter_current_role(p_user_id,public.current_workspace_id(p_user_id)) ELSE public.apsyntra_scoped_module_role(p_module_id,p_user_id,public.current_workspace_id(p_user_id)) END))
     END) IS NULL
      OR public.apsyntra_crm_module_role_rank(p_module_id,
        CASE WHEN public.is_platform_admin(p_user_id) THEN
         CASE p_module_id
         WHEN 'time-tracker' THEN 'System Admin' WHEN 'fueltrack-plus' THEN 'Admin'
         WHEN 'tradelink' THEN 'General Manager'
         WHEN 'fund-released-tracker' THEN 'GENERAL_MANAGER'
         WHEN 'tool-traceability' THEN 'ADMIN' WHEN 'toolbox-issues' THEN 'admin'
         WHEN 'material-request-hub' THEN 'ADMIN'
         WHEN 'aps-aims' THEN 'Administrator'
         WHEN 'employee-eval' THEN 'admin'
         ELSE 'Admin' END
        ELSE (SELECT (CASE WHEN p_module_id='charter-navigator' THEN public.apsyntra_charter_current_role(p_user_id,public.current_workspace_id(p_user_id)) ELSE public.apsyntra_scoped_module_role(p_module_id,p_user_id,public.current_workspace_id(p_user_id)) END))
        END)
        > public.apsyntra_crm_role_rank(
         public.apsyntra_crm_effective_role(p_user_id,public.current_workspace_id(p_user_id))))
  THEN NULL ELSE
   CASE WHEN public.is_platform_admin(p_user_id) THEN
    CASE p_module_id WHEN 'time-tracker' THEN 'System Admin'
     WHEN 'fueltrack-plus' THEN 'Admin' WHEN 'tradelink' THEN 'General Manager'
     ELSE 'Admin' END
   ELSE (SELECT (CASE WHEN p_module_id='charter-navigator' THEN public.apsyntra_charter_current_role(p_user_id,public.current_workspace_id(p_user_id)) ELSE public.apsyntra_scoped_module_role(p_module_id,p_user_id,public.current_workspace_id(p_user_id)) END))
   END END;
$function$;

CREATE OR REPLACE FUNCTION public.has_module_access(p_module_id text, p_user_id uuid DEFAULT auth.uid())
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT p_user_id IS NOT NULL
  AND public.current_workspace_id(p_user_id) IS NOT NULL
  AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_user_id AND p.status='active')
  AND (
   CASE WHEN p_module_id IN (
     'time-tracker','fueltrack-plus','tradelink','toolbox-issues',
     'fund-released-tracker','fueltrans','order-intake','tool-traceability',
     'material-request-hub','aps-aims','employee-eval','charter-navigator')
    AND public.apsyntra_crm_explicit_role(
       p_user_id,public.current_workspace_id(p_user_id)) IS NOT NULL
   THEN public.module_role_for(p_module_id,p_user_id) IS NOT NULL
   ELSE public.is_platform_admin(p_user_id) OR ((CASE WHEN p_module_id='charter-navigator' THEN public.apsyntra_charter_current_role(p_user_id,public.current_workspace_id(p_user_id)) ELSE public.apsyntra_scoped_module_role(p_module_id,p_user_id,public.current_workspace_id(p_user_id)) END) IS NOT NULL)
   END
  );
$function$;

CREATE OR REPLACE FUNCTION public.apsyntra_crm_my_effective_access()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_workspace uuid;
  v_host_role text;
  v_effective_role text;
  v_explicit_role text;
  v_bootstrap boolean;
  v_is_admin boolean;
  v_effective_rank integer;
  v_modules jsonb;
  v_boards jsonb;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Signed identity required' USING ERRCODE = '42501';
  END IF;

  -- Workspace selection remains delegated to the existing signed-session
  -- resolver. Do not add a fallback or alter its authority semantics here.
  v_workspace := public.current_workspace_id(v_actor);

  -- Resolve profile role, explicit workspace ceiling, and inherited effective
  -- role in one membership/role lookup. This is equivalent to the
  -- former host-role query plus apsyntra_crm_effective_role() and
  -- apsyntra_crm_explicit_role() calls. The underlying role tables are unique
  -- on (workspace_id,user_id), so this preserves the former single-row result.
  SELECT
    p.platform_role,
    assignment.role,
    CASE
      WHEN EXISTS (
        SELECT 1
        FROM private.ws02_personal_workspaces personal
        JOIN private.ws01_member_roles owner_role
          ON owner_role.workspace_id = personal.workspace_id
         AND owner_role.user_id = personal.user_id
        WHERE personal.user_id = v_actor
          AND personal.workspace_id = v_workspace
          AND lower(btrim(owner_role.relation)) = 'owner'
      ) THEN 'admin'
      ELSE COALESCE(
        assignment.role,
        CASE p.platform_role
          WHEN 'admin_general_manager' THEN 'admin'
          WHEN 'hr' THEN 'supervisor'
          WHEN 'supervisor' THEN 'supervisor'
          ELSE 'employee'
        END
      )
    END
  INTO v_host_role, v_explicit_role, v_effective_role
  FROM public.profiles p
  JOIN public.workspace_members membership
    ON membership.user_id = p.id
   AND membership.workspace_id = v_workspace
   AND membership.active IS TRUE
  LEFT JOIN public.apsyntra_crm_platform_roles assignment
    ON assignment.user_id = p.id
   AND assignment.workspace_id = v_workspace
  WHERE p.id = v_actor
    AND p.status = 'active'
  LIMIT 1;

  IF v_workspace IS NULL OR v_host_role IS NULL THEN
    RAISE EXCEPTION 'Active workspace membership required' USING ERRCODE = '42501';
  END IF;

  -- Match apsyntra_role_is_admin(): the workspace-effective CRM Admin
  -- grants admin parity; an inherited profile label alone is not authority.
  v_is_admin := v_effective_role = 'admin';
  v_bootstrap := public.apsyntra_role_is_bootstrap();

  IF v_bootstrap IS NULL
     OR v_effective_role NOT IN ('admin', 'supervisor', 'employee', 'viewer') THEN
    RAISE EXCEPTION 'Effective authorization unavailable' USING ERRCODE = '42501';
  END IF;

  -- Calculate the platform ceiling once and each module's rank once.
  v_effective_rank := public.apsyntra_crm_role_rank(v_effective_role);

  WITH requested_modules(id) AS MATERIALIZED (
    SELECT pg_catalog.unnest(ARRAY[
      'aps-aims', 'charter-navigator', 'employee-eval', 'fueltrack-plus',
      'fueltrans', 'fund-released-tracker', 'material-request-hub',
      'order-intake', 'time-tracker', 'tool-traceability', 'toolbox-issues', 'tradelink'
    ]::text[])
  ), raw_roles AS MATERIALIZED (
    SELECT
      requested.id,
      CASE WHEN v_is_admin THEN
        CASE requested.id
          WHEN 'time-tracker' THEN 'System Admin'
          WHEN 'fueltrack-plus' THEN 'Admin'
          WHEN 'tradelink' THEN 'General Manager'
          WHEN 'fund-released-tracker' THEN 'GENERAL_MANAGER'
          WHEN 'tool-traceability' THEN 'ADMIN'
          WHEN 'toolbox-issues' THEN 'admin'
          WHEN 'material-request-hub' THEN 'ADMIN'
          WHEN 'aps-aims' THEN 'Administrator'
          WHEN 'employee-eval' THEN 'admin'
          ELSE 'Admin'
        END
      ELSE CASE requested.id
        WHEN 'material-request-hub' THEN mrh.role
        WHEN 'toolbox-issues' THEN toolbox.role
        WHEN 'tool-traceability' THEN traceability.role
        WHEN 'charter-navigator' THEN public.apsyntra_charter_current_role(v_actor,v_workspace)
        WHEN 'time-tracker' THEN public.apsyntra_scoped_module_role('time-tracker',v_actor,v_workspace)
        WHEN 'fueltrack-plus' THEN public.apsyntra_scoped_module_role('fueltrack-plus',v_actor,v_workspace)
        WHEN 'tradelink' THEN public.apsyntra_scoped_module_role('tradelink',v_actor,v_workspace)
        WHEN 'order-intake' THEN public.apsyntra_scoped_module_role('order-intake',v_actor,v_workspace)
        WHEN 'employee-eval' THEN public.apsyntra_scoped_module_role('employee-eval',v_actor,v_workspace)
        WHEN 'aps-aims' THEN public.apsyntra_scoped_module_role('aps-aims',v_actor,v_workspace)
        WHEN 'fund-released-tracker' THEN CASE WHEN frt.user_id IS NOT NULL THEN
          CASE WHEN frt.enabled IS TRUE AND frt.status = 'active' THEN frt.role ELSE NULL END
          ELSE assignment.role END
        WHEN 'fueltrans' THEN CASE
          WHEN fueltrans.role = 'admin' THEN 'Admin'
          WHEN fueltrans.role = 'viewer' THEN 'Viewer'
          WHEN fueltrans.role IS NOT NULL THEN 'User'
          ELSE NULL END
        ELSE assignment.role
      END
      END AS raw_role
    FROM requested_modules requested
    LEFT JOIN public.module_role_assignments assignment
      ON assignment.user_id = v_actor
     AND assignment.module_id = requested.id
     AND assignment.enabled
     AND requested.id NOT IN ('material-request-hub','toolbox-issues','fueltrans','tool-traceability')
    LEFT JOIN public.material_request_hub_memberships mrh
      ON requested.id = 'material-request-hub'
     AND mrh.workspace_id = v_workspace
     AND mrh.user_id = v_actor
     AND mrh.enabled IS TRUE
     AND mrh.status = 'active'
    LEFT JOIN public.toolbox_issues_memberships toolbox
      ON requested.id = 'toolbox-issues'
     AND toolbox.workspace_id = v_workspace
     AND toolbox.user_id = v_actor
     AND toolbox.enabled IS TRUE
    LEFT JOIN public.frt_memberships frt
      ON requested.id = 'fund-released-tracker'
     AND frt.workspace_id = v_workspace
     AND frt.user_id = v_actor
    LEFT JOIN public.tool_traceability_memberships traceability
      ON requested.id = 'tool-traceability'
     AND traceability.workspace_id = v_workspace
     AND traceability.user_id = v_actor
     AND traceability.enabled IS TRUE
     AND traceability.status = 'active'
    LEFT JOIN public.fueltrans_memberships fueltrans
      ON requested.id = 'fueltrans'
     AND fueltrans.workspace_id = v_workspace
     AND fueltrans.user_id = v_actor
     AND fueltrans.enabled IS TRUE
     AND fueltrans.status = 'active'
     AND fueltrans.client_code IS NULL
  ), resolved_roles AS MATERIALIZED (
    SELECT
      raw.id,
      CASE
        WHEN v_explicit_role IS NOT NULL
         AND (
           module_rank.role_rank IS NULL
           OR module_rank.role_rank > v_effective_rank
         )
        THEN NULL
        ELSE raw.raw_role
      END AS role
    FROM raw_roles raw
    CROSS JOIN LATERAL (
      SELECT public.apsyntra_crm_module_role_rank(raw.id, raw.raw_role) AS role_rank
    ) module_rank
  )
  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'moduleId', id,
        'role', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN CASE WHEN public.has_module_access(id,v_actor) IS TRUE THEN public.module_role_for(id,v_actor) ELSE NULL END ELSE role END,
        'allowed', CASE WHEN id IN ('time-tracker','fund-released-tracker','fueltrack-plus','tradelink') THEN public.has_module_access(id,v_actor) IS TRUE AND public.module_role_for(id,v_actor) IS NOT NULL ELSE role IS NOT NULL END
      ) ORDER BY id
    ),
    '[]'::jsonb
  )
  INTO v_modules
  FROM resolved_roles;

  SELECT COALESCE(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', board.id,
        'name', board.name,
        'memberRole', board_member.role,
        'view', v_is_admin OR board_member.role IN ('owner', 'editor', 'viewer'),
        'edit', v_explicit_role IS DISTINCT FROM 'viewer'
                AND (v_is_admin OR board_member.role IN ('owner', 'editor')),
        'manage', v_explicit_role IS DISTINCT FROM 'viewer'
                  AND v_explicit_role IS DISTINCT FROM 'employee'
                  AND v_explicit_role IS DISTINCT FROM 'supervisor'
                  AND (v_is_admin OR board_member.role = 'owner')
      ) ORDER BY board.name, board.id
    ),
    '[]'::jsonb
  )
  INTO v_boards
  FROM public.work_boards board
  LEFT JOIN public.work_board_members board_member
    ON board_member.board_id = board.id
   AND board_member.user_id = v_actor
  WHERE board.workspace_id = v_workspace
    AND board.status = 'active'
    AND (v_is_admin OR board_member.role IN ('owner', 'editor', 'viewer'));

  RETURN pg_catalog.jsonb_build_object(
    'schemaVersion', 1,
    'workspaceId', v_workspace,
    'platformRole', v_host_role,
    'effectivePlatformRole', v_effective_role,
    'explicitPlatformRole', v_explicit_role,
    'bootstrap', v_bootstrap,
    'modules', v_modules,
    'boards', v_boards
  );
END;
$function$;

CREATE OR REPLACE FUNCTION private.crm_native_board_sync(p_user_id uuid, p_module_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_board uuid;
  v_name text;
  v_workspace uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_existing public.work_board_members%ROWTYPE;
  v_provision private.crm_native_board_provision%ROWTYPE;
  v_enabled boolean := false;
  v_scoped_enabled boolean;
  v_scoped_role text;
  v_role text;
BEGIN
  v_board := CASE p_module_id
    WHEN 'time-tracker' THEN '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid
    WHEN 'fund-released-tracker' THEN 'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid
    WHEN 'fueltrack-plus' THEN '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid
    WHEN 'tradelink' THEN '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
    ELSE NULL
  END;
  v_name := CASE p_module_id
    WHEN 'time-tracker' THEN 'TimeTracker Attendance'
    WHEN 'fund-released-tracker' THEN 'Fund Released Tracker'
    WHEN 'fueltrack-plus' THEN 'FuelTrack+ v3'
    WHEN 'tradelink' THEN 'TradeLink'
    ELSE NULL END;
  IF v_board IS NULL OR p_user_id IS NULL THEN RETURN; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('crm-native:'||v_board::text||':'||p_user_id::text,0));

  -- Never select a similarly named, archived, trashed or foreign-workspace board.
  IF NOT EXISTS (SELECT 1 FROM public.work_boards b
      WHERE b.id=v_board AND b.workspace_id=v_workspace AND b.name=v_name
        AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL)
  THEN RETURN; END IF;

  SELECT * INTO v_existing FROM public.work_board_members
    WHERE board_id=v_board AND user_id=p_user_id FOR UPDATE;
  SELECT * INTO v_provision FROM private.crm_native_board_provision
    WHERE board_id=v_board AND user_id=p_user_id FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.profiles p
      JOIN public.workspace_members wm ON wm.user_id=p.id
        AND wm.workspace_id=v_workspace AND wm.active IS TRUE
      WHERE p.id=p_user_id AND p.status='active')
    AND (SELECT count(*) FROM public.workspace_members w
      WHERE w.user_id=p_user_id AND w.active IS TRUE)=1
    AND NOT public.is_platform_admin(p_user_id)
    AND NOT EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id=p_user_id)
  THEN
    SELECT m.enabled, m.role INTO v_enabled, v_role
    FROM public.module_role_assignments m
    WHERE m.user_id=p_user_id AND m.module_id=p_module_id;
    v_enabled := coalesce(v_enabled,false);

    -- An explicit workspace-scoped assignment overrides the legacy global row.
    SELECT s.enabled, s.role INTO v_scoped_enabled, v_scoped_role
    FROM public.apsyntra_workspace_module_roles s
    WHERE s.workspace_id=v_workspace AND s.user_id=p_user_id
      AND s.module_id=p_module_id;
    IF FOUND THEN
      v_enabled:=coalesce(v_scoped_enabled,false);
      v_role:=v_scoped_role;
    END IF;

    -- The FRT workspace membership is authoritative when present, even if disabled.
    IF p_module_id='fund-released-tracker' THEN
      SELECT f.enabled AND f.status='active', f.role
      INTO v_scoped_enabled,v_scoped_role
      FROM public.frt_memberships f
      WHERE f.workspace_id=v_workspace AND f.user_id=p_user_id;
      IF FOUND THEN
        v_enabled:=coalesce(v_scoped_enabled,false);
        v_role:=v_scoped_role;
      END IF;
    END IF;

    -- Existing CRM role ceiling is not replaced or broadened.
    IF v_enabled AND public.apsyntra_crm_explicit_role(p_user_id,v_workspace) IS NOT NULL
       AND (public.apsyntra_crm_module_role_rank(p_module_id,v_role) IS NULL
         OR public.apsyntra_crm_module_role_rank(p_module_id,v_role) >
            public.apsyntra_crm_role_rank(
              public.apsyntra_crm_effective_role(p_user_id,v_workspace)))
    THEN v_enabled:=false; END IF;
  END IF;

  IF v_enabled THEN
    IF v_existing.user_id IS NULL THEN
      INSERT INTO public.work_board_members(board_id,user_id,role,added_by,updated_at)
      VALUES(v_board,p_user_id,'viewer',NULL,clock_timestamp())
      ON CONFLICT(board_id,user_id) DO NOTHING
      RETURNING * INTO v_existing;
      IF v_existing.user_id IS NOT NULL THEN
        INSERT INTO private.crm_native_board_provision(
          board_id,user_id,workspace_id,module_id,membership_updated_at)
        VALUES(v_board,p_user_id,v_workspace,p_module_id,v_existing.updated_at)
        ON CONFLICT(board_id,user_id) DO NOTHING;
      END IF;
    END IF;
  ELSIF v_provision.user_id IS NOT NULL THEN
    -- A manual edit/regrant changes membership revision; never revoke that grant.
    IF v_existing.role='viewer'
       AND v_existing.updated_at=v_provision.membership_updated_at THEN
      DELETE FROM public.work_board_members
      WHERE board_id=v_board AND user_id=p_user_id
        AND role='viewer' AND updated_at=v_provision.membership_updated_at;
    END IF;
    DELETE FROM private.crm_native_board_provision
      WHERE board_id=v_board AND user_id=p_user_id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION private.crm_native_board_workspace_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_module text;
BEGIN
  IF NEW.workspace_id='00000000-0000-4000-8000-000000000001'::uuid THEN
    FOREACH v_module IN ARRAY ARRAY[
      'time-tracker','fund-released-tracker','fueltrack-plus','tradelink'] LOOP
      PERFORM private.crm_native_board_sync(NEW.user_id,v_module);
    END LOOP;
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION private.fueltrans_crm_access(p_workspace_id uuid, p_required text DEFAULT 'view'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE caller uuid:=auth.uid(); sid text:=auth.jwt()->>'session_id'; board_id uuid;
BEGIN
 IF caller IS NULL OR p_workspace_id IS NULL OR p_required IS NULL OR p_required NOT IN ('view','edit','manage') THEN RETURN false; END IF;
 IF sid IS NULL OR sid !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=sid::uuid AND s.user_id=caller AND (s.not_after IS NULL OR s.not_after>now())) THEN RETURN false; END IF;
 IF public.current_workspace_id(caller) IS DISTINCT FROM p_workspace_id OR NOT public.has_module_access('fueltrans',caller) THEN RETURN false; END IF;
 SELECT b.id INTO board_id FROM public.work_boards b WHERE b.workspace_id=p_workspace_id AND b.name='FuelTrans Standalone' AND b.archived_at IS NULL AND b.status='active';
 RETURN board_id IS NOT NULL AND public.work_board_access(board_id,p_required);
END $function$;

CREATE OR REPLACE FUNCTION private.fueltrans_current_role(p_workspace_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case when auth.uid() is null or not private.fueltrans_crm_access(p_workspace_id,'view') then null else (select m.role from public.fueltrans_memberships m where m.workspace_id = p_workspace_id and m.user_id = auth.uid() and m.enabled = true and m.status = 'active' limit 1) end;
$function$;

CREATE OR REPLACE FUNCTION private.fueltrans_current_client(p_workspace_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select case when auth.uid() is null or not private.fueltrans_crm_access(p_workspace_id,'view') then null else (select upper(coalesce(m.client_code, m.role)) from public.fueltrans_memberships m where m.workspace_id = p_workspace_id and m.user_id = auth.uid() and m.enabled = true and m.status = 'active' and m.role in ('unioil','aramco','rephil','petron') limit 1) end;
$function$;

CREATE OR REPLACE FUNCTION private.fueltrans_is_internal(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select coalesce(private.fueltrans_current_role(p_workspace_id) in ('admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist'), false);
$function$;

CREATE OR REPLACE FUNCTION public.work_board_access(p_board_id uuid, p_required text DEFAULT 'view'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller uuid:=auth.uid(); member_role text; ws uuid; board_ws uuid; cap text;
BEGIN
 IF caller IS NULL THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p
               WHERE p.id=caller AND p.status='active') THEN RETURN false; END IF;
 SELECT workspace_id INTO board_ws FROM public.work_boards WHERE id=p_board_id;
 IF board_ws IS NULL THEN RETURN false; END IF;
 ws:=public.current_workspace_id(caller);
 IF ws IS NULL OR ws<>board_ws THEN RETURN false; END IF;
 IF p_required IS NULL OR p_required NOT IN ('view','edit','manage') THEN RETURN false; END IF;
 cap:=public.apsyntra_crm_explicit_role(caller,ws);
 IF cap='viewer' AND p_required IN ('edit','manage') THEN RETURN false; END IF;
 IF cap IN ('employee','supervisor') AND p_required='manage' THEN RETURN false; END IF;
 IF public.is_platform_admin(caller) THEN RETURN true; END IF;
 SELECT role INTO member_role FROM public.work_board_members
  WHERE board_id=p_board_id AND user_id=caller;
 IF p_required='manage' THEN RETURN coalesce(member_role='owner',false); END IF;
 IF p_required='edit' THEN RETURN coalesce(member_role IN ('owner','editor'),false); END IF;
 RETURN coalesce(member_role IN ('owner','editor','viewer'),false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.apsyntra_crm_module_role_rank(p_module text, p_role text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 SELECT CASE
 WHEN p_module='time-tracker' AND p_role IN ('Employee','OJT') THEN 1
 WHEN p_module='time-tracker' AND p_role IN ('Supervisor','HR','Finance') THEN 2
 WHEN p_module='time-tracker' AND p_role IN ('System Admin','IT Administrator') THEN 3
 WHEN p_module='fueltrack-plus' AND p_role='User' THEN 1
 WHEN p_module='fueltrack-plus' AND p_role='Pump Attendant' THEN 2
 WHEN p_module='fueltrack-plus' AND p_role='Admin' THEN 3
 WHEN p_module='tradelink' AND p_role='User' THEN 1
 WHEN p_module='tradelink' AND p_role='Sales Supervisor' THEN 2
 WHEN p_module='tradelink' AND p_role='General Manager' THEN 3
 WHEN p_module='fund-released-tracker' AND p_role='REQUESTOR' THEN 1
 WHEN p_module='fund-released-tracker' AND p_role IN ('FINANCE_APPROVER','FINANCE_MANAGER') THEN 2
 WHEN p_module='fund-released-tracker' AND p_role='GENERAL_MANAGER' THEN 3
 WHEN p_module='tool-traceability' AND p_role='VIEWER' THEN 0
 WHEN p_module='tool-traceability' AND p_role='USER' THEN 1
 WHEN p_module='tool-traceability' AND p_role='LOGISTICS' THEN 2
 WHEN p_module='tool-traceability' AND p_role='ADMIN' THEN 3
 WHEN p_module='toolbox-issues' AND p_role='viewer' THEN 0
 WHEN p_module='toolbox-issues' AND p_role='employee' THEN 1
 WHEN p_module='toolbox-issues' AND p_role='supervisor' THEN 2
 WHEN p_module='toolbox-issues' AND p_role='admin' THEN 3
 WHEN p_module IN ('fueltrans','order-intake','charter-navigator') AND p_role='Viewer' THEN 0
 WHEN p_module IN ('fueltrans','order-intake') AND p_role='User' THEN 1
 WHEN p_module='charter-navigator' AND p_role='user' THEN 1
 WHEN p_module='charter-navigator' AND p_role='admin' THEN 3
 WHEN p_module='charter-navigator' AND p_role='Employee' THEN 1
 WHEN p_module='charter-navigator' AND p_role='Supervisor' THEN 2
 WHEN p_module IN ('fueltrans','order-intake','charter-navigator') AND p_role='Admin' THEN 3
 WHEN p_module='material-request-hub' AND p_role='VIEWER' THEN 0
 WHEN p_module='material-request-hub' AND p_role='REQUESTOR' THEN 1
 WHEN p_module='material-request-hub' AND p_role IN ('APPROVER','WAREHOUSE') THEN 2
 WHEN p_module='material-request-hub' AND p_role='ADMIN' THEN 3
 WHEN p_module='aps-aims' AND p_role='Viewer' THEN 0
 WHEN p_module='aps-aims' AND p_role='Custodian' THEN 1
 WHEN p_module='aps-aims' AND p_role='AssetManager' THEN 2
 WHEN p_module='aps-aims' AND p_role='Administrator' THEN 3
 WHEN p_module='employee-eval' AND p_role='employee' THEN 1
 WHEN p_module='employee-eval' AND p_role='supervisor' THEN 2
 WHEN p_module='employee-eval' AND p_role='admin' THEN 3
 ELSE NULL END;
$function$;

INSERT INTO public.work_boards(id,workspace_id,name,status) VALUES
 ('b520cefe-6abb-446a-abec-ae5589329a99','00000000-0000-4000-8000-000000000001','FuelTrans Standalone','active'),
 ('b520cefe-6abb-446a-abec-ae5589329a98','00000000-0000-4000-8000-000000000002','FuelTrans Standalone','active');
INSERT INTO public.fueltrans_memberships VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','viewer',true,'active',null),
 ('00000000-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444','unioil',true,'active','UNIOIL'),
 ('00000000-0000-4000-8000-000000000001','33333333-3333-4333-8333-333333333333','local_l2_support',true,'active',null),
 ('00000000-0000-4000-8000-000000000001','88888888-8888-4888-8888-888888888888','viewer',true,'active',null);
INSERT INTO public.work_board_members(board_id,user_id,role) VALUES
 ('b520cefe-6abb-446a-abec-ae5589329a99','33333333-3333-4333-8333-333333333333','viewer');
INSERT INTO public.toolbox_issues_memberships VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','employee',true);
INSERT INTO public.material_request_hub_memberships VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','REQUESTOR',true,'active');
INSERT INTO public.tool_traceability_memberships VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','LOGISTICS',true,'active');
INSERT INTO public.module_role_assignments VALUES
 ('11111111-1111-4111-8111-111111111111','toolbox-issues','admin',true),
 ('11111111-1111-4111-8111-111111111111','material-request-hub','ADMIN',true),
 ('11111111-1111-4111-8111-111111111111','tool-traceability','ADMIN',true),
 ('11111111-1111-4111-8111-111111111111','fueltrans','Admin',true);
INSERT INTO auth.sessions VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111',null),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','44444444-4444-4444-8444-444444444444',null),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','33333333-3333-4333-8333-333333333333',null);
DO $before$ BEGIN
 PERFORM set_config('cp_test.actor','44444444-4444-4444-8444-444444444444',false);
 PERFORM set_config('cp_test.workspace','00000000-0000-4000-8000-000000000001',false);
 PERFORM set_config('cp_test.session','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
 IF public.has_module_access('fueltrans') OR private.fueltrans_crm_access('00000000-0000-4000-8000-000000000001','view')
 THEN RAISE EXCEPTION 'Expected unprovisioned client entry failure before candidate'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.apsyntra_crm_my_effective_access()->'modules') a
  WHERE a->>'moduleId'='fueltrans' AND (a->>'allowed')::boolean)
 THEN RAISE EXCEPTION 'Expected client projection failure before candidate'; END IF;
 RAISE NOTICE 'REPRODUCED client entry and projection failure';
END $before$;
