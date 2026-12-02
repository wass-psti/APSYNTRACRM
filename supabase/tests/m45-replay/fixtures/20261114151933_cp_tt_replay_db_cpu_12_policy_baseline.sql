-- CP-TT-CRM-02A.8 disposable-only CP-DB-CPU-12 historical policy baseline.
-- Restores the exact pre-optimization workspace policies that already exist
-- in production but are absent from the registered migration sequence.
-- The following registered migration changes only initplan evaluation placement.
-- This fixture does not change production roles, grants, policies or data.
BEGIN;

DO $policy_fixture_preflight$
DECLARE
  v_role_exists boolean;
  v_bad_rls text;
BEGIN
  SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='watchdog_board_runtime')
    INTO v_role_exists;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE (schemaname='public' AND tablename IN (
      'tool_traceability_activity','tool_traceability_request_tools',
      'tool_traceability_requests','tool_traceability_tools'
    ) AND policyname='cp1612ab_source_read_ws')
    OR (schemaname='watchdog_board' AND (
      (tablename='attachments' AND policyname='cp161_files_ws')
      OR (tablename='audit_events' AND policyname='cp161_audit_ws')
      OR (tablename='inventory_loans' AND policyname='cp161_loans_ws')
      OR (tablename='inventory_tools' AND policyname='cp161_tools_ws')
      OR (tablename='items' AND policyname='cp161_items_ws')
      OR (tablename='objects' AND policyname='cp1612d_objects_ws')
      OR (tablename='pilot_cutovers' AND policyname='cp1612b_cutover_ws')
      OR (tablename='toolbox_legacy_relations' AND policyname='cp1612e_relations_ws')
      OR (tablename='toolbox_subitems' AND policyname='cp1612f_subitems_ws')
      OR (tablename='toolbox_updates' AND policyname='cp1612f_updates_ws')
    ))
  ) THEN
    RAISE EXCEPTION 'CP-DB-CPU-12 replay fixture requires the 14 historical policies to be absent';
  END IF;

  SELECT string_agg(format('%I.%I',n.nspname,c.relname),', ' ORDER BY n.nspname,c.relname)
    INTO v_bad_rls
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE (n.nspname='public' AND c.relname IN (
      'tool_traceability_activity','tool_traceability_request_tools',
      'tool_traceability_requests','tool_traceability_tools'
    )
    OR n.nspname='watchdog_board' AND c.relname IN (
      'attachments','audit_events','inventory_loans','inventory_tools',
      'items','objects','pilot_cutovers','toolbox_legacy_relations',
      'toolbox_subitems','toolbox_updates'
    ))
    AND (c.relkind<>'r' OR NOT c.relrowsecurity);

  IF v_bad_rls IS NOT NULL THEN
    RAISE EXCEPTION 'CP-DB-CPU-12 replay fixture requires existing RLS-enabled tables: %',v_bad_rls;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='public' AND tablename='profiles'
        AND policyname='profiles_self_or_admin_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='public' AND tablename='module_role_assignments'
        AND policyname='assignments_self_or_admin_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='public' AND tablename='order_intake_activity'
        AND policyname='order_intake_activity_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='public' AND tablename='order_intake_orders'
        AND policyname='order_intake_orders_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='public' AND tablename='frt_memberships'
        AND policyname='frt_membership_self_or_gm_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies
      WHERE schemaname='huly_rewrite' AND tablename='transaction_events'
        AND policyname='huly_sb06_events_insert')
  THEN
    RAISE EXCEPTION 'CP-DB-CPU-12 replay fixture found an unexpected missing pre-existing policy';
  END IF;

  IF NOT v_role_exists THEN
    EXECUTE 'CREATE ROLE watchdog_board_runtime NOLOGIN NOINHERIT';
  END IF;
END;
$policy_fixture_preflight$;

-- The legacy Watchdog compatibility schema is not part of the M45
-- application-schema fingerprint and is absent from the registered migrations.
-- Only empty table shells and the one policy column used by CP-DB-CPU-12 are
-- reconstructed; no legacy records or additional application columns are copied.
CREATE SCHEMA watchdog_board;
CREATE TABLE watchdog_board.attachments(workspace_id uuid);
CREATE TABLE watchdog_board.audit_events(workspace_id uuid);
CREATE TABLE watchdog_board.inventory_loans(workspace_id uuid);
CREATE TABLE watchdog_board.inventory_tools(workspace_id uuid);
CREATE TABLE watchdog_board.items(workspace_id uuid);
CREATE TABLE watchdog_board.objects(workspace_id uuid);
CREATE TABLE watchdog_board.pilot_cutovers(workspace_id uuid);
CREATE TABLE watchdog_board.toolbox_legacy_relations(workspace_id uuid);
CREATE TABLE watchdog_board.toolbox_subitems(workspace_id uuid);
CREATE TABLE watchdog_board.toolbox_updates(workspace_id uuid);

