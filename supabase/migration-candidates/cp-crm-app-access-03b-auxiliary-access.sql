-- CP-CRM-APP-ACCESS-03B: INACTIVE candidate. Qualify before registering or applying.
-- Reuse the existing scoped assignment table, with access-only markers kept out
-- of operational-role projections. Absence inherits existing application entry.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';

ALTER TABLE public.apsyntra_workspace_module_roles
 DROP CONSTRAINT apsyntra_workspace_module_roles_module_id_check,
 ADD CONSTRAINT apsyntra_workspace_module_roles_module_id_check CHECK (
  module_id IN ('time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims')
  OR (module_id IN ('fm1-ticketing','chatroom','daily-department-activity','intracom','inventory')
      AND role='access-only')
 );

CREATE FUNCTION private.apsyntra_auxiliary_application_keys()
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path='' AS $fn$
 SELECT ARRAY['fm1-ticketing','chatroom','daily-department-activity','intracom','inventory']::text[];
$fn$;

-- This is an entry flag, not a domain role or an authentication substitute.
CREATE FUNCTION private.apsyntra_auxiliary_access_enabled(w uuid,u uuid,k text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT CASE
  WHEN k=ANY(private.apsyntra_auxiliary_application_keys()) THEN
   coalesce((SELECT a.enabled FROM public.apsyntra_workspace_module_roles a
    WHERE a.workspace_id=w AND a.user_id=u AND a.module_id=k AND a.role='access-only'),true)
  ELSE false END;
$fn$;

CREATE FUNCTION private.apsyntra_auxiliary_require_access(w uuid,u uuid,k text)
RETURNS void LANGUAGE plpgsql STABLE SET search_path='' AS $fn$
BEGIN
 -- Preserve existing service behavior outside the canonical application workspace.
 -- Each caller has already established its own signed domain actor.
 IF w='00000000-0000-4000-8000-000000000001'::uuid
  AND NOT private.apsyntra_auxiliary_access_enabled(w,u,k) THEN
  RAISE EXCEPTION 'Application access is disabled' USING ERRCODE='42501';
 END IF;
END;
$fn$;

CREATE FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 IF p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
  RAISE EXCEPTION 'Application workspace unavailable' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('contract','apsyntra-auxiliary-access-v1','workspaceId',p_workspace_id,
  'assignments',coalesce((
   SELECT jsonb_agg(jsonb_build_object('userId',m.user_id,'moduleId',k.module_id,
     'enabled',coalesce(a.enabled,true),'updatedAt',a.updated_at,
     'source',CASE WHEN a.user_id IS NULL THEN 'inherited' ELSE 'explicit' END)
     ORDER BY m.user_id,k.module_id)
   FROM public.workspace_members m
   JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
   CROSS JOIN unnest(private.apsyntra_auxiliary_application_keys()) AS k(module_id)
   LEFT JOIN public.apsyntra_workspace_module_roles a
    ON a.workspace_id=m.workspace_id AND a.user_id=m.user_id AND a.module_id=k.module_id
     AND a.role='access-only'
   WHERE m.workspace_id=p_workspace_id AND m.active IS TRUE
  ),'[]'::jsonb));
END;
$fn$;

CREATE FUNCTION public.apsyntra_auxiliary_access_my_v1(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $fn$
DECLARE u uuid:=auth.uid();
BEGIN
 IF u IS NULL OR p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
  OR public.current_workspace_id(u) IS DISTINCT FROM p_workspace_id
  OR NOT coalesce(private.wm_board_config_session_active(),false)
  OR NOT EXISTS(SELECT 1 FROM public.workspace_members m
    JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
    WHERE m.workspace_id=p_workspace_id AND m.user_id=u AND m.active IS TRUE)
 THEN RAISE EXCEPTION 'Signed application workspace unavailable' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('contract','apsyntra-auxiliary-access-my-v1',
  'workspaceId',p_workspace_id,'userId',u,'applications',(
   SELECT jsonb_object_agg(k,private.apsyntra_auxiliary_access_enabled(p_workspace_id,u,k))
   FROM unnest(private.apsyntra_auxiliary_application_keys()) AS keys(k)
  ));
END;
$fn$;

CREATE FUNCTION public.apsyntra_auxiliary_access_set_v1(
 p_workspace_id uuid,p_target_user_id uuid,p_module_id text,p_enabled boolean,
 p_expected_updated_at timestamptz DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 actor uuid:=auth.uid();
 prior public.apsyntra_workspace_module_roles%rowtype;
 saved public.apsyntra_workspace_module_roles%rowtype;
 change_id uuid;
 changed boolean;
 before_enabled boolean;
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 IF p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
  OR p_target_user_id IS NULL OR p_target_user_id=actor
  OR EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities b
      WHERE b.user_id=p_target_user_id)
  OR NOT EXISTS(SELECT 1 FROM public.workspace_members m
      JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
      WHERE m.workspace_id=p_workspace_id AND m.user_id=p_target_user_id AND m.active IS TRUE)
 THEN RAISE EXCEPTION 'Invalid application access target' USING ERRCODE='42501'; END IF;
 IF p_module_id IS NULL OR NOT (p_module_id=ANY(private.apsyntra_auxiliary_application_keys()))
  OR p_enabled IS NULL THEN
  RAISE EXCEPTION 'Unsupported application access request' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(
  p_workspace_id::text||':'||p_target_user_id::text||':'||p_module_id,0));
 SELECT * INTO prior FROM public.apsyntra_workspace_module_roles
  WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id AND module_id=p_module_id
  FOR UPDATE;
 IF prior.updated_at IS DISTINCT FROM p_expected_updated_at THEN
  RAISE EXCEPTION 'Application access changed; refresh before retrying' USING ERRCODE='PT409';
 END IF;
 before_enabled:=coalesce(prior.enabled,true);
 changed:=before_enabled IS DISTINCT FROM p_enabled;
 IF changed THEN
  INSERT INTO public.apsyntra_workspace_module_roles(
    workspace_id,user_id,module_id,role,enabled,assigned_by,updated_at)
  VALUES(p_workspace_id,p_target_user_id,p_module_id,'access-only',p_enabled,actor,clock_timestamp())
  ON CONFLICT(workspace_id,user_id,module_id) DO UPDATE
   SET enabled=EXCLUDED.enabled,assigned_by=EXCLUDED.assigned_by,updated_at=clock_timestamp()
  RETURNING * INTO saved;
  INSERT INTO public.apsyntra_role_change_requests(workspace_id,proposed_by,operation,payload,status)
  VALUES(p_workspace_id,actor,CASE WHEN p_enabled THEN 'assignment.assign' ELSE 'assignment.revoke' END,
   jsonb_build_object('targetUserId',p_target_user_id,'scope','module','resourceId',p_module_id,
     'previousEnabled',before_enabled,'enabled',p_enabled,'source','workspace_application_access'),'applied')
  RETURNING id INTO change_id;
  INSERT INTO public.apsyntra_role_change_audit(change_id,workspace_id,actor_id,event,detail)
  VALUES(change_id,p_workspace_id,actor,'applied',jsonb_build_object('targetUserId',p_target_user_id,
   'scope','module','resourceId',p_module_id,'beforeEnabled',before_enabled,'enabled',p_enabled,
   'source','workspace_application_access'));
 ELSE
  saved:=prior;
 END IF;
 RETURN jsonb_build_object('contract','apsyntra-auxiliary-access-change-v1',
  'workspaceId',p_workspace_id,'targetUserId',p_target_user_id,'moduleId',p_module_id,
  'enabled',p_enabled,'updatedAt',saved.updated_at,'changed',changed,
  'source',CASE WHEN saved.user_id IS NULL THEN 'inherited' ELSE 'explicit' END,
  'changeId',change_id);
END;
$fn$;

-- Preserve exact existing function bodies, owners and ACLs apart from the
-- application-specific call or projection filter. Abort on source drift.
DO $patch$
DECLARE item record; source text; revised text; matches integer;
BEGIN
 FOR item IN SELECT * FROM (VALUES
  ('public.apsyntra_role_scoped_six_snapshot(uuid)',
   'WHERE s.workspace_id=p_workspace_id',
   'WHERE s.workspace_id=p_workspace_id AND NOT (s.module_id=ANY(private.apsyntra_auxiliary_application_keys()))',1),
  ('public.wm_auth_access_context()',
   'and scoped.workspace_id=v_workspace',
   'and scoped.workspace_id=v_workspace AND NOT (scoped.module_id=ANY(private.apsyntra_auxiliary_application_keys()))',1),
  ('public.apsyntra_scoped_module_role(text,uuid,uuid)',
   'AND s.module_id=p_module_id',
   'AND s.module_id=p_module_id AND NOT (s.module_id=ANY(private.apsyntra_auxiliary_application_keys()))',2),
  ('private.fm1_assert_workspace(uuid)',
   '  RETURN v_actor;',
   E'  PERFORM private.apsyntra_auxiliary_require_access(p_workspace_id,v_actor,''fm1-ticketing'');\n  RETURN v_actor;',1),
  ('private.chatroom_actor(uuid)',
   '  RETURN actor;',
   E'  PERFORM private.apsyntra_auxiliary_require_access(p_workspace,actor,''chatroom'');\n  RETURN actor;',1),
  ('inventory.require_workspace(uuid)',
   '  RETURN actor;',
   E'  PERFORM private.apsyntra_auxiliary_require_access(p_workspace_id,actor,''inventory'');\n  RETURN actor;',1),
  ('intracom.require_actor(uuid)',
   ' return u;',
   E' perform private.apsyntra_auxiliary_require_access(w,u,''intracom'');\n return u;',1),
  ('dda.signed_snapshot(uuid)',
   '  perform dda.require_actor(p_workspace_id);',
   '  perform private.apsyntra_auxiliary_require_access(p_workspace_id,dda.require_actor(p_workspace_id),''daily-department-activity'');',1),
  ('dda.signed_submit(uuid,uuid,bigint,text,jsonb)',
   '  return dda.submit(p_workspace_id,v_actor,p_request_id,p_expected_revision,p_action,p_record);',
   E'  perform private.apsyntra_auxiliary_require_access(p_workspace_id,v_actor,''daily-department-activity'');\n  return dda.submit(p_workspace_id,v_actor,p_request_id,p_expected_revision,p_action,p_record);',1)
 ) AS x(signature,anchor,replacement,expected)
 LOOP
  source:=pg_get_functiondef(item.signature::regprocedure);
  matches:=(length(source)-length(replace(source,item.anchor,'')))/length(item.anchor);
  IF matches<>item.expected OR strpos(source,'private.apsyntra_auxiliary_')>0 THEN
   RAISE EXCEPTION 'Application access source drift: %',item.signature USING ERRCODE='55000';
  END IF;
  revised:=replace(source,item.anchor,item.replacement);
  EXECUTE revised;
 END LOOP;
END;
$patch$;

REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_application_keys() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_access_enabled(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_require_access(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_my_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_my_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) TO authenticated;
COMMIT;
