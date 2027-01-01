-- Add the authoritative visible personal-mute count to the existing signed
-- projection, without widening access or changing saved preferences.
BEGIN;
CREATE OR REPLACE FUNCTION private.apsyntra_board_mention_preferences_snapshot_v1(
 p_workspace_id uuid,p_actor uuid,p_board_id uuid,p_after_board_id uuid
) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE enabled boolean:=true; rev bigint:=0; muted boolean:=NULL;
 entries jsonb:='[]'::jsonb; more boolean:=false; total bigint:=NULL;
BEGIN
 SELECT p.mentions_enabled,p.revision INTO enabled,rev
 FROM private.apsyntra_board_mention_preferences p
 WHERE p.workspace_id=p_workspace_id AND p.user_id=p_actor;
 IF p_board_id IS NOT NULL THEN
  muted:=EXISTS(SELECT 1 FROM private.apsyntra_board_mention_mutes m
    WHERE m.workspace_id=p_workspace_id AND m.user_id=p_actor AND m.board_id=p_board_id);
 ELSE
  -- The count and page use exactly the same actor/workspace/ordinary-board
  -- authorization predicate. Count before the cursor, paginate after it.
  WITH eligible AS MATERIALIZED (
   SELECT b.id,b.name
   FROM private.apsyntra_board_mention_mutes m JOIN public.work_boards b ON b.id=m.board_id
   WHERE m.workspace_id=p_workspace_id AND m.user_id=p_actor AND b.workspace_id=p_workspace_id
    AND private.wm_r142_ordinary_board_v1(b.id,'view') IS TRUE
  ), bounded AS (
   SELECT id,name,row_number() OVER (ORDER BY id) AS n FROM eligible
   WHERE p_after_board_id IS NULL OR id>p_after_board_id
   ORDER BY id LIMIT 51
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY id)
    FILTER(WHERE n<=50),'[]'::jsonb),count(*)>50,(SELECT count(*) FROM eligible)
  INTO entries,more,total FROM bounded;
 END IF;
 RETURN jsonb_build_object('contract','apsyntra-own-board-mention-preferences-v1',
  'workspaceId',p_workspace_id,'actorId',p_actor,'boardId',p_board_id,
  'mentionsEnabled',coalesce(enabled,true),'revision',coalesce(rev,0),
  'boardMuted',muted,'mutedBoards',entries,'hasMore',more,'mutedTotal',total);
END $$;
REVOKE ALL ON FUNCTION private.apsyntra_board_mention_preferences_snapshot_v1(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
COMMIT;
