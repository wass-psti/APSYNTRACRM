#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAME="cp-tl-gm-policy-$$"
docker info >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1 || true' EXIT
docker run -d --rm --network none --name "$NAME" -e POSTGRES_PASSWORD=disposable_only -v "$ROOT:/repo:ro" postgres:17 >/dev/null
ready=false
for _ in $(seq 1 60); do
 if docker exec "$NAME" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then ready=true; break; fi
 sleep 1
done
[[ "$ready" == true ]] || { echo "Disposable PostgreSQL did not become ready" >&2; exit 1; }
for file in \
 sql/tests/cp-tl03-disposable-setup.sql \
 sql/tests/cp-tl-create-new-02-user-fixture.sql \
 sql/cp-tl03-staged-domain.sql \
 supabase/migrations/20261112091535_tradelink_for_approval_dual_review.sql \
 supabase/migrations/20261112093727_tradelink_revision_required_edit_compat.sql \
 supabase/migrations/20261113065300_tradelink_retry_safe_revision_bound_updates.sql \
 supabase/migrations/20261116062500_cp_tl_legacy_analytics_summary.sql \
 supabase/migrations/20261116070000_cp_tl_legacy_numbering_dates_aging.sql \
 supabase/migrations/20261117020000_tradelink_immutable_revision_snapshots.sql \
 supabase/migrations/20261117045417_tradelink_approved_revision_flow.sql \
 supabase/migrations/20261117060100_tradelink_submitted_workflow_activation.sql \
 sql/tests/cp-tl-create-new-02-user-rpc-grants.sql \
 supabase/migrations/20261119073346_tradelink_user_draft_creation.sql \
 supabase/migrations/20261119073608_tradelink_document_read_policy_consolidation.sql \
 supabase/migrations/20261119080635_cp_tl_create_new_02_user_board_projection_insert.sql \
 supabase/migrations/20261119085430_cp_tl_create_new_02_user_board_projection_insert.sql \
 supabase/migrations/20261123080322_cp_tl_document_identity_order_01.sql \
 supabase/migrations/20261123103806_cp_tl_document_bulk_actions.sql \
 sql/tests/cp-tl-gm-approval-02-legacy-pending-fixture.sql \
 supabase/migrations/20261125012603_cp_tl_gm_approval_exemption.sql \
 supabase/migrations/20261125071129_cp_tl_document_creator_identification_01.sql \
 sql/tests/cp-tl-create-new-02-user-six-module-disposable.sql \
 sql/tests/cp-tl-gm-approval-02-policy-disposable.sql; do
 echo "== $file =="
 # Mirror the existing CP-TL-03B isolated submission prerequisite.
 if [[ "$file" == "supabase/migrations/20261117060100_tradelink_submitted_workflow_activation.sql" ]]; then
  docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c "GRANT EXECUTE ON FUNCTION private.tl03_commit(uuid,uuid,bigint,text,jsonb) TO authenticated; GRANT EXECUTE ON FUNCTION public.tl03_document_commit(uuid,uuid,bigint,text,jsonb) TO authenticated;"
 fi
 if [[ "$file" == "supabase/migrations/20261125071129_cp_tl_document_creator_identification_01.sql" ]]; then
  echo "== creator migration baseline diagnostics =="
  docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c "
   SELECT
    to_regclass('public.tradelink_documents') IS NOT NULL AS documents_table,
    to_regclass('public.profiles') IS NOT NULL AS profiles_table,
    to_regprocedure('private.tl03_can_manage(uuid)') IS NOT NULL AS can_manage,
    to_regprocedure('private.tl03_can_read_own_document(uuid,uuid)') IS NOT NULL AS can_read_own,
    to_regprocedure('private.tl03_documents_page(uuid,text,text,text,text,text,timestamptz,uuid,integer)') IS NOT NULL AS private_page,
    to_regprocedure('public.tl03_document_read(uuid,uuid)') IS NOT NULL AS document_read,
    to_regprocedure('public.tl03_document_revision_bundle(uuid,uuid,bigint)') IS NOT NULL AS revision_bundle,
    to_regprocedure('private.tl03_document_creator_name(uuid,uuid)') IS NOT NULL AS creator_name_already_exists,
    CASE WHEN to_regprocedure('private.tl03_documents_page(uuid,text,text,text,text,text,timestamptz,uuid,integer)') IS NOT NULL
     THEN md5(pg_get_functiondef(to_regprocedure('private.tl03_documents_page(uuid,text,text,text,text,text,timestamptz,uuid,integer)'))) END AS page_md5,
    CASE WHEN to_regprocedure('public.tl03_document_revision_bundle(uuid,uuid,bigint)') IS NOT NULL
     THEN md5(pg_get_functiondef(to_regprocedure('public.tl03_document_revision_bundle(uuid,uuid,bigint)'))) END AS bundle_md5,
    CASE WHEN to_regprocedure('public.tl03_document_read(uuid,uuid)') IS NOT NULL
     THEN md5(pg_get_functiondef(to_regprocedure('public.tl03_document_read(uuid,uuid)'))) END AS read_md5,
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='display_name') AS profile_display_name,
    EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' AND column_name='email') AS profile_email;"
 fi
 docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -q -f "/repo/$file"
