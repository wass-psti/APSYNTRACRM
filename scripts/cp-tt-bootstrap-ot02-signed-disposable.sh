#!/usr/bin/env bash
# Real isolated GoTrue JWT and PostgREST OT RPC acceptance; never contacts production.
# Official version-pinned Docker Hub mirrors bypass public ECR transfer quotas in CI.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ID="cpttot02-$$"; NETWORK="$ID-net"; DB="$ID-pg"; AUTH="$ID-auth"; REST="$ID-rest"
PASSWORD="$(openssl rand -hex 24)"; JWT_SECRET="$(openssl rand -hex 48)"
cleanup(){ docker rm -f "$REST" "$AUTH" "$DB" >/dev/null 2>&1 || true; docker network rm "$NETWORK" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
command -v docker >/dev/null; command -v node >/dev/null
# All services are newly allocated, unshared, and bound exclusively to loopback.
docker network create "$NETWORK" >/dev/null
docker run -d --rm --name "$DB" --network "$NETWORK" -e POSTGRES_PASSWORD="$PASSWORD" -v "$ROOT:/repo:ro" postgres:17-alpine >/dev/null
for n in $(seq 1 40); do if docker exec "$DB" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi; sleep 1; done
docker exec "$DB" pg_isready -h 127.0.0.1 -U postgres >/dev/null
# GoTrue owns auth.sessions; use actual signed sessions, not synthetic auth table rows.
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -c 'CREATE SCHEMA auth; ALTER ROLE postgres IN DATABASE postgres SET search_path=auth,public'
docker run --rm --network "$NETWORK" \
 -e DB_NAMESPACE=auth -e GOTRUE_DB_DB_NAMESPACE=auth \
 -e DATABASE_URL="postgres://postgres:$PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e GOTRUE_DB_DRIVER=postgres -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 -e GOTRUE_JWT_SECRET="$JWT_SECRET" \
 supabase/gotrue:v2.197.0 auth migrate >/dev/null
# Remove only fixture statements that would create duplicate Auth service-owned objects.
python3 - "$ROOT/sql/tests/cp-tt-ot02-disposable-setup.sql" > "/tmp/$ID-fixture.sql" <<'PY'
from pathlib import Path
import sys,re
s=Path(sys.argv[1]).read_text()
s=s.replace('CREATE SCHEMA auth;\n','')
s=s.replace('CREATE FUNCTION auth.jwt()', 'CREATE OR REPLACE FUNCTION auth.jwt()')
s=s.replace('CREATE FUNCTION auth.uid()', 'CREATE OR REPLACE FUNCTION auth.uid()')
s,n=re.subn(r'CREATE TABLE auth\.sessions\([\s\S]*?\);\nREVOKE ALL ON auth\.sessions FROM PUBLIC,authenticated,anon;\n','',s);assert n==1
s,n=re.subn(r'INSERT INTO auth\.sessions\(id,user_id,not_after\) VALUES\n[\s\S]*?;\n','',s);assert n==1
print(s)
PY
docker cp "/tmp/$ID-fixture.sql" "$DB:/tmp/ot-fixture.sql"; rm -f "/tmp/$ID-fixture.sql"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/ot-fixture.sql
for migration in \
 sql/cp-tt-ot01-staged-bootstrap-approval.sql \
 supabase/migrations/20261123160000_cp_tt_manual_ot_01_manual_submission_and_scoped_review.sql \
 supabase/migrations/20261123170000_cp_tt_hr_ot_all_user_log_01.sql \
 supabase/migrations/20261123180000_cp_tt_bootstrap_ot_self_review_01.sql \
 supabase/migrations/20261124170000_cp_tt_ot_creator_withdrawal.sql; do
 docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f "/repo/$migration"
done
# Exercise the new duration-OT DDL and guarded worker/snapshot patch in this
# same isolated PG17 database. The test container is isolated; execute the registered forward migration verbatim.
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
 -f /repo/sql/tests/cp-tt-duration-ot-prerequisites.sql
# Install the actual directory function, not an approximation of its scope.
python3 - "$ROOT/supabase/migrations/20261125120000_cp_tt_company_provisioning_workspace_scope.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('CREATE OR REPLACE FUNCTION public.list_module_directory(p_module_id text)')
end=source.index('$directory$;',start)+len('$directory$;')
print(source[start:end])
print("REVOKE ALL ON FUNCTION public.list_module_directory(text) FROM PUBLIC,anon,authenticated,service_role;")
print("GRANT EXECUTE ON FUNCTION public.list_module_directory(text) TO authenticated;")
PY
# Load the actual worker and replay its exact migration patches (not a mock).
python3 - "$ROOT" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import re,sys
root=Path(sys.argv[1])/'supabase/migrations'
base=(root/'20261125100000_cp_tt_auto_clockout_isolation.sql').read_text()
start=base.index('CREATE OR REPLACE FUNCTION private.tt_process_auto_clockouts()')
end=base.index('REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts()',start)
worker=base[start:end]
literal=r"(?:'(?:[^']|'')*'|\$[A-Za-z_][A-Za-z0-9_]*\$[\s\S]*?\$[A-Za-z_][A-Za-z0-9_]*\$)"
def decode(s):
    if s.startswith("'"): return s[1:-1].replace("''","'")
    tag=s[:s.index('$',1)+1]
    assert s.endswith(tag)
    return s[len(tag):-len(tag)]
for filename,expected in [('20261125130000_cp_tt_auto_clockout_reactivation.sql',2),
                          ('20261126090000_cp_tt_active_clockin_scheduler_correction.sql',5)]:
    source=(root/filename).read_text()
    pairs=re.findall(r"\('private\.tt_process_auto_clockouts\(\)',\s*("+literal+r"),\s*("+literal+r")\)",source)
    assert len(pairs)==expected,(filename,len(pairs))
    for old,new in pairs:
        old,new=decode(old),decode(new)
        assert worker.count(old)==1,(filename,old)
        worker=worker.replace(old,new)
print(worker)
print("REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated,service_role;")
PY
# The late-policy OT cutoff uses the exact production credited-duration inverse.
# Extract only this dependency from its migration; the complete migration has
# unrelated prerequisites intentionally covered by the dedicated PG17 workflow.
python3 - "$ROOT/supabase/migrations/20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('CREATE FUNCTION private.tt_attendance_instant_for_credit(')
end=source.index('REVOKE ALL ON FUNCTION private.tt_attendance_instant_for_credit',start)
print(source[start:end])
print("REVOKE ALL ON FUNCTION private.tt_attendance_instant_for_credit(timestamptz,bigint) FROM PUBLIC,anon,authenticated,service_role;")
PY
cat > "/tmp/$ID-duration-ot-apply.sql" <<'SQL'
SET apsyntra.test_disposable='on';
\i /repo/supabase/migrations/20261126120000_cp_tt_duration_overtime.sql
\i /repo/supabase/migrations/20261127100000_cp_tt_ot_duration_approver_scope_and_manual_duration.sql
\i /repo/supabase/migrations/20261127110000_cp_tt_ot_self_review_parity_02.sql
\i /repo/supabase/migrations/20261127180000_cp_tt_ot_edit_decision.sql
\i /repo/supabase/migrations/20261203090000_cp_tt_ot_overnight_01.sql
\i /repo/supabase/migrations/20261203091000_cp_tt_ot_bootstrap_self_review_recovery.sql
\i /repo/supabase/migrations/20261203100000_cp_tt_ot_overnight_01a_admin_current_day.sql
\i /repo/supabase/pending-migrations/20261203120000_cp_tt_ot_overnight_01b_multiple_intervals.sql
\i /repo/supabase/migrations/20261120100000_cp_tt_employee_departments_qol.sql
\i /repo/supabase/migrations/20261207120000_cp_tt_late_policy_01.sql
\i /repo/supabase/migrations/20261208000000_cp_tt_late_policy_02_stored_threshold.sql
\i /repo/supabase/migrations/20261208010000_cp_tt_late_policy_03_ot_after_shift.sql
SQL
docker cp "/tmp/$ID-duration-ot-apply.sql" "$DB:/tmp/duration-ot-apply.sql"
rm -f "/tmp/$ID-duration-ot-apply.sql"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/duration-ot-apply.sql
# Replace the fixture-only projection stub with the exact production function
# body before applying the late-policy-04 credited-duration patch.
python3 - "$ROOT/supabase/migrations/20261119200735_cp_tt_auto_clockout_01_conditional_session_expiration.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('CREATE OR REPLACE FUNCTION private.tt_auto_clockout_project(')
end=source.index('REVOKE ALL ON FUNCTION private.tt_auto_clockout_project',start)
print(source[start:end])
print("REVOKE ALL ON FUNCTION private.tt_auto_clockout_project(uuid,uuid,uuid,jsonb,bigint) FROM PUBLIC,anon,authenticated,service_role;")
PY
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
 -f /repo/supabase/migrations/20261208020000_cp_tt_late_policy_04_ot_start.sql
# Use the current production duration-OT worker allocation helper, including
# record binding for an approved active employee session.
python3 - "$ROOT/supabase/migrations/20261203150000_cp_tt_admin_ot_no_cutoff.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('CREATE OR REPLACE FUNCTION private.tt_duration_ot_worker_minutes(')
end=source.index('REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes',start)
print(source[start:end])
print("REVOKE ALL ON FUNCTION private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb) FROM PUBLIC,anon,authenticated,service_role;")
PY
echo CP_TT_DURATION_OT_STAGED_DDL_PASS
# Install the disposable GPS raw-write fixture beneath the real signed
# attendance RPC wrapper. The wrapper, JWT/session checks and audit are real;
# only the lower-level state engine is isolated test storage.
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres <<'SQL'
CREATE TABLE IF NOT EXISTS public.tt_test_attendance_source(
 employee_id uuid PRIMARY KEY,record jsonb NOT NULL,revision bigint NOT NULL
);
CREATE TABLE IF NOT EXISTS public.timetracker_attendance_mutation_audit(
 audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid,board_id uuid,actor_id uuid,record_id text,
 action text,revision bigint,committed_at timestamptz,
 offsite_note_supplied boolean
);
SQL
python3 - "$ROOT/sql/tests/cp-tt-gps01-disposable-setup.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('CREATE FUNCTION public.timetracker_commit_attendance_raw_gps03(')
end=source.index('$raw$;',start)+len('$raw$;')
function=source[start:end].replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION',1)
print(function)
PY
# Install the actual production reconciler from the same isolation migration.
# The real worker was extracted above and its production patches were replayed verbatim.
python3 - "$ROOT/supabase/migrations/20261125100000_cp_tt_auto_clockout_isolation.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('CREATE FUNCTION private.tt_reconcile_auto_clockout_sessions()')
end=source.index('REVOKE ALL ON FUNCTION private.tt_reconcile_auto_clockout_sessions()',start)
print(source[start:end])
print("REVOKE ALL ON FUNCTION private.tt_reconcile_auto_clockout_sessions() FROM PUBLIC,anon,authenticated,service_role;")
PY
# Confirm the actual scheduler contracts exist before applying the allowlist.
docker exec "$DB" psql -X -qAt -U postgres -c "SELECT
 COALESCE(to_regclass('private.tt_auto_clockout_sessions')::text,'MISSING')||'|'||
 COALESCE(to_regclass('auth.users')::text,'MISSING')||'|'||
 COALESCE(to_regclass('private.tt_auto_clockout_config')::text,'MISSING')||'|'||
 COALESCE(to_regprocedure('private.tt_process_auto_clockouts()')::text,'MISSING')||'|'||
 COALESCE(to_regprocedure('private.tt_reconcile_auto_clockout_sessions()')::text,'MISSING')"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
 -f /repo/supabase/migrations/20261227160000_cp_tt_auto_clockout_account_allowlist.sql
echo CP_TT_AUTO_CLOCKOUT_ACCOUNT_ALLOWLIST_MIGRATION_PASS
# CP-TT-AUTO-CLOCKOUT-CLOSE-AT-CAP-01: every employee is clocked out at the cap
# again (no account list, no foreground-GPS deferral). The real-worker
# integration test below then requires COMPLETED with the capped clock-out.
# First reproduce production: replay the foreground-GPS migration's worker patch
# (its $worker$ block, verbatim) so the worker defers in PENDING_GPS. Its other
# prerequisites are outside this harness. Then apply the fix twice: the second
# run must be a no-op.
python3 - "$ROOT/supabase/migrations/20261228011800_cp_tt_allowlisted_foreground_gps_clockout.sql" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index('DO $worker$')
end=source.index('$worker$;',start+len('DO $worker$'))+len('$worker$;')
print(source[start:end])
PY
test "$(docker exec "$DB" psql -X -qAt -U postgres -c "SELECT pg_catalog.strpos(pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure),'v_status:=''PENDING_GPS''')>0")" = t
echo CP_TT_FOREGROUND_GPS_DEFERRAL_REPRODUCED
for pass in 1 2; do
 docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
  -f /repo/supabase/migrations/20261229190000_cp_tt_auto_clockout_close_at_cap.sql
