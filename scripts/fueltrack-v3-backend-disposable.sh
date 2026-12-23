#!/usr/bin/env bash
# Disposable PostgreSQL 17 acceptance, matching the production major version. No production host, credentials or records.
set -euo pipefail
cd "$(dirname "$0")/.."
image="postgres:17-alpine"
primary="ft3-core-$$"
legacy="ft3-legacy-$$"
cleanup(){ docker rm -f "$primary" "$legacy" >/dev/null 2>&1 || true; }
trap cleanup EXIT
start() {
 local container="$1"
 docker run --rm -d --name "$container" -e POSTGRES_PASSWORD=isolated -e POSTGRES_DB=ft3check "$image" >/dev/null
 local i
 for i in {1..40}; do
  if docker exec "$container" psql -X -U postgres -d ft3check -Atc 'select 1' 2>/dev/null | grep -qx '1';then return 0;fi
  sleep 1
 done
 echo "BLOCKED: disposable PostgreSQL failed to start" >&2
 return 1
}
apply() {
 docker exec -i "$1" psql -X -v ON_ERROR_STOP=1 -U postgres -d ft3check < "$2" >/dev/null
}
echo '== FUELTRACK: disposable signed and Board/Storage acceptance =='
start "$primary"
apply "$primary" sql/tests/fueltrack-v3-backend-core-fixture.sql
apply "$primary" supabase/migrations/20261110021141_fueltrack_v3_backend_core.sql
apply "$primary" supabase/migrations/20261110021200_fueltrack_v3_board_receipts.sql
apply "$primary" supabase/migrations/20261110163848_fueltrack_v3_module_scoped_workflows.sql
apply "$primary" sql/tests/fueltrack-v3-backend-core-acceptance.sql
apply "$primary" sql/tests/fueltrack-v3-board-receipt-acceptance.sql
# Require the dedicated M3 suite's success marker, not just an unused SQL file.
m3_result="$(docker exec -i "$primary" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d ft3check < sql/tests/fueltrack-v3-approval-acceptance.sql)"
if ! grep -qx 'FT3_M3_APPROVAL_ACCEPTANCE_PASS' <<< "$m3_result"; then
 echo 'FAILED: M3 approval acceptance marker missing' >&2
 exit 1
fi
echo 'FT3_M3_APPROVAL_ACCEPTANCE_PASS'
apply "$primary" supabase/migration-candidates/cp-crm-unified-visibility-vis01-fueltrack-shared-summary.sql
apply "$primary" supabase/migrations/20261217150000_cp_ft_delete_01a.sql
delete_result="$(docker exec -i "$primary" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d ft3check < sql/tests/fueltrack-v3-delete-acceptance.sql)"
if ! grep -qx 'FT3_DELETE_ACCEPTANCE_PASS' <<< "$delete_result"; then
 echo 'FAILED: CP-FT-DELETE-01A acceptance marker missing' >&2
 exit 1
fi
echo 'FT3_DELETE_ACCEPTANCE_PASS'
apply "$primary" supabase/migrations/20261219100000_cp_fueltrack_visibility_04_2_5_1_shared_reference.sql
apply "$primary" supabase/migrations/20261219125321_cp_fueltrack_user_owned_refueling_receipts_01a.sql
shared_result="$(docker exec -i "$primary" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d ft3check < sql/tests/fueltrack-v3-shared-summary-acceptance.sql)"
if ! grep -qx 'FT3_SHARED_SUMMARY_ACCEPTANCE_PASS' <<< "$shared_result"; then
 echo 'FAILED: VIS-01 shared summary acceptance marker missing' >&2
 exit 1
fi
echo 'FT3_SHARED_SUMMARY_ACCEPTANCE_PASS'
set +e
user_refueling_result="$(docker exec -i "$primary" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d ft3check < sql/tests/fueltrack-v3-user-refueling-acceptance.sql 2>&1)"
user_refueling_status=$?
set -e
if [ "$user_refueling_status" -ne 0 ]; then
 printf '%s\n' "$user_refueling_result" >&2
 exit "$user_refueling_status"
fi
if ! grep -qx 'FT3_USER_OWN_REFUELING_ACCEPTANCE_PASS' <<< "$user_refueling_result"; then
 echo 'FAILED: user-owned refueling and receipt acceptance marker missing' >&2
 exit 1
