-- Disposable only; actual production source definitions, no operational data.
CREATE TABLE IF NOT EXISTS public.tool_traceability_personnel_v2 (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
 id text NOT NULL,
 name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 160),
 role text NOT NULL CHECK (role IN ('Team Leader','Team Member')),
 team text NOT NULL CHECK (length(trim(team)) BETWEEN 2 AND 100),
 active boolean NOT NULL DEFAULT true,
 version bigint NOT NULL DEFAULT 1 CHECK (version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,id),
 CONSTRAINT tool_traceability_personnel06_id CHECK (id ~ '^(eng-[1-9][0-9]{0,4}|tt-person-[0-9a-f-]{36})$')
);
CREATE TABLE IF NOT EXISTS public.tool_traceability_defects_v1(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 tool_id text NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN('open','resolved')),
 description text NOT NULL CHECK(length(btrim(description)) BETWEEN 5 AND 2000),
 resolution text,
 opened_by uuid NOT NULL,
 closed_by uuid,
 opened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 closed_at timestamptz,
 version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 FOREIGN KEY (workspace_id,tool_id) REFERENCES public.tool_traceability_tools(workspace_id,id) ON DELETE RESTRICT
);
CREATE OR REPLACE FUNCTION private.tool_traceability_current_role(p_workspace_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 select m.role from public.tool_traceability_memberships m join public.workspace_members wm on wm.workspace_id=m.workspace_id and wm.user_id=m.user_id and wm.active=true join public.profiles p on p.id=m.user_id and p.status='active' where m.workspace_id=p_workspace_id and m.user_id=auth.uid() and m.enabled and m.status='active' limit 1;
$function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_capabilities(p_role text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$ select case p_role when 'ADMIN' then '["view","create_request","edit_request","approve","reject","return","extension_request","extension_review","manage_tools","manage_inventory","manage_personnel","comment","attach","audit","admin"]'::jsonb when 'LOGISTICS' then '["view","create_request","edit_request","approve","reject","return","extension_request","extension_review","manage_tools","manage_inventory","manage_personnel","comment","attach","audit"]'::jsonb when 'USER' then '["view","create_request","edit_own","extension_request","comment","attach"]'::jsonb else '["view"]'::jsonb end $function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_is_admin(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select coalesce(private.tool_traceability_current_role(p_workspace_id)='ADMIN',false) $function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_is_logistics(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select coalesce(private.tool_traceability_current_role(p_workspace_id) in('ADMIN','LOGISTICS'),false) $function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_can_create(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select coalesce(private.tool_traceability_current_role(p_workspace_id) in('ADMIN','LOGISTICS','USER'),false) $function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_can_manage(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select coalesce(private.tool_traceability_current_role(p_workspace_id) in('ADMIN','LOGISTICS'),false) $function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_has_access(p_workspace_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$ select private.tool_traceability_current_role(p_workspace_id) is not null $function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_recalc_inventory(p_workspace_id uuid, p_tool_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE
  qty bigint;
  active_requests bigint;
  stock integer;
BEGIN
  -- Existing catalog rows represent exclusive custody (one current_request_id).
  -- Lock before aggregation so all existing reservation writers are serialized.
  SELECT stock_quantity INTO stock FROM public.tool_traceability_tools
   WHERE workspace_id=p_workspace_id AND id=p_tool_id FOR NO KEY UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT coalesce(sum(rt.quantity),0),count(*)
    INTO qty,active_requests
    FROM public.tool_traceability_request_tools rt
    JOIN public.tool_traceability_requests r ON r.workspace_id=rt.workspace_id AND r.id=rt.request_id
   WHERE rt.workspace_id=p_workspace_id AND rt.tool_id=p_tool_id
     AND rt.returned_at IS NULL AND r.archived_at IS NULL
     AND r.request_status IN ('Pending Approval','Borrowed');
  IF qty>stock OR active_requests>1 THEN
    RAISE EXCEPTION 'tool % has conflicting reservations or insufficient stock',p_tool_id USING errcode='PT409';
  END IF;
  UPDATE public.tool_traceability_tools SET borrowed_quantity=qty,updated_at=now()
   WHERE workspace_id=p_workspace_id AND id=p_tool_id;
END;
$function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_profile_json(p_user uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 select jsonb_build_object('id',p.id::text,'name',coalesce(p.display_name,p.email),'email',p.email,'photo',null,'photo_thumb',null) from public.profiles p where p.id=p_user;
$function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_tool_json(t tool_traceability_tools)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 select coalesce(t.payload,'{}'::jsonb)||jsonb_build_object('id',t.id,'name',t.name,'itemType',t.item_type,'category',t.category,'availability',t.availability,'assignedTo',t.assigned_to,'teamLeader',t.team_leader,'currentRequest',case when t.current_request_id is null then null else jsonb_build_object('linkedItems',jsonb_build_array(jsonb_build_object('id',t.current_request_id))) end,'stockQuantity',t.stock_quantity,'borrowedQuantity',t.borrowed_quantity,'createdAt',t.created_at,'updatedAt',t.updated_at,'version',t.version);
$function$;

CREATE OR REPLACE FUNCTION private.tool_traceability_request_json(r tool_traceability_requests)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
 select coalesce(r.payload,'{}'::jsonb)||jsonb_build_object('id',r.id,'name',r.name,'reference',r.reference,'requestStatus',r.request_status,'extensionState',r.extension_state,'borrowWindow',jsonb_build_object('from',r.borrow_from,'to',r.borrow_to),'actualReturn',r.actual_return,'teamMembers',r.team_members,'teamLeader',r.team_leader,'loggedBy',jsonb_build_array(private.tool_traceability_profile_json(r.creator_user_id)),'tools',jsonb_build_object('linkedItems',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) order by t.name) from public.tool_traceability_request_tools rt join public.tool_traceability_tools t on t.workspace_id=rt.workspace_id and t.id=rt.tool_id where rt.workspace_id=r.workspace_id and rt.request_id=r.id),'[]'::jsonb)),'createdAt',r.created_at,'updatedAt',r.updated_at,'version',r.version);
$function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_inventory_snapshot(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ begin if not private.tool_traceability_has_access(p_workspace_id) then raise exception 'access denied' using errcode='42501'; end if; return jsonb_build_object('stockLevels',coalesce((select jsonb_object_agg(id,stock_quantity) from public.tool_traceability_tools where workspace_id=p_workspace_id and archived_at is null),'{}'::jsonb),'borrowedCounts',coalesce((select jsonb_object_agg(id,borrowed_quantity) from public.tool_traceability_tools where workspace_id=p_workspace_id and archived_at is null),'{}'::jsonb),'requestQuantities',coalesce((select jsonb_object_agg(request_id,q) from(select request_id,jsonb_object_agg(tool_id,quantity) q from public.tool_traceability_request_tools where workspace_id=p_workspace_id and returned_at is null group by request_id)x),'{}'::jsonb)); end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_next_reference(p_workspace_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ declare v bigint; begin if not private.tool_traceability_has_access(p_workspace_id) then raise exception 'access denied' using errcode='42501'; end if; insert into public.tool_traceability_reference_counters(workspace_id,value) values(p_workspace_id,0) on conflict do nothing; update public.tool_traceability_reference_counters set value=value+1,updated_at=now() where workspace_id=p_workspace_id returning value into v; return 'TRC-'||lpad(v::text,4,'0'); end $function$;

\i sql/tests/cp-tt-crm-03a-production-baseline.sql

CREATE OR REPLACE FUNCTION public.tool_traceability_create_item(p_workspace_id uuid, p_board text, p_fields jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ begin if p_board='tools' then return public.tool_traceability_create_tool(p_workspace_id,p_fields); else return public.tool_traceability_create_request(p_workspace_id,p_fields-'_group'-'_returnColumns'||jsonb_build_object('toolQuantities',coalesce(p_fields->'_toolQuantities','{}'::jsonb))); end if; end $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_create_request_with_team_v2(p_workspace_id uuid, p_fields jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_leader jsonb:='[]'::jsonb;v_members jsonb:='[]'::jsonb;v_id text;v_index integer;v_row public.tool_traceability_personnel_v2%rowtype;v_seen text[]:=ARRAY[]::text[];v_id_array jsonb;v_leaders jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS NULL OR NOT private.tool_traceability_can_create(p_workspace_id) THEN RAISE EXCEPTION 'Request creation denied' USING ERRCODE='42501';END IF;
 IF p_fields IS NULL OR jsonb_typeof(p_fields)<>'object' THEN RAISE EXCEPTION 'Invalid request fields' USING ERRCODE='22023';END IF;
 v_leaders:=coalesce(p_fields->'teamLeader','[]'::jsonb);v_id_array:=coalesce(p_fields->'teamMembers','[]'::jsonb);
 IF jsonb_typeof(v_leaders)<>'array' OR jsonb_array_length(v_leaders)>1 OR jsonb_typeof(v_id_array)<>'array' OR jsonb_array_length(v_id_array)>15 THEN RAISE EXCEPTION 'Invalid personnel arrays' USING ERRCODE='22023';END IF;
 IF jsonb_array_length(v_leaders)=1 THEN
  v_id:=v_leaders->0->>'id';
  SELECT * INTO v_row FROM public.tool_traceability_personnel_v2 WHERE workspace_id=p_workspace_id AND id=v_id AND active AND role='Team Leader' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inactive or unknown leader' USING ERRCODE='22023';END IF;
  v_leader:=jsonb_build_array(jsonb_build_object('id',v_row.id,'name',v_row.name,'role',v_row.role,'team',v_row.team));
 END IF;
 FOR v_index IN 0..jsonb_array_length(v_id_array)-1 LOOP
  IF jsonb_typeof(v_id_array->v_index)<>'object' THEN RAISE EXCEPTION 'Invalid member selection' USING ERRCODE='22023';END IF;
  v_id:=v_id_array->v_index->>'id';
  IF v_id IS NULL OR v_id=ANY(v_seen) THEN RAISE EXCEPTION 'Duplicate/invalid member' USING ERRCODE='22023';END IF;
  v_seen:=array_append(v_seen,v_id);
  SELECT * INTO v_row FROM public.tool_traceability_personnel_v2 WHERE workspace_id=p_workspace_id AND id=v_id AND active AND role='Team Member' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inactive or unknown member' USING ERRCODE='22023';END IF;
  v_members:=v_members||jsonb_build_array(jsonb_build_object('id',v_row.id,'name',v_row.name,'role',v_row.role,'team',v_row.team));
 END LOOP;
 RETURN public.tool_traceability_create_item(p_workspace_id,'requests',(p_fields-'teamLeader'-'teamMembers')||jsonb_build_object('teamLeader',v_leader,'teamMembers',v_members));
END;$function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_approve_request(p_workspace_id uuid, p_request_id text, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ select public.tool_traceability_update_request(p_workspace_id,p_request_id,jsonb_build_object('requestStatus','Borrowed'),p_expected_version) $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_reject_request(p_workspace_id uuid, p_request_id text, p_reason text DEFAULT NULL::text, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ select public.tool_traceability_update_request(p_workspace_id,p_request_id,jsonb_build_object('requestStatus','Rejected','rejectionReason',p_reason),p_expected_version) $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_resubmit_request(p_workspace_id uuid, p_request_id text, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ select public.tool_traceability_update_request(p_workspace_id,p_request_id,jsonb_build_object('requestStatus','Pending Approval','extensionState','None'),p_expected_version) $function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_return_request(p_workspace_id uuid, p_request_id text, p_tool_ids jsonb DEFAULT NULL::jsonb, p_full_return boolean DEFAULT true, p_return_date date DEFAULT CURRENT_DATE, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_version bigint; v_result jsonb;
BEGIN
 IF coalesce(p_full_return,true) OR p_tool_ids IS NULL THEN
  RETURN public.tool_traceability_update_request(p_workspace_id,p_request_id,
    jsonb_build_object('requestStatus','Returned','actualReturn',p_return_date),p_expected_version);
 END IF;
 IF NOT private.tool_traceability_can_manage(p_workspace_id) THEN
  RAISE EXCEPTION 'return denied' USING ERRCODE='42501';
 END IF;
 SELECT version INTO v_version FROM public.tool_traceability_requests
  WHERE workspace_id=p_workspace_id AND id=p_request_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='P0002'; END IF;
 -- Reuse the existing canonical partial-return operation. Preserve the legacy
 -- optional expected version and the request JSON response envelope.
 v_result:=public.tool_traceability_partial_return_v1(p_workspace_id,p_request_id,p_tool_ids,
   coalesce(p_expected_version,v_version),p_return_date);
 RETURN v_result->'request';
END;
$function$;

CREATE OR REPLACE FUNCTION public.tool_traceability_update_item(p_workspace_id uuid, p_board text, p_item_id text, p_updates jsonb, p_expected_version bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$ begin if p_board='tools' then return public.tool_traceability_update_tool(p_workspace_id,p_item_id,p_updates-'version'); else return public.tool_traceability_update_request(p_workspace_id,p_item_id,p_updates-'version',p_expected_version); end if; end $function$;
