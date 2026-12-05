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

# Exercise the actual upgraded save RPC using simultaneous independent sessions.
# This is a disposable database: do not reuse these period names in production.
w=00000000-0000-4000-8000-000000000001
user=11111111-1111-4111-8111-111111111111
actor=22222222-2222-4222-8222-222222222222
target=33333333-3333-4333-8333-333333333333
race_dir="$(mktemp -d)"
trap 'rm -f "$tmp"; rm -rf "$race_dir"' EXIT
session(){
 local name="$1" query="$2"
 psql_db -qAt <<SQL
SET ROLE authenticated;
SET application_name='$name';
SET test.actor='$user';
SET test.workspace='$w';
SET statement_timeout='15s';
$query
SQL
}
await_state(){
 local name="$1" event="$2"
 for i in $(seq 1 100); do
  if test "$(psql_db -qAtc "SELECT count(*) FROM pg_stat_activity WHERE application_name='$name' AND wait_event_type='$event'")" = 1; then return; fi
  sleep .05
 done
 echo "Expected wait not observed: $name $event" >&2
 return 1
}
race(){
 local first="$1" second="$2" expected="$3"
 session ee04b3-first "BEGIN; SELECT $first; SELECT pg_sleep(3); COMMIT;" >"$race_dir/first" 2>&1 & local first_pid=$!
 await_state ee04b3-first Timeout
 session ee04b3-second "SELECT $second;" >"$race_dir/second" 2>&1 & local second_pid=$!
 await_state ee04b3-second Lock
 wait "$first_pid" || { cat "$race_dir/first" >&2; return 1; }
 local rc=0
 wait "$second_pid" || rc=$?
 test "$rc" != 0 && grep -Fq "$expected" "$race_dir/second" || {
  cat "$race_dir/second" >&2
  echo "Expected second transaction to fail with $expected" >&2
  return 1
 }
}
new_call(){
 printf "public.employee_evaluation_save_v3(jsonb_build_object('employeeId','%s','evaluatorId','%s','period','%s','frameworkKey','%s','criteriaVersion','v3-approved-catalog-3','status','Draft','ratings','{}'::jsonb))" "$target" "$actor" "$1" "$2"
}
update_call(){
 printf "public.employee_evaluation_save_v3(jsonb_build_object('employeeId','%s','evaluatorId','%s','period','FIXTURE-RACE','frameworkKey','%s','criteriaVersion','v3-approved-catalog-3','status','Draft','ratings',jsonb_build_object('%s',%s),'id','%s','revision',1))" "$target" "$actor" "$1" "$2" "$3" "$4"
}
psql_db -qAtc "UPDATE public.employee_evaluation_settings SET active_period='FIXTURE-RACE';"
for framework in staff-v3 quick-v3 leadership-v3; do
 call="$(new_call FIXTURE-RACE "$framework")"
 race "$call" "$call" 'duplicate key value violates unique constraint'
 row_id="$(psql_db -qAtc "SELECT id FROM public.employee_evaluation_evaluations WHERE period='FIXTURE-RACE' AND framework_key='$framework'")"
 criterion="$(psql_db -qAtc "SELECT criteria_snapshot->0->>'id' FROM public.employee_evaluation_evaluations WHERE id='$row_id'")"
 test -n "$criterion"
 race "$(update_call "$framework" "$criterion" 3 "$row_id")" "$(update_call "$framework" "$criterion" 5 "$row_id")" 'EMPLOYEE_EVAL_REVISION_CONFLICT'
 test "$(psql_db -qAtc "SELECT revision||':'||overall_score||':'||(ratings->>'$criterion') FROM public.employee_evaluation_evaluations WHERE id='$row_id'")" = '2:3.00:3'
 echo "PASS: activated $framework concurrent duplicate and stale revision rejected"
done
psql_db -qAtc "UPDATE public.employee_evaluation_settings SET active_period='FIXTURE-DISTINCT';"
session ee04b3-distinct-first "BEGIN; SELECT $(new_call FIXTURE-DISTINCT staff-v3); SELECT pg_sleep(3); COMMIT;" >"$race_dir/distinct-first" 2>&1 & first_pid=$!
await_state ee04b3-distinct-first Timeout
session ee04b3-distinct-second "SELECT $(new_call FIXTURE-DISTINCT quick-v3);" >"$race_dir/distinct-second" 2>&1 & second_pid=$!
session ee04b3-distinct-third "SELECT $(new_call FIXTURE-DISTINCT leadership-v3);" >"$race_dir/distinct-third" 2>&1 & third_pid=$!
wait "$second_pid" || { cat "$race_dir/distinct-second" >&2; exit 1; }
wait "$third_pid" || { cat "$race_dir/distinct-third" >&2; exit 1; }
wait "$first_pid" || { cat "$race_dir/distinct-first" >&2; exit 1; }
test "$(psql_db -qAtc "SELECT count(*)||':'||count(DISTINCT framework_key) FROM public.employee_evaluation_evaluations WHERE period='FIXTURE-DISTINCT'")" = '3:3'
test "$(psql_db -qAtc "SELECT count(*) FROM public.employee_evaluation_activity WHERE metadata->>'period' IN ('FIXTURE-RACE','FIXTURE-DISTINCT')")" = 9
echo 'CP_EE_CRM_04B3_THREE_FRAMEWORK_CONCURRENCY_PASS'
