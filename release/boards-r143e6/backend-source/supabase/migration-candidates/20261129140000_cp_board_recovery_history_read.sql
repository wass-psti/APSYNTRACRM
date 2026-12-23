-- Revision 55: read-only recovery inventory; no change to existing RPC contracts or writes.
BEGIN;
CREATE FUNCTION public.wm_board_recovery_history(p_tab text,p_from timestamptz,p_to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $fn$
DECLARE actor uuid:=auth.uid(); ws uuid; result jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Signed active session required' USING ERRCODE='42501';
 END IF;
 ws:=public.current_workspace_id(actor);
 IF ws IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active') THEN
  RAISE EXCEPTION 'Active workspace required' USING ERRCODE='42501';
 END IF;
 IF p_tab IS NULL OR p_tab NOT IN ('archive','trash') OR p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to-p_from>interval '32 days' THEN
  RAISE EXCEPTION 'Invalid recovery history period' USING ERRCODE='22023';
 END IF;
 WITH visible AS MATERIALIZED (
  SELECT b.id,b.name,b.status,b.updated_at,b.archived_at,b.trashed_at
  FROM public.work_boards b
  WHERE b.workspace_id=ws AND public.work_board_access(b.id,'view') IS TRUE
 ), records AS (
  SELECT b.id,b.id AS board_id,b.name AS title,b.name AS board_name,'Boards'::text AS type,
   CASE WHEN p_tab='archive' THEN b.archived_at ELSE b.trashed_at END AS occurred_at,
   b.updated_at,
   (NOT private.wm_board_is_protected(b.id) AND public.work_board_access(b.id,'manage') IS TRUE) AS can_restore
  FROM visible b WHERE b.status=CASE WHEN p_tab='archive' THEN 'archived' ELSE 'trashed' END
  UNION ALL
  SELECT i.id,b.id,i.title,b.name,'Items'::text,i.archived_at,i.updated_at,
   public.work_board_access(b.id,'edit') IS TRUE
  FROM visible b JOIN public.work_board_items i ON i.board_id=b.id
  WHERE p_tab='archive' AND b.status='active' AND i.archived_at IS NOT NULL
   AND NOT private.wm_board_is_protected(b.id)
 )
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(r) ORDER BY r.occurred_at DESC,r.id),'[]'::jsonb)
 INTO result FROM records r WHERE r.occurred_at>=p_from AND r.occurred_at<p_to;
 RETURN result;
END;
$fn$;
REVOKE ALL ON FUNCTION public.wm_board_recovery_history(text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_recovery_history(text,timestamptz,timestamptz) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
