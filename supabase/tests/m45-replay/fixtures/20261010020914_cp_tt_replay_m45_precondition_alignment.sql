-- CP-TT-CRM-02A.8 disposable historical-baseline reconciliation.
-- The recovered M45 source defines module_roles_touch_updated_at, while the
-- production CP41-HF1 precondition explicitly requires no non-internal
-- triggers on module_role_assignments. Production later installs the distinct
-- crm_native_module_assignment_sync trigger in migration 20261119025306.
-- Remove only the historical baseline trigger in this disposable replay.
DO $precondition$
DECLARE
  v_trigger_count integer;
BEGIN
  SELECT count(*) INTO v_trigger_count
  FROM pg_trigger
  WHERE tgrelid = 'public.module_role_assignments'::regclass
    AND tgname = 'module_roles_touch_updated_at'
    AND NOT tgisinternal;

  IF v_trigger_count <> 1 THEN
    RAISE EXCEPTION
      'Expected exactly one recovered M45 module_roles_touch_updated_at trigger before CP41-HF1; found %',
      v_trigger_count;
  END IF;

  DROP TRIGGER module_roles_touch_updated_at
    ON public.module_role_assignments;

  IF EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgrelid = 'public.module_role_assignments'::regclass
      AND NOT tgisinternal
  ) THEN
    RAISE EXCEPTION
      'Unexpected module_role_assignments trigger remains before CP41-HF1';
  END IF;
END;
$precondition$;

-- Production catalog reconstruction: private FRT QA exemption relation.
-- Empty schema only; no production rows or sequence state are exported.
BEGIN;
SET LOCAL search_path = public, private;
CREATE TABLE private.frt_qa_auth_exemptions (
  email text NOT NULL,
  workspace_id uuid NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT frt_qa_auth_exemptions_email_check CHECK (email = lower(TRIM(BOTH FROM email)) AND POSITION(('@'::text) IN (email)) > 1),
  CONSTRAINT frt_qa_auth_exemptions_pkey PRIMARY KEY (email),
  CONSTRAINT frt_qa_auth_exemptions_workspace_exact CHECK (workspace_id = '09815a5b-70bc-41df-960c-f7c661c477a1'::uuid),
  CONSTRAINT frt_qa_auth_exemptions_workspace_id_fkey FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE RESTRICT
);
ALTER TABLE private.frt_qa_auth_exemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.frt_qa_auth_exemptions NO FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE private.frt_qa_auth_exemptions FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
