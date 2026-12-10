-- CP-TL-USE-TIME-01
-- Interpret date-only TradeLink repository filters as Philippine calendar dates.
-- CP-TL-SHARED-VISIBILITY-02 is already installed; this follow-up changes only date boundaries.
DO $cp_tl_manila_date_filters$
DECLARE
 v_signature regprocedure;
 v_public_signature regprocedure;
 v_definition text;
 v_public_definition text;
 v_public_definition_after text;
 v_private_config text[];
 v_private_config_after text[];
 v_is_security_definer boolean;
 v_is_security_definer_after boolean;
 v_public_is_security_definer boolean;
 v_authenticated_exec boolean;
 v_anon_exec boolean;
 v_utc_clause text:='AT TIME ZONE ''UTC''';
 v_manila_clause text:='AT TIME ZONE ''Asia/Manila''';
BEGIN
 IF to_regprocedure('private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)') IS NULL
  OR to_regprocedure('public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)') IS NULL
  OR to_regprocedure('private.tl03_can_view_documents(uuid)') IS NULL THEN
  RAISE EXCEPTION 'CP-TL-USE-TIME-01 requires the installed shared TradeLink repository query.';
 END IF;

 v_signature:='private.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure;
 v_public_signature:='public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)'::regprocedure;

 SELECT prosecdef,proconfig
 INTO v_is_security_definer,v_private_config
 FROM pg_catalog.pg_proc WHERE oid=v_signature;
 IF v_is_security_definer IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'TradeLink repository execution posture changed; refusing date-only correction.';
 END IF;

 SELECT
  has_function_privilege('authenticated',v_signature,'EXECUTE'),
  has_function_privilege('anon',v_signature,'EXECUTE')
 INTO v_authenticated_exec,v_anon_exec;
 IF v_authenticated_exec IS DISTINCT FROM TRUE OR v_anon_exec IS DISTINCT FROM FALSE THEN
  RAISE EXCEPTION 'TradeLink repository execution grants changed; refusing date-only correction.';
 END IF;

 SELECT prosecdef INTO v_public_is_security_definer
 FROM pg_catalog.pg_proc WHERE oid=v_public_signature;
 SELECT
  has_function_privilege('authenticated',v_public_signature,'EXECUTE'),
  has_function_privilege('anon',v_public_signature,'EXECUTE')
 INTO v_authenticated_exec,v_anon_exec;
 IF v_public_is_security_definer IS DISTINCT FROM FALSE
  OR v_authenticated_exec IS DISTINCT FROM TRUE
  OR v_anon_exec IS DISTINCT FROM FALSE THEN
  RAISE EXCEPTION 'TradeLink public wrapper execution posture or grants changed.';
 END IF;

 SELECT pg_catalog.pg_get_functiondef(v_public_signature) INTO v_public_definition;
 IF position('private.tl03_documents_query' IN v_public_definition)=0 THEN
  RAISE EXCEPTION 'TradeLink public query wrapper no longer delegates to the private repository function.';
 END IF;

 SELECT pg_catalog.pg_get_functiondef(v_signature) INTO v_definition;
 IF position('private.tl03_can_view_documents(p_board_id)' IN v_definition)=0
  OR position('d.workspace_id=v_workspace' IN v_definition)=0
  OR position('d.deleted_at IS NULL' IN v_definition)=0
  OR position('AND (v_can_manage OR d.hidden_at IS NULL)' IN v_definition)=0
  OR position('v_can_create' IN v_definition)>0 THEN
  RAISE EXCEPTION 'TradeLink shared-read, workspace or hidden-document query contract changed.';
 END IF;

 IF length(v_definition)-length(replace(v_definition,v_utc_clause,''))<>length(v_utc_clause)*2
  OR position(v_manila_clause IN v_definition)>0 THEN
  RAISE EXCEPTION 'Expected exactly two UTC date boundaries and no existing Manila boundary.';
 END IF;

 v_definition:=replace(v_definition,v_utc_clause,v_manila_clause);
 IF position(v_utc_clause IN v_definition)>0
  OR length(v_definition)-length(replace(v_definition,v_manila_clause,''))<>length(v_manila_clause)*2
  OR position('private.tl03_can_view_documents(p_board_id)' IN v_definition)=0
  OR position('d.workspace_id=v_workspace' IN v_definition)=0
  OR position('d.deleted_at IS NULL' IN v_definition)=0
  OR position('AND (v_can_manage OR d.hidden_at IS NULL)' IN v_definition)=0 THEN
  RAISE EXCEPTION 'TradeLink Manila date-boundary transformation failed postflight validation.';
 END IF;

 EXECUTE v_definition;

 SELECT prosecdef,proconfig
 INTO v_is_security_definer_after,v_private_config_after
 FROM pg_catalog.pg_proc WHERE oid=v_signature;
 IF v_is_security_definer_after IS DISTINCT FROM v_is_security_definer
  OR v_private_config_after IS DISTINCT FROM v_private_config THEN
  RAISE EXCEPTION 'TradeLink repository execution configuration changed unexpectedly.';
 END IF;

 SELECT pg_catalog.pg_get_functiondef(v_public_signature) INTO v_public_definition_after;
 IF v_public_definition_after IS DISTINCT FROM v_public_definition THEN
  RAISE EXCEPTION 'TradeLink public query wrapper changed unexpectedly.';
 END IF;

 SELECT pg_catalog.pg_get_functiondef(v_signature) INTO v_definition;
 IF position(v_utc_clause IN v_definition)>0
  OR length(v_definition)-length(replace(v_definition,v_manila_clause,''))<>length(v_manila_clause)*2
  OR position('private.tl03_can_view_documents(p_board_id)' IN v_definition)=0
  OR position('d.workspace_id=v_workspace' IN v_definition)=0
  OR position('d.deleted_at IS NULL' IN v_definition)=0
  OR position('AND (v_can_manage OR d.hidden_at IS NULL)' IN v_definition)=0 THEN
  RAISE EXCEPTION 'Installed TradeLink query failed the Manila date-boundary postflight.';
 END IF;

 SELECT
  has_function_privilege('authenticated',v_signature,'EXECUTE'),
  has_function_privilege('anon',v_signature,'EXECUTE')
 INTO v_authenticated_exec,v_anon_exec;
 IF v_authenticated_exec IS DISTINCT FROM TRUE OR v_anon_exec IS DISTINCT FROM FALSE THEN
  RAISE EXCEPTION 'TradeLink repository execution grants changed unexpectedly.';
 END IF;

 RAISE NOTICE 'CP-TL-USE-TIME-01 verified: date-only filters use Asia/Manila; existing shared-read query, workspace predicate, hidden-document behavior, wrapper, configuration and grants are preserved.';
END
$cp_tl_manila_date_filters$;