done
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres <<'SQL'
DO $close_at_cap$
DECLARE s text:=pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure);
BEGIN
 IF to_regprocedure('private.tt_auto_clockout_account_allowed(uuid)') IS NOT NULL
  OR EXISTS(SELECT 1 FROM pg_catalog.pg_trigger WHERE tgname='tt_auto_clockout_account_allowlist_guard')
  OR pg_catalog.strpos(s,'tt_auto_clockout_account_allowed')>0
  OR pg_catalog.strpos(s,'v_status:=''PENDING_GPS''')>0
  OR pg_catalog.strpos(s,'CLOSE-AT-CAP-01')=0 THEN
  RAISE EXCEPTION 'close-at-cap worker contract failed';
 END IF;
END;
$close_at_cap$;
SQL
echo CP_TT_AUTO_CLOCKOUT_CLOSE_AT_CAP_MIGRATION_PASS
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -c "CREATE ROLE authenticator LOGIN PASSWORD '$PASSWORD'; GRANT authenticated,anon TO authenticator; GRANT USAGE ON SCHEMA public TO authenticator,authenticated;"
docker run -d --rm --name "$AUTH" --network "$NETWORK" -p 127.0.0.1::9999 \
 -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://postgres:$PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DATABASE_URL="postgres://postgres:$PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DB_NAMESPACE=auth -e GOTRUE_DB_DB_NAMESPACE=auth -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 \
 -e GOTRUE_JWT_SECRET="$JWT_SECRET" -e GOTRUE_JWT_KEYS='[]' -e GOTRUE_JWT_EXP=3600 \
 -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
 -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_MAILER_AUTOCONFIRM=true \
 supabase/gotrue:v2.197.0 >/dev/null
docker run -d --rm --name "$REST" --network "$NETWORK" -p 127.0.0.1::3000 \
 -e PGRST_DB_URI="postgres://authenticator:$PASSWORD@$DB:5432/postgres" \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$JWT_SECRET" \
 postgrest/postgrest:v16.4 >/dev/null
AUTH_PORT="$(docker port "$AUTH" 9999/tcp | tail -1 | sed 's/.*://')"
REST_PORT="$(docker port "$REST" 3000/tcp | tail -1 | sed 's/.*://')"
if ! CP_TT_OT03_BROWSER="${CP_TT_OT03_BROWSER:-0}" node "$ROOT/scripts/cp-tt-bootstrap-ot02-signed-disposable.mjs" "$AUTH_PORT" "$REST_PORT" "$DB"; then
 echo 'ISOLATED_RUNTIME_DIAGNOSTICS (sanitized)'
 docker logs --tail 8 "$AUTH" 2>&1 | sed -E 's@postgres://[^ ]+@postgres://[redacted]@g;s/(password|secret|token)[=:][^ ]+/\1=[redacted]/gi'
 exit 1
fi
echo CP_TT_BOOTSTRAP_OT02_SIGNED_DISPOSABLE_PASS
