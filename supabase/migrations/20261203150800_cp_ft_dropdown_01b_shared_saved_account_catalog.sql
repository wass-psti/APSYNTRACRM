-- CP-FT-DROPDOWN-01B: shared preconfigured recipient catalog.
-- Account values are provisioned separately in the existing private backend;
-- no bank account data is stored in this public migration source.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '20s';

DO $preflight$
BEGIN
 IF to_regclass('public.frt_saved_recipients') IS NULL OR
    to_regprocedure('public.frt_list_saved_recipients(uuid,text)') IS NULL OR
    to_regprocedure('public.frt_save_recipient(uuid,text,text,text,text,text)') IS NULL OR
    to_regprocedure('public.frt_set_recipient_qr(uuid,text,uuid,text,text)') IS NULL
 THEN
  RAISE EXCEPTION 'FT_DROPDOWN_01B_RECIPIENT_BASELINE_MISSING';
 END IF;
 IF (SELECT relrowsecurity FROM pg_class
     WHERE oid='public.frt_saved_recipients'::regclass) IS NOT TRUE
 THEN
  RAISE EXCEPTION 'FT_DROPDOWN_01B_RECIPIENT_RLS_DRIFT';
 END IF;
 IF has_table_privilege('authenticated','public.frt_saved_recipients','SELECT') OR
    has_table_privilege('authenticated','public.frt_saved_recipients','INSERT') OR
    has_table_privilege('authenticated','public.frt_saved_recipients','UPDATE') OR
    has_table_privilege('anon','public.frt_saved_recipients','SELECT') OR
    has_table_privilege('anon','public.frt_saved_recipients','INSERT')
 THEN
  RAISE EXCEPTION 'FT_DROPDOWN_01B_DIRECT_TABLE_GRANT_DRIFT';
 END IF;
END
$preflight$;

ALTER TABLE public.frt_saved_recipients
 ADD COLUMN IF NOT EXISTS is_preconfigured boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS catalog_key text,
 ADD COLUMN IF NOT EXISTS catalog_order smallint;

-- Shared catalog rows have no individual creator. User-saved rows retain the
-- existing creator scope and continue to be written by frt_save_recipient.
ALTER TABLE public.frt_saved_recipients
 ALTER COLUMN created_by DROP NOT NULL;

DO $constraint$
BEGIN
 IF NOT EXISTS (
  SELECT 1 FROM pg_constraint
  WHERE conrelid='public.frt_saved_recipients'::regclass
    AND conname='frt_saved_recipients_catalog_shape'
 ) THEN
  ALTER TABLE public.frt_saved_recipients
   ADD CONSTRAINT frt_saved_recipients_catalog_shape CHECK (
    (
     is_preconfigured
     AND created_by IS NULL
     AND catalog_key IS NOT NULL
     AND catalog_key ~ '^CP-FT-DROPDOWN-01B-[0-9]{3}$'
     AND catalog_order IS NOT NULL
     AND catalog_order BETWEEN 1 AND 57
    )
    OR
    (
     NOT is_preconfigured
     AND created_by IS NOT NULL
     AND catalog_key IS NULL
     AND catalog_order IS NULL
    )
   );
 END IF;
END
$constraint$;

-- Stable catalog keys make the private seed idempotent. Account number is
-- deliberately not unique: separate supplied profiles may share a number.
CREATE UNIQUE INDEX IF NOT EXISTS frt_saved_recipients_catalog_key_uidx
 ON public.frt_saved_recipients(workspace_id,company_id,catalog_key)
 WHERE is_preconfigured;
CREATE UNIQUE INDEX IF NOT EXISTS frt_saved_recipients_catalog_order_uidx
 ON public.frt_saved_recipients(workspace_id,company_id,catalog_order)
 WHERE is_preconfigured;

CREATE OR REPLACE FUNCTION public.frt_list_saved_recipients(
 p_workspace_id uuid,
 p_company text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
 v_rows jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT private.frt_has_membership(p_workspace_id) THEN
  RAISE EXCEPTION 'FRT_RECIPIENT_ACCESS_DENIED' USING ERRCODE='42501';
 END IF;
 IF p_company IS NULL OR p_company !~ '^[A-Za-z0-9_-]{1,32}$' THEN
  RAISE EXCEPTION 'FRT_RECIPIENT_BAD_COMPANY' USING ERRCODE='22023';
 END IF;

 WITH visible AS (
  SELECT sr.*
  FROM public.frt_saved_recipients sr
  JOIN public.frt_companies c
   ON c.id=sr.company_id AND c.workspace_id=sr.workspace_id
  WHERE sr.workspace_id=p_workspace_id
   AND c.code=p_company
   AND sr.is_preconfigured=true

  UNION ALL

  SELECT personal.*
  FROM (
   SELECT sr.*
   FROM public.frt_saved_recipients sr
   JOIN public.frt_companies c
    ON c.id=sr.company_id AND c.workspace_id=sr.workspace_id
   WHERE sr.workspace_id=p_workspace_id
    AND c.code=p_company
    AND sr.is_preconfigured=false
    AND sr.created_by=auth.uid()
   ORDER BY sr.created_at DESC,sr.id DESC
   LIMIT 200
  ) personal
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id',r.id,
  'recipientName',r.recipient_name,
  'accountName',r.account_name,
  'bankName',r.bank_name,
  'accountNumber',r.account_number,
  'qrPath',r.qr_object_path,
  'updatedAt',r.updated_at,
  'isPreconfigured',r.is_preconfigured
 ) ORDER BY r.is_preconfigured DESC,r.catalog_order ASC NULLS LAST,
   r.created_at DESC,r.id DESC),'[]'::jsonb)
 INTO v_rows
 FROM visible r;

 RETURN v_rows;
END
$function$;

-- Preserve the existing signed RPC contract. No new role, policy, table grant,
-- storage policy, bucket, or direct client data path is introduced.
REVOKE ALL ON FUNCTION public.frt_list_saved_recipients(uuid,text)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.frt_list_saved_recipients(uuid,text)
 TO authenticated;

NOTIFY pgrst,'reload schema';
COMMIT;
