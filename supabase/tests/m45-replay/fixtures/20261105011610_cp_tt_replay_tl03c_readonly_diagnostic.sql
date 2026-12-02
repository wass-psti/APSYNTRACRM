-- CP-TT-CRM-02A.8 read-only diagnostic for the CP-TL-03C replay preflight.
-- Emits only catalog and fixture-state booleans; makes no database changes.
DO $diagnostic$
DECLARE
  v_board public.work_boards%ROWTYPE;
BEGIN
  SELECT * INTO v_board
  FROM public.work_boards
  WHERE id='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid;

  RAISE EXCEPTION 'CP_TL03C_DIAGNOSTIC private_schema=%, auth_private_usage=%, session_fn=%, board_access_fn=%, module_role_fn=%, add_item_fn=%, set_cell_fn=%, archive_item_fn=%, docs_table=%, events_table=%, board_exists=%, board_workspace=%, board_name=%, board_status=%, board_archived=%, board_trashed=%, board_marker=%',
    to_regnamespace('private') IS NOT NULL,
    has_schema_privilege('authenticated','private','USAGE'),
    to_regprocedure('private.wm_board_config_session_active()') IS NOT NULL,
    to_regprocedure('public.work_board_access(uuid,text)') IS NOT NULL,
    to_regprocedure('public.module_role_for(text,uuid)') IS NOT NULL,
    to_regprocedure('public.wm_add_board_item(uuid,uuid,text)') IS NOT NULL,
    to_regprocedure('public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb)') IS NOT NULL,
    to_regprocedure('public.wm_set_board_item_archived(uuid,boolean)') IS NOT NULL,
    to_regclass('public.tradelink_documents') IS NOT NULL,
    to_regclass('public.tradelink_document_events') IS NOT NULL,
    v_board.id IS NOT NULL,
    v_board.workspace_id='00000000-0000-4000-8000-000000000001'::uuid,
    v_board.name='TradeLink',
    v_board.status='active',
    v_board.archived_at IS NULL,
    v_board.trashed_at IS NULL,
    coalesce(v_board.description LIKE '[APSYNTRA:MODULE:tradelink:v1]%',false);
END;
$diagnostic$;