ALTER TABLE watchdog_board.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.inventory_loans ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.inventory_tools ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.pilot_cutovers ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.toolbox_legacy_relations ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.toolbox_subitems ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board.toolbox_updates ENABLE ROW LEVEL SECURITY;

-- Reproduce only the existing read-only runtime ACL needed by the four
-- Tool Traceability source tables. No write privileges or role membership.
GRANT USAGE ON SCHEMA public,watchdog_board TO watchdog_board_runtime;
GRANT SELECT ON TABLE
  public.tool_traceability_activity,
  public.tool_traceability_request_tools,
  public.tool_traceability_requests,
  public.tool_traceability_tools
TO watchdog_board_runtime;

-- Tool Traceability: exact existing workspace-scoped SELECT policies.
CREATE POLICY cp1612ab_source_read_ws ON public.tool_traceability_activity
  AS PERMISSIVE FOR SELECT TO watchdog_board_runtime
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612ab_source_read_ws ON public.tool_traceability_request_tools
  AS PERMISSIVE FOR SELECT TO watchdog_board_runtime
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612ab_source_read_ws ON public.tool_traceability_requests
  AS PERMISSIVE FOR SELECT TO watchdog_board_runtime
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612ab_source_read_ws ON public.tool_traceability_tools
  AS PERMISSIVE FOR SELECT TO watchdog_board_runtime
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

-- Watchdog compatibility tables: exact existing public-role policies.
CREATE POLICY cp161_files_ws ON watchdog_board.attachments
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp161_audit_ws ON watchdog_board.audit_events
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp161_loans_ws ON watchdog_board.inventory_loans
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp161_tools_ws ON watchdog_board.inventory_tools
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp161_items_ws ON watchdog_board.items
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612d_objects_ws ON watchdog_board.objects
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612b_cutover_ws ON watchdog_board.pilot_cutovers
  AS PERMISSIVE FOR SELECT TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612e_relations_ws ON watchdog_board.toolbox_legacy_relations
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612f_subitems_ws ON watchdog_board.toolbox_subitems
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

CREATE POLICY cp1612f_updates_ws ON watchdog_board.toolbox_updates
  AS PERMISSIVE FOR ALL TO public
  USING ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true))
  WITH CHECK ((workspace_id)::text = current_setting('watchdog.workspace_id'::text,true));

DO $policy_fixture_postflight$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM pg_policies
  WHERE (schemaname='public' AND tablename IN (
      'tool_traceability_activity','tool_traceability_request_tools',
      'tool_traceability_requests','tool_traceability_tools'
    ) AND policyname='cp1612ab_source_read_ws'
    AND roles=ARRAY['watchdog_board_runtime']::name[]
    AND cmd='SELECT' AND permissive='PERMISSIVE'
    AND qual LIKE '%current_setting(''watchdog.workspace_id''%')
  ) OR (schemaname='watchdog_board' AND (
      (tablename='attachments' AND policyname='cp161_files_ws')
      OR (tablename='audit_events' AND policyname='cp161_audit_ws')
      OR (tablename='inventory_loans' AND policyname='cp161_loans_ws')
      OR (tablename='inventory_tools' AND policyname='cp161_tools_ws')
      OR (tablename='items' AND policyname='cp161_items_ws')
      OR (tablename='objects' AND policyname='cp1612d_objects_ws')
      OR (tablename='pilot_cutovers' AND policyname='cp1612b_cutover_ws')
      OR (tablename='toolbox_legacy_relations' AND policyname='cp1612e_relations_ws')
      OR (tablename='toolbox_subitems' AND policyname='cp1612f_subitems_ws')
      OR (tablename='toolbox_updates' AND policyname='cp1612f_updates_ws')
    ) AND roles=ARRAY['public']::name[] AND permissive='PERMISSIVE'
      AND qual LIKE '%current_setting(''watchdog.workspace_id''%'
      AND (cmd='SELECT' OR with_check LIKE '%current_setting(''watchdog.workspace_id''%'));
  IF v_count <> 14 THEN
    RAISE EXCEPTION 'CP-DB-CPU-12 replay fixture expected 14 exact historical workspace policies, found %',v_count;
  END IF;
END;
$policy_fixture_postflight$;

COMMIT;
