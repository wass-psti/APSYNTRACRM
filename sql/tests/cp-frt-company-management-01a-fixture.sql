-- CP-FRT-COMPANY-MANAGEMENT-01A disposable fixture.
-- Adds only the profile columns and legacy eight-argument RPC needed to test
-- the additive nine-argument wrapper. This file is used only by CI's throwaway
-- PostgreSQL container and must never be applied to production.
ALTER TABLE public.frt_companies
  ADD COLUMN IF NOT EXISTS registered_address text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS logo_path text,
  ADD COLUMN IF NOT EXISTS tax_id_number text;

-- Mirror the existing production bootstrap read contract used by the UI.
-- Production defines this in 20260929015312_frt_workspace_integration.sql.
CREATE OR REPLACE FUNCTION public.frt_bootstrap(p_workspace_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private', 'pg_temp'
AS $bootstrap$
DECLARE
  m public.frt_memberships;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT *
    INTO m
    FROM public.frt_memberships
   WHERE workspace_id = p_workspace_id
     AND user_id = auth.uid()
     AND enabled = true
     AND status = 'active';

  IF m.user_id IS NULL THEN
    RAISE EXCEPTION 'Active Fund Released Tracker membership is required';
  END IF;

  RETURN jsonb_build_object(
    'membership', to_jsonb(m),
    'companies', (
      SELECT coalesce(
        jsonb_agg(to_jsonb(c) ORDER BY c.display_order),
        '[]'::jsonb
      )
        FROM public.frt_companies c
       WHERE c.workspace_id = p_workspace_id
    )
  );
END
$bootstrap$;

REVOKE ALL ON FUNCTION public.frt_bootstrap(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frt_bootstrap(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.frt_update_company_profile(
  p_workspace_id uuid,
  p_company_code text,
  p_legal_name text,
  p_registered_address text,
  p_contact_phone text,
  p_contact_email text,
  p_logo_path text,
  p_tax_id_number text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private', 'pg_temp'
AS $fn$
DECLARE
  v_company public.frt_companies;
BEGIN
  IF auth.uid() IS NULL OR NOT private.frt_has_membership(p_workspace_id) THEN
    RAISE EXCEPTION 'Active Fund Released Tracker membership is required'
      USING errcode = '42501';
  END IF;

  IF p_company_code NOT IN ('WAO', 'WASS', 'PSTI') THEN
    RAISE EXCEPTION 'Unknown FRT company code'
      USING errcode = '22023';
  END IF;

  UPDATE public.frt_companies
     SET name = trim(p_legal_name),
         registered_address = nullif(trim(p_registered_address), ''),
         contact_phone = nullif(trim(p_contact_phone), ''),
         contact_email = nullif(trim(p_contact_email), ''),
         logo_path = p_logo_path,
         tax_id_number = nullif(trim(p_tax_id_number), '')
   WHERE workspace_id = p_workspace_id
     AND code = p_company_code
  RETURNING * INTO v_company;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'FRT company not found in this workspace'
      USING errcode = 'P0002';
  END IF;

  RETURN jsonb_build_object(
    'saved', true,
    'company', jsonb_build_object(
      'code', v_company.code,
      'name', v_company.name,
      'registeredAddress', v_company.registered_address,
      'contactPhone', v_company.contact_phone,
      'contactEmail', v_company.contact_email,
      'taxIdNumber', v_company.tax_id_number,
      'logoPath', v_company.logo_path
    )
  );
END
$fn$;

REVOKE ALL ON FUNCTION public.frt_update_company_profile(
  uuid, text, text, text, text, text, text, text
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.frt_update_company_profile(
  uuid, text, text, text, text, text, text, text
) TO authenticated;
