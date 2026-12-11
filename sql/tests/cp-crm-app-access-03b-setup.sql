\set ON_ERROR_STOP on
-- Disposable contract fixture. Guard bodies and projection anchors match the
-- inspected production definitions; identity and operational data are synthetic.
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE SCHEMA agt;
CREATE SCHEMA dda;
CREATE SCHEMA inventory;
CREATE SCHEMA intracom;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.workspace_members(
 workspace_id uuid NOT NULL,user_id uuid NOT NULL,active boolean NOT NULL,
 PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.apsyntra_role_bootstrap_identities(user_id uuid PRIMARY KEY);
CREATE TABLE public.module_role_assignments(user_id uuid,module_id text,role text,enabled boolean,PRIMARY KEY(user_id,module_id));
CREATE TABLE public.apsyntra_workspace_module_roles(
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 module_id text NOT NULL CHECK(module_id IN
 ('time-tracker','fueltrack-plus','tradelink','order-intake','employee-eval','aps-aims')),
 role text NOT NULL,enabled boolean NOT NULL DEFAULT true,assigned_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,user_id,module_id)
);
ALTER TABLE public.apsyntra_workspace_module_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.apsyntra_workspace_module_roles FROM PUBLIC,anon,authenticated;
CREATE TABLE public.apsyntra_role_change_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid,proposed_by uuid,
 operation text,payload jsonb,status text);
CREATE TABLE public.apsyntra_role_change_audit(change_id uuid,workspace_id uuid,actor_id uuid,event text,detail jsonb);
CREATE TABLE agt.workspace(id uuid PRIMARY KEY);
CREATE TABLE private.domain_memberships(user_id uuid,domain text,role text,PRIMARY KEY(user_id,domain));

CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.actor',true),'')::uuid
$$;
CREATE FUNCTION public.current_workspace_id(p_user_id uuid DEFAULT auth.uid())
RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('test.workspace',true),'')::uuid
$$;
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT auth.uid() IS NOT NULL AND current_setting('test.revoked',true) IS DISTINCT FROM 'true'
$$;
CREATE FUNCTION public.apsyntra_role_require_scope(p_workspace_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS DISTINCT FROM 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid OR
    public.current_workspace_id(auth.uid()) IS DISTINCT FROM p_workspace_id
 THEN RAISE EXCEPTION 'Workspace admin denied' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION public.apsyntra_scoped_module_role(p_module_id text,p_user_id uuid,p_workspace_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN EXISTS (
   SELECT 1 FROM public.apsyntra_workspace_module_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id
     AND s.module_id=p_module_id
  ) THEN (
   SELECT CASE WHEN s.enabled THEN s.role ELSE NULL END
   FROM public.apsyntra_workspace_module_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id
     AND s.module_id=p_module_id
  ) ELSE (SELECT role FROM public.module_role_assignments
    WHERE module_id=p_module_id AND user_id=p_user_id AND enabled)
 END;
$$;
CREATE FUNCTION public.apsyntra_role_scoped_six_snapshot(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 RETURN jsonb_build_object('contract','cp-urm-scoped-six-v1','workspaceId',p_workspace_id,'assignments',coalesce((
  SELECT jsonb_agg(jsonb_build_object('userId',s.user_id,'moduleId',s.module_id,'role',s.role,'enabled',s.enabled,'updatedAt',s.updated_at))
  FROM public.apsyntra_workspace_module_roles s
  JOIN public.workspace_members wm ON wm.workspace_id=s.workspace_id AND wm.user_id=s.user_id AND wm.active
  JOIN public.profiles p ON p.id=s.user_id AND p.status='active'
  WHERE s.workspace_id=p_workspace_id
 ),'[]'::jsonb));
END $$;
CREATE FUNCTION public.wm_auth_access_context() RETURNS jsonb LANGUAGE plpgsql
STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=auth.uid();v_workspace uuid:=public.current_workspace_id(auth.uid());
BEGIN
 RETURN jsonb_build_object('assignments',coalesce((
  SELECT jsonb_agg(jsonb_build_object('module_id',scoped.module_id,'role',scoped.role))
  FROM public.apsyntra_workspace_module_roles scoped
  WHERE scoped.user_id=v_actor
      and scoped.workspace_id=v_workspace
 ),'[]'::jsonb));
END $$;

CREATE FUNCTION private.fm1_assert_workspace(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v_actor uuid:=auth.uid();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'A signed APSYNTRA CRM session is required' USING ERRCODE='28000';
  END IF;
  IF public.current_workspace_id(v_actor) IS DISTINCT FROM p_workspace_id THEN
    RAISE EXCEPTION 'The FM1 request does not match the active CRM workspace' USING ERRCODE='42501';
  END IF;
  RETURN v_actor;
END $$;
CREATE FUNCTION dda.require_actor(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not coalesce(private.wm_board_config_session_active(),false) then
    raise exception 'A signed CRM session is required' using errcode='28000';
  end if;
  if p_workspace_id is null or public.current_workspace_id(v_actor) is distinct from p_workspace_id then
    raise exception 'DDA requires the active CRM workspace' using errcode='42501';
  end if;
  if not exists(select 1 from agt.workspace w where w.id=p_workspace_id) then
    raise exception 'DDA workspace unavailable' using errcode='42501';
  end if;
  return v_actor;
end $$;
CREATE FUNCTION dda.snapshot(uuid) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{"fixture":true}'::jsonb $$;
CREATE FUNCTION dda.submit(uuid,uuid,uuid,bigint,text,jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{"fixture":true}'::jsonb $$;
CREATE FUNCTION dda.signed_snapshot(p_workspace_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
begin
  perform dda.require_actor(p_workspace_id);
  return dda.snapshot(p_workspace_id);
end $$;
CREATE FUNCTION dda.signed_submit(p_workspace_id uuid,p_request_id uuid,p_expected_revision bigint,p_action text,p_record jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
declare
  v_actor uuid := dda.require_actor(p_workspace_id);
begin
  return dda.submit(p_workspace_id,v_actor,p_request_id,p_expected_revision,p_action,p_record);
end $$;
CREATE FUNCTION private.chatroom_active_account(w uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM public.workspace_members m JOIN public.profiles p ON p.id=m.user_id
 WHERE m.workspace_id=w AND m.user_id=u AND m.active AND p.status='active')
$$;
CREATE FUNCTION private.chatroom_actor(p_workspace uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid;
BEGIN
  IF p_workspace IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Chatroom requires Work Management' USING ERRCODE='42501';
  END IF;
  actor := dda.require_actor(p_workspace);
  IF NOT private.chatroom_active_account(p_workspace,actor) THEN
    RAISE EXCEPTION 'Active CRM account required' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;
CREATE FUNCTION inventory.require_workspace(p_workspace_id uuid)
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR p_workspace_id IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid
     OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
     OR NOT coalesce(private.wm_board_config_session_active(),false) THEN
    RAISE EXCEPTION 'Signed Work Management session required' USING ERRCODE='42501';
  END IF;
  RETURN actor;
END $$;
CREATE FUNCTION intracom.actor_snapshot(w uuid,u uuid) RETURNS jsonb LANGUAGE plpgsql STABLE AS $$
BEGIN
 IF NOT private.chatroom_active_account(w,u) THEN RAISE EXCEPTION 'Active workspace identity required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',u);
END $$;
CREATE FUNCTION intracom.require_actor(w uuid) RETURNS uuid LANGUAGE plpgsql STABLE SET search_path='' AS $$
declare u uuid:=auth.uid();
begin
 if u is null or not coalesce(private.wm_board_config_session_active(),false) then
   raise exception 'Signed CRM session required' using errcode='28000';
 end if;
 if w is distinct from '00000000-0000-4000-8000-000000000001'::uuid
   or public.current_workspace_id(u) is distinct from w then
   raise exception 'INTRACOM requires Work Management' using errcode='42501';
 end if;
 perform intracom.actor_snapshot(w,u);
 return u;
end $$;

-- Exercise entry through SECURITY DEFINER wrappers just as public domain RPCs do.
CREATE FUNCTION public.test_auxiliary_entry(w uuid,k text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 CASE k
 WHEN 'fm1-ticketing' THEN PERFORM private.fm1_assert_workspace(w);
 WHEN 'chatroom' THEN PERFORM private.chatroom_actor(w);
 WHEN 'daily-department-activity' THEN PERFORM dda.signed_snapshot(w);
 WHEN 'intracom' THEN PERFORM intracom.require_actor(w);
 WHEN 'inventory' THEN PERFORM inventory.require_workspace(w);
 ELSE RAISE EXCEPTION 'Unknown test application';
 END CASE;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.test_auxiliary_entry(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.test_auxiliary_entry(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_auth_access_context() TO authenticated;

INSERT INTO public.workspaces VALUES ('00000000-0000-4000-8000-000000000001'),('22222222-2222-4222-8222-222222222222');
INSERT INTO agt.workspace SELECT id FROM public.workspaces;
INSERT INTO auth.users VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),('dddddddd-dddd-4ddd-8ddd-dddddddddddd'),('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
INSERT INTO public.profiles SELECT id,'active' FROM auth.users;
INSERT INTO public.workspace_members VALUES
 ('00000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),
 ('00000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true),
 ('00000000-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true),
 ('00000000-0000-4000-8000-000000000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd',true),
 ('00000000-0000-4000-8000-000000000001','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',false),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
INSERT INTO public.apsyntra_role_bootstrap_identities VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
INSERT INTO public.apsyntra_workspace_module_roles(workspace_id,user_id,module_id,role,enabled)
 VALUES('00000000-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','time-tracker','Supervisor',true);
INSERT INTO private.domain_memberships VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','chatroom','participant'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','intracom','department-member'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','daily-department-activity','owner');
