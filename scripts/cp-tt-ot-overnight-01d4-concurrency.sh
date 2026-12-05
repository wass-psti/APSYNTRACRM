#!/usr/bin/env bash
# Genuine separate PostgreSQL transactions. Synthetic CI fixture only.
set -euo pipefail
: "${DATABASE_URL:?Disposable database URL required}"
case "$DATABASE_URL" in
  postgresql://postgres:postgres@localhost:5432/apsyntra_tt_manual_hybrid_disposable) ;;
  *) echo 'Refusing non-disposable OT concurrency database' >&2; exit 1 ;;
esac

board=46bf4ee7-368a-4c35-842c-8593ea1f6ac3
workspace=10000000-0000-4000-8000-000000000001
employee=21000000-0000-4000-8000-000000000001
admin=20000000-0000-4000-8000-000000000001
employee_session=22000000-0000-4000-8000-000000000001
admin_session=22000000-0000-4000-8000-000000000002
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

db() { psql "$DATABASE_URL" -X -qAt -v ON_ERROR_STOP=1 "$@"; }
[[ "$(db -c 'SELECT current_database()')" == apsyntra_tt_manual_hybrid_disposable ]]
today="$(db -c "SELECT (clock_timestamp() AT TIME ZONE 'Asia/Manila')::date")"
future="$(db -c "SELECT '$today'::date+2")"
past="$(db -c "SELECT '$today'::date-4")"

# Use the exact fixture session and the real authenticated RPCs.
signed() {
  local actor="$1" session="$2" role="$3" statement="$4" delay="${5:-0}"
  db -c "
  BEGIN;
  SET LOCAL ROLE authenticated;
  SET LOCAL request.jwt.claim.sub='$actor';
  SET LOCAL request.jwt.claim.session_id='$session';
  SET LOCAL request.jwt.claims='{\"sub\":\"$actor\",\"session_id\":\"$session\",\"role\":\"authenticated\"}';
  SET LOCAL app.tt_admin_test_role='$role';
  $statement;
  SELECT pg_sleep($delay);
  COMMIT;"
}

race() {
  local name="$1" actor="$2" session="$3" role="$4" first="$5" second="$6" expected="$7"
  local p1 p2 rc1 rc2
  signed "$actor" "$session" "$role" "$first" 1 >"$tmp/$name.1.out" 2>"$tmp/$name.1.err" & p1=$!
  signed "$actor" "$session" "$role" "$second" 1 >"$tmp/$name.2.out" 2>"$tmp/$name.2.err" & p2=$!
  set +e
  wait "$p1"; rc1=$?
  wait "$p2"; rc2=$?
  set -e
  if [[ "$expected" == both ]]; then
    if [[ "$rc1" -ne 0 || "$rc2" -ne 0 ]]; then
      cat "$tmp/$name."*.err >&2; return 1
    fi
  else
    if ! { [[ "$rc1" -eq 0 && "$rc2" -ne 0 ]] || [[ "$rc1" -ne 0 && "$rc2" -eq 0 ]]; }; then
      echo "Expected one commit and one denial: $name" >&2
      cat "$tmp/$name."*.err >&2; return 1
    fi
    grep -Eiq "$expected" "$tmp/$name."*.err
  fi
}

race overlapping "$employee" "$employee_session" Employee \
  "SELECT public.timetracker_ot_submit_interval('$board','$future','09:00','09:41','Disposable concurrent interval A')->>'id'" \
  "SELECT public.timetracker_ot_submit_interval('$board','$future','09:20','10:00','Disposable concurrent interval B')->>'id'" \
  'overlap'
[[ "$(db -c "SELECT count(*) FROM public.timetracker_ot_requests WHERE workspace_id='$workspace' AND owner_id='$employee' AND ot_date='$future' AND status='Submitted'")" == 1 ]]
request="$(db -c "SELECT id FROM public.timetracker_ot_requests WHERE workspace_id='$workspace' AND owner_id='$employee' AND ot_date='$future' AND status='Submitted'")"
race duplicate_approval "$admin" "$admin_session" 'System Admin' \
  "SELECT public.timetracker_ot_decide_duration('$board','$request','Approved')->>'status'" \
  "SELECT public.timetracker_ot_decide_duration('$board','$request','Approved')->>'status'" \
  'no longer pending|unavailable'
[[ "$(db -c "SELECT count(*) FROM public.timetracker_ot_audit WHERE request_id='$request' AND event='approved'")" == 1 ]]

# Concurrent independent approvals must both succeed and credit the same log.
rev="$(db -c "SELECT revision FROM public.module_state_entries WHERE workspace_id='$workspace' AND module_id='time-tracker' AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*'")"
rec="$(signed "$admin" "$admin_session" 'System Admin' \
  "SELECT public.timetracker_attendance_admin_create_historical('$board','$employee','$past',('$past'::date+time '00:00') AT TIME ZONE 'Asia/Manila',NULL,'standard','Office-Base Duty',NULL,'Disposable concurrent approvals',COALESCE(NULLIF('$rev','')::bigint,0),gen_random_uuid())->>'recordId'" | grep -E '^[0-9a-f-]{36}$')"
a="$(signed "$admin" "$admin_session" 'System Admin' \
  "SELECT public.timetracker_ot_submit_manual_interval('$board','$employee','$past','09:00','15:30','Disposable cumulative approval A')->>'id'" | grep -E '^[0-9a-f-]{36}$')"
b="$(signed "$admin" "$admin_session" 'System Admin' \
  "SELECT public.timetracker_ot_submit_manual_interval('$board','$employee','$past','15:30','22:35','Disposable cumulative approval B')->>'id'" | grep -E '^[0-9a-f-]{36}$')"
race independent_approvals "$admin" "$admin_session" 'System Admin' \
  "SELECT public.timetracker_ot_decide_manual_duration('$board','$a','Approved')->>'status'" \
  "SELECT public.timetracker_ot_decide_manual_duration('$board','$b','Approved')->>'status'" \
  both

[[ "$(db -c "SELECT count(*)||':'||sum(duration_minutes) FROM public.timetracker_ot_requests WHERE id IN ('$a','$b') AND status='Approved' AND attendance_record_id='$rec'")" == '2:815' ]]
[[ "$(db -c "SELECT private.tt_attendance_credited_ms((r#>>'{clockIn,timestamp}')::timestamptz,(r#>>'{clockOut,timestamp}')::timestamptz)/60000 FROM public.module_state_entries e CROSS JOIN LATERAL jsonb_array_elements(e.value::jsonb->'records') r WHERE e.workspace_id='$workspace' AND e.module_id='time-tracker' AND e.state_key='timetracker.attendance.v1' AND e.scope='shared' AND e.owner_key='*' AND r->>'id'='$rec'")" == 1355 ]]
[[ "$(db -c "SELECT count(*) FROM public.timetracker_ot_audit WHERE request_id IN ('$a','$b') AND event='approved'")" == 2 ]]
echo 'PASS: independent connections; overlap rejects one, duplicate approval commits once, concurrent distinct approvals credit 815 minutes to one attendance record.'
