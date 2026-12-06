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
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres <<'SQL'
-- Match the real COL01/GPS01 board projection schema in this isolated GoTrue
-- fixture. The signed OT fixture intentionally keeps Auth and actors separate.
CREATE TABLE public.work_board_groups(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL REFERENCES public.work_boards(id),
 title text NOT NULL DEFAULT 'Main group',
 position integer NOT NULL DEFAULT 0
);
CREATE TABLE public.work_board_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL REFERENCES public.work_boards(id),
 archived_at timestamptz,
 group_id uuid REFERENCES public.work_board_groups(id),
 title text NOT NULL DEFAULT 'Existing item',
 status text,
 position integer NOT NULL DEFAULT 0,
 created_by uuid REFERENCES public.profiles(id),
 updated_by uuid REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.work_board_columns(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 board_id uuid NOT NULL REFERENCES public.work_boards(id),
 column_key text NOT NULL,
 name text NOT NULL,
 config jsonb NOT NULL DEFAULT '{}'::jsonb,
 position integer NOT NULL DEFAULT 0
);
CREATE TABLE public.work_board_item_values(
 item_id uuid NOT NULL REFERENCES public.work_board_items(id) ON DELETE CASCADE,
 column_id uuid NOT NULL REFERENCES public.work_board_columns(id),
 value jsonb,
 updated_by uuid NOT NULL REFERENCES public.profiles(id),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(item_id,column_id)
);
ALTER TABLE public.work_board_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_board_columns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_board_item_values ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.work_board_items,public.work_board_columns,public.work_board_item_values
 FROM PUBLIC,anon,authenticated;
CREATE SCHEMA cron;
CREATE TABLE cron.job(
 jobid bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 jobname text NOT NULL UNIQUE,
 schedule text NOT NULL,
 command text NOT NULL,
 active boolean NOT NULL DEFAULT true
);
CREATE FUNCTION cron.schedule(text,text,text)
RETURNS bigint LANGUAGE plpgsql AS $cron$
DECLARE v_id bigint;
BEGIN
 INSERT INTO cron.job(jobname,schedule,command) VALUES($1,$2,$3)
 RETURNING jobid INTO v_id;
 RETURN v_id;
END
$cron$;
CREATE FUNCTION cron.unschedule(bigint)
RETURNS boolean LANGUAGE plpgsql AS $cron$
BEGIN
 DELETE FROM cron.job WHERE jobid=$1;
 RETURN FOUND;
END
$cron$;
SQL
docker exec "$DB" psql -X -q -U postgres -c "SELECT 'after-board-fixture' AS checkpoint,pg_catalog.to_regclass('public.work_board_items') AS work_board_items,pg_catalog.to_regclass('public.work_board_groups') AS work_board_groups"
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
# Preserve the real GPS01 projection schema. The OT-only prerequisite fixture
# normally uses a two-column projection stub, so omit only that stub and install
# the verified full disposable projection migration instead.
python3 - "$ROOT/sql/tests/cp-tt-duration-ot-prerequisites.sql" > "/tmp/$ID-duration-ot-prerequisites.sql" <<'PY'
from pathlib import Path
import re,sys
source=Path(sys.argv[1]).read_text()
stub="CREATE TABLE private.tt_attendance_board_projection(board_id uuid,record_id uuid);"+chr(10)
assert source.count(stub)==1,source.count(stub)
source=source.replace(stub,"")
print(source)
PY
docker cp "/tmp/$ID-duration-ot-prerequisites.sql" "$DB:/tmp/duration-ot-prerequisites.sql"
rm -f "/tmp/$ID-duration-ot-prerequisites.sql"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/duration-ot-prerequisites.sql
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
 -f /repo/sql/tests/cp-tt-gps01-live-commit-baseline.sql
python3 - "$ROOT/sql/cp-tt-gps01-atomic-board-projection.sql" > "/tmp/$ID-gps01-projection.sql" <<'PY'
from pathlib import Path
import sys
source=Path(sys.argv[1]).read_text()
start=source.index("CREATE FUNCTION private.tt_attendance_credited_ms(")
end=source.index("REVOKE ALL ON FUNCTION private.tt_attendance_credited_ms",start)
source=source[:start]+source[end:]
print(source)
PY
docker cp "/tmp/$ID-gps01-projection.sql" "$DB:/tmp/gps01-projection.sql"
rm -f "/tmp/$ID-gps01-projection.sql"
docker exec "$DB" psql -X -q -U postgres -c "SELECT 'before-projection' AS checkpoint,pg_catalog.to_regclass('public.work_board_items') AS work_board_items,pg_catalog.to_regclass('public.work_board_groups') AS work_board_groups"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/gps01-projection.sql
# The cumulative attendance migrations require the existing admin projection
# and immutable attendance audit functions; install the real forward migration.
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres \
 -f /repo/supabase/migrations/20261116084228_cp_tt_attendance_admin_record_management_01.sql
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
# Recreate the attendance and department dependencies used by the current
# cumulative OT migrations in the same order as the joint PostgreSQL matrix.
for migration in \
 supabase/migrations/20261120100000_cp_tt_employee_departments_qol.sql \
 supabase/migrations/20261120120000_cp_tt_employee_departments_and_time_corrections.sql \
 supabase/migrations/20261120140000_cp_tt_department_catalog_management.sql \
 supabase/migrations/20261120170000_cp_tt_auto_clockout_02c_atomic_board_projection_restore.sql \
 supabase/migrations/20261120183000_cp_tt_optional_attendance_correction_note.sql; do
 docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f "/repo/$migration"
