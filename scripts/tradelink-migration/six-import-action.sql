-- Temporary production action. Run only for the approved six-record batch.
-- This file contains no source records. Operations stage them in private separately.
BEGIN;
CREATE TABLE private.tl03_six_import_stage (
  board_id uuid NOT NULL REFERENCES public.work_boards(id),
  workspace_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  document_id uuid PRIMARY KEY,
  source_id text NOT NULL UNIQUE CHECK (source_id <> ''),
  command jsonb NOT NULL,
  CHECK (command->>'documentId' IS NOT DISTINCT FROM document_id::text),
  CHECK (command->>'sourceId' IS NOT DISTINCT FROM source_id),
  CHECK (command->>'number' IS NOT DISTINCT FROM command#>>'{payload,documentNumber}'),
  CHECK (command#>>'{evidence,originalStatus}' IS NOT DISTINCT FROM 'Approved')
);
ALTER TABLE private.tl03_six_import_stage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tl03_six_import_stage FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.tl03_six_import_action(p_execute boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $action$
DECLARE
  b constant uuid := '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
  a uuid := auth.uid();
  w uuid;
  staged integer;
  processed integer := 0;
  inserted integer := 0;
  s private.tl03_six_import_stage%ROWTYPE;
  old_command jsonb;
  doc_type text;
  receipt jsonb;
  payload jsonb;
BEGIN
  IF a IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
    OR public.module_role_for('tradelink', a) IS DISTINCT FROM 'General Manager'
    OR private.tl03_gm_approval_policy(b, a, 'po', '{}'::jsonb) IS DISTINCT FROM 'gm-creator-approval-free-v1'
    OR private.tl03_can_manage(b) IS DISTINCT FROM TRUE
  THEN RETURN jsonb_build_object('available',false); END IF;
  w := public.current_workspace_id(a);
  IF p_execute IS TRUE THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('tradelink-six-import:'||b::text,0));
  END IF;
  SELECT count(*) INTO staged FROM private.tl03_six_import_stage t
   WHERE t.board_id=b AND t.workspace_id=w AND t.actor_id=a AND t.expires_at>statement_timestamp();
  IF staged<>6 THEN RETURN jsonb_build_object('available',false); END IF;
  IF p_execute IS DISTINCT FROM TRUE THEN RETURN jsonb_build_object('available',true); END IF;

  -- Serialize document identities before acquiring the existing numbering locks.
  FOR s IN SELECT * FROM private.tl03_six_import_stage t
   WHERE t.board_id=b AND t.workspace_id=w AND t.actor_id=a AND t.expires_at>statement_timestamp()
   ORDER BY t.document_id
  LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended(s.document_id::text,0));
    payload := s.command->'payload';
    IF (payload->>'documentType'='esi' AND payload->>'documentNumber' ~ '^ESI-[0-9]{6}$')
      OR (payload->>'documentType'='po' AND payload->>'documentNumber' ~ '^PO-[0-9]{6}$')
    THEN
      IF payload->>'vendorId' IS DISTINCT FROM 'watchdog-sales'
        OR (payload ?| ARRAY['verifiedBy','verifiedByEmail','approvedBy','approvedByEmail'])
      THEN RAISE EXCEPTION 'Unexpected staged TradeLink company or reviewer'; END IF;
    ELSE RAISE EXCEPTION 'Unexpected staged TradeLink document identity'; END IF;
  END LOOP;
  IF (SELECT count(*) FROM private.tl03_six_import_stage t
     WHERE t.board_id=b AND t.workspace_id=w AND t.actor_id=a AND t.expires_at>statement_timestamp()
       AND t.command#>>'{payload,documentType}'='esi')<>3
  THEN RAISE EXCEPTION 'Unexpected staged TradeLink batch composition'; END IF;

  FOREACH doc_type IN ARRAY ARRAY['esi','po'] LOOP
    INSERT INTO private.tradelink_document_sequences(board_id,workspace_id,document_type,next_number)
     VALUES(b,w,doc_type,11130) ON CONFLICT(board_id,workspace_id,document_type) DO NOTHING;
    PERFORM next_number FROM private.tradelink_document_sequences
     WHERE board_id=b AND workspace_id=w AND document_type=doc_type FOR UPDATE;
  END LOOP;
  FOR s IN SELECT * FROM private.tl03_six_import_stage t
   WHERE t.board_id=b AND t.workspace_id=w AND t.actor_id=a AND t.expires_at>statement_timestamp()
   ORDER BY t.document_id
  LOOP
    SELECT e.command INTO old_command FROM private.tradelink_historical_import_evidence e
     WHERE e.board_id=b AND e.workspace_id=w AND e.source_id=s.source_id;
    payload := s.command->'payload';
    IF FOUND THEN
      IF old_command IS DISTINCT FROM s.command OR NOT EXISTS(
        SELECT 1 FROM public.tradelink_documents d WHERE d.id=s.document_id AND d.workspace_id=w
         AND d.board_id=b AND d.document_number=s.command->>'number' AND d.deleted_at IS NULL
      ) THEN RAISE EXCEPTION 'TradeLink historical replay conflict'; END IF;
    ELSE
      IF EXISTS(SELECT 1 FROM public.tradelink_documents d WHERE d.board_id=b AND d.workspace_id=w
        AND (d.id=s.document_id OR upper(btrim(d.document_number))=upper(s.command->>'number')))
      THEN RAISE EXCEPTION 'TradeLink historical identity collision'; END IF;
      IF private.tl03_validate_draft(payload) IS DISTINCT FROM payload
      THEN RAISE EXCEPTION 'TradeLink historical payload changed during validation'; END IF;
      receipt := private.tl03_save(b,s.document_id,0,'create',payload,'draft');
      IF receipt->>'state' IS DISTINCT FROM 'draft' OR receipt->>'documentId' IS DISTINCT FROM s.document_id::text
      THEN RAISE EXCEPTION 'Unexpected TradeLink historical save receipt'; END IF;
      INSERT INTO private.tradelink_historical_import_evidence(board_id,workspace_id,source_id,document_id,command)
       VALUES(b,w,s.source_id,s.document_id,s.command);
      inserted := inserted+1;
    END IF;
    processed := processed+1;
  END LOOP;
  IF processed<>6 THEN RAISE EXCEPTION 'TradeLink historical batch changed'; END IF;
  RETURN jsonb_build_object('available',true,'inserted',inserted,'replayed',processed-inserted);
END $action$;
REVOKE ALL ON FUNCTION private.tl03_six_import_action(boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl03_six_import_action(boolean) TO authenticated;

CREATE FUNCTION public.tl03_six_import_action(p_execute boolean)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
 SELECT private.tl03_six_import_action(p_execute)
$$;
REVOKE ALL ON FUNCTION public.tl03_six_import_action(boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl03_six_import_action(boolean) TO authenticated;
COMMIT;
