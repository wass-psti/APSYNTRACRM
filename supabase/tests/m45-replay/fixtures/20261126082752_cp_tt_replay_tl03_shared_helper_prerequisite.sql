-- CP-TT-CRM-02A.8 disposable-only TradeLink shared-access prerequisite.
-- The registered 20261126082753 verification migration expects this helper,
-- while the later 20261126093000 migration creates it in the chronological
-- production migration set. Recreate the exact verified production definition
-- only for the intervening verification migration; the next fixture removes it
-- so the registered creation migration can execute its own preflight unchanged.
BEGIN;

DO $tl03_helper_preflight$
BEGIN
 IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'TradeLink shared-access helper must be absent before its disposable prerequisite fixture';
 END IF;
END;
$tl03_helper_preflight$;

CREATE FUNCTION private.tl03_can_view_documents(p_board_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $view$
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
$view$;

DO $tl03_helper_postflight$
BEGIN
 IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NULL
  OR md5(pg_get_functiondef('private.tl03_can_view_documents(uuid)'::regprocedure))
    IS DISTINCT FROM '2004d7244c468f4d25047ab8f9f0d566'
 THEN
  RAISE EXCEPTION 'Disposable TradeLink helper does not match the production definition';
 END IF;
END;
$tl03_helper_postflight$;

COMMIT;
