-- CP-NATIVE-ACCESS-SPLIT-02D: inactive source candidate only.
-- Apply only to a disposable database until exact production activation is approved.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

-- Existing CRM authority and existing Toolbox lock key. Role-only changes
-- never create a membership, toggle access, or update the global shadow row.
CREATE OR REPLACE FUNCTION public.apsyntra_role_toolbox_role_only_set(
 p_workspace_id uuid,p_target_user_id uuid,p_role text,p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $rpc$
DECLARE
 v_actor uuid:=auth.uid();
 v_member public.toolbox_issues_memberships%ROWTYPE;
 v_before jsonb;v_after jsonb;v_change_id uuid;
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 IF p_target_user_id IS NULL OR p_target_user_id=v_actor OR
    EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities WHERE user_id=p_target_user_id)
 THEN RAISE EXCEPTION 'Protected, self, or invalid role target' USING ERRCODE='42501'; END IF;
 IF p_role IS NULL OR p_role NOT IN ('admin','supervisor','employee','viewer')
 THEN RAISE EXCEPTION 'Unsupported Toolbox Issues role' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspace_members w JOIN public.profiles p ON p.id=w.user_id
    WHERE w.workspace_id=p_workspace_id AND w.user_id=p_target_user_id AND w.active AND p.status='active')
 THEN RAISE EXCEPTION 'Target outside active workspace' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_target_user_id::text||':module:toolbox-issues',0));
 SELECT * INTO v_member FROM public.toolbox_issues_memberships
 WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id FOR UPDATE;
 IF NOT FOUND OR v_member.updated_at IS DISTINCT FROM p_expected_updated_at
 THEN RAISE EXCEPTION 'Toolbox membership missing or stale' USING ERRCODE='PT409'; END IF;
 v_before:=jsonb_build_object('role',v_member.role,'enabled',v_member.enabled,'updatedAt',v_member.updated_at);
 IF v_member.role IS DISTINCT FROM p_role THEN
  UPDATE public.toolbox_issues_memberships SET role=p_role,assigned_by=v_actor,updated_at=clock_timestamp()
  WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id RETURNING * INTO v_member;
  v_after:=jsonb_build_object('role',v_member.role,'enabled',v_member.enabled,'updatedAt',v_member.updated_at);
  INSERT INTO public.toolbox_issues_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
  VALUES(p_workspace_id,'membership',p_target_user_id::text,v_actor,'role_changed',
   jsonb_build_object('role',p_role,'enabled',v_member.enabled,'authority','APSYNTRA','roleOnly',true));
  INSERT INTO public.apsyntra_role_change_requests(workspace_id,proposed_by,operation,payload,status)
  VALUES(p_workspace_id,v_actor,'assignment.assign',jsonb_build_object(
   'targetUserId',p_target_user_id,'scope','module','resourceId','toolbox-issues',
   'previous',v_before,'result',v_after,'requestedRole',p_role,'roleOnly',true),'applied')
  RETURNING id INTO v_change_id;
  INSERT INTO public.apsyntra_role_change_audit(change_id,workspace_id,actor_id,event,detail)
  VALUES(v_change_id,p_workspace_id,v_actor,'applied',jsonb_build_object(
   'targetUserId',p_target_user_id,'scope','module','resourceId','toolbox-issues',
   'before',v_before,'after',v_after,'roleOnly',true,'applied',true));
 ELSE v_after:=v_before;
 END IF;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'targetUserId',p_target_user_id,
  'scope','module','resourceId','toolbox-issues','effective',true,'before',v_before,
  'after',v_after,'currentRevision',v_member.updated_at,'changeId',v_change_id);