done
for file in sql/candidates/cp-tl-gm-05a-production-baseline.sql supabase/migrations/20261126045855_cp_tl_gm_direct_executive_approval.sql sql/tests/cp-tl-gm-05a-direct-executive-disposable.sql; do
 echo "== $file =="
 docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -q -f "/repo/$file"
done
# Compare all exempt review evidence before and after a logical restore and selector-only rollback.
evidence() {
 docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d "$1" -At -c "SELECT s.document_id,s.revision,s.document_type,r.stage,r.actor_id,r.assigned_email,r.recorded_at,private.tl03_approval_evidence_complete(s.document_id,s.revision) FROM private.tradelink_document_revision_snapshots s JOIN private.tradelink_revision_approval_exemptions e ON e.document_id=s.document_id AND e.revision=s.revision JOIN private.tradelink_document_reviews r ON r.document_id=s.document_id AND r.document_revision=s.revision ORDER BY s.document_id,s.revision,r.stage"
}
before="$(evidence postgres)"
[[ -n "$before" ]] || { echo "Missing review evidence" >&2; exit 1; }
docker exec "$NAME" pg_dump -h 127.0.0.1 -U postgres -Fc -d postgres -f /tmp/gm-recovery.dump
docker exec "$NAME" createdb -h 127.0.0.1 -U postgres gm_recovery
docker exec "$NAME" pg_restore -h 127.0.0.1 -U postgres --exit-on-error -d gm_recovery /tmp/gm-recovery.dump
[[ "$(evidence gm_recovery)" == "$before" ]] || { echo "Restored evidence mismatch" >&2; exit 1; }
echo CP_TL_GM_05A_BACKUP_RESTORE_EVIDENCE_PASS
docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d gm_recovery -q -f /repo/sql/tests/cp-tl-gm-05a-selector-rollback.sql
[[ "$(evidence gm_recovery)" == "$before" ]] || { echo "Rollback evidence mismatch" >&2; exit 1; }
echo CP_TL_GM_05A_SELECTOR_ROLLBACK_EVIDENCE_PASS
echo CP_TL_GM_APPROVAL_05A_DISPOSABLE_PASS

# Exercise the new policy only after the historical recovery checks have passed.
for file in sql/candidates/cp-tl-gm-06a-approval-free.sql sql/tests/cp-tl-gm-06a-approval-free-disposable.sql supabase/migrations/20261126072856_tradelink_universal_edit_shared_save.sql supabase/migrations/20261126093000_cp_tl_shared_document_visibility_01.sql supabase/migrations/20261126082753_tradelink_shared_projection_verification.sql supabase/migrations/20261126093001_cp_tl_gm_ar_reconciliation.sql supabase/migrations/20261202110000_cp_tl_account_approval_01.sql sql/tests/cp-tl-account-approval-01-disposable.sql; do
 echo "== $file =="
 docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -q -f "/repo/$file"
