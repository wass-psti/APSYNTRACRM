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

  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname='watchdog_board') THEN
    RAISE EXCEPTION 'CP-DB-CPU-12 replay fixture requires watchdog_board schema to be absent before reconstruction';
  END IF;

  IF NOT v_role_exists THEN
    EXECUTE 'CREATE ROLE watchdog_board_runtime NOLOGIN NOINHERIT';
  END IF;
END;
$policy_fixture_preflight$;

-- Reconstruct the complete existing Watchdog compatibility schema from the
-- live production catalog. Only DDL/ACL metadata is reproduced; no row data is
-- copied. This is required because watchdog_board is outside registered M45
-- migrations but remains part of the certified nine-schema object inventory.
CREATE SCHEMA watchdog_board AUTHORIZATION postgres;
CREATE SEQUENCE watchdog_board."audit_events_id_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;
CREATE TABLE watchdog_board."attachments" (
  "id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "board_id" text NOT NULL,
  "item_id" uuid NOT NULL,
  "file_name" text NOT NULL,
  "content_type" text NOT NULL,
  "size_bytes" bigint NOT NULL,
  "object_key" text NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE watchdog_board."audit_events" (
  "id" bigint GENERATED ALWAYS AS IDENTITY NOT NULL,
  "workspace_id" uuid NOT NULL,
  "board_id" text NOT NULL,
  "item_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "action" text NOT NULL,
  "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE watchdog_board."inventory_loans" (
  "id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "tool_id" uuid NOT NULL,
  "borrower_id" uuid NOT NULL,
  "source_system" text,
  "source_record_id" text,
  "quantity" integer NOT NULL,
  "returned_quantity" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE watchdog_board."inventory_tools" (
  "id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "label" text NOT NULL,
  "source_system" text,
  "source_record_id" text,
  "stock_quantity" integer,
  "borrowed_quantity" integer,
  "version" bigint DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE watchdog_board."items" (
  "id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "board_id" text NOT NULL,
  "source_system" text,
  "source_record_id" text,
  "title" text NOT NULL,
  "status" text NOT NULL,
  "fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "version" bigint DEFAULT 1 NOT NULL,
  "created_by" uuid NOT NULL,
  "updated_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone
);
CREATE TABLE watchdog_board."objects" (
  "workspace_id" uuid NOT NULL,
  "board_id" text NOT NULL,
  "object_key" text NOT NULL,
  "body" bytea NOT NULL,
  "content_type" text NOT NULL,
  "sha256" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE watchdog_board."pilot_cutovers" (
  "workspace_id" uuid NOT NULL,
  "board_id" text NOT NULL,
  "source_sha256" text NOT NULL,
  "reconciliation_sha256" text NOT NULL,
  "rollback_reference" text NOT NULL,
  "approved_by" uuid NOT NULL,
  "activated_at" timestamp with time zone NOT NULL
);
CREATE TABLE watchdog_board."toolbox_legacy_relations" (
  "workspace_id" uuid NOT NULL,
  "board_id" text DEFAULT 'app/toolbox-issues'::text NOT NULL,
  "issue_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "source_system" text NOT NULL,
  "source_record_id" text NOT NULL,
  "source_payload" jsonb NOT NULL,
  "source_payload_sha256" text NOT NULL,
  "migrated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE TABLE watchdog_board."toolbox_subitems" (
  "id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "issue_id" uuid NOT NULL,
  "title" text NOT NULL,
  "status" text NOT NULL,
  "fields" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "version" bigint DEFAULT 1 NOT NULL,
  "created_by" uuid NOT NULL,
  "updated_by" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "archived_at" timestamp with time zone,
  "source_system" text,
  "source_record_id" text,
  "source_payload_sha256" text
);
CREATE TABLE watchdog_board."toolbox_updates" (
  "id" uuid NOT NULL,
  "workspace_id" uuid NOT NULL,
  "issue_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "message" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "source_system" text,
  "source_record_id" text,
  "source_payload_sha256" text
);
ALTER TABLE watchdog_board."attachments" ADD CONSTRAINT "attachments_board_id_check" CHECK (board_id = 'app/toolbox-issues'::text);
ALTER TABLE watchdog_board."attachments" ADD CONSTRAINT "attachments_object_key_key" UNIQUE (object_key);
ALTER TABLE watchdog_board."attachments" ADD CONSTRAINT "attachments_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."attachments" ADD CONSTRAINT "attachments_size_bytes_check" CHECK (size_bytes > 0 AND size_bytes <= 10485760);
ALTER TABLE watchdog_board."audit_events" ADD CONSTRAINT "audit_events_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."inventory_loans" ADD CONSTRAINT "inventory_loans_check" CHECK (returned_quantity >= 0 AND returned_quantity <= quantity);
ALTER TABLE watchdog_board."inventory_loans" ADD CONSTRAINT "inventory_loans_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."inventory_loans" ADD CONSTRAINT "inventory_loans_quantity_check" CHECK (quantity > 0);
ALTER TABLE watchdog_board."inventory_loans" ADD CONSTRAINT "inventory_loans_workspace_id_id_key" UNIQUE (workspace_id, id);
ALTER TABLE watchdog_board."inventory_loans" ADD CONSTRAINT "inventory_loans_workspace_id_source_system_source_record_id_key" UNIQUE (workspace_id, source_system, source_record_id);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_borrowed_quantity_check" CHECK (borrowed_quantity >= 0);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_check" CHECK (borrowed_quantity IS NULL OR stock_quantity IS NULL OR borrowed_quantity <= stock_quantity);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_stock_quantity_check" CHECK (stock_quantity >= 0);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_version_check" CHECK (version > 0);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_workspace_id_id_key" UNIQUE (workspace_id, id);
ALTER TABLE watchdog_board."inventory_tools" ADD CONSTRAINT "inventory_tools_workspace_id_source_system_source_record_id_key" UNIQUE (workspace_id, source_system, source_record_id);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "cp1612f_items_workspace_id_unique" UNIQUE (workspace_id, id);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "items_board_id_check" CHECK (board_id = 'app/toolbox-issues'::text);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "items_fields_check" CHECK (jsonb_typeof(fields) = 'object'::text);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "items_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "items_version_check" CHECK (version > 0);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "items_workspace_id_board_id_id_key" UNIQUE (workspace_id, board_id, id);
ALTER TABLE watchdog_board."items" ADD CONSTRAINT "items_workspace_id_board_id_source_system_source_record_id_key" UNIQUE (workspace_id, board_id, source_system, source_record_id);
ALTER TABLE watchdog_board."objects" ADD CONSTRAINT "objects_board_id_check" CHECK (board_id = 'app/toolbox-issues'::text);
ALTER TABLE watchdog_board."objects" ADD CONSTRAINT "objects_body_check" CHECK (octet_length(body) >= 1 AND octet_length(body) <= 10485760);
ALTER TABLE watchdog_board."objects" ADD CONSTRAINT "objects_check" CHECK (object_key ~~ (workspace_id::text || '/toolbox-issues/%'::text));
ALTER TABLE watchdog_board."objects" ADD CONSTRAINT "objects_content_type_check" CHECK (length(content_type) >= 3 AND length(content_type) <= 120);
ALTER TABLE watchdog_board."objects" ADD CONSTRAINT "objects_pkey" PRIMARY KEY (workspace_id, board_id, object_key);
ALTER TABLE watchdog_board."objects" ADD CONSTRAINT "objects_sha256_check" CHECK (sha256 ~ '^[a-f0-9]{64}$'::text);
ALTER TABLE watchdog_board."pilot_cutovers" ADD CONSTRAINT "pilot_cutovers_board_id_check" CHECK (board_id = ANY (ARRAY['app/toolbox-issues'::text, 'app/tool-traceability'::text]));
ALTER TABLE watchdog_board."pilot_cutovers" ADD CONSTRAINT "pilot_cutovers_pkey" PRIMARY KEY (workspace_id, board_id);
ALTER TABLE watchdog_board."pilot_cutovers" ADD CONSTRAINT "pilot_cutovers_reconciliation_sha256_check" CHECK (reconciliation_sha256 ~ '^[a-f0-9]{64}$'::text);
ALTER TABLE watchdog_board."pilot_cutovers" ADD CONSTRAINT "pilot_cutovers_rollback_reference_check" CHECK (length(TRIM(BOTH FROM rollback_reference)) >= 10 AND length(TRIM(BOTH FROM rollback_reference)) <= 1024);
ALTER TABLE watchdog_board."pilot_cutovers" ADD CONSTRAINT "pilot_cutovers_source_sha256_check" CHECK (source_sha256 ~ '^[a-f0-9]{64}$'::text);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_board_id_check" CHECK (board_id = 'app/toolbox-issues'::text);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_kind_check" CHECK (kind = ANY (ARRAY['subitem'::text, 'update'::text, 'attachment'::text]));
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_pkey" PRIMARY KEY (workspace_id, kind, source_system, source_record_id);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_source_payload_check" CHECK (jsonb_typeof(source_payload) = 'object'::text);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_source_payload_sha256_check" CHECK (source_payload_sha256 ~ '^[a-f0-9]{64}$'::text);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_source_record_id_check" CHECK (length(source_record_id) >= 1 AND length(source_record_id) <= 128);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_source_system_check" CHECK (source_system = 'toolbox-issues'::text);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_check" CHECK (source_system IS NULL AND source_record_id IS NULL AND source_payload_sha256 IS NULL OR source_system = 'toolbox-issues'::text AND source_record_id IS NOT NULL AND source_payload_sha256 IS NOT NULL);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_fields_check" CHECK (jsonb_typeof(fields) = 'object'::text);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_source_payload_sha256_check" CHECK (source_payload_sha256 IS NULL OR source_payload_sha256 ~ '^[a-f0-9]{64}$'::text);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_status_check" CHECK (length(status) >= 1 AND length(status) <= 80);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_title_check" CHECK (length(title) >= 1 AND length(title) <= 250);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_version_check" CHECK (version > 0);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_workspace_id_id_key" UNIQUE (workspace_id, id);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_workspace_id_issue_id_source_system_source_key" UNIQUE (workspace_id, issue_id, source_system, source_record_id);
ALTER TABLE watchdog_board."toolbox_updates" ADD CONSTRAINT "toolbox_updates_check" CHECK (source_system IS NULL AND source_record_id IS NULL AND source_payload_sha256 IS NULL OR source_system = 'toolbox-issues'::text AND source_record_id IS NOT NULL AND source_payload_sha256 IS NOT NULL);
ALTER TABLE watchdog_board."toolbox_updates" ADD CONSTRAINT "toolbox_updates_message_check" CHECK (length(message) >= 1 AND length(message) <= 5000);
ALTER TABLE watchdog_board."toolbox_updates" ADD CONSTRAINT "toolbox_updates_pkey" PRIMARY KEY (id);
ALTER TABLE watchdog_board."toolbox_updates" ADD CONSTRAINT "toolbox_updates_source_payload_sha256_check" CHECK (source_payload_sha256 IS NULL OR source_payload_sha256 ~ '^[a-f0-9]{64}$'::text);
ALTER TABLE watchdog_board."toolbox_updates" ADD CONSTRAINT "toolbox_updates_workspace_id_issue_id_source_system_source__key" UNIQUE (workspace_id, issue_id, source_system, source_record_id);

-- Add foreign keys only after every referenced composite unique key exists.
ALTER TABLE watchdog_board."attachments" ADD CONSTRAINT "attachments_workspace_id_board_id_item_id_fkey" FOREIGN KEY (workspace_id, board_id, item_id) REFERENCES watchdog_board.items(workspace_id, board_id, id);
ALTER TABLE watchdog_board."inventory_loans" ADD CONSTRAINT "inventory_loans_workspace_id_tool_id_fkey" FOREIGN KEY (workspace_id, tool_id) REFERENCES watchdog_board.inventory_tools(workspace_id, id);
ALTER TABLE watchdog_board."toolbox_legacy_relations" ADD CONSTRAINT "toolbox_legacy_relations_workspace_id_board_id_issue_id_fkey" FOREIGN KEY (workspace_id, board_id, issue_id) REFERENCES watchdog_board.items(workspace_id, board_id, id);
ALTER TABLE watchdog_board."toolbox_subitems" ADD CONSTRAINT "toolbox_subitems_workspace_id_issue_id_fkey" FOREIGN KEY (workspace_id, issue_id) REFERENCES watchdog_board.items(workspace_id, id);
ALTER TABLE watchdog_board."toolbox_updates" ADD CONSTRAINT "toolbox_updates_workspace_id_issue_id_fkey" FOREIGN KEY (workspace_id, issue_id) REFERENCES watchdog_board.items(workspace_id, id);
CREATE INDEX cp161_audit_item ON watchdog_board.audit_events USING btree (workspace_id, board_id, item_id, id DESC);
CREATE INDEX cp161_items_list ON watchdog_board.items USING btree (workspace_id, board_id, id) WHERE (archived_at IS NULL);
CREATE INDEX cp1612e_relations_issue ON watchdog_board.toolbox_legacy_relations USING btree (workspace_id, board_id, issue_id, kind);
CREATE INDEX cp1612f_subitems_issue ON watchdog_board.toolbox_subitems USING btree (workspace_id, issue_id, created_at, id) WHERE (archived_at IS NULL);
CREATE INDEX cp1612f_updates_issue ON watchdog_board.toolbox_updates USING btree (workspace_id, issue_id, created_at DESC, id DESC);
ALTER SEQUENCE watchdog_board."audit_events_id_seq" OWNED BY watchdog_board."audit_events"."id";
REVOKE ALL ON SEQUENCE watchdog_board."audit_events_id_seq" FROM PUBLIC, anon, authenticated, service_role, watchdog_board_runtime, postgres;
GRANT USAGE ON SEQUENCE watchdog_board."audit_events_id_seq" TO postgres;
ALTER TABLE watchdog_board."attachments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."attachments" FORCE ROW LEVEL SECURITY;
GRANT INSERT, SELECT ON TABLE watchdog_board."attachments" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."audit_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."audit_events" FORCE ROW LEVEL SECURITY;
GRANT INSERT, SELECT ON TABLE watchdog_board."audit_events" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."inventory_loans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."inventory_loans" FORCE ROW LEVEL SECURITY;
GRANT INSERT, SELECT, UPDATE ON TABLE watchdog_board."inventory_loans" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."inventory_tools" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."inventory_tools" FORCE ROW LEVEL SECURITY;
GRANT SELECT, UPDATE ON TABLE watchdog_board."inventory_tools" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."items" FORCE ROW LEVEL SECURITY;
GRANT INSERT, SELECT, UPDATE ON TABLE watchdog_board."items" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."objects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."objects" FORCE ROW LEVEL SECURITY;
GRANT DELETE, INSERT, SELECT ON TABLE watchdog_board."objects" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."pilot_cutovers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."pilot_cutovers" FORCE ROW LEVEL SECURITY;
GRANT SELECT ON TABLE watchdog_board."pilot_cutovers" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."toolbox_legacy_relations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."toolbox_legacy_relations" FORCE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."toolbox_subitems" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."toolbox_subitems" FORCE ROW LEVEL SECURITY;
GRANT INSERT, SELECT, UPDATE ON TABLE watchdog_board."toolbox_subitems" TO "watchdog_board_runtime";
ALTER TABLE watchdog_board."toolbox_updates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE watchdog_board."toolbox_updates" FORCE ROW LEVEL SECURITY;
GRANT INSERT, SELECT ON TABLE watchdog_board."toolbox_updates" TO "watchdog_board_runtime";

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
    AND qual LIKE '%current_setting(''watchdog.workspace_id''%'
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