END $rpc$;
REVOKE ALL ON FUNCTION public.apsyntra_role_toolbox_role_only_set(uuid,uuid,text,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_role_toolbox_role_only_set(uuid,uuid,text,timestamptz)
 TO authenticated;

-- Preserve ordinary membership raw enabled/status on role-only edits.
-- Client-managed access-only operations reuse the existing domain administrator
-- AND board-manage checks; this does not replace the existing domain editor.
-- Ordinary first grants and ordinary access changes keep their existing RPC.
CREATE OR REPLACE FUNCTION public.apsyntra_role_fueltrans_separated_set(
 p_workspace_id uuid,p_target_user_id uuid,p_operation text,p_role text,
 p_enabled boolean,p_expected_updated_at timestamptz
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $rpc$
DECLARE
 v_actor uuid:=auth.uid();
 v_member public.fueltrans_memberships%ROWTYPE;
 v_before jsonb;v_after jsonb;v_change_id uuid;v_client_managed boolean;
 v_new_status text;v_changed boolean:=false;
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 IF p_target_user_id IS NULL OR p_target_user_id=v_actor OR
    EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities WHERE user_id=p_target_user_id)
 THEN RAISE EXCEPTION 'Invalid or protected FuelTrans role target' USING ERRCODE='42501'; END IF;
 IF p_operation IS NULL OR p_operation NOT IN ('role','access') OR
    (p_operation='role' AND (p_enabled IS NOT NULL OR p_role IS NULL OR p_role NOT IN
     ('admin','fueltrans','watchdog_employee','global_l1_support','local_l2_support','call_center_specialist','viewer'))) OR
    (p_operation='access' AND (p_role IS NOT NULL OR p_enabled IS NULL))
 THEN RAISE EXCEPTION 'Invalid separated FuelTrans mutation' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.workspace_members w JOIN public.profiles p ON p.id=w.user_id
    WHERE w.workspace_id=p_workspace_id AND w.user_id=p_target_user_id AND w.active AND p.status='active')
 THEN RAISE EXCEPTION 'User not active in selected workspace' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  p_workspace_id::text||':fueltrans:'||p_target_user_id::text,0));
 SELECT * INTO v_member FROM public.fueltrans_memberships
 WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id FOR UPDATE;
 IF NOT FOUND OR v_member.updated_at IS DISTINCT FROM p_expected_updated_at
 THEN RAISE EXCEPTION 'FuelTrans membership missing or stale' USING ERRCODE='PT409'; END IF;
 v_client_managed:=v_member.client_code IS NOT NULL OR v_member.role IN ('unioil','aramco','rephil','petron');
 v_before:=jsonb_build_object('role',v_member.role,'enabled',(v_member.enabled AND v_member.status='active'),
  'rawEnabled',v_member.enabled,'status',v_member.status,'clientCode',v_member.client_code,'updatedAt',v_member.updated_at);
 IF p_operation='role' THEN
  IF v_client_managed THEN
   RAISE EXCEPTION 'Client-scoped role changes use the existing FuelTrans domain editor' USING ERRCODE='42501';
  END IF;
  IF v_member.role IS DISTINCT FROM p_role THEN
   UPDATE public.fueltrans_memberships SET role=p_role,assigned_by=v_actor,updated_at=clock_timestamp()
   WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id RETURNING * INTO v_member;
   v_changed:=true;
  END IF;
 ELSE
  IF NOT v_client_managed THEN
   RAISE EXCEPTION 'Ordinary access changes use the existing FuelTrans workspace setter' USING ERRCODE='22023';
  END IF;
  IF private.fueltrans_current_role(p_workspace_id) IS DISTINCT FROM 'admin' OR
     private.fueltrans_crm_access(p_workspace_id,'manage') IS DISTINCT FROM true
  THEN RAISE EXCEPTION 'Existing FuelTrans domain administration required' USING ERRCODE='42501'; END IF;
  -- Pending and suspended are domain lifecycle states, not central access toggles.
  -- Retain them; the existing domain administrator can resolve them explicitly.
  IF p_enabled AND v_member.status IN ('pending','suspended')
  THEN RAISE EXCEPTION 'Resolve FuelTrans membership status in its existing domain workflow first' USING ERRCODE='PT409'; END IF;
  IF (v_member.enabled AND v_member.status='active') IS DISTINCT FROM p_enabled THEN
   v_new_status:=CASE WHEN p_enabled THEN 'active' ELSE 'inactive' END;
   UPDATE public.fueltrans_memberships SET enabled=p_enabled,status=v_new_status,
    assigned_by=v_actor,updated_at=clock_timestamp()
   WHERE workspace_id=p_workspace_id AND user_id=p_target_user_id RETURNING * INTO v_member;
   v_changed:=true;
  END IF;
 END IF;
 v_after:=jsonb_build_object('role',v_member.role,'enabled',(v_member.enabled AND v_member.status='active'),
  'rawEnabled',v_member.enabled,'status',v_member.status,'clientCode',v_member.client_code,'updatedAt',v_member.updated_at);
 IF v_changed THEN
  INSERT INTO public.apsyntra_role_change_requests(workspace_id,proposed_by,operation,payload,status)
  VALUES(p_workspace_id,v_actor,
   CASE WHEN p_operation='access' AND NOT p_enabled THEN 'assignment.revoke' ELSE 'assignment.assign' END,
   jsonb_build_object('targetUserId',p_target_user_id,'scope','module','resourceId','fueltrans',
    'source','fueltrans_memberships','previous',v_before,'result',v_after,'operationKind',p_operation),'applied')
  RETURNING id INTO v_change_id;
  INSERT INTO public.apsyntra_role_change_audit(change_id,workspace_id,actor_id,event,detail)
  VALUES(v_change_id,p_workspace_id,v_actor,'applied',jsonb_build_object(
   'targetUserId',p_target_user_id,'scope','module','resourceId','fueltrans',
   'source','fueltrans_memberships','before',v_before,'after',v_after,'operationKind',p_operation,'applied',true));
 END IF;
 RETURN jsonb_build_object('workspaceId',p_workspace_id,'targetUserId',p_target_user_id,
  'scope','module','resourceId','fueltrans','effective',true,'before',v_before,
  'after',v_after,'currentRevision',v_member.updated_at,'changeId',v_change_id);