done
# Reconstruct the exact pre-deferred scheduler baseline from the registered
# source migrations. The disposable prerequisites already supply the real
# session/config/projection tables; only the two guarded baseline functions
# are installed here so 20261124050317 can verify their production hashes.
python3 - "$ROOT" <<'PY' | docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres
from pathlib import Path
import sys
root=Path(sys.argv[1])/'supabase/migrations'
sync_source=(root/'20261119200735_cp_tt_auto_clockout_01_conditional_session_expiration.sql').read_text()
worker_source=(root/'20261119204157_cp_tt_auto_clockout_01_grace_overtime_boundary.sql').read_text()
def extract(source,start_marker,end_marker):
 start=source.index(start_marker)
 end=source.index(end_marker,start)
 return source[start:end]
sync=extract(sync_source,
 'CREATE OR REPLACE FUNCTION private.tt_auto_clockout_sync()',
 'REVOKE ALL ON FUNCTION private.tt_auto_clockout_sync()')
worker=extract(worker_source,
 'CREATE OR REPLACE FUNCTION private.tt_process_auto_clockouts()',
 'REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts()')
print(sync)
print("REVOKE ALL ON FUNCTION private.tt_auto_clockout_sync() FROM PUBLIC,anon,authenticated;")
print(worker)
print("REVOKE ALL ON FUNCTION private.tt_process_auto_clockouts() FROM PUBLIC,anon,authenticated;")
PY
docker exec "$DB" psql -X -q -U postgres -c "SELECT md5(pg_catalog.pg_get_functiondef('private.tt_process_auto_clockouts()'::regprocedure)) AS baseline_worker_md5,md5(pg_catalog.pg_get_functiondef('private.tt_auto_clockout_sync()'::regprocedure)) AS baseline_sync_md5"
for migration in \
 supabase/migrations/20261124050317_cp_tt_deferred_foreground_clockout_01.sql \
 supabase/migrations/20261124193000_cp_tt_default_server_auto_clockout_9h.sql \
 supabase/migrations/20261124203000_cp_tt_admin_manual_clockout.sql \
 supabase/migrations/20261125090000_cp_tt_admin_manual_clockin.sql \
 supabase/migrations/20261126100000_cp_tt_admin_manual_clockin_scheduler_gate.sql \
 supabase/migrations/20261126110000_cp_tt_admin_manual_attendance_hybrid.sql; do
 docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f "/repo/$migration"
done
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
# Report the exact missing prerequisite instead of masking a replay-order defect
# behind the forward migration's aggregate preflight message.
docker exec "$DB" psql -X -q -U postgres <<'SQL'
SELECT name AS missing_prerequisite FROM (VALUES
 ('public.timetracker_ot_submit_duration','public.timetracker_ot_submit_duration(uuid,date,integer,text)'),
 ('public.timetracker_ot_submit_interval','public.timetracker_ot_submit_interval(uuid,date,time,time,text)'),
 ('public.timetracker_ot_decide_duration','public.timetracker_ot_decide_duration(uuid,uuid,text)'),
 ('public.timetracker_ot_decide_manual_duration','public.timetracker_ot_decide_manual_duration(uuid,uuid,text)'),
 ('public.timetracker_ot_edit_decision','public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)'),
 ('private.tt_process_auto_clockouts','private.tt_process_auto_clockouts()'),
 ('private.tt_duration_ot_worker_minutes','private.tt_duration_ot_worker_minutes(uuid,uuid,uuid,timestamptz,timestamptz,jsonb)'),
 ('private.tt_duration_ot_completed_credit','private.tt_duration_ot_completed_credit(jsonb,uuid,date,uuid,timestamptz,integer,timestamptz)'),
 ('private.tt_duration_ot_matching_records','private.tt_duration_ot_matching_records(jsonb,uuid,date)'),
 ('private.tt_attendance_credited_ms','private.tt_attendance_credited_ms(timestamptz,timestamptz)'),
 ('private.tt_attendance_admin_sync_projection','private.tt_attendance_admin_sync_projection(uuid,uuid,uuid,jsonb,bigint)'),
 ('private.tt_ot_interval_conflicts','private.tt_ot_interval_conflicts(uuid,uuid,date,timestamptz,timestamptz,uuid)')
) required(name,signature)
WHERE pg_catalog.to_regprocedure(signature) IS NULL
UNION ALL
SELECT name FROM (VALUES
 ('private.tt_auto_clockout_sessions','private.tt_auto_clockout_sessions'),
 ('private.tt_auto_clockout_config','private.tt_auto_clockout_config'),
 ('private.tt_attendance_admin_audit','private.tt_attendance_admin_audit'),
 ('public.timetracker_ot_requests','public.timetracker_ot_requests')
) required(name,relation)
WHERE pg_catalog.to_regclass(relation) IS NULL
ORDER BY 1;
SQL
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
\i /repo/supabase/migrations/20261203130000_cp_tt_ot_no_cutoff_attendance_sync.sql
\i /repo/supabase/migrations/20261203140000_cp_tt_hr_attendance_admin_and_corrections.sql
\i /repo/supabase/migrations/20261203150000_cp_tt_admin_ot_no_cutoff.sql
\i /repo/supabase/migrations/20261203160000_cp_tt_ot_edit_delete_exact_minutes.sql
\i /repo/supabase/migrations/20261205153336_cp_tt_ot_cumulative_exact_minutes.sql
SQL
docker cp "/tmp/$ID-duration-ot-apply.sql" "$DB:/tmp/duration-ot-apply.sql"
rm -f "/tmp/$ID-duration-ot-apply.sql"
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -f /tmp/duration-ot-apply.sql
echo CP_TT_DURATION_OT_STAGED_DDL_PASS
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
