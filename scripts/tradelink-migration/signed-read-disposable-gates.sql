-- Disposable-only copy of the current production signed TradeLink read gates.
-- No changes to production policies, grants, or approval semantics.
CREATE OR REPLACE FUNCTION private.tl03_can_view_documents(p_board_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
 v_actor uuid:=auth.uid();
BEGIN
 IF v_actor IS NULL
  OR p_board_id IS DISTINCT FROM '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
  OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
  OR public.has_module_access('tradelink',v_actor) IS DISTINCT FROM TRUE
 THEN
  RETURN false;
 END IF;

 RETURN EXISTS(
  SELECT 1
  FROM auth.users u
  JOIN public.profiles p ON p.id=u.id
  JOIN public.work_boards b ON b.id=p_board_id
  JOIN public.workspace_members wm
   ON wm.user_id=v_actor AND wm.workspace_id=b.workspace_id AND wm.active IS TRUE
  WHERE u.id=v_actor AND u.email_confirmed_at IS NOT NULL
   AND p.status='active'
   AND b.workspace_id=public.current_workspace_id(v_actor)
   AND b.name='TradeLink' AND b.status='active'
   AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND b.description LIKE '[APSYNTRA:MODULE:tradelink:v1]%'
 );
END;
$function$;

CREATE OR REPLACE FUNCTION private.tl03_document_creator_name(p_board_id uuid, p_document_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE creator_name text;
BEGIN
 IF private.tl03_can_view_documents(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed TradeLink document read denied' USING ERRCODE='42501';
 END IF;

 SELECT coalesce(NULLIF(pg_catalog.btrim(p.display_name),''),
  NULLIF(pg_catalog.btrim(p.email),'')) INTO creator_name
 FROM public.tradelink_documents d
 LEFT JOIN public.profiles p ON p.id=d.created_by
 WHERE d.board_id=p_board_id AND d.id=p_document_id AND d.deleted_at IS NULL;
 RETURN creator_name;
END $function$;