END $rpc$;
REVOKE ALL ON FUNCTION public.apsyntra_role_fueltrans_separated_set(uuid,uuid,text,text,boolean,timestamptz)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.apsyntra_role_fueltrans_separated_set(uuid,uuid,text,text,boolean,timestamptz)
 TO authenticated;
-- Advertise the exact candidate contract through the existing signed snapshots.
-- Preserve both old contract identifiers and their existing fields for old clients.
DO $snapshot_patch$
DECLARE v_source text;v_new text;v_anchor text;
BEGIN
 v_source:=pg_get_functiondef('public.apsyntra_role_user_management_snapshot(uuid)'::regprocedure);
 v_anchor:=$anchor$'workspaceId',p_workspace_id,'adminVerified',true,$anchor$;
 IF position(v_anchor IN v_source)=0 OR position('nativeRoleOnlyContract' IN v_source)>0
 THEN RAISE EXCEPTION 'Unexpected central membership snapshot definition' USING ERRCODE='55000'; END IF;
 v_new:=replace(v_source,v_anchor,v_anchor||
  $fields$'nativeRoleOnlyContract','cp-native-access-split-02d-v1',$fields$);
 EXECUTE v_new;
 v_source:=pg_get_functiondef('public.apsyntra_role_fueltrans_workspace_snapshot(uuid)'::regprocedure);
 v_anchor:=$anchor$'workspaceId',p_workspace_id,'contract','cp-urm-fueltrans-workspace-v1',$anchor$;
 IF position(v_anchor IN v_source)=0 OR position('separatedContract' IN v_source)>0
 THEN RAISE EXCEPTION 'Unexpected FuelTrans membership snapshot definition' USING ERRCODE='55000'; END IF;
 v_new:=replace(v_source,v_anchor,v_anchor||$fields$
  'separatedContract','cp-native-access-split-02d-v1',
  'clientAccessAvailable',coalesce(private.fueltrans_current_role(p_workspace_id)='admin'
   AND private.fueltrans_crm_access(p_workspace_id,'manage'),false),$fields$);
 v_anchor:=$anchor$'enabled',(m.enabled AND m.status='active'),$anchor$;
 IF position(v_anchor IN v_new)=0 THEN
  RAISE EXCEPTION 'Unexpected FuelTrans enabled projection' USING ERRCODE='55000'; END IF;
 v_new:=replace(v_new,v_anchor,v_anchor||$fields$'rawEnabled',m.enabled,$fields$);
 EXECUTE v_new;
END $snapshot_patch$;
COMMIT;
