-- Add an empty, workspace-scoped payment account directory. No data backfill.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';

CREATE TABLE private.tradelink_payment_bank_accounts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE RESTRICT,
 issuer_id text NOT NULL,
 currency text NOT NULL CHECK (currency IN ('PHP','USD','EUR','GBP','JPY','CNY','SGD','AUD','SAR')),
 bank text NOT NULL CHECK (char_length(bank) BETWEEN 1 AND 120),
 account_name text NOT NULL CHECK (char_length(account_name) BETWEEN 1 AND 160),
 account_number text NOT NULL CHECK (char_length(account_number) BETWEEN 1 AND 64),
 account_type text NOT NULL CHECK (char_length(account_type) BETWEEN 1 AND 64),
 branch_code text NOT NULL CHECK (char_length(branch_code) <= 40),
 swift_code text NOT NULL CHECK (swift_code='' OR swift_code ~ '^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$'),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 retired_at timestamptz
);
ALTER TABLE private.tradelink_payment_bank_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tradelink_payment_bank_accounts FROM PUBLIC,anon,authenticated;
CREATE INDEX tl_bank_payment_scope ON private.tradelink_payment_bank_accounts(workspace_id,issuer_id,currency)
 WHERE retired_at IS NULL;
CREATE UNIQUE INDEX tl_bank_active_account_unique ON private.tradelink_payment_bank_accounts(
 workspace_id,issuer_id,currency,lower(bank),account_number
) WHERE retired_at IS NULL;

-- Return only masked account information needed to identify a payment option.
CREATE FUNCTION private.tl05_payment_bank_option(a private.tradelink_payment_bank_accounts)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=''
AS $option$
 SELECT pg_catalog.jsonb_build_object('id',a.id,'bank',a.bank,'accountName',a.account_name,
 'accountType',a.account_type,'lastFour',CASE WHEN pg_catalog.length(a.account_number)>4
  THEN pg_catalog.right(a.account_number,4) ELSE '••••' END);
$option$;
REVOKE ALL ON FUNCTION private.tl05_payment_bank_option(private.tradelink_payment_bank_accounts)
 FROM PUBLIC,anon,authenticated;

