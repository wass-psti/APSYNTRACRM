-- M10B.1 staging: extend the same signed item-only projection; existing scope/ACL unchanged.
CREATE OR REPLACE FUNCTION public.wm_board_item_workspace_v2(p_board_id uuid,p_item_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF private.wm_r142_ordinary_board_v1(p_board_id,'view') IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_board_items i WHERE i.id=p_item_id AND i.board_id=p_board_id
  AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)) THEN
  RAISE EXCEPTION 'Item workspace view denied' USING ERRCODE='42501';
 END IF;
 RETURN jsonb_build_object('boardId',p_board_id,'itemId',p_item_id,
  'canAttach',private.wm_r142_ordinary_board_v1(p_board_id,'edit') IS TRUE,
  'files',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'id',f.id,'file_name',f.file_name,'mime_type',f.mime_type,'size_bytes',f.size_bytes,'storage_path',f.storage_path,
   'created_at',f.created_at,'author_name',coalesce(nullif(p.display_name,''),'Board member'),
   'sha256',f.attachment_sha256,'update_id',u.id::text,'reply_id',f.reply_id
  ) ORDER BY f.created_at DESC,f.id DESC)
  FROM public.work_board_item_files f LEFT JOIN public.profiles p ON p.id=f.created_by
  LEFT JOIN private.wm_board_update_replies_v1 r ON r.id=f.reply_id
  LEFT JOIN public.work_board_item_updates u ON u.id=coalesce(f.update_id,r.update_id) AND u.board_id=f.board_id AND u.item_id=f.item_id
  WHERE f.board_id=p_board_id AND f.item_id=p_item_id),'[]'::jsonb),
  'activity',coalesce((WITH item_events AS (
    -- Existing item history, including metadata-only rows. Only an explicitly
    -- recorded pair is shown: neither current item values nor dates are inferred.
    SELECT e.id,e.event_type,e.message,e.created_at,e.actor_id,e.payload
    FROM public.work_board_events e WHERE e.board_id=p_board_id AND e.entity_type='item' AND e.entity_id=p_item_id::text
    UNION ALL
    -- Bulk status already records a single board event. Project only this item's
    -- explicit participation, and only its own optional change pair. No audit fan-out.
    SELECT e.id,'item.cell_updated'::text,'Bulk status action recorded'::text,e.created_at,e.actor_id,
     jsonb_build_object('column_name',coalesce(ch.item->>'column_name','Status'),
       'group_name',ch.item->'group_name','activity_change',ch.item->'activity_change')
    FROM public.work_board_events e
    LEFT JOIN LATERAL (
      SELECT CASE WHEN count(*)=1 THEN jsonb_agg(x.value)->0 ELSE NULL END AS item
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(e.payload->'activity_changes')='array'
        THEN e.payload->'activity_changes' ELSE '[]'::jsonb END) x(value)
      WHERE x.value->>'item_id'=p_item_id::text
    ) ch ON true
    WHERE e.board_id=p_board_id AND e.entity_type='board' AND e.entity_id=p_board_id::text
      AND e.event_type='items.bulk_status' AND jsonb_typeof(e.payload->'item_ids')='array'
      AND e.payload->'item_ids' @> jsonb_build_array(p_item_id::text)
   ), paired AS (
    SELECT e.*,CASE WHEN e.event_type IN ('item.cell_updated','item.updated')
      AND jsonb_typeof(e.payload->'activity_change')='object'
      AND (e.payload->'activity_change') ?& ARRAY['before','after']
      THEN e.payload->'activity_change' ELSE NULL END AS pair FROM item_events e
   ) SELECT jsonb_agg(jsonb_build_object('id',e.id::text,'event_type',e.event_type,'message',e.message,
    'created_at',e.created_at,'actor_id',e.actor_id,'actor_name',coalesce(nullif(p.display_name,''),'Board member'),
    'column_name',CASE WHEN e.event_type='item.cell_updated' AND jsonb_typeof(e.payload->'column_name')='string'
     THEN left(e.payload->>'column_name',240) ELSE NULL END,
    'group_name',CASE WHEN jsonb_typeof(e.payload->'group_name')='string' THEN left(e.payload->>'group_name',240) ELSE NULL END,
    'change',CASE WHEN e.pair IS NOT NULL THEN jsonb_build_object('before',e.pair->'before','after',e.pair->'after',
       'beforeJson',(e.pair->'before')::text,'afterJson',(e.pair->'after')::text) ELSE NULL END
   ) ORDER BY e.created_at DESC,e.id DESC) FROM paired e LEFT JOIN public.profiles p ON p.id=e.actor_id),'[]'::jsonb));
END $$;

-- M10B used this exact signed-only ACL; retain it on replacement.
REVOKE ALL ON FUNCTION public.wm_board_item_workspace_v2(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_item_workspace_v2(uuid,uuid) TO authenticated;
