-- CP-TT-CRM-01A candidate only. Do not apply to production without explicit approval.
-- Replace only the existing creation and inventory recalculation functions.
-- Existing signatures, roles, grants, RLS, data, numbering and lifecycle remain unchanged.
-- Preconditions: exact current deployed function bodies reconciled, zero existing
-- oversubscribed or multiply claimed tools, disposable PostgreSQL acceptance passed.
CREATE OR REPLACE FUNCTION private.tool_traceability_recalc_inventory(p_workspace_id uuid,p_tool_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,private,pg_temp AS $fn$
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
    RAISE EXCEPTION 'tool % has conflicting reservations or insufficient stock',p_tool_id USING ERRCODE='40001';
  END IF;
  UPDATE public.tool_traceability_tools SET borrowed_quantity=qty,updated_at=now()
   WHERE workspace_id=p_workspace_id AND id=p_tool_id;
END;
$fn$;

create or replace function public.tool_traceability_create_request(p_workspace_id uuid,p_fields jsonb) returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare caller uuid:=auth.uid();role_name text:=private.tool_traceability_current_role(p_workspace_id);r public.tool_traceability_requests%rowtype;ref text:=nullif(trim(coalesce(p_fields->>'reference','')),'');tool jsonb;tid text;qty int;
begin if role_name is null or role_name='VIEWER' then raise exception 'request creation denied' using errcode='42501';end if;if ref is null then ref:=public.tool_traceability_next_reference(p_workspace_id);end if;insert into public.tool_traceability_requests(workspace_id,reference,name,request_status,extension_state,borrow_from,borrow_to,team_members,team_leader,payload,creator_user_id) values(p_workspace_id,ref,left(trim(coalesce(p_fields->>'name',ref)),500),'Pending Approval','None',nullif(p_fields#>>'{borrowWindow,from}','')::date,nullif(p_fields#>>'{borrowWindow,to}','')::date,coalesce(p_fields->'teamMembers','[]'::jsonb),coalesce(p_fields->'teamLeader','[]'::jsonb),p_fields-'reference'-'name'-'requestStatus'-'extensionState'-'borrowWindow'-'teamMembers'-'teamLeader'-'tools'-'loggedBy'-'toolQuantities',caller) returning * into r;for tool in select value from jsonb_array_elements(coalesce(p_fields#>'{tools,linkedItems}','[]'::jsonb)) order by value->>'id' loop tid:=tool->>'id';qty:=greatest(coalesce((p_fields->'toolQuantities'->>tid)::int,1),1);
    -- Claim the tool row first. PostgreSQL rechecks the predicate after a competing
    -- transaction commits, so a losing transaction never inserts a custody line.
    update public.tool_traceability_tools
       set availability='Pending Approval',
           assigned_to=jsonb_build_array(private.tool_traceability_profile_json(caller)),
           current_request_id=r.id,updated_at=now(),version=version+1
     where workspace_id=p_workspace_id and id=tid and archived_at is null
       and availability='Available' and borrowed_quantity=0 and stock_quantity>=qty;
    if not found then raise exception 'tool % is unavailable or has insufficient stock',tid using errcode='40001';end if;
    insert into public.tool_traceability_request_tools(workspace_id,request_id,tool_id,quantity)
      values(p_workspace_id,r.id,tid,qty);
    perform private.tool_traceability_recalc_inventory(p_workspace_id,tid);end loop;insert into public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail) values(p_workspace_id,'request',r.id,caller,'request_created',jsonb_build_object('reference',ref));return private.tool_traceability_request_json(r);end $$;
