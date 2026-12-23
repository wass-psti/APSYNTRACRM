-- CP-BOARD-UPDATES-01B: signed, bounded read projections only.
-- Existing update write, access roles, policies, and stored records are unchanged.
CREATE FUNCTION public.wm_board_item_update_counts_v1(p_board_id uuid,p_item_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 IF p_item_ids IS NULL OR cardinality(p_item_ids) NOT BETWEEN 1 AND 500
    OR array_position(p_item_ids,NULL) IS NOT NULL
    OR cardinality(p_item_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_item_ids) AS ids(id)) THEN
  RAISE EXCEPTION 'Invalid item count batch' USING ERRCODE='22023';
 END IF;
 IF (SELECT count(*) FROM public.work_board_items i
     WHERE i.board_id=p_board_id AND i.id=ANY(p_item_ids) AND i.archived_at IS NULL
       AND NOT private.wm_r143c_hidden_v1(i.group_id))<>cardinality(p_item_ids) THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_agg(jsonb_build_object('itemId',i.id,'count',c.total::text) ORDER BY i.id) INTO rows
 FROM public.work_board_items i
 CROSS JOIN LATERAL (SELECT count(*) AS total FROM public.work_board_item_updates u
  WHERE u.board_id=p_board_id AND u.item_id=i.id) c
 WHERE i.board_id=p_board_id AND i.id=ANY(p_item_ids);
 RETURN jsonb_build_object('boardId',p_board_id,'counts',rows);
END $$;

CREATE FUNCTION public.wm_board_item_updates_page_v1(
 p_board_id uuid,p_item_id uuid,p_before_at timestamptz,p_before_id bigint
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE rows jsonb; more boolean; total bigint;
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM TRUE
    OR NOT EXISTS(SELECT 1 FROM public.work_board_items i
      WHERE i.id=p_item_id AND i.board_id=p_board_id AND i.archived_at IS NULL
      AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item update view denied' USING ERRCODE='42501';
 END IF;
 IF (p_before_at IS NULL)<>(p_before_id IS NULL) OR p_before_id<=0
    OR (p_before_at IS NOT NULL AND NOT isfinite(p_before_at)) THEN
  RAISE EXCEPTION 'Invalid update cursor' USING ERRCODE='22023';
 END IF;
 WITH window_rows AS (
  SELECT id,body,created_by,created_at FROM public.work_board_item_updates
  WHERE board_id=p_board_id AND item_id=p_item_id
    AND (p_before_at IS NULL OR (created_at,id)<(p_before_at,p_before_id))
  ORDER BY created_at DESC,id DESC LIMIT 51
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
    'id',u.id::text,'body',u.body,'authorId',u.created_by,'createdAt',u.created_at)
    ORDER BY u.created_at DESC,u.id DESC),'[]'::jsonb),
    (SELECT count(*)>50 FROM window_rows)
 INTO rows,more
 FROM (SELECT * FROM window_rows ORDER BY created_at DESC,id DESC LIMIT 50) u;
 SELECT count(*) INTO total FROM public.work_board_item_updates WHERE board_id=p_board_id AND item_id=p_item_id;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
  'canPost',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'hasMore',more,'totalCount',total::text,'updates',rows);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_item_update_counts_v1(uuid,uuid[]),
 public.wm_board_item_updates_page_v1(uuid,uuid,timestamptz,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_item_update_counts_v1(uuid,uuid[]),
 public.wm_board_item_updates_page_v1(uuid,uuid,timestamptz,bigint) TO authenticated;