-- The existing role and signed session checks stay authoritative.
CREATE FUNCTION private.tl05_payment_banks(
 p_board_id uuid,p_issuer text,p_currency text,p_operation text,p_fields jsonb DEFAULT NULL,p_account_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $banks$
DECLARE
 v_actor uuid:=auth.uid();
 v_workspace uuid;
 v_account private.tradelink_payment_bank_accounts;
BEGIN
 IF v_actor IS NULL OR p_board_id IS DISTINCT FROM '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
  OR NOT (private.tl03_can_manage(p_board_id) IS TRUE OR
          (p_operation='list' AND private.tl03_can_view_documents(p_board_id) IS TRUE))
 THEN RAISE EXCEPTION 'TradeLink payment bank access denied' USING ERRCODE='42501'; END IF;
 v_workspace:=public.current_workspace_id(v_actor);
 IF v_workspace IS NULL THEN RAISE EXCEPTION 'TradeLink workspace unavailable' USING ERRCODE='42501'; END IF;
 IF p_operation IS NULL OR p_operation NOT IN ('list','create','retire')
  OR p_currency IS NULL OR p_currency NOT IN ('PHP','USD','EUR','GBP','JPY','CNY','SGD','AUD','SAR')
  OR NOT EXISTS (SELECT 1 FROM private.tradelink_company_profile_versions v WHERE v.profile_id=p_issuer)
 THEN RAISE EXCEPTION 'Invalid TradeLink payment bank scope' USING ERRCODE='22023'; END IF;

 IF p_operation='list' THEN
  RETURN (SELECT COALESCE(pg_catalog.jsonb_agg(private.tl05_payment_bank_option(a)
   ORDER BY a.bank,a.account_name,a.id),'[]'::jsonb)
   FROM private.tradelink_payment_bank_accounts a
   WHERE a.workspace_id=v_workspace AND a.issuer_id=p_issuer AND a.currency=p_currency AND a.retired_at IS NULL);
 END IF;
 IF p_operation='retire' THEN
  UPDATE private.tradelink_payment_bank_accounts
  SET retired_at=pg_catalog.clock_timestamp()
  WHERE id=p_account_id AND workspace_id=v_workspace AND issuer_id=p_issuer AND currency=p_currency AND retired_at IS NULL
  RETURNING * INTO v_account;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payment bank account no longer active' USING ERRCODE='PT409'; END IF;
  RETURN private.tl05_payment_bank_option(v_account);
 END IF;

 IF pg_catalog.jsonb_typeof(p_fields) IS DISTINCT FROM 'object'
  OR pg_catalog.octet_length(p_fields::text)>4096
  OR (p_fields - ARRAY['bank','accountName','accountNumber','accountType','branchCode','swiftCode'])<>'{}'::jsonb
  OR EXISTS (SELECT 1 FROM pg_catalog.jsonb_each(p_fields) f
   WHERE pg_catalog.jsonb_typeof(f.value) IS DISTINCT FROM 'string' OR f.value #>> '{}' ~ '[[:cntrl:]]')
  OR EXISTS (SELECT 1 FROM pg_catalog.unnest(ARRAY['bank','accountName','accountNumber','accountType']) k
   WHERE COALESCE(pg_catalog.btrim(p_fields->>k),'')='')
 THEN RAISE EXCEPTION 'Invalid TradeLink payment bank fields' USING ERRCODE='22023'; END IF;
 BEGIN
  INSERT INTO private.tradelink_payment_bank_accounts
   (workspace_id,issuer_id,currency,bank,account_name,account_number,account_type,branch_code,swift_code,created_by)
  VALUES (v_workspace,p_issuer,p_currency,pg_catalog.btrim(p_fields->>'bank'),
   pg_catalog.btrim(p_fields->>'accountName'),pg_catalog.btrim(p_fields->>'accountNumber'),
   pg_catalog.btrim(p_fields->>'accountType'),COALESCE(pg_catalog.btrim(p_fields->>'branchCode'),''),
   COALESCE(pg_catalog.upper(pg_catalog.btrim(p_fields->>'swiftCode')),''),v_actor)
  RETURNING * INTO v_account;
 EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'An active account with that number is already configured' USING ERRCODE='PT409';
 WHEN check_violation THEN
  RAISE EXCEPTION 'Invalid TradeLink payment bank fields' USING ERRCODE='22023';
 END;
 RETURN private.tl05_payment_bank_option(v_account);
END;
$banks$;
REVOKE ALL ON FUNCTION private.tl05_payment_banks(uuid,text,text,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.tl05_payment_banks(uuid,text,text,text,jsonb,uuid) TO authenticated;
CREATE FUNCTION public.tl05_payment_banks(
 p_board_id uuid,p_issuer text,p_currency text,p_operation text,p_fields jsonb DEFAULT NULL,p_account_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=''
AS $public$
 SELECT private.tl05_payment_banks(p_board_id,p_issuer,p_currency,p_operation,p_fields,p_account_id);
$public$;
REVOKE ALL ON FUNCTION public.tl05_payment_banks(uuid,text,text,text,jsonb,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.tl05_payment_banks(uuid,text,text,text,jsonb,uuid) TO authenticated;

-- Persist an opaque account ID in ESI draft content and resolve it on the
-- server into the immutable snapshot for that revision, never from input data.
DO $migration$
DECLARE
 validator text:=pg_catalog.pg_get_functiondef('private.tl03_validate_draft(jsonb)'::regprocedure);
 capture text:=pg_catalog.pg_get_functiondef('private.tl04_capture_document_render_snapshot()'::regprocedure);
 key_line text:=$key$'receivedBy','drIncludePricing','checkedBy','deliveredBy'$key$;
 verdict text:=$guard$ IF p_data ? 'paymentBankAccountId' AND (
  p_data->>'documentType' IS DISTINCT FROM 'esi'
  OR (p_data->'paymentBankAccountId' <> 'null'::jsonb AND (
   pg_catalog.jsonb_typeof(p_data->'paymentBankAccountId') IS DISTINCT FROM 'string'
   OR p_data->>'paymentBankAccountId' !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
   OR NOT (p_data ? 'currency')
  ))
 ) THEN RAISE EXCEPTION 'Invalid Electronic SI payment bank reference' USING ERRCODE='22023'; END IF;
$guard$;
 lookup text:=$snapshot$
 IF TG_OP='UPDATE' THEN
  IF OLD.content->>'paymentBankAccountId' IS NOT NULL AND NOT (NEW.content ? 'paymentBankAccountId') THEN
   RAISE EXCEPTION 'Reload TradeLink before changing an invoice with a saved payment bank' USING ERRCODE='PT409';
  END IF;
 END IF;
 IF NEW.content->>'paymentBankAccountId' IS NOT NULL THEN
  IF NEW.document_type IS DISTINCT FROM 'esi' THEN
   RAISE EXCEPTION 'Payment bank references require Electronic SI' USING ERRCODE='22023';
  END IF;
  -- Continuing to use the same bank on a new revision keeps the original
  -- instructions, even if it was since retired. A changed scope must reselect.
  IF TG_OP='UPDATE' THEN
   SELECT r.render_snapshot->'paymentBank' INTO v_payment_bank
  FROM private.tradelink_document_render_snapshots r
  WHERE r.document_id=NEW.id AND r.workspace_id=NEW.workspace_id
   AND r.revision=OLD.revision
   AND r.render_snapshot->'paymentBank'->>'id'=NEW.content->>'paymentBankAccountId'
   AND r.render_snapshot->'paymentBank'->>'currency'=NEW.content->>'currency'
   AND r.render_snapshot->'company'->>'id'=v_snapshot->'company'->>'id';
  END IF;
  IF v_payment_bank IS NULL THEN
   SELECT pg_catalog.jsonb_build_object('id',a.id,'currency',a.currency,'bank',a.bank,
    'accountName',a.account_name,'accountNumber',a.account_number,'accountType',a.account_type,
    'branchCode',a.branch_code,'swiftCode',a.swift_code)
   INTO v_payment_bank
   FROM private.tradelink_payment_bank_accounts a
   WHERE a.id=(NEW.content->>'paymentBankAccountId')::uuid AND a.workspace_id=NEW.workspace_id
    AND a.issuer_id=v_snapshot->'company'->>'id' AND a.currency=NEW.content->>'currency'
    AND a.retired_at IS NULL
   FOR SHARE OF a;
  END IF;
  IF v_payment_bank IS NULL THEN
   RAISE EXCEPTION 'Select an active payment bank account for this issuer and currency' USING ERRCODE='PT409';
  END IF;
  v_snapshot:=v_snapshot || pg_catalog.jsonb_build_object('paymentBank',v_payment_bank);
 END IF;
$snapshot$;
 capture_line text:='v_snapshot:=private.tl04_build_document_render_snapshot(NEW.document_type,NEW.content,v_source);';
BEGIN
 IF (length(validator)-length(replace(validator,key_line,'')))<>length(key_line)
  OR strpos(validator,' IF p_data ? ''quoteStatus'' AND')=0
  OR strpos(capture,capture_line)=0 OR strpos(capture,'v_snapshot jsonb;')=0
 THEN RAISE EXCEPTION 'Unexpected TradeLink validator or render capture; no update applied.' USING ERRCODE='55000'; END IF;
 EXECUTE pg_catalog.replace(
  pg_catalog.replace(validator,key_line,key_line||',''paymentBankAccountId'''),
  ' IF p_data ? ''quoteStatus'' AND',verdict||' IF p_data ? ''quoteStatus'' AND');
 EXECUTE pg_catalog.replace(
  pg_catalog.replace(capture,'v_snapshot jsonb;','v_snapshot jsonb;v_payment_bank jsonb;'),
  capture_line,capture_line||lookup);
END;
$migration$;
COMMIT;
