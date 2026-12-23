#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
NAME="cp-frt-flow03k-disposable-$$"
cleanup(){ docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=disposable postgres:17 >/dev/null
ready=false
for _ in $(seq 1 60); do
 if docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1; then ready=true;break;fi
 sleep 1
done
if [[ "$ready" != true ]];then echo "Disposable PostgreSQL not ready." >&2;exit 1;fi
psql_in(){ docker exec -i "$NAME" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
psql_in -q <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
CREATE TABLE public.frt_memberships(
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 user_id uuid NOT NULL REFERENCES auth.users(id),
 role text NOT NULL,enabled boolean NOT NULL DEFAULT true,
 status text NOT NULL DEFAULT 'active',PRIMARY KEY(workspace_id,user_id)
);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $fn$
 SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$fn$;
CREATE OR REPLACE FUNCTION private.frt_current_role(p_workspace_id uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
 SELECT m.role FROM public.frt_memberships m
 WHERE m.workspace_id=p_workspace_id AND m.user_id=auth.uid()
  AND m.enabled=true AND m.status='active' LIMIT 1
$fn$;
INSERT INTO public.workspaces(id) VALUES('00000000-0000-4000-8000-000000000001');
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003');
SQL
psql_in -q < sql/tests/cp-frt-sec10-ci03-native-finance.sql
psql_in -q <<'SQL'
-- Minimal structures needed by the narrow correction's terminal-state guard.
CREATE TABLE public.frt_request_accounting_lines(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,
 fund_request_id uuid NOT NULL);
CREATE TABLE public.frt_bank_executions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,
 fund_request_id uuid NOT NULL);
SQL
psql_in -q < supabase/migrations/20261119090447_cp_frt_flow03l_payee_correction_activation.sql
psql_in -1 < sql/tests/cp-frt-flow03k-disposable.sql
echo "CP-FRT-FLOW-03K disposable PostgreSQL 17 payee CAS acceptance PASS."

# Reuse the existing isolated PostgreSQL fixture; never activate candidate SQL in production.
psql_in -q <<'SQL'
ALTER TABLE public.frt_requests ADD COLUMN request_date date NOT NULL DEFAULT CURRENT_DATE;
ALTER TABLE public.frt_requests ADD COLUMN filing_status text NOT NULL DEFAULT 'NOT_FILED';
SQL
psql_in -q < supabase/migration-candidates/cp-frt-reference-02j-edit-request.sql
psql_in -1 < sql/tests/cp-frt-reference-02j-edit-disposable.sql
echo "CP-FRT-REFERENCE-02J atomic edit disposable acceptance PASS."

# Append this extension to scripts/cp-frt-flow03k-disposable-acceptance.sh.
# It relies on the EXISTING isolated postgres:17 container and psql_in helper.
# Never invoke against production.

# The original payee/edit runner does not install the signed list projection.
# Extract only its already-deployed function definition; no unrelated migration.
python3 - <<'PY' | psql_in -q
from pathlib import Path
import hashlib
source = Path('supabase/migrations/20261112091926_cp_frt_filing01_signed_default_and_atomic_update_20261112.sql').read_text()
start = source.index('CREATE OR REPLACE FUNCTION public.frt_board_list_safe(')
end = source.index('END $fn$;', start) + len('END $fn$;')
statement = source[start:end]
assert hashlib.sha256(statement.split('$fn$')[1].encode()).hexdigest() == '9ad1f016a6184f39ad8695db497ffcd2d4b21361a2f8453676a4f6c59654546b'
print(statement)
# Match the established production EXECUTE grants IN THIS DISPOSABLE FIXTURE ONLY.
print('REVOKE ALL ON FUNCTION public.frt_board_list_safe(uuid,text,text) FROM PUBLIC,anon,authenticated;')
print('GRANT EXECUTE ON FUNCTION public.frt_board_list_safe(uuid,text,text) TO authenticated;')
PY

# Verify the exact reviewed candidate before disposable execution.
printf '%s  %s\n' '24110ae6a56e580a2689a5038b1200e676db19a0b0db4d7ee81440d24b56d138' 'supabase/migration-candidates/cp-frt-requestor-edit-01a.sql' | sha256sum -c -

# Execute the candidate and verify that CREATE OR REPLACE preserves existing ACLs.
# Keep the pre/post comparison in one psql connection so its temp table is scoped.
{
cat <<'SQL'
CREATE TEMP TABLE owner_edit_acl_before AS
SELECT p.oid,p.proowner,p.proacl,p.prosecdef,p.proconfig
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('frt_board_list_safe','frt_edit_request_snapshot','frt_edit_request_cas');
DO $check$
BEGIN
 IF (SELECT count(*) FROM owner_edit_acl_before)<>3 OR EXISTS(
  SELECT 1 FROM owner_edit_acl_before b WHERE NOT has_function_privilege('authenticated',b.oid,'EXECUTE')
  OR has_function_privilege('anon',b.oid,'EXECUTE')
 ) THEN RAISE EXCEPTION 'Existing fixture RPC privileges differ'; END IF;
END $check$;
SQL
cat supabase/migration-candidates/cp-frt-requestor-edit-01a.sql
cat <<'SQL'
DO $check$
BEGIN
 IF EXISTS(
  SELECT 1 FROM owner_edit_acl_before b LEFT JOIN pg_proc p ON p.oid=b.oid
  WHERE p.oid IS NULL OR p.proowner IS DISTINCT FROM b.proowner
  OR p.proacl IS DISTINCT FROM b.proacl OR p.prosecdef IS DISTINCT FROM b.prosecdef
  OR p.proconfig IS DISTINCT FROM b.proconfig
 ) THEN RAISE EXCEPTION 'Candidate changed existing routine authority'; END IF;
 IF has_table_privilege('authenticated','public.frt_requests','SELECT') OR
    has_table_privilege('authenticated','public.frt_requests','UPDATE') OR
    has_table_privilege('authenticated','public.frt_requests','INSERT') OR
    has_table_privilege('authenticated','public.frt_requests','DELETE') THEN
  RAISE EXCEPTION 'Direct request table privilege unexpectedly enabled'; END IF;
END $check$;
SQL
} | psql_in -q
psql_in < sql/tests/cp-frt-requestor-edit-01a-disposable.sql
echo "CP-FRT-REQUESTOR-EDIT-01A owner-only atomic edit disposable acceptance PASS."

# CP-FRT-OI-PO-VAT-01B: reuse the same disposable container and actual registry migrations.
psql_in -q <<'SQL'
GRANT USAGE ON SCHEMA auth,private TO authenticated;
GRANT EXECUTE ON FUNCTION private.frt_has_membership(uuid) TO authenticated;
CREATE FUNCTION public.current_workspace_id(actor uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN actor IN ('00000000-0000-4000-8000-000000000002'::uuid,'00000000-0000-4000-8000-000000000003'::uuid) THEN '00000000-0000-4000-8000-000000000001'::uuid ELSE NULL END
$$;
CREATE FUNCTION public.has_module_access(module_name text,actor uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT module_name='order-intake' AND actor IN ('00000000-0000-4000-8000-000000000002'::uuid,'00000000-0000-4000-8000-000000000003'::uuid)
$$;
CREATE FUNCTION public.is_platform_admin(actor uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT actor='00000000-0000-4000-8000-000000000002'::uuid
$$;
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,email text,status text);
ALTER TABLE public.frt_voucher_counters DROP CONSTRAINT frt_voucher_counters_pkey;
ALTER TABLE public.frt_voucher_counters ADD COLUMN voucher_month integer NOT NULL DEFAULT 1;
ALTER TABLE public.frt_voucher_counters ADD PRIMARY KEY(workspace_id,company_id,voucher_year,voucher_month);
SQL
psql_in -q < supabase/migrations/20261019112718_m195_order_intake_readonly_foundation.sql
psql_in -q < supabase/migrations/20261124075640_cp_oi_native_02f_legacy_read.sql
psql_in -q < supabase/migrations/20261124110118_cp_oi_native_05a_operational_lifecycle.sql
psql_in -q < supabase/migrations/20261204042120_cp_oi_ui_01b2_historical_details.sql
psql_in -q < supabase/migrations/20261209094615_cp_frt_request_optional_payee.sql
psql_in -q < supabase/migration-candidates/cp-frt-oi-po-vat-01b-linkage.sql
psql_in < sql/tests/cp-frt-oi-po-vat-01b-disposable.sql
echo "CP-FRT-OI-PO-VAT-01B disposable linked expense acceptance PASS."

# Rehearse the classified VAT schema in the same disposable database.
psql_in -q < supabase/migrations/20261020022044_m19511_order_intake_create_rpc_permission_disabled.sql
psql_in -q < supabase/migrations/20261022093930_order_intake_update_details_authorized_20261022.sql
psql_in -q < supabase/migrations/20261023032352_order_intake_idempotent_create.sql
psql_in -q < supabase/migration-candidates/cp-frt-oi-po-vat-01b-vat-classification.sql
psql_in -q < supabase/migrations/20261219154335_cp_oi_native_monetary_precision_01a.sql
psql_in < sql/tests/cp-frt-oi-po-vat-01b-vat-disposable.sql
echo "CP-FRT-OI-PO-VAT-01B classified VAT disposable acceptance PASS."
