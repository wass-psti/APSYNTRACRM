-- CP-BOARD-FEED-BADGE-PERF-01: count unread updates from candidate records,
-- not every workspace board. All existing signed view and subscription semantics remain.
-- Do not alter the complete Feed, the combined inbox, or any existing access grants.
DO $guard$
BEGIN
 IF pg_catalog.md5(pg_catalog.pg_get_functiondef('private.wm_board_feed_badge_v1(uuid)'::regprocedure)) <> '0a01abc2ecfe5de06f18d1edbe632056' THEN
  RAISE EXCEPTION 'Board Feed badge projection drifted; reconcile before activating.';
 END IF;
END
$guard$;

CREATE OR REPLACE FUNCTION private.wm_board_feed_badge_v1(p_workspace_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 WITH actor AS MATERIALIZED (
  SELECT auth.uid() AS actor_id
  WHERE auth.uid() IS NOT NULL AND p_workspace_id=public.current_workspace_id(auth.uid())
 ), unread AS MATERIALIZED (
  SELECT u.id AS update_id,u.board_id,u.item_id,i.created_by,i.assignee_id,a.actor_id
  FROM actor a
  JOIN public.work_boards b ON b.workspace_id=p_workspace_id
  JOIN public.work_board_item_updates u ON u.board_id=b.id
  JOIN public.work_board_items i ON i.id=u.item_id AND i.board_id=u.board_id
  WHERE i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)
   AND NOT EXISTS(SELECT 1 FROM private.wm_board_update_feed_reads_v1 r
    WHERE r.actor_id=a.actor_id AND r.update_id=u.id)
 ), candidate_boards AS MATERIALIZED (
  SELECT DISTINCT board_id,actor_id FROM unread
 ), visible_boards AS MATERIALIZED (
  SELECT b.board_id,b.actor_id,
   coalesce(f.subscribed,EXISTS(SELECT 1 FROM public.work_board_members m
    WHERE m.board_id=b.board_id AND m.user_id=b.actor_id)) AS subscribed
  FROM candidate_boards b
  LEFT JOIN private.wm_board_feed_preferences_v1 f
   ON f.board_id=b.board_id AND f.actor_id=b.actor_id
  WHERE private.wm_r142_ordinary_board_v1(b.board_id,'view') IS TRUE
 )
 SELECT jsonb_build_object('workspaceId',p_workspace_id,'userId',auth.uid(),
  'unreadCount',count(*)::text,'asOf',statement_timestamp())
 FROM unread u JOIN visible_boards b ON b.board_id=u.board_id AND b.actor_id=u.actor_id
 LEFT JOIN private.wm_board_item_feed_preferences_v1 f
  ON f.item_id=u.item_id AND f.actor_id=u.actor_id
 WHERE coalesce(f.subscribed,b.subscribed OR coalesce(u.created_by=u.actor_id,false)
  OR coalesce(u.assignee_id=u.actor_id,false))
  OR EXISTS(SELECT 1 FROM private.wm_board_update_mentions_v1 m
   WHERE m.recipient_id=u.actor_id AND m.update_id=u.update_id AND m.notified)
$function$;
