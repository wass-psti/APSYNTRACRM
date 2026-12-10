-- CP-TL-USE-TIME-01
-- Align the paginated TradeLink repository with the existing shared-read contract.
-- Keep the signed workspace gate, soft-delete, archive and hidden-document semantics.
DO $cp_tl_use_time_01$
DECLARE
  v_signature regprocedure := 'private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure;
  v_public_signature regprocedure := 'public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure;
  v_definition text;
  v_public_definition text;
  v_scope_clause text := E'\n   AND (\n    v_can_manage\n    OR (v_can_create AND d.created_by=v_actor)\n    OR (v_can_review AND d.archived_at IS NULL AND v_actor_email IS NOT NULL\n     AND v_actor_email IN (\n      private.tl03_review_assignee(d.document_type,d.content,\'primary\'),\n      private.tl03_review_assignee(d.document_type,d.content,\'secondary\')\n     ))\n   )';
  v_utc_clause text := 'AT TIME ZONE ''UTC''';
  v_manila_clause text := 'AT TIME ZONE ''Asia/Manila''';
  v_authenticated_exec boolean;
  v_anon_exec boolean;
  v_is_security_definer boolean;
  v_private_config text[];
  v_private_config_after text[];
  v_public_is_security_definer boolean;
BEGIN
  IF to_regprocedure('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)') IS NULL THEN
    RAISE EXCEPTION 'CP-TL-USE-TIME-01 requires the existing paginated TradeLink query.';
  END IF;

  IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NULL
     OR to_regprocedure('public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)') IS NULL THEN
    RAISE EXCEPTION 'CP-TL-USE-TIME-01 requires the existing shared-read capability and public query wrapper.';
  END IF;

  SELECT prosecdef, proconfig
  INTO v_is_security_definer, v_private_config
  FROM pg_proc
  WHERE oid = v_signature;

  IF v_is_security_definer IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'TradeLink query execution posture changed; refusing to replace the function.';
  END IF;

  SELECT
    has_function_privilege('authenticated', v_signature, 'EXECUTE'),
    has_function_privilege('anon', v_signature, 'EXECUTE')
  INTO v_authenticated_exec, v_anon_exec;

  IF v_authenticated_exec IS DISTINCT FROM TRUE OR v_anon_exec IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'TradeLink query grants changed; refusing to modify access controls.';
  END IF;

  SELECT prosecdef
  INTO v_public_is_security_definer
  FROM pg_proc
  WHERE oid = v_public_signature;

  IF v_public_is_security_definer IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'TradeLink public query wrapper execution posture changed.';
  END IF;

  SELECT
    has_function_privilege('authenticated', v_public_signature, 'EXECUTE'),
    has_function_privilege('anon', v_public_signature, 'EXECUTE')
  INTO v_authenticated_exec, v_anon_exec;

  IF v_authenticated_exec IS DISTINCT FROM TRUE OR v_anon_exec IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'TradeLink public query wrapper grants changed.';
  END IF;

  SELECT pg_catalog.pg_get_functiondef(v_public_signature)
  INTO v_public_definition;

  IF position('private.tl03_documents_query' IN v_public_definition) = 0 THEN
    RAISE EXCEPTION 'TradeLink public query wrapper no longer delegates to the private repository function.';
  END IF;

  SELECT pg_catalog.pg_get_functiondef(v_signature)
  INTO v_definition;

  IF position('private.tl03_can_view_documents(p_board_id)' IN v_definition) = 0
     OR position('d.workspace_id=v_workspace' IN v_definition) = 0
     OR position('d.deleted_at IS NULL' IN v_definition) = 0
     OR position('AND (v_can_manage OR d.hidden_at IS NULL)' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'TradeLink query no longer matches the expected shared-read and workspace-scoped contract.';
  END IF;

  IF position(v_scope_clause IN v_definition) = 0
     OR length(v_definition) - length(replace(v_definition, v_scope_clause, '')) <> length(v_scope_clause) THEN
    RAISE EXCEPTION 'Expected creator/reviewer row partition was not found exactly once.';
  END IF;

  IF length(v_definition) - length(replace(v_definition, v_utc_clause, '')) <> length(v_utc_clause) * 2 THEN
    RAISE EXCEPTION 'Expected two UTC date-boundary expressions were not found.';
  END IF;

  IF length(v_definition) - length(replace(v_definition, 'v_can_create', '')) <> length('v_can_create') * 3 THEN
    RAISE EXCEPTION 'Unexpected TradeLink query create-capability references; refusing to alter the function.';
  END IF;

  -- Shared visibility is already enforced by tl03_can_view_documents and the
  -- workspace predicate. Creator/reviewer identity is not a repository filter.
  v_definition := replace(v_definition, v_scope_clause, '');
  v_definition := replace(v_definition, ' v_can_create boolean;' || E'\n', '');
  v_definition := replace(
    v_definition,
    ' v_can_create:=coalesce(private.tl03_can_create_draft(p_board_id),false);' || E'\n',
    ''
  );

  -- Date-only filters represent Philippine calendar dates, not UTC dates.
  v_definition := replace(v_definition, v_utc_clause, v_manila_clause);

  IF position(v_scope_clause IN v_definition) > 0
     OR position('v_can_create' IN v_definition) > 0
     OR position(v_utc_clause IN v_definition) > 0
     OR length(v_definition) - length(replace(v_definition, v_manila_clause, '')) <> length(v_manila_clause) * 2
     OR position('private.tl03_can_view_documents(p_board_id)' IN v_definition) = 0
     OR position('d.workspace_id=v_workspace' IN v_definition) = 0
     OR position('d.deleted_at IS NULL' IN v_definition) = 0
     OR position('AND (v_can_manage OR d.hidden_at IS NULL)' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'TradeLink query transformation failed postflight validation.';
  END IF;

  EXECUTE v_definition;

  SELECT prosecdef, proconfig
  INTO v_is_security_definer, v_private_config_after
  FROM pg_proc
  WHERE oid = v_signature;

  IF v_is_security_definer IS DISTINCT FROM TRUE OR v_private_config_after IS DISTINCT FROM v_private_config THEN
    RAISE EXCEPTION 'TradeLink query security-definer posture changed unexpectedly.';
  END IF;

  SELECT pg_catalog.pg_get_functiondef(v_public_signature)
  INTO v_public_definition;

  IF position('private.tl03_documents_query' IN v_public_definition) = 0 THEN
    RAISE EXCEPTION 'TradeLink public query wrapper changed unexpectedly.';
  END IF;

  SELECT pg_catalog.pg_get_functiondef(v_signature)
  INTO v_definition;

  IF position(v_scope_clause IN v_definition) > 0
     OR position('v_can_create' IN v_definition) > 0
     OR position(v_utc_clause IN v_definition) > 0
     OR length(v_definition) - length(replace(v_definition, v_manila_clause, '')) <> length(v_manila_clause) * 2
     OR position('private.tl03_can_view_documents(p_board_id)' IN v_definition) = 0
     OR position('d.workspace_id=v_workspace' IN v_definition) = 0
     OR position('d.deleted_at IS NULL' IN v_definition) = 0
     OR position('AND (v_can_manage OR d.hidden_at IS NULL)' IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Installed TradeLink query did not retain the required shared-read and workspace-scoped contract.';
  END IF;

  SELECT
    has_function_privilege('authenticated', v_signature, 'EXECUTE'),
    has_function_privilege('anon', v_signature, 'EXECUTE')
  INTO v_authenticated_exec, v_anon_exec;

  IF v_authenticated_exec IS DISTINCT FROM TRUE OR v_anon_exec IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'TradeLink query grants changed unexpectedly after replacement.';
  END IF;

  SELECT prosecdef
  INTO v_public_is_security_definer
  FROM pg_proc
  WHERE oid = v_public_signature;

  SELECT
    has_function_privilege('authenticated', v_public_signature, 'EXECUTE'),
    has_function_privilege('anon', v_public_signature, 'EXECUTE')
  INTO v_authenticated_exec, v_anon_exec;

  IF v_public_is_security_definer IS DISTINCT FROM FALSE
     OR v_authenticated_exec IS DISTINCT FROM TRUE
     OR v_anon_exec IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'TradeLink public query wrapper execution posture or grants changed unexpectedly.';
  END IF;

  RAISE NOTICE 'CP-TL-USE-TIME-01 verified: shared workspace rows and Asia/Manila date boundaries; existing execution grants retained.';
END
$cp_tl_use_time_01$;
