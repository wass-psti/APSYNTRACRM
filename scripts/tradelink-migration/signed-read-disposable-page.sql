-- Disposable-only compatibility dependencies for the signed historical page query.
-- Production contracts remain unchanged.
CREATE TABLE IF NOT EXISTS private.tradelink_quotation_review_plans(
 document_id uuid NOT NULL,
 revision bigint NOT NULL,
 policy text
);
DO $fixture$
BEGIN
 IF to_regprocedure('private.tl03_quotation_assigned_stage(uuid,bigint,uuid)') IS NULL THEN
  EXECUTE 'CREATE FUNCTION private.tl03_quotation_assigned_stage(uuid,bigint,uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT NULL::text $$';
 END IF;
 IF to_regprocedure('private.tl03_quotation_approval_projection(uuid,bigint,boolean)') IS NULL THEN
  EXECUTE 'CREATE FUNCTION private.tl03_quotation_approval_projection(uuid,bigint,boolean) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT NULL::jsonb $$';
 END IF;
 IF to_regprocedure('private.tl03_latest_validation(uuid,bigint,text)') IS NULL THEN
  EXECUTE 'CREATE FUNCTION private.tl03_latest_validation(uuid,bigint,text) RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT NULL::jsonb $$';
 END IF;
END $fixture$;

-- Exact public signed RPC wrapper from production; dependency is now installed.
CREATE OR REPLACE FUNCTION public.tl03_documents_query(p_board_id uuid, p_search text, p_document_type text, p_workflow_state text, p_archive_mode text, p_visibility_mode text, p_updated_from date, p_updated_to date, p_sort_by text, p_sort_direction text, p_cursor jsonb, p_limit integer)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 SELECT private.tl03_documents_query(
  p_board_id,p_search,p_document_type,p_workflow_state,p_archive_mode,
  p_visibility_mode,p_updated_from,p_updated_to,p_sort_by,p_sort_direction,
  p_cursor,p_limit
 );
$function$;
REVOKE ALL ON FUNCTION public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)
 FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tl03_documents_query(uuid,text,text,text,text,text,date,date,text,text,jsonb,integer)
 TO authenticated;
