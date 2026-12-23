#!/usr/bin/env bash
# CP-EE-CRM-03: real two-session transaction races against CI's disposable PostgreSQL 17.
# Never point this script at an external database.
set -euo pipefail
container="$1"
db=employee_evaluation_v3_disposable
w=00000000-0000-4000-8000-000000000001
user=11111111-1111-4111-8111-111111111111
actor=22222222-2222-4222-8222-222222222222
target=33333333-3333-4333-8333-333333333333
other=44444444-4444-4444-8444-444444444444
psql_db(){ docker exec -i "$container" psql -X -U postgres -d "$db" -v ON_ERROR_STOP=1 "$@"; }
test "$(psql_db -qAtc 'select current_database()')" = "$db"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

psql_db <<SQL
INSERT INTO public.workspaces VALUES('$w');
INSERT INTO auth.users VALUES('$user');
INSERT INTO public.workspace_members VALUES('$w','$user',true);
INSERT INTO public.employee_evaluation_employees(
 id,workspace_id,auth_user_id,employee_code,name,email,department,dda_department_id,role,active
) VALUES('$actor','$w','$user','ADMIN-QA','Supervisor','supervisor@example.invalid','Engineering','ENG','supervisor',true);
INSERT INTO public.employee_evaluation_employees(
 id,workspace_id,employee_code,name,email,department,dda_department_id,supervisor_id,role,active
) VALUES
 ('$target','$w','EMP-QA','Employee','employee@example.invalid','Engineering','ENG','$actor','employee',true),
 ('$other','$w','EMP-QA2','Other employee','other@example.invalid','Engineering','ENG','$actor','employee',true);
INSERT INTO public.employee_evaluation_settings(workspace_id,active_period,evaluation_window)
VALUES('$w','FY2026-Q4','Open');
SQL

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
new_call(){
 printf "public.employee_evaluation_save_v3(jsonb_build_object('employeeId','%s'::uuid,'evaluatorId','%s'::uuid,'period','%s','frameworkKey','%s','criteriaVersion','v3-source-catalog-2','status','Draft','ratings','{}'::jsonb))" "$1" "$actor" "${3:-FY2026-Q4}" "${2:-staff-v3}"
}
update_call(){
 printf "public.employee_evaluation_save_v3(jsonb_build_object('employeeId','%s'::uuid,'evaluatorId','%s'::uuid,'period','FY2026-Q4','frameworkKey','staff-v3','criteriaVersion','v3-source-catalog-2','status','Draft','ratings',jsonb_build_object('attendance',%s),'id','%s'::uuid,'revision',1))" "$target" "$actor" "$1" "$row_id"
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
 session ee-v3-first "BEGIN; $first; SELECT pg_sleep(3); COMMIT;" >"$tmp/first" 2>&1 & local pid1=$!
 await_state ee-v3-first Timeout
 session ee-v3-second "$second;" >"$tmp/second" 2>&1 & local pid2=$!
 await_state ee-v3-second Lock
 wait "$pid1" || { cat "$tmp/first" >&2; return 1; }
 local rc=0
 wait "$pid2" || rc=$?
 test "$rc" != 0 && grep -Fq "$expected" "$tmp/second" || {
  cat "$tmp/second" >&2
  echo "Expected second transaction to fail with $expected" >&2
  return 1
 }
}
row_id="$(session ee-v3-create "SELECT ($(new_call "$target"))->>'id';")"
test -n "$row_id"
race "SELECT $(update_call 3)" "SELECT $(update_call 5)" 'EMPLOYEE_EVAL_REVISION_CONFLICT'
test "$(psql_db -qAtc "SELECT revision||':'||overall_score||':'||(ratings->>'attendance') FROM public.employee_evaluation_evaluations WHERE id='$row_id'")" = '2:3.00:3'
echo 'PASS: real two-session V3 revision race; stale writer rejected and committed score preserved'

race "SELECT $(new_call "$other")" "SELECT $(new_call "$other")" 'duplicate key value violates unique constraint'
test "$(psql_db -qAtc "SELECT count(*) FROM public.employee_evaluation_evaluations WHERE employee_id='$other' AND period='FY2026-Q4'")" = '1'
test "$(psql_db -qAtc 'SELECT count(*) FROM public.employee_evaluation_activity')" = '3'
echo 'PASS: real two-session duplicate race; exactly one evaluation and audit entry committed'

# Review candidate only, on the same disposable CI database after baseline races.
# The real RPCs and existing role checks remain identical.
{ printf '%s\n' 'BEGIN;'; cat sql/cp-ee-crm-04b-framework-uniqueness-CANDIDATE-NOT-APPLIED.sql; printf '%s\n' 'COMMIT;'; } | psql_db
race "SELECT $(new_call "$target" leadership-v3)" "SELECT $(new_call "$target" leadership-v3)" 'duplicate key value violates unique constraint'
test "$(psql_db -qAtc "SELECT count(*) FROM public.employee_evaluation_evaluations WHERE employee_id='$target' AND period='FY2026-Q4'")" = '2'
test "$(psql_db -qAtc "SELECT revision||':'||overall_score||':'||(ratings->>'attendance') FROM public.employee_evaluation_evaluations WHERE id='$row_id'")" = '2:3.00:3'
echo 'PASS: framework candidate same-framework concurrent duplicate rejected, original Staff row preserved'
psql_db -qAtc "UPDATE public.employee_evaluation_settings SET active_period='FY2027-Q1' WHERE workspace_id='$w';"
session ee-v3-distinct-first "BEGIN; SELECT $(new_call "$other" staff-v3 FY2027-Q1); SELECT pg_sleep(3); COMMIT;" >"$tmp/distinct-first" 2>&1 & first_pid=$!
await_state ee-v3-distinct-first Timeout
session ee-v3-distinct-second "SELECT $(new_call "$other" leadership-v3 FY2027-Q1);" >"$tmp/distinct-second" 2>&1 & second_pid=$!
wait "$second_pid" || { cat "$tmp/distinct-second" >&2; exit 1; }
wait "$first_pid" || { cat "$tmp/distinct-first" >&2; exit 1; }
test "$(psql_db -qAtc "SELECT count(*)||':'||count(DISTINCT framework_key) FROM public.employee_evaluation_evaluations WHERE employee_id='$other' AND period='FY2027-Q1'")" = '2:2'
test "$(psql_db -qAtc 'SELECT count(*) FROM public.employee_evaluation_activity')" = '6'
echo 'PASS: framework candidate distinct concurrent Staff/Leadership writes both committed with exact audit counts'
if { printf '%s\n' 'BEGIN;'; cat sql/cp-ee-crm-04b-framework-uniqueness-rollback.sql; printf '%s\n' 'COMMIT;'; } | psql_db >"$tmp/rollback" 2>&1; then
 echo 'Rollback unexpectedly accepted coexisting frameworks' >&2
 exit 1
fi
grep -Fq 'Rollback cannot preserve coexisting frameworks' "$tmp/rollback"
test "$(psql_db -qAtc 'SELECT count(*) FROM public.employee_evaluation_evaluations')" = '5'
echo 'PASS: exact rollback candidate refuses coexisting history without deleting records'
