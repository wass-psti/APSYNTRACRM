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
SQL
docker cp "/tmp/$ID-duration-ot-apply.sql" "$DB:/tmp/duration-ot-apply.sql"
rm -f "/tmp/$ID-duration-ot-apply.sql"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/duration-ot-apply.sql
echo CP_TT_DURATION_OT_STAGED_DDL_PASS
# Exercise the exact account allowlist migration in this isolated GoTrue/PostgreSQL 17 runtime.
# The worker anchor fixture isolates the migration's replacement contract; the
# production worker source and cutoff behavior are separately verified by the
# current-main worker integration and the dedicated disposable acceptance.
cat > "/tmp/$ID-clockout-worker-anchor.sql" <<'SQL'
CREATE OR REPLACE FUNCTION private.tt_process_auto_clockouts()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_session record;
BEGIN
 SELECT NULL::uuid AS workspace_id,NULL::uuid AS board_id,NULL::uuid AS employee_id
 INTO v_session;
 IF NOT private.tt_auto_clockout_employee_eligible(v_session.workspace_id,v_session.board_id,v_session.employee_id) THEN
  RETURN pg_catalog.jsonb_build_object('processed',0,'failed',0,'busy',false,'suspended',true);
 END IF;
 RETURN pg_catalog.jsonb_build_object('processed',0,'failed',0,'busy',false,'suspended',true);
END;
$function$;
SQL
docker cp "/tmp/$ID-clockout-worker-anchor.sql" "$DB:/tmp/clockout-worker-anchor.sql"
rm -f "/tmp/$ID-clockout-worker-anchor.sql"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/clockout-worker-anchor.sql
# The allowlist migration only requires the reconcile entry point to exist;
# the complete production reconciler is verified in the dedicated PostgreSQL 17
# acceptance workflow. Keep this OT-focused signed-session fixture isolated.
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres <<'SQL'
ALTER TABLE private.tt_auto_clockout_sessions
 ADD COLUMN IF NOT EXISTS pending_at timestamptz,
 ADD COLUMN IF NOT EXISTS scheduled_clock_out_at timestamptz,
 ADD COLUMN IF NOT EXISTS last_error text,
 ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT clock_timestamp();
CREATE OR REPLACE FUNCTION private.tt_reconcile_auto_clockout_sessions()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=''
AS $reconcile$ SELECT pg_catalog.jsonb_build_object('added',0,'skipped',0,'suspended',true) $reconcile$;
SQL
docker exec "$DB" psql -X -qAt -U postgres -c "SELECT
 COALESCE(to_regclass('private.tt_auto_clockout_sessions')::text,'MISSING')||'|'||
 COALESCE(to_regclass('auth.users')::text,'MISSING')||'|'||
 COALESCE(to_regclass('private.tt_auto_clockout_config')::text,'MISSING')||'|'||
 COALESCE(to_regprocedure('private.tt_process_auto_clockouts()')::text,'MISSING')||'|'||
 COALESCE(to_regprocedure('private.tt_reconcile_auto_clockout_sessions()')::text,'MISSING')"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
 -f /repo/supabase/migrations/20261227160000_cp_tt_auto_clockout_account_allowlist.sql
echo CP_TT_AUTO_CLOCKOUT_ACCOUNT_ALLOWLIST_MIGRATION_PASS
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
