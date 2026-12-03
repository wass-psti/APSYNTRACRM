-- CP-FT-DROPDOWN-01B disposable PostgreSQL 17 acceptance.
-- Uses synthetic records only; never contains production account details.
\set ON_ERROR_STOP on
BEGIN;

-- The existing SEC10 fixture provides the primary WAO row. Add any missing
-- company contexts only inside this disposable transaction.
DO $company_fixture$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
BEGIN
 INSERT INTO public.frt_companies(workspace_id,code,name,display_order)
 SELECT w,missing.code,missing.name,base.max_order+missing.ord
 FROM (
  SELECT v.code,v.name,row_number() OVER (ORDER BY v.code)::integer ord
  FROM (VALUES
   ('WAO','Watchdog Automation OPC'),
   ('WASS','Watchdog Automation Sales & Services'),
   ('PSTI','Process Solutions Technology Inc.')
  ) AS v(code,name)
  WHERE NOT EXISTS (
   SELECT 1 FROM public.frt_companies c
   WHERE c.workspace_id=w AND c.code=v.code
  )
 ) missing
 CROSS JOIN (
  SELECT coalesce(max(display_order),0) max_order
  FROM public.frt_companies WHERE workspace_id=w
 ) base
 ON CONFLICT (workspace_id,code) DO NOTHING;
END
$company_fixture$;

DO $preflight$
BEGIN
 IF (SELECT relrowsecurity FROM pg_class
     WHERE oid='public.frt_saved_recipients'::regclass) IS NOT TRUE
 THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_RLS_DISABLED'; END IF;
 IF has_table_privilege('authenticated','public.frt_saved_recipients','SELECT') OR
    has_table_privilege('authenticated','public.frt_saved_recipients','INSERT') OR
    has_table_privilege('authenticated','public.frt_saved_recipients','UPDATE') OR
    has_table_privilege('authenticated','public.frt_saved_recipients','DELETE') OR
    has_table_privilege('anon','public.frt_saved_recipients','SELECT') OR
    has_function_privilege('anon','public.frt_list_saved_recipients(uuid,text)','EXECUTE') OR
    NOT has_function_privilege('authenticated','public.frt_list_saved_recipients(uuid,text)','EXECUTE')
 THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_GRANT_DRIFT'; END IF;
 IF (SELECT attnotnull FROM pg_attribute
     WHERE attrelid='public.frt_saved_recipients'::regclass
       AND attname='created_by' AND NOT attisdropped) IS NOT FALSE
 THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_CREATED_BY_NOT_NULL'; END IF;
END
$preflight$;

CREATE TEMP TABLE cp_ft_dropdown_fixture (
 catalog_order smallint PRIMARY KEY,
 catalog_key text NOT NULL UNIQUE,
 account_name text NOT NULL,
 bank_name text NOT NULL,
 account_number text NOT NULL
) ON COMMIT DROP;

INSERT INTO cp_ft_dropdown_fixture(catalog_order,catalog_key,account_name,bank_name,account_number)
SELECT n::smallint,
 'CP-FT-DROPDOWN-01B-'||lpad(n::text,3,'0'),
 'Synthetic Recipient '||n,
 CASE WHEN n%2=0 THEN 'BPI' ELSE 'UBP' END,
 CASE WHEN n IN (1,6) THEN '0000123456' ELSE 'SYN-'||lpad(n::text,4,'0') END
FROM generate_series(1,57) n;

-- Run twice to prove stable-key upsert behavior and preservation of duplicate
-- account numbers as distinct catalog entries.
INSERT INTO public.frt_saved_recipients(
 workspace_id,company_id,created_by,is_preconfigured,catalog_key,catalog_order,
 recipient_name,account_name,bank_name,account_number
)
SELECT c.workspace_id,c.id,NULL,true,f.catalog_key,f.catalog_order,
 f.account_name,f.account_name,f.bank_name,f.account_number
FROM public.frt_companies c
CROSS JOIN cp_ft_dropdown_fixture f
WHERE c.workspace_id='00000000-0000-4000-8000-000000000001'::uuid
 AND c.code IN ('WASS','WAO','PSTI')
ON CONFLICT (workspace_id,company_id,catalog_key) WHERE is_preconfigured
DO UPDATE SET
 catalog_order=excluded.catalog_order,
 recipient_name=excluded.recipient_name,
 account_name=excluded.account_name,
 bank_name=excluded.bank_name,
 account_number=excluded.account_number,
 updated_at=now();

INSERT INTO public.frt_saved_recipients(
 workspace_id,company_id,created_by,is_preconfigured,catalog_key,catalog_order,
 recipient_name,account_name,bank_name,account_number
)
SELECT c.workspace_id,c.id,NULL,true,f.catalog_key,f.catalog_order,
 f.account_name,f.account_name,f.bank_name,f.account_number
