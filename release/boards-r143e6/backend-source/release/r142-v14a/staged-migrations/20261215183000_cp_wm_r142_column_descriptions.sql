-- V14A STAGED ONLY. No production execution authorization.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
-- Revision 117 candidate: metadata only; test against staging before production.
CREATE TABLE private.wm_column_descriptions (
 column_id uuid PRIMARY KEY REFERENCES public.work_board_columns(id) ON DELETE CASCADE,
 description text NOT NULL CHECK (pg_catalog.char_length(description) BETWEEN 1 AND 500)
);
ALTER TABLE private.wm_column_descriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.wm_column_descriptions FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.wm_board_column_description(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_action text,p_description text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; v_text text; v_previous text;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board management denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','save') THEN RAISE EXCEPTION 'Invalid description action' USING ERRCODE='22023'; END IF;
 IF p_action='save' THEN SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 ELSE SELECT * INTO b FROM public.work_boards WHERE id=p_board_id; END IF;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before editing' USING ERRCODE='40001'; END IF;
 IF p_action='save' THEN SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE;
 ELSE SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id; END IF;
 IF c.id IS NULL OR c.system_key IS NOT NULL OR c.required OR NOT (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_') THEN RAISE EXCEPTION 'Protected or missing custom column' USING ERRCODE='42501'; END IF;
 SELECT description INTO v_previous FROM private.wm_column_descriptions WHERE column_id=c.id;
 v_previous:=coalesce(v_previous,'');v_text:=v_previous;
 IF p_action='save' THEN
  IF p_description IS NULL OR pg_catalog.char_length(p_description)>500 THEN RAISE EXCEPTION 'Description must be 500 characters or fewer' USING ERRCODE='22023'; END IF;
  v_text:=p_description;
  IF v_text IS DISTINCT FROM v_previous THEN
   IF v_text='' THEN DELETE FROM private.wm_column_descriptions WHERE column_id=c.id;
   ELSE INSERT INTO private.wm_column_descriptions(column_id,description) VALUES(c.id,v_text) ON CONFLICT(column_id) DO UPDATE SET description=excluded.description; END IF;
   PERFORM public.work_board_log(p_board_id,'column.updated','Column description updated','column',c.id::text,pg_catalog.jsonb_build_object('description_changed',true));
   UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=pg_catalog.clock_timestamp() WHERE id=p_board_id RETURNING updated_at INTO b.updated_at;
  END IF;
 END IF;
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id,'column_id',c.id,'action',p_action,'description',v_text,'updated_at',b.updated_at);
END; $$;
REVOKE ALL ON FUNCTION public.wm_board_column_description(uuid,uuid,timestamptz,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_column_description(uuid,uuid,timestamptz,text,text) TO authenticated;

-- Revision 118 candidate. Requires the validated Revision 117 migration first.
-- Metadata read only; test in staging before moving into the deployment ledger.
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

NOTIFY pgrst,'reload schema';
COMMIT;
