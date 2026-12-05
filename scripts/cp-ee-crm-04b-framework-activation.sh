#!/usr/bin/env bash
# CI-only; never points to an external server.
set -euo pipefail
container="$1"
db=employee_evaluation_activation_disposable
docker exec "$container" createdb -U postgres "$db"
psql_db(){ docker exec -i "$container" psql -X -U postgres -d "$db" -v ON_ERROR_STOP=1 "$@"; }
test "$(psql_db -qAtc 'SELECT current_database()')" = "$db"
# Existing role definitions are shared by databases in this disposable CI cluster.
{
 cat sql/tests/cp-ee-crm-03-concurrency-setup.sql
 cat supabase/migrations/20261020074835_m19629_employee_eval_workspace_foundation_default_deny.sql
 cat supabase/migrations/20261021063536_employee_eval_save_function_default_deny_20261021.sql
 printf '%s\n' 'GRANT EXECUTE ON FUNCTION public.employee_evaluation_save(jsonb) TO authenticated;' 'ALTER TABLE public.employee_evaluation_employees ADD COLUMN dda_department_id text;'
 cat sql/cp-ee-crm-03-scoring-CANDIDATE-NOT-APPLIED.sql
 cat sql/cp-ee-crm-03-versioned-persistence-CANDIDATE-NOT-APPLIED.sql
 cat supabase/migrations/20261021062620_employee_eval_review_transition_default_deny_20261021.sql
 # The committed source is the existing organization snapshot, not a new permission model.
 sed -n '/^CREATE OR REPLACE FUNCTION public.employee_evaluation_management_snapshot()/,$p' sql/cp-ee-crm-04-organization-CANDIDATE-NOT-APPLIED.sql | sed '/^COMMIT;$/d'
 cat sql/tests/cp-ee-crm-04b-framework-activation-setup.sql
 printf '%s\n' 'BEGIN;' 'SAVEPOINT before_activation;'
 cat sql/cp-ee-crm-04b-framework-activation-preflight.sql
 cat sql/cp-ee-crm-04b-framework-uniqueness-CANDIDATE-NOT-APPLIED.sql
 cat sql/cp-ee-crm-04b-framework-catalog-CANDIDATE-NOT-APPLIED.sql
 cat sql/cp-ee-crm-04b-framework-activation-snapshot-CANDIDATE-NOT-APPLIED.sql
 cat sql/tests/cp-ee-crm-04b-framework-activation-after.sql
 printf '%s\n' 'ROLLBACK TO SAVEPOINT before_activation;'
 cat sql/tests/cp-ee-crm-04b-framework-activation-rollback.sql
 cat sql/cp-ee-crm-04b-framework-activation-preflight.sql
 cat sql/cp-ee-crm-04b-framework-uniqueness-CANDIDATE-NOT-APPLIED.sql
 cat sql/cp-ee-crm-04b-framework-catalog-CANDIDATE-NOT-APPLIED.sql
 cat sql/cp-ee-crm-04b-framework-activation-snapshot-CANDIDATE-NOT-APPLIED.sql
 cat sql/tests/cp-ee-crm-04b-framework-activation-after.sql
 printf '%s\n' 'COMMIT;'
 cat sql/tests/cp-ee-crm-04b-framework-activation-lifecycle.sql
} | psql_db
# Once coexisting records have been committed, a uniqueness downgrade must fail without data loss.
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
if { printf '%s\n' 'BEGIN;'; cat sql/cp-ee-crm-04b-framework-uniqueness-rollback.sql; printf '%s\n' 'COMMIT;'; } | psql_db >"$tmp" 2>&1; then
 echo 'Unsafe downgrade accepted' >&2; exit 1
fi
grep -Fq 'Rollback cannot preserve coexisting frameworks' "$tmp"
test "$(psql_db -qAtc 'SELECT count(*) FROM public.employee_evaluation_evaluations')" = 3
sha256sum sql/cp-ee-crm-04b-framework-activation-preflight.sql sql/cp-ee-crm-04b-framework-uniqueness-CANDIDATE-NOT-APPLIED.sql sql/cp-ee-crm-04b-framework-catalog-CANDIDATE-NOT-APPLIED.sql sql/cp-ee-crm-04b-framework-activation-snapshot-CANDIDATE-NOT-APPLIED.sql
echo 'CP_EE_CRM_04B3_COEXISTING_HISTORY_DOWNGRADE_REFUSAL_PASS'
