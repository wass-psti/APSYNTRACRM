#!/bin/sh
set -eu

# CP-INTRACOM-06A.3 uses a disposable Supabase stack with the real Realtime
# service. No production project, credentials, or data are accessed.
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
WORKDIR="/tmp/cp-intracom-06a3-realtime-$$"

cleanup() {
  if [ -d "$WORKDIR" ]; then
    (cd "$WORKDIR" && supabase stop --no-backup >/dev/null 2>&1) || true
  fi
}
trap cleanup EXIT HUP INT TERM

mkdir -p "$WORKDIR"
cd "$WORKDIR"
supabase init >/dev/null

python3 - <<'PY_CONFIG'
from pathlib import Path
import re
import socket

path = Path("supabase/config.toml")
lines = path.read_text().splitlines(keepends=True)
start = next((i for i, line in enumerate(lines) if line.strip() == "[auth.email]"), None)
if start is None:
    lines.extend(["\n[auth.email]\n", "enable_signup = true\n", "enable_confirmations = false\n"])
else:
    end = next((i for i in range(start + 1, len(lines)) if lines[i].lstrip().startswith("[")), len(lines))
    section = lines[start + 1:end]
    found_signup = False
    found_confirmations = False
    for i, line in enumerate(section):
        if line.strip().startswith("enable_signup ="):
            section[i] = "enable_signup = true\n"
            found_signup = True
        if line.strip().startswith("enable_confirmations ="):
            section[i] = "enable_confirmations = false\n"
            found_confirmations = True
    if not found_signup:
        section.append("enable_signup = true\n")
    if not found_confirmations:
        section.append("enable_confirmations = false\n")
    lines = lines[:start + 1] + section + lines[end:]
# Use distinct available loopback ports for this disposable project instead of
# the CLI defaults (notably the mail service's host port 54324).
reservations = []
try:
    for i, line in enumerate(lines):
        match = re.match(r"^(\s*(?:[a-z_]+_)?port\s*=\s*)[0-9]+(.*)$", line.rstrip("\n"))
        if match is None:
            continue
        reservation = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        reservation.bind(("0.0.0.0", 0))
        reservations.append(reservation)
        lines[i] = f"{match.group(1)}{reservation.getsockname()[1]}{match.group(2)}\n"
    path.write_text("".join(lines))
finally:
    for reservation in reservations:
        reservation.close()
PY_CONFIG

if ! supabase start --exclude functions,studio,mail,analytics,pooler >"$WORKDIR/start.log" 2>&1; then
  tail -100 "$WORKDIR/start.log"
  exit 1
fi

supabase status -o env > "$WORKDIR/supabase.env"
set -a
. "$WORKDIR/supabase.env"
set +a

API_URL="$API_URL"
PUBLISHABLE_KEY="$ANON_KEY"
DB_CONTAINER=$(docker ps --format '{{.ID}} {{.Names}}' | awk -v name="supabase_db_$(basename "$WORKDIR")" '$2 == name {print $1; exit}')

test -n "$API_URL" || { echo "FAIL: local Supabase API URL is missing"; exit 1; }
test -n "$PUBLISHABLE_KEY" || { echo "FAIL: local Supabase publishable key is missing"; exit 1; }
test -n "$DB_CONTAINER" || { echo "FAIL: local Supabase database container is missing"; exit 1; }

export API_URL PUBLISHABLE_KEY CP_INTRACOM_DB_CONTAINER="$DB_CONTAINER"

psql_in_container() {
  docker exec -i "$DB_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres
}

psql_in_container < "$ROOT/scripts/sql/intracom-realtime-live-bootstrap.sql"
psql_in_container < "$ROOT/scripts/sql/intracom-directory-source-fixture.sql"

for file in \
  intracom-core-persistence \
  intracom-core-read \
  intracom-signed-rpc \
  intracom-directory-reconciliation \
  intracom-directory-ga-canonical-fix \
  intracom-command-receipt-recovery \
  intracom-follow-read-notification \
  intracom-notification-inbox
do
  psql_in_container < "$ROOT/supabase/migration-candidates/$file.sql"
done

psql_in_container < "$ROOT/supabase/migrations/20261210150000_cp_intracom_attachments_01a.sql"

psql_in_container < "$ROOT/supabase/migrations/20261211023747_cp_intracom_thread_mgmt_01a.sql"

echo "INTRACOM_06A3_REAL_SUPABASE_STACK_READY"
docker exec "$DB_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres -c "NOTIFY pgrst, 'reload schema';" >/dev/null
sleep 2
cd "$ROOT"
node "$ROOT/scripts/intracom-native-realtime-live.mjs"
node "$ROOT/scripts/intracom-attachments-01a-browser.mjs"
