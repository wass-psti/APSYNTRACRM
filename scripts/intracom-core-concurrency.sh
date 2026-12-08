#!/usr/bin/env bash
# Disposable PostgreSQL only. Must run after intracom-core-persistence-test.sql.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
w=00000000-0000-4000-8000-000000000001
actor=00000000-0000-4000-8000-000000000011
run_sql() { psql -X -qAt -v ON_ERROR_STOP=1 -v VERBOSITY=verbose "$@"; }

close_race() {
  local title=$1 second_action=$2 second_payload=$3 id first_pid second_exit
  id=$(run_sql -c "select id from intracom.thread where workspace_id='$w' and title='$title'")
  test -n "$id"
  : > "$tmp/first"
  run_sql > "$tmp/first" 2>&1 <<SQL &
begin;
select intracom.submit('$w','$actor',gen_random_uuid(),'$id',1,'close','{"outcome":"Resolved","summary":"Winning closure"}');
\echo FIRST_LOCKED
select pg_sleep(1);
commit;
SQL
  first_pid=$!
  # Wait for the first transaction to acquire its thread lock, not a guessed delay.
  for attempt in $(seq 1 100); do
    if grep -q '^FIRST_LOCKED$' "$tmp/first"; then break; fi
    if ! kill -0 "$first_pid" 2>/dev/null; then cat "$tmp/first"; wait "$first_pid"; return 1; fi
    sleep 0.05
  done
  if ! grep -q '^FIRST_LOCKED$' "$tmp/first"; then
    cat "$tmp/first"; wait "$first_pid"; return 1
  fi
  set +e
  run_sql -c "select intracom.submit('$w','$actor',gen_random_uuid(),'$id',1,'$second_action','$second_payload')" > "$tmp/second" 2>&1
  second_exit=$?
  set -e
  wait "$first_pid"
  test "$second_exit" -ne 0
  grep -q 'PT409' "$tmp/second" || { cat "$tmp/second"; return 1; }
  test "$(run_sql -c "select status||':'||version from intracom.thread where id='$id'")" = 'Closed:2'
  test "$(run_sql -c "select count(*) from intracom.resolution where thread_id='$id'")" = 1
  test "$(run_sql -c "select count(*) from intracom.reply where thread_id='$id'")" = 0
  test "$(run_sql -c "select count(*) from intracom.thread_event where thread_id='$id'")" = 2
  printf 'INTRACOM_RACE_PASS %s versus close\n' "$second_action"
}
close_race 'Concurrent close fixture' close '{"outcome":"Resolved","summary":"Losing closure"}'
close_race 'Close reply fixture' reply '{"body":"Late concurrent reply"}'

# Same idempotency key, separate connections: exactly one publication.
key=00000000-0000-4000-8000-000000000901
cmd="select intracom.submit('$w','$actor','$key',null,null,'create','{\"departmentId\":\"SALES\",\"type\":\"Topic\",\"title\":\"Concurrent retry fixture\",\"body\":\"Test only\"}')"
run_sql -c "$cmd" > "$tmp/retry1" & a=$!
run_sql -c "$cmd" > "$tmp/retry2" & b=$!
wait "$a"; wait "$b"
test "$(run_sql -c "select count(*) from intracom.thread where title='Concurrent retry fixture'")" = 1
test "$(run_sql -c "select count(*) from intracom.command_receipt where request_id='$key'")" = 1
grep -h '"replayed": true' "$tmp/retry1" "$tmp/retry2" >/dev/null
grep -h '"replayed": false' "$tmp/retry1" "$tmp/retry2" >/dev/null
printf 'INTRACOM_CONCURRENT_RETRY_PASS\n'
# Receipt lookup must wait for the same advisory lock as the signed submit.
receipt_key=00000000-0000-4000-8000-000000000902
receipt_title='Concurrent receipt lookup fixture'
: > "$tmp/receipt-writer"
PGAPPNAME=intracom-receipt-writer run_sql > "$tmp/receipt-writer" 2>&1 <<SQL &
begin;
set request.jwt.claim.sub='$actor';
set request.jwt.claim.session_id='00000000-0000-4000-8000-000000000301';
select public.intracom_submit_v1('$w'::uuid,'$receipt_key'::uuid,null::uuid,null::bigint,'create',
  '{"departmentId":"SALES","type":"Topic","title":"$receipt_title","body":"Receipt lock fixture"}'::jsonb);
\echo RECEIPT_WRITER_LOCKED
select pg_sleep(1);
commit;
SQL
writer_pid=$!
for attempt in $(seq 1 100); do
  if grep -q '^RECEIPT_WRITER_LOCKED$' "$tmp/receipt-writer"; then break; fi
  if ! kill -0 "$writer_pid" 2>/dev/null; then cat "$tmp/receipt-writer"; wait "$writer_pid"; exit 1; fi
  sleep 0.05
done
if ! grep -q '^RECEIPT_WRITER_LOCKED$' "$tmp/receipt-writer"; then
  cat "$tmp/receipt-writer"; wait "$writer_pid"; exit 1
fi

: > "$tmp/receipt-reader"
PGAPPNAME=intracom-receipt-reader run_sql > "$tmp/receipt-reader" 2>&1 <<SQL &
set request.jwt.claim.sub='$actor';
set request.jwt.claim.session_id='00000000-0000-4000-8000-000000000301';
select public.intracom_receipt_v1('$w'::uuid,'$receipt_key'::uuid);
SQL
reader_pid=$!
receipt_wait=
for attempt in $(seq 1 100); do
  receipt_wait=$(run_sql -c "select coalesce(wait_event_type,'')||':'||coalesce(wait_event,'') from pg_stat_activity where application_name='intracom-receipt-reader' and query like '%intracom_receipt_v1%'")
  if [[ "$receipt_wait" == "Lock:advisory" ]]; then break; fi
  if ! kill -0 "$reader_pid" 2>/dev/null; then
    cat "$tmp/receipt-reader"
    wait "$reader_pid" || true
    cat "$tmp/receipt-writer"
    wait "$writer_pid" || true
    echo "Receipt lookup returned before the submit transaction committed."
    exit 1
  fi
  sleep 0.05
done
if [[ "$receipt_wait" != "Lock:advisory" ]]; then
  cat "$tmp/receipt-reader"
  cat "$tmp/receipt-writer"
  wait "$writer_pid" || true
  wait "$reader_pid" || true
  echo "Receipt lookup did not wait on the signed submit advisory lock."
  exit 1
fi
wait "$writer_pid"
wait "$reader_pid"
grep -q '"found": true' "$tmp/receipt-reader" || { cat "$tmp/receipt-reader"; exit 1; }
grep -q '"replayed": true' "$tmp/receipt-reader" || { cat "$tmp/receipt-reader"; exit 1; }
test "$(run_sql -c "select count(*) from intracom.thread where workspace_id='$w' and title='$receipt_title'")" = 1
test "$(run_sql -c "select count(*) from intracom.command_receipt where workspace_id='$w' and actor_id='$actor' and request_id='$receipt_key'")" = 1
printf 'INTRACOM_RECEIPT_LOOKUP_WAITS_FOR_SUBMIT_PASS\n'
