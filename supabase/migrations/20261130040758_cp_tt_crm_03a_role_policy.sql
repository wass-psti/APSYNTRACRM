-- CP-TT-CRM-03A candidate only. Not applied; no initial policy rows or role changes.
BEGIN;
DO $preflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_bootstrap(uuid)')) IS DISTINCT FROM '8016daea29c6929ce0bbb592ba3f23e8' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_bootstrap'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_create_request(uuid,jsonb)')) IS DISTINCT FROM '80c2eb1926d6a948b0a3303aaf12bd6f' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_create_request'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_create_tool(uuid,jsonb)')) IS DISTINCT FROM '3e1864f68302d399408559db1299d25f' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_create_tool'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_inventory_release(uuid,text,jsonb)')) IS DISTINCT FROM '48d21f7f20d7deb2e45cf02e8208f14a' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_inventory_release'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_inventory_reserve(uuid,text,jsonb)')) IS DISTINCT FROM 'dae2a49bbef0af271c9ae0cdf2cc7b25' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_inventory_reserve'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_partial_return_v1(uuid,text,jsonb,bigint,date)')) IS DISTINCT FROM 'd34a2a758906ac88eaebc2619b2bb51f' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_partial_return_v1'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_personnel_manage_v2(uuid,text,text,text,text,boolean,bigint)')) IS DISTINCT FROM 'b88874970f716e30bb6ae3add17219b2' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_personnel_manage_v2'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_release_inspected_v1(uuid,text,bigint)')) IS DISTINCT FROM 'f089929c6b93161fc1aba007cd31a407' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_release_inspected_v1'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_update_request(uuid,text,jsonb,bigint)')) IS DISTINCT FROM '734b015e3e294b7e1e63fcf7afbfa209' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_update_request'; END IF;
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.tool_traceability_update_tool(uuid,text,jsonb)')) IS DISTINCT FROM 'a1f4f0da6167b7ab9cd4a5733b7d5f2e' THEN RAISE EXCEPTION 'Production baseline changed: tool_traceability_update_tool'; END IF;
END
$preflight$;
CREATE TABLE private.tool_traceability_role_policy03a (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 role text NOT NULL CHECK (role IN ('ADMIN','LOGISTICS','USER')),
 sections jsonb NOT NULL,
 actions jsonb NOT NULL,
 version bigint NOT NULL CHECK (version>0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_by uuid NOT NULL,
 PRIMARY KEY (workspace_id,role)
);
ALTER TABLE private.tool_traceability_role_policy03a ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tool_traceability_role_policy03a FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.tool_traceability_policy_defaults03a(p_role text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT d || jsonb_build_object('actionLimits',d->'actions') FROM (SELECT jsonb_build_object('role',p_role,'version',0,
 'sections','{"dashboard":true,"personnel":true,"catalog":true,"new_request":true,"my_requests":true,"traceability_log":true,"inspection_queue":true,"request_details":true}'::jsonb,
 'actions', CASE WHEN p_role IN ('ADMIN','LOGISTICS') THEN '{"create_request":true,"add_personnel":true,"edit_personnel":true,"add_catalog":true,"approve":true,"reject":true,"return":true,"resubmit":true,"inspection_release":true}'::jsonb
 WHEN p_role='USER' THEN '{"create_request":true,"add_personnel":false,"edit_personnel":false,"add_catalog":false,"approve":false,"reject":true,"return":false,"resubmit":true,"inspection_release":false}'::jsonb
 ELSE '{"create_request":false,"add_personnel":false,"edit_personnel":false,"add_catalog":false,"approve":false,"reject":false,"return":false,"resubmit":false,"inspection_release":false}'::jsonb END) AS d) defaults
$$;
REVOKE ALL ON FUNCTION private.tool_traceability_policy_defaults03a(text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.tool_traceability_policy_effective03a(p_workspace_id uuid,p_role text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT private.tool_traceability_policy_defaults03a(p_role) ||
 COALESCE((SELECT jsonb_build_object('sections',s.sections,'actions',s.actions,'version',s.version)
 FROM private.tool_traceability_role_policy03a s WHERE s.workspace_id=p_workspace_id AND s.role=p_role),'{}'::jsonb)
$$;
REVOKE ALL ON FUNCTION private.tool_traceability_policy_effective03a(uuid,text) FROM PUBLIC,anon,authenticated;

-- Restrict only an explicitly configured role action. Existing guards remain authoritative.
CREATE FUNCTION private.tool_traceability_policy_assert03a(p_workspace_id uuid,p_action text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_role text:=private.tool_traceability_current_role(p_workspace_id); v_actions jsonb;
BEGIN
 SELECT s.actions INTO v_actions FROM private.tool_traceability_role_policy03a s WHERE s.workspace_id=p_workspace_id AND s.role=v_role;
 IF FOUND AND v_actions->p_action='false'::jsonb THEN
  RAISE EXCEPTION 'Tool Traceability action disabled: %',p_action USING ERRCODE='42501';
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION private.tool_traceability_policy_assert03a(uuid,text) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.tool_traceability_role_policy_get_v1(p_workspace_id uuid,p_role text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_role text:=private.tool_traceability_current_role(p_workspace_id); v_target text:=coalesce(p_role,v_role);
BEGIN
 IF auth.uid() IS NULL OR v_role IS NULL OR (v_target IS DISTINCT FROM v_role AND v_role<>'ADMIN') THEN
  RAISE EXCEPTION 'Tool Traceability role configuration access denied' USING ERRCODE='42501';
 END IF;
 IF v_target NOT IN ('ADMIN','LOGISTICS','USER','VIEWER') THEN RAISE EXCEPTION 'Unknown role' USING ERRCODE='22023'; END IF;
 RETURN private.tool_traceability_policy_effective03a(p_workspace_id,v_target);
END;
$$;
REVOKE ALL ON FUNCTION public.tool_traceability_role_policy_get_v1(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tool_traceability_role_policy_get_v1(uuid,text) TO authenticated;

CREATE FUNCTION public.tool_traceability_role_policy_save_v1(p_workspace_id uuid,p_role text,p_sections jsonb,p_actions jsonb,p_expected_version bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v_actor uuid:=auth.uid(); v_default jsonb; v_old jsonb; v_row private.tool_traceability_role_policy03a%rowtype;
BEGIN
 IF v_actor IS NULL OR NOT private.tool_traceability_is_admin(p_workspace_id) THEN RAISE EXCEPTION 'Role configuration denied' USING ERRCODE='42501'; END IF;
 IF p_role IS NULL OR p_role NOT IN ('ADMIN','LOGISTICS','USER') OR p_expected_version IS NULL OR p_expected_version<0
 OR jsonb_typeof(p_sections) IS DISTINCT FROM 'object' OR jsonb_typeof(p_actions) IS DISTINCT FROM 'object' THEN
  RAISE EXCEPTION 'Invalid role policy' USING ERRCODE='22023'; END IF;
 v_default:=private.tool_traceability_policy_defaults03a(p_role);
 IF (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_sections) k) IS DISTINCT FROM
    (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(v_default->'sections') k)
 OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_actions) k) IS DISTINCT FROM
    (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(v_default->'actions') k)
 OR EXISTS(SELECT 1 FROM jsonb_each(p_sections) e WHERE jsonb_typeof(e.value)<>'boolean')
 OR EXISTS(SELECT 1 FROM jsonb_each(p_actions) e WHERE jsonb_typeof(e.value)<>'boolean' OR (e.value='true'::jsonb AND v_default->'actions'->e.key='false'::jsonb))
 THEN RAISE EXCEPTION 'Invalid or unsupported capability configuration' USING ERRCODE='22023'; END IF;
 IF p_sections->'new_request'='true'::jsonb AND p_actions->'create_request'='true'::jsonb
 AND (p_sections->'catalog'='false'::jsonb OR p_sections->'personnel'='false'::jsonb) THEN
  RAISE EXCEPTION 'The new request form requires the catalog and personnel selectors' USING ERRCODE='22023'; END IF;
 v_old:=private.tool_traceability_policy_effective03a(p_workspace_id,p_role);
 IF p_expected_version=0 THEN
  INSERT INTO private.tool_traceability_role_policy03a(workspace_id,role,sections,actions,version,updated_by)
  VALUES(p_workspace_id,p_role,p_sections,p_actions,1,v_actor) ON CONFLICT DO NOTHING RETURNING * INTO v_row;
 ELSE
  UPDATE private.tool_traceability_role_policy03a SET sections=p_sections,actions=p_actions,version=version+1,updated_at=clock_timestamp(),updated_by=v_actor
  WHERE workspace_id=p_workspace_id AND role=p_role AND version=p_expected_version RETURNING * INTO v_row;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Role policy changed; refresh before saving' USING ERRCODE='PT409'; END IF;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'state','role-policy:'||p_role,v_actor,'role_policy_configured',jsonb_build_object('previous',v_old,'sections',p_sections,'actions',p_actions,'version',v_row.version));
 RETURN private.tool_traceability_policy_effective03a(p_workspace_id,p_role);
END;
$$;
REVOKE ALL ON FUNCTION public.tool_traceability_role_policy_save_v1(uuid,text,jsonb,jsonb,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tool_traceability_role_policy_save_v1(uuid,text,jsonb,jsonb,bigint) TO authenticated;
CREATE OR REPLACE FUNCTION public.tool_traceability_bootstrap(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare caller uuid:=auth.uid(); role_name text; prof public.profiles%rowtype;
begin if caller is null then raise exception 'authentication required' using errcode='42501'; end if; if not exists(select 1 from public.workspace_members where workspace_id=p_workspace_id and user_id=caller and active=true) then raise exception 'workspace access denied' using errcode='42501'; end if; select * into prof from public.profiles where id=caller and status='active'; if not found then raise exception 'active profile required' using errcode='42501'; end if; select private.tool_traceability_current_role(p_workspace_id) into role_name; if role_name is null then role_name:=case when lower(coalesce(prof.platform_role,'')) in('admin','administrator','general manager','general_manager') then 'ADMIN' else 'USER' end; insert into public.tool_traceability_memberships(workspace_id,user_id,role,assigned_by) values(p_workspace_id,caller,role_name,null) on conflict do nothing; end if; return jsonb_build_object('role',role_name,'capabilities',private.tool_traceability_capabilities(role_name),'user',private.tool_traceability_profile_json(caller),'rolePolicy',case when private.tool_traceability_current_role(p_workspace_id) is not null then private.tool_traceability_policy_effective03a(p_workspace_id,private.tool_traceability_current_role(p_workspace_id)) else null end); end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_create_request(p_workspace_id uuid, p_fields jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare caller uuid:=auth.uid();role_name text:=private.tool_traceability_current_role(p_workspace_id);r public.tool_traceability_requests%rowtype;ref text:=nullif(trim(coalesce(p_fields->>'reference','')),'');tool jsonb;tid text;qty int;
begin
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,'create_request');
  if role_name is null or role_name='VIEWER' then raise exception 'request creation denied' using errcode='42501';end if;if ref is null then ref:=public.tool_traceability_next_reference(p_workspace_id);end if;insert into public.tool_traceability_requests(workspace_id,reference,name,request_status,extension_state,borrow_from,borrow_to,team_members,team_leader,payload,creator_user_id) values(p_workspace_id,ref,left(trim(coalesce(p_fields->>'name',ref)),500),'Pending Approval','None',nullif(p_fields#>>'{borrowWindow,from}','')::date,nullif(p_fields#>>'{borrowWindow,to}','')::date,coalesce(p_fields->'teamMembers','[]'::jsonb),coalesce(p_fields->'teamLeader','[]'::jsonb),p_fields-'reference'-'name'-'requestStatus'-'extensionState'-'borrowWindow'-'teamMembers'-'teamLeader'-'tools'-'loggedBy'-'toolQuantities',caller) returning * into r;for tool in select value from jsonb_array_elements(coalesce(p_fields#>'{tools,linkedItems}','[]'::jsonb)) order by value->>'id' loop tid:=tool->>'id';qty:=greatest(coalesce((p_fields->'toolQuantities'->>tid)::int,1),1);
    -- Claim the tool row first. PostgreSQL rechecks the predicate after a competing
    -- transaction commits, so a losing transaction never inserts a custody line.
    update public.tool_traceability_tools
       set availability='Pending Approval',
           assigned_to=jsonb_build_array(private.tool_traceability_profile_json(caller)),
           current_request_id=r.id,updated_at=now(),version=version+1
     where workspace_id=p_workspace_id and id=tid and archived_at is null
       and availability='Available' and borrowed_quantity=0 and stock_quantity>=qty;
    if not found then raise exception 'tool % is unavailable or has insufficient stock',tid using errcode='PT409';end if;
    insert into public.tool_traceability_request_tools(workspace_id,request_id,tool_id,quantity)
      values(p_workspace_id,r.id,tid,qty);
    perform private.tool_traceability_recalc_inventory(p_workspace_id,tid);end loop;insert into public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail) values(p_workspace_id,'request',r.id,caller,'request_created',jsonb_build_object('reference',ref));return private.tool_traceability_request_json(r);end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_create_tool(p_workspace_id uuid, p_fields jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ declare caller uuid:=auth.uid();t public.tool_traceability_tools%rowtype; begin
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,'add_catalog');
  if not private.tool_traceability_is_logistics(p_workspace_id) then raise exception 'tool management denied' using errcode='42501'; end if; insert into public.tool_traceability_tools(workspace_id,name,item_type,category,availability,payload,creator_user_id) values(p_workspace_id,left(trim(coalesce(p_fields->>'name','')),300),coalesce(nullif(p_fields->>'itemType',''),'Tool'),nullif(p_fields->>'category',''),coalesce(nullif(p_fields->>'availability',''),'Available'),p_fields-'name'-'itemType'-'category'-'availability',caller) returning * into t; return private.tool_traceability_tool_json(t); end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_inventory_release(p_workspace_id uuid, p_request_id text, p_tool_ids jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ declare tid text; begin
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,'return');
  if not private.tool_traceability_can_manage(p_workspace_id) then raise exception 'release denied' using errcode='42501'; end if; if p_tool_ids is null then update public.tool_traceability_request_tools set returned_at=coalesce(returned_at,now()) where workspace_id=p_workspace_id and request_id=p_request_id; else update public.tool_traceability_request_tools set returned_at=coalesce(returned_at,now()) where workspace_id=p_workspace_id and request_id=p_request_id and tool_id in(select jsonb_array_elements_text(p_tool_ids)); end if; for tid in select tool_id from public.tool_traceability_request_tools where workspace_id=p_workspace_id and request_id=p_request_id loop perform private.tool_traceability_recalc_inventory(p_workspace_id,tid); end loop; return public.tool_traceability_inventory_snapshot(p_workspace_id); end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_inventory_reserve(p_workspace_id uuid, p_request_id text, p_quantities jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ declare k text; v text; q int; begin
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,'create_request');
  if not private.tool_traceability_can_create(p_workspace_id) then raise exception 'reserve denied' using errcode='42501'; end if; for k,v in select * from jsonb_each_text(coalesce(p_quantities,'{}'::jsonb)) loop q:=greatest(v::int,1); update public.tool_traceability_request_tools set quantity=q where workspace_id=p_workspace_id and request_id=p_request_id and tool_id=k; perform private.tool_traceability_recalc_inventory(p_workspace_id,k); end loop; return public.tool_traceability_inventory_snapshot(p_workspace_id); end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_partial_return_v1(p_workspace_id uuid, p_request_id text, p_tool_ids jsonb, p_expected_version bigint, p_return_date date DEFAULT CURRENT_DATE)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE
 v_actor uuid:=auth.uid(); v_request public.tool_traceability_requests%rowtype;
 v_tool_id text; v_tool public.tool_traceability_tools%rowtype;
 v_relation public.tool_traceability_request_tools%rowtype;
 v_ids text[]; v_count integer; v_remaining integer;
BEGIN
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,'return');
 
 IF v_actor IS NULL OR NOT private.tool_traceability_can_manage(p_workspace_id) THEN
   RAISE EXCEPTION 'Only Tool Traceability ADMIN/LOGISTICS can record returns' USING ERRCODE='42501';
 END IF;
 IF p_workspace_id IS NULL OR p_request_id IS NULL OR p_request_id !~ '^tt-req-[a-zA-Z0-9-]{20,100}$'
    OR p_expected_version IS NULL OR p_expected_version<1 OR p_return_date IS NULL
    OR p_tool_ids IS NULL OR jsonb_typeof(p_tool_ids) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_tool_ids)<1 OR jsonb_array_length(p_tool_ids)>50 THEN
   RAISE EXCEPTION 'Invalid partial-return request' USING ERRCODE='22023';
 END IF;
 SELECT * INTO v_request FROM public.tool_traceability_requests r
  WHERE r.workspace_id=p_workspace_id AND r.id=p_request_id AND r.archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='P0002'; END IF;
 IF v_request.request_status<>'Borrowed' THEN
   RAISE EXCEPTION 'Only actively borrowed requests can be partially returned' USING ERRCODE='22023';
 END IF;
 IF v_request.version<>p_expected_version THEN
   RAISE EXCEPTION 'Stale request version; refresh before returning equipment' USING ERRCODE='40001';
 END IF;
 IF v_request.borrow_from IS NOT NULL AND p_return_date<v_request.borrow_from THEN
   RAISE EXCEPTION 'Return date precedes the borrow start date' USING ERRCODE='22023';
 END IF;
 SELECT array_agg(item ORDER BY item),count(*) INTO v_ids,v_count
 FROM jsonb_array_elements_text(p_tool_ids) AS item;
 IF v_count<>(SELECT count(DISTINCT x) FROM unnest(v_ids) AS x) OR
    EXISTS(SELECT 1 FROM unnest(v_ids) AS x WHERE x !~ '^(tt-tool-[a-zA-Z0-9-]{20,100}|[0-9]{1,30})$') THEN
   RAISE EXCEPTION 'Duplicate or malformed tool IDs' USING ERRCODE='22023';
 END IF;
 FOREACH v_tool_id IN ARRAY v_ids LOOP
   SELECT * INTO v_relation FROM public.tool_traceability_request_tools rt
     WHERE rt.workspace_id=p_workspace_id AND rt.request_id=p_request_id AND rt.tool_id=v_tool_id FOR UPDATE;
   IF NOT FOUND OR v_relation.returned_at IS NOT NULL THEN
     RAISE EXCEPTION 'Tool is not outstanding or has already been returned' USING ERRCODE='40001';
   END IF;
   SELECT * INTO v_tool FROM public.tool_traceability_tools t
     WHERE t.workspace_id=p_workspace_id AND t.id=v_tool_id FOR UPDATE;
   IF NOT FOUND OR v_tool.current_request_id IS DISTINCT FROM p_request_id OR v_tool.availability<>'In Use' THEN
     RAISE EXCEPTION 'Tool custody does not match the borrowed request' USING ERRCODE='40001';
   END IF;
   UPDATE public.tool_traceability_request_tools SET returned_at=clock_timestamp()
     WHERE workspace_id=p_workspace_id AND request_id=p_request_id AND tool_id=v_tool_id AND returned_at IS NULL;
   UPDATE public.tool_traceability_tools
     SET availability='Returned',assigned_to='[]'::jsonb,current_request_id=NULL,
         updated_at=now(),version=version+1
     WHERE workspace_id=p_workspace_id AND id=v_tool_id;
 END LOOP;
 SELECT count(*) INTO v_remaining FROM public.tool_traceability_request_tools rt
   WHERE rt.workspace_id=p_workspace_id AND rt.request_id=p_request_id AND rt.returned_at IS NULL;
 UPDATE public.tool_traceability_requests
   SET request_status=CASE WHEN v_remaining=0 THEN 'Returned' ELSE 'Borrowed' END,
       actual_return=CASE WHEN v_remaining=0 THEN p_return_date ELSE actual_return END,
       updated_at=clock_timestamp(),version=version+1
   WHERE workspace_id=p_workspace_id AND id=p_request_id RETURNING * INTO v_request;
 FOREACH v_tool_id IN ARRAY v_ids LOOP
   PERFORM private.tool_traceability_recalc_inventory(p_workspace_id,v_tool_id);
 END LOOP;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'request',p_request_id,v_actor,'request_partial_return',
   jsonb_build_object('tool_ids',to_jsonb(v_ids),'remaining',v_remaining,'fully_returned',v_remaining=0,'return_date',p_return_date,'version',v_request.version));
 RETURN jsonb_build_object('request',private.tool_traceability_request_json(v_request),
   'returned_tool_ids',to_jsonb(v_ids),'remaining_tool_count',v_remaining,'completed',v_remaining=0);
END;$function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_personnel_manage_v2(p_workspace_id uuid, p_person_id text, p_name text, p_person_role text, p_team text, p_active boolean, p_expected_version bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_actor uuid:=auth.uid();v_row public.tool_traceability_personnel_v2%rowtype;v_id text;v_count integer;
BEGIN
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,CASE WHEN p_person_id IS NULL THEN 'add_personnel' ELSE 'edit_personnel' END);
 IF v_actor IS NULL OR p_workspace_id IS NULL OR NOT private.tool_traceability_can_manage(p_workspace_id) THEN
  RAISE EXCEPTION 'Only active module ADMIN/LOGISTICS may manage personnel' USING ERRCODE='42501';END IF;
 IF p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 2 AND 160 OR p_person_role NOT IN ('Team Leader','Team Member') OR
 p_team IS NULL OR length(trim(p_team)) NOT BETWEEN 2 AND 100 OR p_active IS NULL THEN
  RAISE EXCEPTION 'Invalid personnel data' USING ERRCODE='22023';END IF;
 IF p_person_id IS NULL THEN
  IF p_expected_version IS NOT NULL OR p_active=false THEN RAISE EXCEPTION 'New personnel must be active and unversioned' USING ERRCODE='22023';END IF;
  SELECT count(*) INTO v_count FROM public.tool_traceability_personnel_v2 WHERE workspace_id=p_workspace_id;
  IF v_count>=200 THEN RAISE EXCEPTION 'Personnel directory capacity reached' USING ERRCODE='54000';END IF;
  v_id:='tt-person-'||gen_random_uuid()::text;
  INSERT INTO public.tool_traceability_personnel_v2(workspace_id,id,name,role,team,active)
   VALUES(p_workspace_id,v_id,trim(p_name),p_person_role,trim(p_team),p_active) RETURNING * INTO v_row;
 ELSE
  IF p_person_id !~ '^(eng-[1-9][0-9]{0,4}|tt-person-[0-9a-f-]{36})$' OR p_expected_version IS NULL OR p_expected_version<1 THEN
   RAISE EXCEPTION 'Invalid personnel identity or version' USING ERRCODE='22023';END IF;
  UPDATE public.tool_traceability_personnel_v2 SET name=trim(p_name),role=p_person_role,team=trim(p_team),active=p_active,
   version=version+1,updated_at=clock_timestamp()
  WHERE workspace_id=p_workspace_id AND id=p_person_id AND version=p_expected_version RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personnel changed, missing, or version conflict' USING ERRCODE='40001';END IF;
 END IF;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'state',v_row.id,v_actor,'personnel_configured',jsonb_build_object('role',v_row.role,'active',v_row.active,'version',v_row.version));
 RETURN jsonb_build_object('id',v_row.id,'name',v_row.name,'role',v_row.role,'team',v_row.team,'active',v_row.active,'version',v_row.version);
END;$function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_release_inspected_v1(p_workspace_id uuid, p_tool_id text, p_expected_tool_version bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_actor uuid:=auth.uid();v_tool public.tool_traceability_tools%rowtype;
BEGIN
 PERFORM private.tool_traceability_policy_assert03a(p_workspace_id,'inspection_release');
 
 IF v_actor IS NULL OR NOT private.tool_traceability_can_manage(p_workspace_id) THEN RAISE EXCEPTION 'Inspection release denied' USING ERRCODE='42501';END IF;
 IF p_workspace_id IS NULL OR p_tool_id IS NULL OR p_tool_id !~ '^(tt-tool-[a-zA-Z0-9-]{20,100}|[0-9]{1,30})$' OR p_expected_tool_version IS NULL OR p_expected_tool_version<1 THEN RAISE EXCEPTION 'Invalid tool inspection version' USING ERRCODE='22023';END IF;
 SELECT * INTO v_tool FROM public.tool_traceability_tools WHERE workspace_id=p_workspace_id AND id=p_tool_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tool not found' USING ERRCODE='P0002';END IF;
 IF v_tool.version<>p_expected_tool_version THEN RAISE EXCEPTION 'Stale tool inspection version' USING ERRCODE='40001';END IF;
 IF v_tool.availability<>'Returned' OR v_tool.borrowed_quantity<>0 OR v_tool.current_request_id IS NOT NULL THEN RAISE EXCEPTION 'Tool is not free for inspection release' USING ERRCODE='40001';END IF;
 IF EXISTS(SELECT 1 FROM public.tool_traceability_defects_v1 WHERE workspace_id=p_workspace_id AND tool_id=p_tool_id AND status='open') THEN RAISE EXCEPTION 'Repair must be resolved before tool release' USING ERRCODE='23514';END IF;
 UPDATE public.tool_traceability_tools SET availability='Available',updated_at=clock_timestamp(),version=version+1 WHERE workspace_id=p_workspace_id AND id=p_tool_id RETURNING * INTO v_tool;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'tool',p_tool_id,v_actor,'inspection_released',jsonb_build_object('version',v_tool.version));
 RETURN jsonb_build_object('id',v_tool.id,'availability',v_tool.availability,'version',v_tool.version);
END;$function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_update_request(p_workspace_id uuid, p_request_id text, p_updates jsonb, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare
  caller uuid:=auth.uid();
  r public.tool_traceability_requests%rowtype;
  old_status text;
  old_ext text;
  new_status text;
  new_ext text;
  tool jsonb;
  tid text;
  removed_ids text[]:=array[]::text[];
  is_priv boolean:=private.tool_traceability_is_logistics(p_workspace_id);
begin
  select * into r from public.tool_traceability_requests where workspace_id=p_workspace_id and id=p_request_id and archived_at is null for update;
  if not found then raise exception 'request not found' using errcode='P0002'; end if;
  if not is_priv and r.creator_user_id<>caller then raise exception 'request update denied' using errcode='42501'; end if;
  if p_expected_version is not null and r.version<>p_expected_version then raise exception 'stale request version' using errcode='40001'; end if;
  old_status:=r.request_status; old_ext:=r.extension_state;
  new_status:=coalesce(nullif(p_updates->>'requestStatus',''),old_status);
  new_ext:=coalesce(nullif(p_updates->>'extensionState',''),old_ext);

  if new_status<>old_status then
    if new_status='Borrowed' then perform private.tool_traceability_policy_assert03a(p_workspace_id,'approve');
    elsif new_status='Rejected' then perform private.tool_traceability_policy_assert03a(p_workspace_id,'reject');
    elsif new_status='Returned' then perform private.tool_traceability_policy_assert03a(p_workspace_id,'return');
    elsif new_status='Pending Approval' then perform private.tool_traceability_policy_assert03a(p_workspace_id,'resubmit'); end if;
    if old_status='Pending Approval' and new_status='Borrowed' then
      if not is_priv then raise exception 'approval denied' using errcode='42501'; end if;
    elsif old_status='Pending Approval' and new_status='Rejected' then
      if not is_priv and r.creator_user_id<>caller then raise exception 'rejection denied' using errcode='42501'; end if;
    elsif old_status='Borrowed' and new_status='Returned' then
      if not is_priv then raise exception 'return denied' using errcode='42501'; end if;
    elsif old_status='Rejected' and new_status='Pending Approval' then
      if not is_priv and r.creator_user_id<>caller then raise exception 'resubmission denied' using errcode='42501'; end if;
    else
      raise exception 'invalid request status transition: % -> %',old_status,new_status using errcode='22023';
    end if;
  end if;

  if new_ext<>old_ext then
    if new_ext='Extension Requested' and old_ext in('None','Extension Approved','Extension Denied') then
      if old_status<>'Borrowed' then raise exception 'extension requires active borrowed request' using errcode='22023'; end if;
      if not is_priv and r.creator_user_id<>caller then raise exception 'extension request denied' using errcode='42501'; end if;
    elsif old_ext='Extension Requested' and new_ext in('Extension Approved','Extension Denied') then
      if not is_priv then raise exception 'extension review denied' using errcode='42501'; end if;
      if new_ext='Extension Approved' and not (p_updates?'borrowWindow') then raise exception 'approved extension requires updated borrow window' using errcode='22023'; end if;
    elsif new_ext='None' and old_status='Rejected' and new_status='Pending Approval' then
      null;
    else
      raise exception 'invalid extension transition: % -> %',old_ext,new_ext using errcode='22023';
    end if;
  end if;

  if p_updates?'tools' then
    select coalesce(array_agg(rt.tool_id),array[]::text[]) into removed_ids
      from public.tool_traceability_request_tools rt
      where rt.workspace_id=p_workspace_id and rt.request_id=p_request_id
        and not exists(select 1 from jsonb_array_elements(coalesce(p_updates#>'{tools,linkedItems}','[]'::jsonb)) x where x->>'id'=rt.tool_id);

    if old_status not in('Pending Approval','Borrowed') and cardinality(removed_ids)>0 then
      raise exception 'tools cannot be changed after request closure' using errcode='22023';
    end if;

    delete from public.tool_traceability_request_tools
      where workspace_id=p_workspace_id and request_id=p_request_id and tool_id=any(removed_ids);

    foreach tid in array removed_ids loop
      update public.tool_traceability_tools
        set availability='Available',assigned_to='[]'::jsonb,current_request_id=null,updated_at=now(),version=version+1
        where workspace_id=p_workspace_id and id=tid and current_request_id=p_request_id;
      perform private.tool_traceability_recalc_inventory(p_workspace_id,tid);
    end loop;

    for tool in select * from jsonb_array_elements(coalesce(p_updates#>'{tools,linkedItems}','[]'::jsonb)) loop
      tid:=tool->>'id';
      if not exists(select 1 from public.tool_traceability_tools where workspace_id=p_workspace_id and id=tid and archived_at is null and (availability='Available' or current_request_id=p_request_id)) then
        raise exception 'tool % is not available for this request',tid using errcode='40001';
      end if;
      insert into public.tool_traceability_request_tools(workspace_id,request_id,tool_id,quantity,returned_at)
        values(p_workspace_id,p_request_id,tid,1,null)
        on conflict(workspace_id,request_id,tool_id) do update set returned_at=null;
      update public.tool_traceability_tools
        set availability=case when old_status='Borrowed' then 'In Use' else 'Pending Approval' end,
            assigned_to=jsonb_build_array(private.tool_traceability_profile_json(r.creator_user_id)),current_request_id=p_request_id,updated_at=now(),version=version+1
        where workspace_id=p_workspace_id and id=tid;
      perform private.tool_traceability_recalc_inventory(p_workspace_id,tid);
    end loop;
  end if;

  -- A rejected request can only reclaim inspected, free tools (or tools
  -- freshly claimed by this same request in the edit branch above).
  IF old_status='Rejected' AND new_status='Pending Approval' THEN
    FOR tid IN
      SELECT t.id FROM public.tool_traceability_tools t
      JOIN public.tool_traceability_request_tools rt
        ON rt.workspace_id=t.workspace_id AND rt.tool_id=t.id
      WHERE rt.workspace_id=p_workspace_id AND rt.request_id=p_request_id
      ORDER BY t.id FOR NO KEY UPDATE OF t
    LOOP
      IF NOT EXISTS(
        SELECT 1 FROM public.tool_traceability_tools t
        WHERE t.workspace_id=p_workspace_id AND t.id=tid AND t.archived_at IS NULL
          AND t.borrowed_quantity=0 AND t.stock_quantity >=
            (SELECT rt.quantity FROM public.tool_traceability_request_tools rt
             WHERE rt.workspace_id=p_workspace_id AND rt.request_id=p_request_id AND rt.tool_id=tid)
          AND ((t.availability='Available' AND t.current_request_id IS NULL)
            OR (t.availability='Pending Approval' AND t.current_request_id=p_request_id))
      ) THEN
        RAISE EXCEPTION 'tool % is unavailable for resubmission',tid USING ERRCODE='40001';
      END IF;
    END LOOP;
  END IF;

  update public.tool_traceability_requests set
    name=coalesce(nullif(p_updates->>'name',''),name),request_status=new_status,extension_state=new_ext,
    borrow_from=case when p_updates?'borrowWindow' then nullif(p_updates#>>'{borrowWindow,from}','')::date else borrow_from end,
    borrow_to=case when p_updates?'borrowWindow' then nullif(p_updates#>>'{borrowWindow,to}','')::date else borrow_to end,
    actual_return=case when p_updates?'actualReturn' then nullif(p_updates->>'actualReturn','')::date else actual_return end,
    team_members=case when p_updates?'teamMembers' then p_updates->'teamMembers' else team_members end,
    team_leader=case when p_updates?'teamLeader' then p_updates->'teamLeader' else team_leader end,
    payload=payload||(p_updates-'name'-'requestStatus'-'extensionState'-'borrowWindow'-'actualReturn'-'teamMembers'-'teamLeader'-'tools'),updated_at=now(),version=version+1
    where workspace_id=p_workspace_id and id=p_request_id returning * into r;

  if new_status<>old_status then
    if new_status='Borrowed' then
      update public.tool_traceability_tools t set availability='In Use',current_request_id=p_request_id,updated_at=now(),version=version+1
        from public.tool_traceability_request_tools rt where rt.workspace_id=p_workspace_id and rt.request_id=p_request_id and rt.returned_at is null and t.workspace_id=rt.workspace_id and t.id=rt.tool_id;
    elsif new_status in('Rejected','Returned') then
      update public.tool_traceability_request_tools set returned_at=coalesce(returned_at,now()) where workspace_id=p_workspace_id and request_id=p_request_id;
      update public.tool_traceability_tools t set availability=case when new_status='Returned' then 'Returned' else 'Available' end,assigned_to='[]'::jsonb,current_request_id=null,updated_at=now(),version=version+1
        from public.tool_traceability_request_tools rt where rt.workspace_id=p_workspace_id and rt.request_id=p_request_id and t.workspace_id=rt.workspace_id and t.id=rt.tool_id
          and t.current_request_id=p_request_id;
    elsif new_status='Pending Approval' then
      update public.tool_traceability_request_tools set returned_at=null where workspace_id=p_workspace_id and request_id=p_request_id;
      update public.tool_traceability_tools t set availability='Pending Approval',assigned_to=jsonb_build_array(private.tool_traceability_profile_json(r.creator_user_id)),current_request_id=p_request_id,updated_at=now(),version=version+1
        from public.tool_traceability_request_tools rt where rt.workspace_id=p_workspace_id and rt.request_id=p_request_id and t.workspace_id=rt.workspace_id and t.id=rt.tool_id;
    end if;
  end if;

  for tid in select tool_id from public.tool_traceability_request_tools where workspace_id=p_workspace_id and request_id=p_request_id loop
    perform private.tool_traceability_recalc_inventory(p_workspace_id,tid);
  end loop;
  insert into public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
    values(p_workspace_id,'request',r.id,caller,'request_updated',jsonb_build_object('fromStatus',old_status,'toStatus',new_status,'fromExtension',old_ext,'toExtension',new_ext,'updates',p_updates));
  return private.tool_traceability_request_json(r);
end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_update_tool(p_workspace_id uuid, p_tool_id text, p_updates jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ declare caller uuid:=auth.uid();t public.tool_traceability_tools%rowtype; begin if not private.tool_traceability_is_logistics(p_workspace_id) then raise exception 'tool management denied' using errcode='42501'; end if; select * into t from public.tool_traceability_tools where workspace_id=p_workspace_id and id=p_tool_id and archived_at is null for update;if not found then raise exception 'tool not found' using errcode='P0002';end if;
 if t.availability='Returned' and p_updates->>'availability'='Available' then perform private.tool_traceability_policy_assert03a(p_workspace_id,'inspection_release'); end if;
 update public.tool_traceability_tools set name=coalesce(nullif(p_updates->>'name',''),name),item_type=coalesce(nullif(p_updates->>'itemType',''),item_type),category=case when p_updates?'category' then p_updates->>'category' else category end,availability=coalesce(nullif(p_updates->>'availability',''),availability),assigned_to=case when p_updates?'assignedTo' then coalesce(p_updates->'assignedTo','[]'::jsonb) else assigned_to end,team_leader=case when p_updates?'teamLeader' then coalesce(p_updates->'teamLeader','[]'::jsonb) else team_leader end,current_request_id=case when p_updates?'currentRequest' then nullif(p_updates#>>'{currentRequest,linkedItems,0,id}','') else current_request_id end,payload=payload||(p_updates-'name'-'itemType'-'category'-'availability'-'assignedTo'-'teamLeader'-'currentRequest'),updated_at=now(),version=version+1 where workspace_id=p_workspace_id and id=p_tool_id returning * into t; insert into public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail) values(p_workspace_id,'tool',t.id,caller,'tool_updated',p_updates);return private.tool_traceability_tool_json(t); end $function$;
COMMIT;
