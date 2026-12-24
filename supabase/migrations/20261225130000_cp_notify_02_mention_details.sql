-- CP-NOTIFY-02: who mentioned you, and what they wrote, for the notifications panel.
-- Additive: one new read-only function. No table, row or existing function changes.
-- Only the caller's own, still-visible mentions are returned. Safe to re-run.
BEGIN;
SET LOCAL lock_timeout='5s';

DO $pre$
BEGIN
 IF pg_catalog.to_regclass('private.wm_board_update_mentions_v1') IS NULL
  OR pg_catalog.to_regclass('private.wm_board_update_replies_v1') IS NULL
  OR pg_catalog.to_regprocedure('private.wm_board_update_social_scope_v1(uuid,uuid,bigint,text)') IS NULL
  OR pg_catalog.to_regprocedure('public.current_workspace_id(uuid)') IS NULL THEN
  RAISE EXCEPTION 'Board update mentions are not installed' USING ERRCODE='55000';
 END IF;
END $pre$;

CREATE OR REPLACE FUNCTION public.wm_board_update_mention_details_v1(p_workspace_id uuid,p_ids uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN
  RAISE EXCEPTION 'Mention details scope denied' USING ERRCODE='42501';
 END IF;
 IF p_ids IS NULL OR pg_catalog.cardinality(p_ids)>50 THEN
  RAISE EXCEPTION 'Invalid mention ids' USING ERRCODE='22023';
 END IF;
 SELECT COALESCE(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'id',m.id,
   'authorId',COALESCE(r.author_id,u.created_by),
   'authorName',COALESCE(NULLIF(pg_catalog.btrim(p.display_name),''),'Board member'),
   'snippet',pg_catalog.left(pg_catalog.regexp_replace(COALESCE(r.body,u.body,''),'\s+',' ','g'),200)
  ) ORDER BY m.id),'[]'::jsonb)
 INTO result
 FROM private.wm_board_update_mentions_v1 m
 JOIN public.work_board_item_updates u ON u.id=m.update_id
 JOIN public.work_boards b ON b.id=u.board_id
 LEFT JOIN private.wm_board_update_replies_v1 r ON r.id=m.reply_id
 LEFT JOIN public.profiles p ON p.id=COALESCE(r.author_id,u.created_by)
 WHERE m.id=ANY(p_ids) AND m.recipient_id=auth.uid() AND m.notified
  AND b.workspace_id=p_workspace_id
  AND private.wm_board_update_social_scope_v1(u.board_id,u.item_id,u.id,'view');
 RETURN pg_catalog.jsonb_build_object('workspaceId',p_workspace_id,'userId',auth.uid(),'items',result);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_update_mention_details_v1(uuid,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.wm_board_update_mention_details_v1(uuid,uuid[]) TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
