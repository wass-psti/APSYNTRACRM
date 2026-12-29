-- CP-BOARD-INVITE-DEPARTMENTS-01: scoped bulk invitations; staged candidate.
-- The Teams department column uses the canonical TimeTracker organizational directory.
-- These are current direct Viewer memberships, not dynamic team grants.
BEGIN;

CREATE FUNCTION private.wm_board_invite_bulk_roster(p_workspace_id uuid,p_board_id uuid)
RETURNS TABLE(user_id uuid,department text,membership_state text)
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE actor uuid := private.apsyntra_org_teams_actor(p_workspace_id);
BEGIN
 PERFORM public.apsyntra_role_require_scope(p_workspace_id);
 IF public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(
  SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
 ) THEN RAISE EXCEPTION 'Signed active Board management required' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT wm.user_id,d.department,
  CASE WHEN bm.user_id IS NOT NULL THEN 'existing'
       WHEN wm.user_id=actor OR EXISTS(
         SELECT 1 FROM public.apsyntra_role_bootstrap_identities z WHERE z.user_id=wm.user_id
       ) THEN 'protected'
       ELSE 'eligible' END
 FROM public.workspace_members wm
 JOIN public.profiles p ON p.id=wm.user_id AND p.status='active'
 LEFT JOIN private.tt_employee_departments d ON d.workspace_id=wm.workspace_id AND d.user_id=wm.user_id
 LEFT JOIN public.work_board_members bm ON bm.board_id=p_board_id AND bm.user_id=wm.user_id
 WHERE wm.workspace_id=p_workspace_id AND wm.active IS TRUE
 ORDER BY wm.user_id;