FROM public.frt_companies c
CROSS JOIN cp_ft_dropdown_fixture f
WHERE c.workspace_id='00000000-0000-4000-8000-000000000001'::uuid
 AND c.code IN ('WASS','WAO','PSTI')
ON CONFLICT (workspace_id,company_id,catalog_key) WHERE is_preconfigured
DO UPDATE SET
 catalog_order=excluded.catalog_order,
 recipient_name=excluded.recipient_name,
 account_name=excluded.account_name,
 bank_name=excluded.bank_name,
 account_number=excluded.account_number,
 updated_at=now();

DO $catalog$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 duplicate_count integer;
BEGIN
 IF (SELECT count(*) FROM public.frt_companies
     WHERE workspace_id=w AND code IN ('WASS','WAO','PSTI'))<>3
 THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_COMPANY_FIXTURE_MISSING'; END IF;
 IF EXISTS (
  SELECT c.code
  FROM public.frt_companies c
  LEFT JOIN public.frt_saved_recipients r
   ON r.workspace_id=c.workspace_id AND r.company_id=c.id AND r.is_preconfigured
  WHERE c.workspace_id=w AND c.code IN ('WASS','WAO','PSTI')
  GROUP BY c.code
  HAVING count(r.id)<>57
 ) THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_CATALOG_COUNT_OR_IDEMPOTENCE_FAILED'; END IF;
 SELECT count(*) INTO duplicate_count
 FROM public.frt_saved_recipients r
 JOIN public.frt_companies c ON c.id=r.company_id AND c.workspace_id=r.workspace_id
 WHERE r.workspace_id=w AND c.code='WAO'
  AND r.is_preconfigured AND r.account_number='0000123456';
 IF duplicate_count<>2 THEN
  RAISE EXCEPTION 'FT_DROPDOWN_01B_DUPLICATE_ACCOUNT_NUMBER_WAS_MERGED';
 END IF;
 IF EXISTS (
  SELECT 1 FROM public.frt_saved_recipients
  WHERE workspace_id=w AND is_preconfigured AND created_by IS NOT NULL
 ) THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_CATALOG_CREATOR_NOT_NULL'; END IF;
END
$catalog$;

SET ROLE authenticated;
DO $signed$
DECLARE
 w uuid:='00000000-0000-4000-8000-000000000001';
 actor uuid:='00000000-0000-4000-8000-00000000000b';
 rows jsonb;
 personal_id uuid;
 duplicate_count integer;
 saved jsonb;
 company_code text;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);

 rows:=public.frt_list_saved_recipients(w,'WAO');
 IF jsonb_array_length(rows)<>57 OR
    rows->0->>'recipientName'<>'Synthetic Recipient 1' OR
    rows->56->>'recipientName'<>'Synthetic Recipient 57' OR
    rows->0->>'accountNumber'<>'0000123456' OR
    rows->0->>'isPreconfigured'<>'true'
 THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_SIGNED_ORDER_OR_STRING_PRESERVATION_FAILED'; END IF;

 SELECT count(*) INTO duplicate_count
 FROM jsonb_array_elements(rows) AS entry(value)
 WHERE entry.value->>'accountNumber'='0000123456';
 IF duplicate_count<>2 THEN
  RAISE EXCEPTION 'FT_DROPDOWN_01B_DUPLICATE_PROFILE_NOT_PRESERVED';
 END IF;

 saved:=public.frt_save_recipient(w,'WAO','Personal Supplier',
  'Personal Holder','Synthetic Bank','PERSONAL-0001');
 personal_id:=(saved->>'id')::uuid;
 rows:=public.frt_list_saved_recipients(w,'WAO');
 IF jsonb_array_length(rows)<>58 OR
    rows->57->>'id'<>personal_id::text OR
    rows->57->>'isPreconfigured'<>'false'
 THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_PERSONAL_SAVED_ACCOUNT_COMPATIBILITY_FAILED'; END IF;

 FOREACH company_code IN ARRAY ARRAY['WASS','PSTI'] LOOP
  rows:=public.frt_list_saved_recipients(w,company_code);
  IF jsonb_array_length(rows)<>57 OR
     rows->0->>'recipientName'<>'Synthetic Recipient 1' OR
     rows->56->>'recipientName'<>'Synthetic Recipient 57'
  THEN RAISE EXCEPTION 'FT_DROPDOWN_01B_COMPANY_SCOPE_FAILED: %',company_code; END IF;
 END LOOP;

 RAISE NOTICE 'PASS CP-FT-DROPDOWN-01B signed catalog, 3 company scopes, duplicate preservation and personal save compatibility';
END
$signed$;
RESET ROLE;
ROLLBACK;
