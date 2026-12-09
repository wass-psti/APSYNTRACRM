#!/usr/bin/env bash
# CP-DB-CPU-19A: prove an already-stale attendance request does not wait behind a concurrent row lock.
set -euo pipefail
: "${PGHOST:?PGHOST is required}"
: "${PGPORT:?PGPORT is required}"
: "${PGUSER:?PGUSER is required}"
: "${PGDATABASE:?PGDATABASE is required}"
: "${PGPASSWORD:?PGPASSWORD is required}"
lock_pid=''
cleanup(){ if [[ -n "$lock_pid" ]]; then kill "$lock_pid" >/dev/null 2>&1 || true; wait "$lock_pid" >/dev/null 2>&1 || true; fi; }
trap cleanup EXIT INT TERM
admin='20000000-0000-4000-8000-000000000001'
board='30000000-0000-4000-8000-000000000001'
record='50000000-0000-4000-8000-000000000002'
workspace='10000000-0000-4000-8000-000000000001'

# Advance the disposable source from revision 1 to revision 2.
psql -X -v ON_ERROR_STOP=1 -q <<SQL
BEGIN;
DO \$seed\$
DECLARE receipt jsonb;
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claim.sub','$admin',true);
  PERFORM pg_catalog.set_config('request.jwt.claim.session_id','70000000-0000-4000-8000-000000000001',true);
  PERFORM pg_catalog.set_config('app.tt_admin_test_role','System Admin',true);
  receipt:=public.timetracker_attendance_admin_mutate(
    '$board'::uuid,'edit',ARRAY['$record'],'{"location":"Local Field Works"}'::jsonb,
    'CP-DB-CPU-19A pre-lock fixture update',1);
  IF receipt->>'mode'<>'COMMITTED' OR (receipt->>'revision')::bigint<>2 THEN
    RAISE EXCEPTION 'CP-DB-CPU-19A fixture update failed: %',receipt;
  END IF;
END;
\$seed\$;
COMMIT;
SQL

# Hold the shared state row lock for six seconds in a separate backend.
psql -X -v ON_ERROR_STOP=1 -q <<SQL >/dev/null &
BEGIN;
SELECT revision FROM public.module_state_entries
WHERE workspace_id='$workspace'::uuid AND module_id='time-tracker'
  AND state_key='timetracker.attendance.v1' AND scope='shared' AND owner_key='*'
FOR UPDATE;
SELECT pg_catalog.pg_sleep(6);
COMMIT;
SQL
lock_pid=$!
sleep 1

# Revision 1 is already stale at revision 2; the preflight must not wait for the lock.
start_ms=$(date +%s%3N)
result="$(PGOPTIONS='-c statement_timeout=2000' psql -X -v ON_ERROR_STOP=1 -qAt <<SQL
BEGIN;
DO \$claims\$
BEGIN
  PERFORM pg_catalog.set_config('request.jwt.claim.sub','$admin',true);
  PERFORM pg_catalog.set_config('request.jwt.claim.session_id','70000000-0000-4000-8000-000000000001',true);
  PERFORM pg_catalog.set_config('app.tt_admin_test_role','System Admin',true);
  PERFORM pg_catalog.set_config('response.status','',true);
END;
\$claims\$;
WITH conflict AS (
  SELECT public.timetracker_attendance_admin_mutate('$board'::uuid,'delete',ARRAY['$record'],'{}'::jsonb,'',1) AS receipt
)
SELECT (receipt->>'code')||'|'||(receipt->>'currentRevision')||'|'||current_setting('response.status',true)
FROM conflict;
ROLLBACK;
SQL
)"
end_ms=$(date +%s%3N)
elapsed_ms=$((end_ms-start_ms))
wait "$lock_pid"
lock_pid=''
if [[ "$result" != 'TT_ATTENDANCE_REVISION_CONFLICT|2|409' ]]; then
  echo "FAIL: expected structured 409 conflict, received: $result" >&2; exit 1
fi
if (( elapsed_ms >= 2000 )); then
  echo "FAIL: stale request waited for the locked attendance row (${elapsed_ms} ms)" >&2; exit 1
fi
echo "CP-DB-CPU-19A PRELOCK ACCEPTANCE PASS: stale revision returned HTTP 409 metadata in ${elapsed_ms} ms without waiting for the row lock."
