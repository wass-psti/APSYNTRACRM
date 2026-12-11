-- CP-CRM-APP-ACCESS-03B: authoritative auxiliary application access.
-- Reuses apsyntra_workspace_module_roles and the signed role-management RPC.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';

ALTER TABLE public.apsyntra_workspace_module_roles
  DROP CONSTRAINT IF EXISTS apsyntra_workspace_module_roles_module_id_check;
ALTER TABLE public.apsyntra_workspace_module_roles
  ADD CONSTRAINT apsyntra_workspace_module_roles_module_id_check
  CHECK (module_id IN (
    'time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims',
    'fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory'
  ));
ALTER TABLE public.apsyntra_workspace_module_roles
  DROP CONSTRAINT IF EXISTS apsyntra_workspace_module_roles_auxiliary_access_only_check;
ALTER TABLE public.apsyntra_workspace_module_roles
  ADD CONSTRAINT apsyntra_workspace_module_roles_auxiliary_access_only_check
  CHECK (module_id NOT IN ('fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory') OR role='access-only');

CREATE OR REPLACE FUNCTION public.apsyntra_role_manage_user_access(p_workspace_id uuid, p_target_user_id uuid, p_scope text, p_resource_id text, p_role text, p_enabled boolean, p_expected_updated_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_auxiliary boolean:=false;
 v_previous jsonb;
 v_current jsonb;
 v_changed boolean;
 v_board_id uuid;
 v_existing_role text;
 v_existing_at timestamptz;
 v_change_id uuid;
 v_operation text;
 v_result jsonb;
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 v_auxiliary := coalesce(p_scope='module' AND p_resource_id IN ('fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory'),false);
 IF v_auxiliary AND p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
   RAISE EXCEPTION 'Auxiliary application access is owned by the Work Management workspace' USING ERRCODE='42501';
 END IF;
 IF p_target_user_id IS NULL OR p_target_user_id=v_actor OR p_scope NOT IN ('module','board')
    OR p_scope IS NULL OR p_resource_id IS NULL OR p_enabled IS NULL
    OR p_role IS NULL
    OR EXISTS (SELECT 1 FROM public.apsyntra_role_bootstrap_identities WHERE user_id=p_target_user_id)

 THEN RAISE EXCEPTION 'Protected, self, or invalid role target' USING ERRCODE='42501'; END IF;

 IF NOT EXISTS (
    SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id
    WHERE wm.workspace_id=p_workspace_id AND wm.user_id=p_target_user_id
      AND wm.active AND p.status='active')
 THEN RAISE EXCEPTION 'Target outside active workspace' USING ERRCODE='42501'; END IF;

 -- Serializes per-user changes and guards optimistic expected revision.
 PERFORM pg_catalog.pg_advisory_xact_lock(
   pg_catalog.hashtextextended(p_target_user_id::text||':'||p_scope||':'||p_resource_id,0));

 IF p_scope='module' THEN
   -- Legacy module assignments are global. MRH, Toolbox Issues and the
   -- auxiliary application access flags use workspace-scoped records.
   IF p_resource_id NOT IN ('material-request-hub','toolbox-issues','fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory') AND
      (SELECT count(*) FROM public.workspace_members wm
       WHERE wm.user_id=p_target_user_id AND wm.active)<>1 THEN
     RAISE EXCEPTION 'Ambiguous multi-workspace application role target'
       USING ERRCODE='42501';
   END IF;
   IF p_resource_id NOT IN (
     'time-tracker','fueltrack-plus','tradelink','toolbox-issues',
     'fund-released-tracker','fueltrans','order-intake','tool-traceability',
     'material-request-hub','aps-aims','employee-eval','charter-navigator',
     'fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory')
   THEN RAISE EXCEPTION 'Unregistered application' USING ERRCODE='22023'; END IF;
   IF v_auxiliary AND p_role <> 'access-only' THEN
     RAISE EXCEPTION 'Auxiliary applications support access-only assignments' USING ERRCODE='22023';
   END IF;
   IF p_resource_id='material-request-hub' THEN
     SELECT role,updated_at INTO v_existing_role,v_existing_at
       FROM public.material_request_hub_memberships
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id FOR UPDATE;
   ELSIF p_resource_id='toolbox-issues' THEN
     SELECT role,updated_at INTO v_existing_role,v_existing_at
       FROM public.toolbox_issues_memberships
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id FOR UPDATE;
   ELSIF v_auxiliary THEN
     SELECT role,updated_at INTO v_existing_role,v_existing_at
       FROM public.apsyntra_workspace_module_roles
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id AND module_id=p_resource_id FOR UPDATE;
   ELSE
     SELECT role,updated_at INTO v_existing_role,v_existing_at
       FROM public.module_role_assignments
       WHERE user_id=p_target_user_id AND module_id=p_resource_id FOR UPDATE;
   END IF;
   IF v_existing_at IS DISTINCT FROM p_expected_updated_at THEN
     RAISE EXCEPTION 'Stale module role assignment' USING ERRCODE='PT409'; END IF;
   IF NOT p_enabled AND v_existing_at IS NULL AND NOT v_auxiliary THEN
     RAISE EXCEPTION 'No application role exists to revoke' USING ERRCODE='PT409'; END IF;
   IF p_resource_id='material-request-hub' THEN
     SELECT CASE WHEN v_existing_at IS NULL THEN NULL ELSE
       jsonb_build_object('role',role,'enabled',enabled,'status',status) END
       INTO v_previous
       FROM public.material_request_hub_memberships
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id;
   ELSIF p_resource_id='toolbox-issues' THEN
     SELECT CASE WHEN v_existing_at IS NULL THEN NULL ELSE
       jsonb_build_object('role',role,'enabled',enabled) END
       INTO v_previous
       FROM public.toolbox_issues_memberships
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id;
   ELSIF v_auxiliary THEN
     IF v_existing_at IS NULL THEN
       v_previous:=jsonb_build_object('role','access-only','enabled',true,'source','inherited','updatedAt',NULL);
     ELSE
       SELECT jsonb_build_object('role',role,'enabled',enabled,'source','explicit','updatedAt',updated_at)
         INTO v_previous FROM public.apsyntra_workspace_module_roles
         WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id AND module_id=p_resource_id;
     END IF;
   ELSE
     v_previous:=CASE WHEN v_existing_at IS NULL THEN NULL ELSE
       jsonb_build_object('role',v_existing_role,'enabled',
         (SELECT enabled FROM public.module_role_assignments
           WHERE user_id=p_target_user_id AND module_id=p_resource_id)) END;
   END IF;

   -- Domain-specific backends that are already delegated by this RPC remain delegated.
   -- Other modules still use the same authoritative module_role_assignments table,
   -- but application-specific workflow enforcement must be independently certified.
   IF p_resource_id='material-request-hub' THEN
     -- Central bootstrap authorization was verified by apsyntra_role_require_scope.
     -- Write only the existing workspace-scoped MRH authority; do not mirror this
     -- assignment into globally keyed module_role_assignments.
     IF p_role NOT IN ('ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER') THEN
       RAISE EXCEPTION 'Unsupported Material Request Hub role' USING ERRCODE='22023';
     END IF;
     INSERT INTO public.material_request_hub_memberships(
       workspace_id,user_id,role,enabled,status,assigned_by,created_at,updated_at)
     VALUES(p_workspace_id,p_target_user_id,p_role,p_enabled,
       CASE WHEN p_enabled THEN 'active' ELSE 'disabled' END,
       v_actor,clock_timestamp(),clock_timestamp())
     ON CONFLICT(workspace_id,user_id) DO UPDATE SET
       role=EXCLUDED.role,enabled=EXCLUDED.enabled,status=EXCLUDED.status,
       assigned_by=v_actor,updated_at=clock_timestamp();
   ELSIF p_resource_id='toolbox-issues' THEN
     IF p_role NOT IN ('admin','supervisor','employee','viewer') THEN
       RAISE EXCEPTION 'Unsupported Toolbox Issues role' USING ERRCODE='22023';
     END IF;
     IF p_enabled THEN
       INSERT INTO public.toolbox_issues_memberships(
         workspace_id,user_id,role,enabled,assigned_by,updated_at)
       VALUES(p_workspace_id,p_target_user_id,p_role,true,v_actor,clock_timestamp())
       ON CONFLICT(workspace_id,user_id) DO UPDATE SET
         role=EXCLUDED.role,enabled=true,assigned_by=v_actor,updated_at=clock_timestamp();
     ELSE
       UPDATE public.toolbox_issues_memberships
       SET enabled=false,assigned_by=v_actor,updated_at=clock_timestamp()
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id AND enabled IS TRUE;
       IF NOT FOUND THEN
         RAISE EXCEPTION 'No active Toolbox Issues membership available to revoke'
           USING ERRCODE='PT409';
       END IF;
     END IF;
     INSERT INTO public.toolbox_issues_activity(
       workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
     VALUES(p_workspace_id,'membership',p_target_user_id::text,v_actor,
       CASE WHEN p_enabled THEN 'role_changed' ELSE 'role_revoked' END,
       jsonb_build_object('role',p_role,'enabled',p_enabled,'authority','APSYNTRA'));
   ELSIF v_auxiliary THEN
     INSERT INTO public.apsyntra_workspace_module_roles(
       workspace_id,user_id,module_id,role,enabled,assigned_by,updated_at)
     VALUES(p_workspace_id,p_target_user_id,p_resource_id,'access-only',p_enabled,v_actor,clock_timestamp())
     ON CONFLICT(workspace_id,user_id,module_id) DO UPDATE SET
       role='access-only',enabled=EXCLUDED.enabled,assigned_by=v_actor,updated_at=clock_timestamp();
   ELSIF p_resource_id IN ('time-tracker','fueltrack-plus','tradelink','fund-released-tracker',
     'tool-traceability') THEN
     v_result:=public.wm_admin_set_application_role(p_target_user_id,p_resource_id,p_role,p_enabled);
   ELSE
     INSERT INTO public.module_role_assignments(user_id,module_id,role,enabled,assigned_by,updated_at)
       VALUES(p_target_user_id,p_resource_id,p_role,p_enabled,v_actor,clock_timestamp())
       ON CONFLICT(user_id,module_id) DO UPDATE SET
          role=EXCLUDED.role,enabled=EXCLUDED.enabled,assigned_by=EXCLUDED.assigned_by,
          updated_at=clock_timestamp();
   END IF;
   IF p_resource_id='material-request-hub' THEN
     SELECT jsonb_build_object('role',role,'enabled',enabled AND status='active',
       'status',status,'updatedAt',updated_at),updated_at
       INTO v_current,v_existing_at
       FROM public.material_request_hub_memberships
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id;
   ELSIF p_resource_id='toolbox-issues' THEN
     SELECT jsonb_build_object('role',role,'enabled',enabled,'updatedAt',updated_at),
       updated_at INTO v_current,v_existing_at
       FROM public.toolbox_issues_memberships
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id;
   ELSIF v_auxiliary THEN
     SELECT jsonb_build_object('role',role,'enabled',enabled,'updatedAt',updated_at),
       updated_at INTO v_current,v_existing_at
       FROM public.apsyntra_workspace_module_roles
       WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id AND module_id=p_resource_id;
   ELSE
     SELECT jsonb_build_object('role',role,'enabled',enabled,'updatedAt',updated_at),
       updated_at INTO v_current,v_existing_at
       FROM public.module_role_assignments
       WHERE user_id=p_target_user_id AND module_id=p_resource_id;
   END IF;
 ELSE
   IF p_resource_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     THEN RAISE EXCEPTION 'Invalid board identifier' USING ERRCODE='22023'; END IF;
   v_board_id:=p_resource_id::uuid;
   IF NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.id=v_board_id
     AND b.workspace_id=p_workspace_id AND b.status='active'
     AND b.trashed_at IS NULL AND b.archived_at IS NULL)
   THEN RAISE EXCEPTION 'Board outside active workspace' USING ERRCODE='42501'; END IF;
   SELECT role,updated_at INTO v_existing_role,v_existing_at
     FROM public.work_board_members WHERE board_id=v_board_id AND user_id=p_target_user_id FOR UPDATE;
   IF v_existing_role='owner' OR (p_enabled AND p_role NOT IN ('viewer','editor'))
      OR (NOT p_enabled AND p_role NOT IN ('viewer','editor'))
   THEN RAISE EXCEPTION 'Protected board owner or unsupported board role' USING ERRCODE='42501'; END IF;
   IF v_existing_at IS DISTINCT FROM p_expected_updated_at THEN
     RAISE EXCEPTION 'Stale board membership' USING ERRCODE='PT409'; END IF;
   IF NOT p_enabled AND v_existing_at IS NULL THEN
     RAISE EXCEPTION 'No board membership exists to revoke' USING ERRCODE='PT409'; END IF;
   v_previous:=CASE WHEN v_existing_at IS NULL THEN NULL ELSE
      jsonb_build_object('role',v_existing_role,'enabled',true) END;
   IF p_enabled THEN
      INSERT INTO public.work_board_members(board_id,user_id,role,added_by,updated_at)
       VALUES(v_board_id,p_target_user_id,p_role,v_actor,clock_timestamp())
       ON CONFLICT(board_id,user_id) DO UPDATE SET
         role=EXCLUDED.role,updated_at=clock_timestamp();
   ELSE
      DELETE FROM public.work_board_members WHERE board_id=v_board_id AND user_id=p_target_user_id;
   END IF;
   SELECT jsonb_build_object('role',role,'enabled',true,'updatedAt',updated_at),
      updated_at INTO v_current,v_existing_at FROM public.work_board_members
      WHERE board_id=v_board_id AND user_id=p_target_user_id;
 END IF;

 v_operation:=CASE WHEN p_enabled THEN 'assignment.assign' ELSE 'assignment.revoke' END;
 INSERT INTO public.apsyntra_role_change_requests(workspace_id,proposed_by,operation,payload,status)
 VALUES(p_workspace_id,v_actor,v_operation,jsonb_build_object(
   'targetUserId',p_target_user_id,'scope',p_scope,'resourceId',p_resource_id,
   'previous',v_previous,'result',v_current,'requestedRole',p_role),'applied')
 RETURNING id INTO v_change_id;
 -- Immutable trigger emits 'proposed' (receipt); this second event confirms application.
 INSERT INTO public.apsyntra_role_change_audit(change_id,workspace_id,actor_id,event,detail)
 VALUES(v_change_id,p_workspace_id,v_actor,'applied',
   jsonb_build_object('targetUserId',p_target_user_id,'scope',p_scope,
      'resourceId',p_resource_id,'before',v_previous,'after',v_current,
      'applied',true));

 RETURN jsonb_build_object('changeId',v_change_id,'workspaceId',p_workspace_id,
   'scope',p_scope,'resourceId',p_resource_id,'targetUserId',p_target_user_id,
   'before',v_previous,'after',v_current,'effective',true,
   'currentRevision',v_existing_at);
END
$function$


CREATE OR REPLACE FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_assignments jsonb;
BEGIN
  PERFORM public.apsyntra_role_require_scope(p_workspace_id);
  IF p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Auxiliary application access is owned by the Work Management workspace'
      USING ERRCODE='42501';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'userId',wm.user_id,
        'moduleId',app.module_id,
        'enabled',COALESCE(r.enabled,true),
        'updatedAt',r.updated_at,
        'source',CASE WHEN r.user_id IS NULL THEN 'inherited' ELSE 'explicit' END
      ) ORDER BY wm.user_id,app.module_id
    ),
    '[]'::jsonb
  )
  INTO v_assignments
  FROM public.workspace_members wm
  JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
  CROSS JOIN (VALUES (('fm1-ticketing'),('paseo-de-lomboy'),('chatroom'),('daily-department-activity'),('intracom'),('inventory'))) AS app(module_id)
  LEFT JOIN public.apsyntra_workspace_module_roles r
    ON r.workspace_id=wm.workspace_id
   AND r.user_id=wm.user_id
   AND r.module_id=app.module_id
  WHERE wm.workspace_id=p_workspace_id
    AND wm.active IS TRUE;

  RETURN jsonb_build_object(
    'contract','apsyntra-auxiliary-access-v1',
    'workspaceId',p_workspace_id,
    'assignments',v_assignments
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.apsyntra_auxiliary_access_set_v1(
  p_workspace_id uuid,
  p_target_user_id uuid,
  p_module_id text,
  p_enabled boolean,
  p_expected_updated_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
     OR p_module_id IS NULL
     OR p_module_id NOT IN ('fm1-ticketing','paseo-de-lomboy','chatroom','daily-department-activity','intracom','inventory')
     OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Invalid auxiliary application access request'
      USING ERRCODE='42501';
  END IF;

  v_result:=public.apsyntra_role_manage_user_access(
    p_workspace_id,p_target_user_id,'module',p_module_id,'access-only',
    p_enabled,p_expected_updated_at
  );

  IF COALESCE((v_result->>'effective')::boolean,false) IS NOT TRUE
     OR v_result->>'changeId' IS NULL
     OR v_result->>'currentRevision' IS NULL THEN
    RAISE EXCEPTION 'Authoritative auxiliary application access readback failed'
      USING ERRCODE='P0001';
  END IF;

  RETURN jsonb_build_object(
    'contract','apsyntra-auxiliary-access-change-v1',
    'workspaceId',p_workspace_id,
    'targetUserId',p_target_user_id,
    'moduleId',p_module_id,
    'enabled',p_enabled,
    'changed',true,
    'source','explicit',
    'updatedAt',v_result->>'currentRevision',
    'changeId',v_result->>'changeId'
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.apsyntra_auxiliary_access_my_v1()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid:=auth.uid();
  v_workspace uuid;
  v_access jsonb;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501';
  END IF;

  v_workspace:=public.current_workspace_id(v_actor);
  IF v_workspace IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
     OR NOT EXISTS(
       SELECT 1
       FROM public.workspace_members wm
       JOIN public.profiles p ON p.id=wm.user_id
       WHERE wm.workspace_id=v_workspace
         AND wm.user_id=v_actor
         AND wm.active IS TRUE
         AND p.status='active'
     ) THEN
    RETURN jsonb_build_object(
      'contract','apsyntra-auxiliary-access-self-v1',
      'workspaceId',v_workspace,
      'access',NULL
    );
  END IF;

  SELECT jsonb_object_agg(app.module_id,COALESCE(r.enabled,true))
  INTO v_access
  FROM (VALUES (('fm1-ticketing'),('paseo-de-lomboy'),('chatroom'),('daily-department-activity'),('intracom'),('inventory'))) AS app(module_id)
  LEFT JOIN public.apsyntra_workspace_module_roles r
    ON r.workspace_id=v_workspace
   AND r.user_id=v_actor
   AND r.module_id=app.module_id;

  RETURN jsonb_build_object(
    'contract','apsyntra-auxiliary-access-self-v1',
    'workspaceId',v_workspace,
    'access',v_access
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_my_v1() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_my_v1() TO authenticated;

COMMENT ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) IS
  'Returns inherited or explicit access-only assignments for the six Work Management auxiliary applications.';
COMMENT ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) IS
  'Writes access-only application membership through apsyntra_role_manage_user_access with CAS and audit.';
COMMENT ON FUNCTION public.apsyntra_auxiliary_access_my_v1() IS
  'Returns the signed-in user auxiliary application access projection for the current Work Management workspace.';

COMMIT;
