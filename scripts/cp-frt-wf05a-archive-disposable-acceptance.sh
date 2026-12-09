#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
NAME="cp-frt-wf05a-wf05b-$$"
cleanup(){ docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=disposable postgres:17 >/dev/null
ready=false
for _ in $(seq 1 60); do
 # The image starts a temporary socket-only server during initialization.
 # Require an authenticated TCP query against the final server instead.
 if docker exec -e PGPASSWORD=disposable "$NAME" psql -X -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -Atqc 'SELECT 1' >/dev/null 2>&1; then ready=true;break;fi
 sleep 1
done
if [[ "$ready" != true ]];then echo "Disposable PostgreSQL did not become ready." >&2;docker logs "$NAME" >&2 || true;exit 1;fi
psql_in(){ docker exec -i -e PGPASSWORD=disposable "$NAME" psql -X -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }
psql_in -q < sql/tests/cp-frt-wf05a-disposable-setup.sql
psql_in -q < supabase/migrations/20261116104500_frt_wf05a_archive_recovery.sql
psql_in -q < supabase/migrations/20261117010000_frt_wf05b_monthly_voucher_and_duplicate_guard.sql
psql_in -q < supabase/migrations/20261209094615_cp_frt_request_optional_payee.sql
psql_in < sql/tests/cp-frt-wf05a-archive-disposable.sql
psql_in < sql/tests/cp-frt-wf05b-voucher-disposable.sql
echo "CP-FRT-WF-05A/05B disposable PostgreSQL acceptance passed."