fi
echo 'FT3_USER_OWN_REFUELING_ACCEPTANCE_PASS'
# Keep the before/after fixture snapshot and new migration in one disposable
# SQL session, so the session-local historical completion count survives.
required_result="$(cat sql/tests/fueltrack-v3-required-receipt-fixture.sql \
 supabase/migrations/20261223124833_cp_ft_required_receipt_01a.sql \
 sql/tests/fueltrack-v3-required-receipt-acceptance.sql | \
 docker exec -i "$primary" psql -X -At -v ON_ERROR_STOP=1 -U postgres -d ft3check)"
if ! grep -qx 'FT3_REQUIRED_RECEIPT_ACCEPTANCE_PASS' <<< "$required_result"; then
 echo 'FAILED: required receipt and bootstrap exemption acceptance marker missing' >&2
 exit 1
fi
echo 'FT3_REQUIRED_RECEIPT_ACCEPTANCE_PASS'
# Reapply after records exist; all links are nonnull and migrations are repeat-safe.
apply "$primary" supabase/migrations/20261110021200_fueltrack_v3_board_receipts.sql
apply "$primary" supabase/migrations/20261110163848_fueltrack_v3_module_scoped_workflows.sql
apply "$primary" supabase/migrations/20261217150000_cp_ft_delete_01a.sql
apply "$primary" supabase/migration-candidates/cp-crm-unified-visibility-vis01-fueltrack-shared-summary.sql
apply "$primary" supabase/migrations/20261219100000_cp_fueltrack_visibility_04_2_5_1_shared_reference.sql
apply "$primary" supabase/migrations/20261219125321_cp_fueltrack_user_owned_refueling_receipts_01a.sql
apply "$primary" supabase/migrations/20261223124833_cp_ft_required_receipt_01a.sql
echo 'PASS: module-scoped workflows, Board links, private receipts, denials and migration reapplication'
echo '== FUELTRACK: legacy unlinked-row preflight must fail before schema write =='
start "$legacy"
apply "$legacy" sql/tests/fueltrack-v3-backend-core-fixture.sql
# Model the pre-module-scoped Board EDIT requirement so the legacy request can
# be created before the receipt-link migration's orphan preflight is exercised.
docker exec -i "$legacy" psql -X -v ON_ERROR_STOP=1 -U postgres -d ft3check >/dev/null <<'SQL'
create or replace function public.work_board_access(p_board_id uuid,p_required text)
 returns boolean language sql stable as $$
 select p_board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid
 and p_required in ('view','edit') $$;
SQL
apply "$legacy" supabase/migrations/20261110021141_fueltrack_v3_backend_core.sql
docker exec -i "$legacy" psql -X -v ON_ERROR_STOP=1 -U postgres -d ft3check >/dev/null <<'SQL'
set role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
select public.fueltrack_v3_submit(
 '7af78b3f-67bf-4600-9aa1-9006d19d486e',
 '88888888-8888-4888-8888-888888888888','vehicle',
 '{"plate":"GAN 8289","owner":"Person B","origin":"Office","destination":"Depot","purpose":"Legacy request for preflight"}'::jsonb);
SQL
if docker exec -i "$legacy" psql -X -v ON_ERROR_STOP=1 -U postgres -d ft3check  < supabase/migrations/20261110021200_fueltrack_v3_board_receipts.sql  > /tmp/ft3-legacy-preflight-$$.log 2>&1; then
 echo 'FAILED: unlinked requests unexpectedly passed migration preflight' >&2
 exit 1
fi
if ! grep -q 'Legacy FuelTrack requests require an audited Board-link reconciliation'  /tmp/ft3-legacy-preflight-$$.log; then
 cat /tmp/ft3-legacy-preflight-$$.log >&2
 exit 1
fi
column="$(docker exec "$legacy" psql -X -At -U postgres -d ft3check -c  "select count(*) from information_schema.columns where table_schema='public' and table_name='fueltrack_v3_requests' and column_name='board_item_id'")"
if [[ "$column" != '0' ]];then
 echo 'FAILED: unsafe partial column was created on preflight denial' >&2
 exit 1
fi
rm -f /tmp/ft3-legacy-preflight-$$.log
echo 'PASS: legacy unlinked data blocks schema changes without partial writes'
echo 'FT3_DISPOSABLE_ACCEPTANCE_PASS'
