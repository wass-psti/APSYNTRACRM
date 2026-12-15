-- CP-FRT-COMPANY-MANAGEMENT-01A — persist the editable short company name.
-- Additive and backward-compatible: retain the existing eight-argument profile RPC.
BEGIN;

ALTER TABLE public.frt_companies
  ADD COLUMN IF NOT EXISTS short_name text;

UPDATE public.frt_companies
   SET short_name = code
 WHERE nullif(btrim(short_name), '') IS NULL;

DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conrelid = 'public.frt_companies'::regclass
       AND conname = 'frt_companies_short_name_length_check'
  ) THEN
    ALTER TABLE public.frt_companies
      ADD CONSTRAINT frt_companies_short_name_length_check
      CHECK (
        short_name IS NULL
        OR char_length(btrim(short_name)) BETWEEN 1 AND 80
      );
  END IF;
END
$constraint$;

COMMENT ON COLUMN public.frt_companies.short_name IS
  'Editable short company name shown in Fund Tracker company management; existing rows are initialized from the company code and new rows may remain unconfigured until edited.';

CREATE OR REPLACE FUNCTION public.frt_update_company_profile_v2(
  p_workspace_id uuid,
  p_company_code text,
  p_legal_name text,
  p_registered_address text,
  p_contact_phone text,
  p_contact_email text,
  p_logo_path text,
  p_tax_id_number text,
  p_short_name text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private', 'pg_temp'
AS $fn$
DECLARE
  v_result jsonb;
  v_short_name text := nullif(btrim(p_short_name), '');
BEGIN
  -- Delegate existing validation, membership scope, locking and profile writes
  -- to the original RPC so its established behavior remains authoritative.
  -- The new field is validated only after that established contract succeeds.
  v_result := public.frt_update_company_profile(
    p_workspace_id,
    p_company_code,
    p_legal_name,
    p_registered_address,
    p_contact_phone,
    p_contact_email,
    p_logo_path,
    p_tax_id_number
  );

  IF v_short_name IS NULL OR char_length(v_short_name) > 80 THEN
    RAISE EXCEPTION 'Short company name must contain 1 to 80 characters'
      USING errcode = '22023';
  END IF;

  UPDATE public.frt_companies
     SET short_name = v_short_name
   WHERE workspace_id = p_workspace_id
     AND code = p_company_code;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FRT company not found in this workspace'
      USING errcode = 'P0002';
  END IF;

  RETURN jsonb_set(
    v_result,
    '{company,shortName}',
    to_jsonb(v_short_name),
    true
  );
END
$fn$;

REVOKE ALL ON FUNCTION public.frt_update_company_profile_v2(
  uuid, text, text, text, text, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frt_update_company_profile_v2(
  uuid, text, text, text, text, text, text, text, text
) TO authenticated;

COMMIT;
