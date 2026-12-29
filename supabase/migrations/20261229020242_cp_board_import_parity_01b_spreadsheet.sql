-- CP-BOARD-IMPORT-PARITY-01B: idempotent signed spreadsheet Board creation.
-- Keep existing Board creation, folder placement, and atomic import writers unchanged.
BEGIN;
CREATE TABLE private.wm_spreadsheet_board_intents (
  actor_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  request_id uuid NOT NULL,
  input_digest text NOT NULL,
  board_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(actor_id,workspace_id,request_id)
);
ALTER TABLE private.wm_spreadsheet_board_intents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.wm_spreadsheet_board_intents FROM PUBLIC,anon,authenticated,service_role;

CREATE TABLE private.wm_spreadsheet_board_batches (
  actor_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  request_id uuid NOT NULL,
  batch_key text NOT NULL,
  receipt jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(actor_id,workspace_id,request_id,batch_key),
  FOREIGN KEY(actor_id,workspace_id,request_id)
    REFERENCES private.wm_spreadsheet_board_intents(actor_id,workspace_id,request_id)
);
ALTER TABLE private.wm_spreadsheet_board_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.wm_spreadsheet_board_batches FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.wm_spreadsheet_board_create_once(
 p_request_id uuid,p_workspace_id uuid,p_folder_id uuid,p_name text,
 p_description text,p_primary_label text,p_columns jsonb,p_source_digest text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid(); bid uuid; prior private.wm_spreadsheet_board_intents%ROWTYPE;
 digest text; tabs jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
   OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
   OR p_workspace_id IS NULL THEN
   RAISE EXCEPTION 'Signed workspace access required' USING ERRCODE='42501';
 END IF;
 IF p_request_id IS NULL OR p_source_digest IS NULL OR p_source_digest !~ '^[0-9a-f]{64}$'
   OR jsonb_typeof(p_columns) IS DISTINCT FROM 'array'
   OR char_length(btrim(coalesce(p_name,''))) NOT BETWEEN 1 AND 120
   OR char_length(btrim(coalesce(p_primary_label,''))) NOT BETWEEN 1 AND 80
   OR char_length(coalesce(p_description,''))>1200 THEN
   RAISE EXCEPTION 'Invalid reviewed spreadsheet Board creation' USING ERRCODE='22023';
 END IF;
 digest:=encode(sha256(convert_to(jsonb_build_array(p_folder_id,btrim(p_name),
   coalesce(p_description,''),btrim(p_primary_label),p_columns,p_source_digest)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0));
 SELECT * INTO prior FROM private.wm_spreadsheet_board_intents
   WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF FOUND THEN
   IF prior.input_digest IS DISTINCT FROM digest THEN
     RAISE EXCEPTION 'Spreadsheet request changed; reconcile the original request first' USING ERRCODE='PT409';
   END IF;
   IF public.work_board_access(prior.board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(
     SELECT 1 FROM public.work_boards b WHERE b.id=prior.board_id AND b.workspace_id=p_workspace_id
       AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
     RAISE EXCEPTION 'Original Board no longer available' USING ERRCODE='42501';
   END IF;
   RETURN prior.board_id;
 END IF;
 bid:=public.wm_create_board_configured(p_name,coalesce(p_description,''),p_columns);
 IF private.wm_board_is_protected(bid) IS TRUE THEN
   RAISE EXCEPTION 'Protected Board names require their existing workflow' USING ERRCODE='42501';
 END IF;
 -- Existing layout RPC checks management/session, saves only UI presentation.
 tabs:=jsonb_build_array(jsonb_build_object('key','items','label','Board items','visible',true,'schema_mode','item_only_v1'),
   jsonb_build_object('key','issues','label','APSYNTRA Issues','visible',true));
 PERFORM public.wm_board_ui_save(bid,0,btrim(p_primary_label),tabs,'{}'::jsonb);
 IF p_folder_id IS NOT NULL THEN
   -- A missing or unauthorized folder rolls back the creation and all audit records.
   PERFORM public.apsyntra_content_place_board(p_workspace_id,bid,p_folder_id);
 END IF;
 INSERT INTO private.wm_spreadsheet_board_intents(actor_id,workspace_id,request_id,input_digest,board_id)
 VALUES(actor,p_workspace_id,p_request_id,digest,bid);
 RETURN bid;
END $$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_board_create_once(uuid,uuid,uuid,text,text,text,jsonb,text) TO authenticated;

CREATE FUNCTION public.wm_spreadsheet_board_batch_once(
 p_request_id uuid,p_workspace_id uuid,p_board_id uuid,
 p_expected_updated_at timestamptz,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 actor uuid:=auth.uid(); prior private.wm_spreadsheet_board_intents%ROWTYPE;
 key_digest text; result jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
   OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
   OR p_request_id IS NULL OR p_board_id IS NULL OR public.work_board_access(p_board_id,'edit') IS DISTINCT FROM TRUE
   OR private.wm_board_is_protected(p_board_id) IS TRUE THEN
   RAISE EXCEPTION 'Signed Board access required' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
  AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
   RAISE EXCEPTION 'Board no longer available' USING ERRCODE='42501';
 END IF;
 IF p_expected_updated_at IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object'
   OR p_payload->'matches'->>'behavior' IS DISTINCT FROM 'add-new'
   OR coalesce(p_payload->>'contract','') NOT IN ('m143-v1','m143-v2') THEN
   RAISE EXCEPTION 'Invalid reviewed import batch' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('wm_spreadsheet_board:'||actor::text||':'||p_workspace_id::text||':'||p_request_id::text,0));
 SELECT * INTO prior FROM private.wm_spreadsheet_board_intents
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id;
 IF NOT FOUND OR prior.board_id IS DISTINCT FROM p_board_id THEN
   RAISE EXCEPTION 'Spreadsheet request is not authorized for this Board' USING ERRCODE='42501';
 END IF;
 key_digest:=encode(sha256(convert_to(jsonb_build_array(p_expected_updated_at,p_payload)::text,'UTF8')),'hex');
 SELECT receipt INTO result FROM private.wm_spreadsheet_board_batches
 WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id AND batch_key=key_digest;
 IF FOUND THEN RETURN result; END IF;
 IF p_payload->>'contract'='m143-v2' THEN
   result:=public.wm_import_board_wizard_extended_atomic(p_board_id,p_expected_updated_at,p_payload);
 ELSE
   result:=public.wm_import_board_wizard_atomic(p_board_id,p_expected_updated_at,p_payload);
 END IF;
 INSERT INTO private.wm_spreadsheet_board_batches(actor_id,workspace_id,request_id,batch_key,receipt)
 VALUES(actor,p_workspace_id,p_request_id,key_digest,result);
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_board_batch_once(uuid,uuid,uuid,timestamptz,jsonb) TO authenticated;
-- Authoritative verified prefix count. Never infer completed rows from manually
-- edited or coincidentally matching Board contents.
CREATE FUNCTION public.wm_spreadsheet_board_progress(
 p_request_id uuid,p_workspace_id uuid,p_board_id uuid
) RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
  OR p_workspace_id IS NULL OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id
  OR p_request_id IS NULL OR p_board_id IS NULL
  OR public.work_board_access(p_board_id,'edit') IS DISTINCT FROM TRUE
  OR private.wm_board_is_protected(p_board_id) IS TRUE
  OR NOT EXISTS(SELECT 1 FROM private.wm_spreadsheet_board_intents i
   WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id AND board_id=p_board_id)
  OR NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_board_id AND b.workspace_id=p_workspace_id
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL) THEN
  RAISE EXCEPTION 'Spreadsheet Board progress is not authorized' USING ERRCODE='42501';
 END IF;
 RETURN (SELECT coalesce(sum((receipt->>'created')::bigint),0)
  FROM private.wm_spreadsheet_board_batches WHERE actor_id=actor AND workspace_id=p_workspace_id AND request_id=p_request_id);
END $$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_board_progress(uuid,uuid,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_board_progress(uuid,uuid,uuid) TO authenticated;
COMMIT;
