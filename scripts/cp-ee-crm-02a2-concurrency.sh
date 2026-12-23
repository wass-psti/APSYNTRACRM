#!/usr/bin/env bash
# Disposable PostgreSQL service only. No external connection strings.
set -euo pipefail
container="$1"
db=employee_evaluation_personnel_disposable
w=11111111-1111-4111-8111-111111111111
actor=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa
target=bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb
psql_db() { docker exec -i "$container" psql -X -U postgres -d "$db" -v ON_ERROR_STOP=1 "$@"; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
test "$(psql_db -Atc 'select current_database()')" = "$db"
psql_db <<SQL
UPDATE public.profiles SET email=CASE id WHEN '$actor' THEN 'admin@example.invalid' WHEN '$target' THEN 'target@example.invalid' ELSE 'other@example.invalid' END;
INSERT INTO dda.department(workspace_id,id,name) VALUES('$w','ENG','Engineering'),('$w','OPS','Operations');
INSERT INTO dda.person(workspace_id,id,name,department_id) VALUES('$w','$target','Concurrent personnel','ENG');
INSERT INTO public.employee_evaluation_employees(id,workspace_id,auth_user_id,employee_code,name,email,role)
VALUES('aaaaaaaa-0000-4000-8000-000000000001','$w','$actor','ADMIN','Admin','admin@example.invalid','admin');
SQL
session() {
 local name="$1" sql="$2"
 psql_db <<SQL
SET application_name='$name';
SET statement_timeout='15s';
SET test.workspace='$w';
SET test.actor='$actor';
SET ROLE authenticated;
$sql
SQL
}
await_state() {
 local name="$1" event="$2"
 for i in $(seq 1 100); do
  if test "$(psql_db -Atc "select count(*) from pg_stat_activity where application_name='$name' and wait_event_type='$event'")" = 1; then return; fi
  sleep .05
 done
 echo "Expected session wait not observed: $name $event" >&2
 return 1
}
race() {
 local first="$1" second="$2" expected="$3"
 session ee-first "BEGIN; $first; SELECT pg_sleep(3); COMMIT;" >"$tmp/first" 2>&1 & local a=$!
 await_state ee-first Timeout
 session ee-second "$second;" >"$tmp/second" 2>&1 & local b=$!
 await_state ee-second Lock
 wait "$a" || { cat "$tmp/first"; return 1; }
 local rc=0
 wait "$b" || rc=$?
 if test "$expected" = success; then
  test "$rc" = 0 || { cat "$tmp/second"; return 1; }
 else
  test "$rc" != 0 && grep -q "$expected" "$tmp/second" || { cat "$tmp/second"; return 1; }
 fi
}
link="SELECT public.employee_evaluation_link_personnel_v1('$w','$target')"
race "$link" "$link" EMPLOYEE_EVAL_ALREADY_LINKED
eid="$(psql_db -Atc "select id from public.employee_evaluation_employees where auth_user_id='$target' and workspace_id='$w'")"
test -n "$eid"
test "$(psql_db -Atc "select count(*) from public.employee_evaluation_employees where auth_user_id='$target' and workspace_id='$w'")" = 1
echo 'PASS: simultaneous duplicate linking blocked on transaction lock; one terminal commit'
# Link was committed with the existing legacy admin assignment. A concurrent
# department assignment and lifecycle request must not overwrite revisions.
race "SELECT public.employee_evaluation_assign_department_v1('$w','$eid',2,'OPS')" "SELECT public.employee_evaluation_linked_lifecycle_v1('$w','$eid',2,false)" EMPLOYEE_EVAL_REVISION_CONFLICT
test "$(psql_db -Atc "select revision||':'||active||':'||dda_department_id from public.employee_evaluation_employees where id='$eid'")" = '3:true:OPS'
echo 'PASS: competing revision writes serialize; stale lifecycle rejected'
session ee-deactivate "SELECT public.employee_evaluation_linked_lifecycle_v1('$w','$eid',3,false);"
# While inactive, existing scoped writer leaves domain role unchanged; the
# reactivation waits on the same lock then reconciles the newly committed role.
race "SELECT public.apsyntra_role_scoped_six_set('$w','$target','employee-eval','employee',true,NULL)" "SELECT public.employee_evaluation_linked_lifecycle_v1('$w','$eid',4,true)" success
test "$(psql_db -Atc "select revision||':'||active||':'||role||':'||auth_user_id from public.employee_evaluation_employees where id='$eid'")" = "5:true:employee:$target"
test "$(psql_db -Atc "select role||':'||enabled from public.apsyntra_workspace_module_roles where workspace_id='$w' and user_id='$target' and module_id='employee-eval'")" = 'employee:true'
echo 'PASS: concurrent scoped role write and linked reactivation preserve role parity'
psql_db <<SQL
DELETE FROM public.employee_evaluation_activity;
DELETE FROM public.employee_evaluation_employees;
DELETE FROM public.apsyntra_role_change_audit;
DELETE FROM public.apsyntra_role_change_requests;
DELETE FROM public.apsyntra_workspace_module_roles;
DELETE FROM dda.person;
DELETE FROM dda.department;
SQL
test "$(psql_db -Atc 'select count(*) from public.employee_evaluation_employees')" = 0
echo 'PASS: concurrent synthetic fixture cleanup'
