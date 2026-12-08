-- Unapplied candidate. No identity enrollment, role seeds or production grants.
BEGIN;
ALTER TABLE project_leads.crm_membership ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0);
CREATE TABLE project_leads.membership_audit (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 actor_crm_id uuid NOT NULL,
 target_crm_id uuid NOT NULL,
 project_user_id uuid NOT NULL REFERENCES project_leads.users(id),
 operation text NOT NULL CHECK(operation IN ('access','role')),
 before_state jsonb NOT NULL,
 after_state jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE project_leads.membership_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON project_leads.membership_audit FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION project_leads.require_access_admin(w uuid) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(private.wm_board_config_session_active(),false) THEN
  RAISE EXCEPTION 'Signed CRM session required' USING ERRCODE='28000';
 END IF;
 IF w IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
  RAISE EXCEPTION 'Invalid workspace' USING ERRCODE='42501';
 END IF;
 PERFORM public.apsyntra_role_require_scope(w);
END $$;

CREATE FUNCTION project_leads.membership_rows(w uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('userId',m.crm_user_id,'projectUserId',m.project_user_id,
  'name',u.name,'role',r.key,'enabled',m.enabled,'revision',m.revision) ORDER BY u.name,m.crm_user_id),'[]'::jsonb)
 FROM project_leads.crm_membership m JOIN project_leads.users u ON u.id=m.project_user_id
 JOIN project_leads.roles r ON r.id=u."roleId"
 WHERE m.workspace_id=w AND u.status='ACTIVE' AND u."archivedAt" IS NULL AND r."isActive" AND r."archivedAt" IS NULL
 AND r.key IN ('admin','sales_estimator','engineer','viewer')
 AND EXISTS(SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id
 WHERE wm.workspace_id=w AND wm.user_id=m.crm_user_id AND wm.active AND p.status='active')
