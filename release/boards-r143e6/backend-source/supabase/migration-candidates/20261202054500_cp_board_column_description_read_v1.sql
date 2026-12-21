-- Revision 118 candidate. Requires the validated Revision 117 migration first.
-- Metadata read only; test in staging before moving into the deployment ledger.
BEGIN;
CREATE FUNCTION public.wm_board_column_descriptions_read(p_board_id uuid,p_expected_updated_at timestamptz) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; v_descriptions jsonb;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before reading descriptions' USING ERRCODE='40001'; END IF;
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('column_id',c.id,'description',d.description) ORDER BY c.id),'[]'::jsonb) INTO v_descriptions
 FROM public.work_board_columns c JOIN private.wm_column_descriptions d ON d.column_id=c.id
 WHERE c.board_id=b.id AND c.visible IS DISTINCT FROM false AND c.system_key IS NULL AND NOT c.required AND (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_');
 RETURN pg_catalog.jsonb_build_object('board_id',b.id,'descriptions',v_descriptions);
END; $$;
REVOKE ALL ON FUNCTION public.wm_board_column_descriptions_read(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_column_descriptions_read(uuid,timestamptz) TO authenticated;
COMMIT;