END;
$$;
REVOKE ALL ON FUNCTION private.wm_board_invite_bulk_roster(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_board_invite_bulk_preview(p_workspace_id uuid,p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb;
BEGIN
 SELECT coalesce(jsonb_agg(jsonb_build_object('userId',r.user_id,
  'department',r.department,'state',r.membership_state) ORDER BY r.user_id),'[]'::jsonb)
 INTO rows FROM private.wm_board_invite_bulk_roster(p_workspace_id,p_board_id) r;
 IF jsonb_array_length(rows)>1000 THEN
  RAISE EXCEPTION 'Workspace is larger than the supported bulk-invitation review; use individual invitations' USING ERRCODE='22023';
 END IF;
 RETURN jsonb_build_object('contract','wm-board-bulk-invite-preview-v1',
  'workspaceId',p_workspace_id,'boardId',p_board_id,'actorId',auth.uid(),'rows',rows);
END;
$$;
REVOKE ALL ON FUNCTION public.wm_board_invite_bulk_preview(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.wm_board_invite_bulk_preview(uuid,uuid) TO authenticated;

CREATE FUNCTION public.wm_board_invite_bulk_commit(
 p_workspace_id uuid,p_board_id uuid,p_all boolean,p_departments text[],p_expected_users uuid[]
)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); eligible uuid[]; expected uuid[]; added uuid[];
DECLARE total bigint; existing bigint; protected bigint; roster jsonb;
BEGIN
 IF p_all IS NULL OR p_departments IS NULL OR p_expected_users IS NULL
   OR cardinality(p_departments)>500 OR cardinality(p_expected_users)>1000
   OR cardinality(p_expected_users)=0 OR array_position(p_expected_users,NULL) IS NOT NULL
   OR array_position(p_departments,NULL) IS NOT NULL
   OR (p_all AND cardinality(p_departments)<>0)
   OR (NOT p_all AND cardinality(p_departments)=0)
 THEN RAISE EXCEPTION 'Invalid bulk invite review' USING ERRCODE='22023'; END IF;
 -- Re-resolve the whole selected roster in one signed snapshot, never trust
 -- browser UUIDs to decide which users can receive access.
 roster:=public.wm_board_invite_bulk_preview(p_workspace_id,p_board_id);
 IF NOT p_all AND EXISTS(
  SELECT 1 FROM unnest(p_departments) d WHERE NOT EXISTS(
   SELECT 1 FROM jsonb_array_elements(roster->'rows') r WHERE r->>'department'=d)
 ) THEN RAISE EXCEPTION 'Department directory changed; review again' USING ERRCODE='PT409'; END IF;
 SELECT coalesce(array_agg((r->>'userId')::uuid ORDER BY (r->>'userId')::uuid)
     FILTER(WHERE r->>'state'='eligible'),ARRAY[]::uuid[]),
  count(*),count(*) FILTER(WHERE r->>'state'='existing'),count(*) FILTER(WHERE r->>'state'='protected')
 INTO eligible,total,existing,protected
 FROM jsonb_array_elements(roster->'rows') r
 WHERE p_all OR r->>'department'=ANY(p_departments);
 SELECT array_agg(u ORDER BY u) INTO expected FROM unnest(p_expected_users) u;
 IF expected IS DISTINCT FROM eligible THEN
  RAISE EXCEPTION 'Board membership or department directory changed; review again' USING ERRCODE='PT409';
 END IF;
 -- Mirror the current role-management writer's immutable audit shape, but
 -- insert only missing rows (its existing upsert can replace concurrent roles).
 -- One statement and one transaction: no partial grants or unaudited inserts.
 WITH inserted AS (
  INSERT INTO public.work_board_members(board_id,user_id,role,added_by,updated_at)
  SELECT p_board_id,u,'viewer',actor,clock_timestamp()
  FROM unnest(eligible) u
  JOIN public.workspace_members wm ON wm.workspace_id=p_workspace_id AND wm.user_id=u AND wm.active
  JOIN public.profiles p ON p.id=u AND p.status='active'
  LEFT JOIN private.tt_employee_departments d ON d.workspace_id=p_workspace_id AND d.user_id=u
  WHERE (p_all OR d.department=ANY(p_departments)) AND u<>actor AND NOT EXISTS(SELECT 1 FROM public.apsyntra_role_bootstrap_identities z WHERE z.user_id=u)
  ORDER BY u
  ON CONFLICT(board_id,user_id) DO NOTHING
  RETURNING user_id,role,updated_at
 ), requests AS (
  INSERT INTO public.apsyntra_role_change_requests(workspace_id,proposed_by,operation,payload,status)
  SELECT p_workspace_id,actor,'assignment.assign',jsonb_build_object(
   'targetUserId',i.user_id,'scope','board','resourceId',p_board_id::text,'previous',NULL,
   'result',jsonb_build_object('role',i.role,'enabled',true,'updatedAt',i.updated_at),
   'requestedRole','viewer'),'applied'
  FROM inserted i
  RETURNING id,payload
 ), audited AS (
  INSERT INTO public.apsyntra_role_change_audit(change_id,workspace_id,actor_id,event,detail)
  SELECT id,p_workspace_id,actor,'applied',jsonb_build_object(
   'targetUserId',payload->'targetUserId','scope','board','resourceId',p_board_id::text,
   'before',NULL,'after',payload->'result','applied',true)
  FROM requests
  RETURNING (detail->>'targetUserId')::uuid AS user_id
 )
 SELECT coalesce(array_agg(a.user_id ORDER BY a.user_id),ARRAY[]::uuid[]) INTO added FROM audited a;
 -- Concurrent inserts are never overwritten. A concurrent deactivation or
 -- removal is not a successful grant; fail atomically rather than misreport.
 IF EXISTS(
  SELECT 1 FROM unnest(eligible) u WHERE NOT EXISTS(
   SELECT 1 FROM public.work_board_members bm
    JOIN public.workspace_members wm ON wm.workspace_id=p_workspace_id AND wm.user_id=bm.user_id AND wm.active
    JOIN public.profiles p ON p.id=bm.user_id AND p.status='active'
   WHERE bm.board_id=p_board_id AND bm.user_id=u)
 ) THEN RAISE EXCEPTION 'Workspace membership changed; review again' USING ERRCODE='PT409'; END IF;
 RETURN jsonb_build_object('contract','wm-board-bulk-invite-commit-v1',
  'actorId',actor,'workspaceId',p_workspace_id,'boardId',p_board_id,'role','viewer',
  'addedUsers',to_jsonb(added),'addedCount',cardinality(added),'selectedCount',total,
  'existingCount',existing+cardinality(eligible)-cardinality(added),'protectedCount',protected);
END;
$$;
REVOKE ALL ON FUNCTION public.wm_board_invite_bulk_commit(uuid,uuid,boolean,text[],uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.wm_board_invite_bulk_commit(uuid,uuid,boolean,text[],uuid[]) TO authenticated;
COMMIT;