$$;
CREATE FUNCTION project_leads.access_snapshot(w uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM project_leads.require_access_admin(w);
 RETURN jsonb_build_object('contract','project-leads-access-v1','workspaceId',w,'actorCrmId',auth.uid(),'assignments',project_leads.membership_rows(w));
END $$;
CREATE FUNCTION project_leads.role_snapshot(w uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF c->'actor'->>'role'<>'admin' THEN RAISE EXCEPTION 'Project Leads Admin required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('contract','project-leads-role-v1','workspaceId',w,'actorCrmId',auth.uid(),'assignments',project_leads.membership_rows(w));
END $$;

-- Lock the mapped membership and authoritative local user together. Changes
-- share a revision even when they update different fields.
CREATE FUNCTION project_leads.change_membership(w uuid,target uuid,operation text,new_enabled boolean,new_role text,expected integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE m record; role_id uuid; old_state jsonb; new_state jsonb;
BEGIN
 IF expected IS NULL OR expected<1 OR target IS NULL OR target=auth.uid() THEN
  RAISE EXCEPTION 'Invalid membership change' USING ERRCODE='22023';
 END IF;
 SELECT x.project_user_id,x.enabled,x.revision,r.key AS role INTO m
 FROM project_leads.crm_membership x JOIN project_leads.users u ON u.id=x.project_user_id
 JOIN project_leads.roles r ON r.id=u."roleId"
 WHERE x.workspace_id=w AND x.crm_user_id=target AND u.status='ACTIVE' AND u."archivedAt" IS NULL
 AND r."isActive" AND r."archivedAt" IS NULL AND r.key IN ('admin','sales_estimator','engineer','viewer')
 AND EXISTS(SELECT 1 FROM public.workspace_members wm JOIN public.profiles p ON p.id=wm.user_id
 WHERE wm.workspace_id=w AND wm.user_id=target AND wm.active AND p.status='active')
 FOR UPDATE OF x,u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Explicit active identity mapping required' USING ERRCODE='42501'; END IF;
 IF m.revision<>expected THEN RAISE EXCEPTION 'Membership changed; refresh before editing' USING ERRCODE='PT409'; END IF;
 old_state:=jsonb_build_object('role',m.role,'enabled',m.enabled,'revision',m.revision);
 IF operation='access' THEN
  IF new_enabled IS NULL OR new_role IS NOT NULL THEN RAISE EXCEPTION 'Invalid access mutation' USING ERRCODE='22023'; END IF;
  IF m.enabled IS DISTINCT FROM new_enabled THEN
   UPDATE project_leads.crm_membership SET enabled=new_enabled,revision=revision+1 WHERE workspace_id=w AND crm_user_id=target;
   m.enabled:=new_enabled; m.revision:=m.revision+1;
  END IF;
 ELSIF operation='role' THEN
  IF new_enabled IS NOT NULL OR new_role IS NULL OR new_role NOT IN ('admin','sales_estimator','engineer','viewer') THEN RAISE EXCEPTION 'Unsupported role' USING ERRCODE='22023'; END IF;
  SELECT id INTO role_id FROM project_leads.roles WHERE key=new_role AND "isActive" AND "archivedAt" IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Role unavailable' USING ERRCODE='22023'; END IF;
  IF m.role<>new_role THEN
   UPDATE project_leads.users SET "roleId"=role_id,"updatedAt"=clock_timestamp(),version=version+1 WHERE id=m.project_user_id;
   UPDATE project_leads.crm_membership SET revision=revision+1 WHERE workspace_id=w AND crm_user_id=target;
   m.role:=new_role; m.revision:=m.revision+1;
  END IF;
 ELSE RAISE EXCEPTION 'Unsupported operation' USING ERRCODE='22023';
 END IF;
 new_state:=jsonb_build_object('role',m.role,'enabled',m.enabled,'revision',m.revision);
 IF new_state IS DISTINCT FROM old_state THEN
  INSERT INTO project_leads.membership_audit(workspace_id,actor_crm_id,target_crm_id,project_user_id,operation,before_state,after_state)
  VALUES(w,auth.uid(),target,m.project_user_id,operation,old_state,new_state);
 END IF;
 RETURN new_state||jsonb_build_object('contract','project-leads-membership-change-v1','workspaceId',w,'userId',target,'projectUserId',m.project_user_id);
END $$;
CREATE FUNCTION project_leads.set_access(w uuid,target uuid,enabled boolean,expected integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM project_leads.require_access_admin(w);
 RETURN project_leads.change_membership(w,target,'access',enabled,NULL,expected);
END $$;
CREATE FUNCTION project_leads.set_role(w uuid,target uuid,role_key text,expected integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF c->'actor'->>'role'<>'admin' THEN RAISE EXCEPTION 'Project Leads Admin required' USING ERRCODE='42501'; END IF;
 RETURN project_leads.change_membership(w,target,'role',NULL,role_key,expected);
END $$;

CREATE FUNCTION public.project_leads_access_snapshot_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.access_snapshot(p_workspace_id) $$;
CREATE FUNCTION public.project_leads_set_access_v1(p_workspace_id uuid,p_target_user_id uuid,p_enabled boolean,p_expected_revision integer) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.set_access(p_workspace_id,p_target_user_id,p_enabled,p_expected_revision) $$;
CREATE FUNCTION public.project_leads_role_snapshot_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.role_snapshot(p_workspace_id) $$;
CREATE FUNCTION public.project_leads_set_role_v1(p_workspace_id uuid,p_target_user_id uuid,p_role text,p_expected_revision integer) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT project_leads.set_role(p_workspace_id,p_target_user_id,p_role,p_expected_revision) $$;
REVOKE ALL ON FUNCTION project_leads.require_access_admin(uuid),project_leads.membership_rows(uuid),project_leads.change_membership(uuid,uuid,text,boolean,text,integer) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION project_leads.access_snapshot(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.access_snapshot(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_access_snapshot_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_access_snapshot_v1(uuid) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.set_access(uuid,uuid,boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.set_access(uuid,uuid,boolean,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_set_access_v1(uuid,uuid,boolean,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_set_access_v1(uuid,uuid,boolean,integer) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.role_snapshot(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.role_snapshot(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_role_snapshot_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_role_snapshot_v1(uuid) TO authenticated;
REVOKE ALL ON FUNCTION project_leads.set_role(uuid,uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.set_role(uuid,uuid,text,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.project_leads_set_role_v1(uuid,uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_set_role_v1(uuid,uuid,text,integer) TO authenticated;
COMMIT;
