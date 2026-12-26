-- Read-only Status header indicators. No policy recipient IDs, labels, or private rows are exposed.
CREATE FUNCTION private.wm_status_policy_indicators_v1(p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM true
 OR private.wm_status_policy_ordinary_v1(p_board_id) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Ordinary board view denied' USING ERRCODE='42501';
 END IF;
 SELECT jsonb_build_object('board_id',b.id,'updated_at',b.updated_at,'view_restriction_supported',false,
  'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('column_id',c.id,
   'required',s.required,'editing_restricted',s.edit_allowed_user_ids IS NOT NULL) ORDER BY c.id)
   FROM private.wm_status_policy_v1 s JOIN public.work_board_columns c ON c.id=s.column_id AND c.board_id=s.board_id
   WHERE s.board_id=b.id AND c.data_type='status' AND c.system_key IS NULL AND NOT c.required
    AND (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
    AND (s.required OR s.edit_allowed_user_ids IS NOT NULL)), '[]'::jsonb))
 INTO result FROM public.work_boards b WHERE b.id=p_board_id;
 IF result IS NULL THEN RAISE EXCEPTION 'Ordinary board view denied' USING ERRCODE='42501'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION private.wm_status_policy_indicators_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.wm_status_policy_indicators_v1(uuid) TO authenticated;
CREATE FUNCTION public.wm_board_status_policy_indicators_v1(p_board_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT private.wm_status_policy_indicators_v1(p_board_id)
$$;
REVOKE ALL ON FUNCTION public.wm_board_status_policy_indicators_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_policy_indicators_v1(uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
