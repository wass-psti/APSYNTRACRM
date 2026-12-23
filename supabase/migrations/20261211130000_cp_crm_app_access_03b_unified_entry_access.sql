-- CP-CRM-APP-ACCESS-03B: unified application-entry access management.
-- Reuse the existing scoped assignment table, with access-only markers kept out
-- of operational-role projections. Absence inherits existing application entry.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';

ALTER TABLE public.apsyntra_workspace_module_roles
 DROP CONSTRAINT apsyntra_workspace_module_roles_module_id_check,
 ADD CONSTRAINT apsyntra_workspace_module_roles_module_id_check CHECK (
  module_id IN ('time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims')
  OR (module_id IN ('fm1-ticketing','chatroom','daily-department-activity','intracom','inventory','paseo-de-lomboy')
      AND role='access-only')
 );

CREATE FUNCTION private.apsyntra_auxiliary_application_keys()
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path='' AS $fn$
 SELECT ARRAY['fm1-ticketing','chatroom','daily-department-activity','intracom','inventory','paseo-de-lomboy']::text[];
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

CREATE FUNCTION private.apsyntra_auxiliary_access_map(w uuid,u uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $fn$
 SELECT jsonb_object_agg(k,private.apsyntra_auxiliary_access_enabled(w,u,k))
 FROM unnest(private.apsyntra_auxiliary_application_keys()) AS keys(k);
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
  'workspaceId',p_workspace_id,'userId',u,'applications',private.apsyntra_auxiliary_access_map(p_workspace_id,u));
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
 -- Match the existing central module-role writer lock key.
 PERFORM pg_advisory_xact_lock(hashtextextended(
  p_target_user_id::text||':module:'||p_module_id,0));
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
  ('public.wm_auth_access_context()',
   '''assignments'', v_assignments,',
   E'''assignments'', v_assignments,\n    ''auxiliary_application_access'', CASE WHEN v_workspace=''00000000-0000-4000-8000-000000000001''::uuid THEN private.apsyntra_auxiliary_access_map(v_workspace,v_actor) ELSE NULL END,',1),
  ('public.wm_auth_access_context()',
   E'  into v_assignments, v_revision\n  from assignments a;',
   E'  into v_assignments, v_revision\n  from assignments a;\n\n  SELECT greatest(v_revision, max(scoped.updated_at))\n  INTO v_revision\n  FROM public.apsyntra_workspace_module_roles scoped\n  WHERE scoped.user_id=v_actor\n    AND scoped.workspace_id=v_workspace\n    AND scoped.module_id=ANY(private.apsyntra_auxiliary_application_keys());',1),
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
  IF matches<>item.expected OR strpos(source,item.replacement)>0 THEN
   RAISE EXCEPTION 'Application access source drift: %',item.signature USING ERRCODE='55000';
  END IF;
  revised:=replace(source,item.anchor,item.replacement);
  EXECUTE revised;
 END LOOP;
END;
$patch$;

-- Signed CRM entry only. The public guest portal and independent venue
-- administrator service keep their existing routes and grants.
CREATE FUNCTION public.paseo_crm_entry_v1(
 p_workspace_id uuid,p_query text DEFAULT '',
 p_before_created_at timestamptz DEFAULT NULL,p_before_id uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
DECLARE
 u uuid:=auth.uid();
 args jsonb;
 admin_check jsonb;
 courts jsonb;
 page jsonb;
 projection jsonb;
BEGIN
 PERFORM public.apsyntra_auxiliary_access_my_v1(p_workspace_id);
 PERFORM private.apsyntra_auxiliary_require_access(p_workspace_id,u,'paseo-de-lomboy');
 IF length(trim(coalesce(p_query,'')))>120 OR
  (p_before_created_at IS NULL)<>(p_before_id IS NULL) THEN
  RAISE EXCEPTION 'Invalid Paseo page request' USING ERRCODE='22023';
 END IF;
 args:=jsonb_build_object('actorId',u);
 admin_check:=public.pdl_backend_v1('admin_check',args);
 IF admin_check->'allowed' IS DISTINCT FROM 'true'::jsonb THEN
  -- Ordinary app access provides the public booking entry only.
  RETURN jsonb_build_object('contract','paseo-crm-entry-v1','workspaceId',p_workspace_id,
    'userId',u,'status','GUEST');
 END IF;
 courts:=public.pdl_backend_v1('admin_courts',args);
 page:=public.pdl_admin_lifecycle_v1('page',args||jsonb_build_object(
  'q',trim(coalesce(p_query,'')),'limit',25,'beforeCreatedAt',p_before_created_at,'beforeId',p_before_id));
 IF jsonb_typeof(courts->'courts') IS DISTINCT FROM 'array'
  OR jsonb_typeof(page->'reservations') IS DISTINCT FROM 'array'
  OR courts ? 'error' OR page ? 'error' THEN
  RAISE EXCEPTION 'Paseo management projection unavailable' USING ERRCODE='42501';
 END IF;
 -- Return only the fields consumed by the existing native CRM read view.
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r->>'id','name',r->>'full_name',
   'bookingStatus',r->>'booking_status','paymentStatus',r->>'payment_status') ORDER BY ord),'[]'::jsonb)
 INTO projection
 FROM jsonb_array_elements(page->'reservations') WITH ORDINALITY AS rows(r,ord);
 RETURN jsonb_build_object('contract','paseo-crm-entry-v1','workspaceId',p_workspace_id,
  'userId',u,'status','VERIFIED','courtCount',jsonb_array_length(courts->'courts'),
  'enabledCourtCount',(SELECT count(*) FROM jsonb_array_elements(courts->'courts') c WHERE c->'enabled'='true'::jsonb),
  'nextCursor',page->'nextCursor','reservations',projection);
END;
$fn$;
REVOKE ALL ON FUNCTION public.paseo_crm_entry_v1(uuid,text,timestamptz,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.paseo_crm_entry_v1(uuid,text,timestamptz,uuid) TO authenticated;

REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_application_keys() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_access_enabled(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_access_map(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.apsyntra_auxiliary_require_access(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_my_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_snapshot_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_my_v1(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_auxiliary_access_set_v1(uuid,uuid,text,boolean,timestamptz) TO authenticated;
COMMIT;