done
echo CP_TL_GM_06A_APPROVAL_FREE_DISPOSABLE_PASS


if [[ "${1:-}" == "--repeat-validation" || -f "$ROOT/sql/candidates/cp-tl-quotation-approval-01b.sql" ]]; then
 docker exec "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -c 'CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;'
 for file in supabase/migrations/20261127013157_cp_tl_opt_01_unified_server_document_repository.sql supabase/migrations/20261127024948_cp_tl_opt_01_cursor_validation_fix.sql supabase/migrations/20261210041500_cp_tl_shared_visibility_02.sql sql/candidates/cp-tl-use-time-03a-repeat-validation.sql sql/tests/cp-tl-use-time-03a-disposable.sql sql/tests/cp-tl-use-time-03a-matrix-disposable.sql; do
  echo "== $file =="
  docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -q -f "/repo/$file"
 done
fi

if [[ -f "$ROOT/sql/candidates/cp-tl-quotation-approval-01b.sql" ]]; then
 if [[ -f "$ROOT/sql/candidates/cp-tl-quotation-approval-01e-atomic.sql" ]]; then
  docker exec "$NAME" createdb -h 127.0.0.1 -U postgres -T postgres quotation_release
  bash "$ROOT/scripts/cp-tl-quotation-release-disposable.sh" "$NAME" install
 fi
 for file in sql/candidates/cp-tl-quotation-approval-01b.sql sql/tests/cp-tl-quotation-approval-01b-disposable.sql sql/candidates/cp-tl-quotation-approval-01b2.sql sql/tests/cp-tl-quotation-approval-01b2-disposable.sql sql/candidates/cp-tl-quotation-approval-01b3.sql sql/tests/cp-tl-quotation-approval-01b3-disposable.sql sql/candidates/cp-tl-quotation-approval-01c.sql sql/tests/cp-tl-quotation-approval-01c-disposable.sql sql/candidates/cp-tl-quotation-approval-01c2.sql sql/tests/cp-tl-quotation-approval-01c2-disposable.sql sql/candidates/cp-tl-quotation-approval-01d.sql sql/tests/cp-tl-quotation-approval-01d-disposable.sql sql/candidates/cp-tl-quotation-approval-01d2.sql sql/tests/cp-tl-quotation-approval-01d2-disposable.sql; do
  echo "== $file =="
  docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres -q -f "/repo/$file"
 done
 if [[ -f "$ROOT/sql/candidates/cp-tl-quotation-approval-01e-atomic.sql" ]]; then
  bash "$ROOT/scripts/cp-tl-quotation-release-disposable.sh" "$NAME" compare
  cmp -s "$ROOT/sql/candidates/cp-tl-gm-approval-recovery-01a.sql" "$ROOT/supabase/migrations/20261212045200_cp_tl_gm_approval_recovery_01a.sql" || { echo "Registered TradeLink migration differs from its qualified candidate" >&2; exit 1; }
  cmp -s "$ROOT/sql/candidates/cp-tl-optional-tin-01.sql" "$ROOT/supabase/migrations/20261230025631_cp_tl_optional_tin_01.sql" || { echo "Registered TradeLink optional TIN migration differs from qualified candidate" >&2; exit 1; }
  for file in supabase/migrations/20261212045200_cp_tl_gm_approval_recovery_01a.sql sql/tests/cp-tl-gm-approval-recovery-01a-disposable.sql supabase/migrations/20261230025631_cp_tl_optional_tin_01.sql sql/tests/cp-tl-optional-tin-01-disposable.sql; do
   echo "== $file =="
   docker exec -i "$NAME" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d quotation_release -q -f "/repo/$file"
  done
 fi
 bash "$ROOT/scripts/cp-tl-quotation-concurrency-disposable.sh" "$NAME"
 echo CP_TL_GM_APPROVAL_RECOVERY_01A_DISPOSABLE_PASS
fi
