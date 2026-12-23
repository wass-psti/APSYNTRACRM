#!/usr/bin/env bash
# CP-CRM-NATIVE-04A: isolated TradeLink six-module signed persistence, readback,
# reviewer transitions, immutable approved revisions and exact replay.
# Disposable PostgreSQL 17 ONLY; no production host, credentials or records.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null || { echo "Docker is required" >&2; exit 1; }
NAME="cp-native04a-tl-$$"
cleanup(){ docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker run -d --rm --network none --name "$NAME" \
  -e POSTGRES_PASSWORD=disposable_only \
  -v "$ROOT:/repo:ro" postgres:17 >/dev/null
ready=false
for _ in $(seq 1 35); do
  if docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
[[ "$ready" == true ]] || { echo "Disposable PostgreSQL 17 unavailable" >&2; exit 1; }
psql_in(){ local db="$1"; shift; docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
apply(){ local db="$1" file="$2"; test -f "$file"; psql_in "$db" -q -f "/repo/$file"; }
create_db(){ docker exec "$NAME" createdb -U postgres "$1"; }

echo "== TradeLink signed save, six documents, readback and revision isolation =="
create_db tl_save
for f in \
  sql/tests/cp-tl03-disposable-setup.sql \
  sql/cp-tl03-staged-domain.sql \
  supabase/migrations/20261112091535_tradelink_for_approval_dual_review.sql \
  supabase/migrations/20261112093727_tradelink_revision_required_edit_compat.sql \
  supabase/migrations/20261113065300_tradelink_retry_safe_revision_bound_updates.sql \
  sql/tests/cp-tl08e02-retry-safe-updates-disposable.sql \
  sql/tests/cp-tl10a-six-module-signed-save-disposable.sql; do
  apply tl_save "$f"
done

echo "== TradeLink independent primary/secondary review and denial =="
create_db tl_review
for f in \
  sql/tests/cp-tl03-disposable-setup.sql \
  sql/cp-tl03-staged-domain.sql \
  supabase/migrations/20261112091535_tradelink_for_approval_dual_review.sql \
  sql/tests/cp-tl08h-virtual-review-acceptance.sql; do
  apply tl_review "$f"
done

echo "== TradeLink immutable Approved revision, supersession, replay and historical readback =="
create_db tl_revision
for f in \
  sql/tests/cp-tl03-disposable-setup.sql \
  sql/cp-tl03-staged-domain.sql \
  supabase/migrations/20261112091535_tradelink_for_approval_dual_review.sql \
  supabase/migrations/20261112093727_tradelink_revision_required_edit_compat.sql \
  supabase/migrations/20261113065300_tradelink_retry_safe_revision_bound_updates.sql \
  supabase/migrations/20261116062500_cp_tl_legacy_analytics_summary.sql \
  supabase/migrations/20261116070000_cp_tl_legacy_numbering_dates_aging.sql \
  sql/tests/cp-tl-revision-history-fixture.sql \
  sql/tests/cp-tl-rh08-legacy-approved-fixture.sql \
  supabase/migrations/20261117020000_tradelink_immutable_revision_snapshots.sql \
  supabase/migrations/20261117045417_tradelink_approved_revision_flow.sql \
  sql/tests/cp-tl-rh08-approved-revision-disposable.sql; do
  apply tl_revision "$f"
done
echo "== Historical persistence SQL acceptance (dedicated capacity baseline) =="
create_db tl_historical
# Reuse the established large-save acceptance migration sequence.
for file in \
 sql/tests/cp-tl03-disposable-setup.sql \
 sql/tests/cp-tl-create-new-02-user-fixture.sql \
 sql/cp-tl03-staged-domain.sql \
 supabase/migrations/20261112042602_cp_tl_func_02_signed_documents_page_activation.sql \
 supabase/migrations/20261112091535_tradelink_for_approval_dual_review.sql \
 supabase/migrations/20261112093727_tradelink_revision_required_edit_compat.sql \
 supabase/migrations/20261113065300_tradelink_retry_safe_revision_bound_updates.sql \
 supabase/migrations/20261116062500_cp_tl_legacy_analytics_summary.sql \
 supabase/migrations/20261116070000_cp_tl_legacy_numbering_dates_aging.sql \
 supabase/migrations/20261117020000_tradelink_immutable_revision_snapshots.sql \
 supabase/migrations/20261117045417_tradelink_approved_revision_flow.sql \
 sql/tests/cp-tl-create-new-02-user-rpc-grants.sql \
 sql/tests/cp-tl-large-save-02-disposable-grants.sql \
 supabase/migrations/20261117060100_tradelink_submitted_workflow_activation.sql \
 supabase/migrations/20261119073346_tradelink_user_draft_creation.sql \
 supabase/migrations/20261119073608_tradelink_document_read_policy_consolidation.sql \
 supabase/migrations/20261119080635_cp_tl_create_new_02_user_board_projection_insert.sql \
 supabase/migrations/20261119085430_cp_tl_create_new_02_user_board_projection_insert.sql \
 supabase/migrations/20261123080322_cp_tl_document_identity_order_01.sql \
 supabase/migrations/20261123103806_cp_tl_document_bulk_actions.sql \
 sql/tests/cp-tl-gm-approval-02-legacy-pending-fixture.sql \
 supabase/migrations/20261125012603_cp_tl_gm_approval_exemption.sql \
 sql/tests/cp-tl-create-new-02-user-six-module-disposable.sql \
 sql/tests/cp-tl-gm-approval-02-policy-disposable.sql \
 supabase/migrations/20261125014338_cp_tl_large_save_02_capacity.sql \
 sql/tests/cp-tl-large-save-02-disposable.sql; do
  apply tl_historical "$file"
done
apply tl_historical supabase/migrations/20261125020000_cp_tl_quotation_email_validation_01.sql
apply tl_historical supabase/migrations/20261217174500_cp_tl_description_capacity_01a.sql
apply tl_historical scripts/tradelink-migration/signed-read-disposable-gates.sql
apply tl_historical supabase/migrations/20261220090000_cp_tl_historical_import_evidence.sql
apply tl_historical scripts/tradelink-migration/signed-read-disposable-page.sql
apply tl_historical scripts/tradelink-migration/native-persistence-probe.sql
apply tl_historical scripts/tradelink-migration/historical-read-probe.sql
node --experimental-strip-types scripts/tradelink-migration/provider-disposable.mjs "$NAME"
echo "CP_CRM_NATIVE04A_TRADELINK_DISPOSABLE_PASS"
