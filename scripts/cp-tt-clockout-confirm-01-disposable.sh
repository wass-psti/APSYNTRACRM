#!/usr/bin/env bash
# Acceptance for CP-TT-CLOCKOUT-CONFIRM-01 on a throwaway PostgreSQL 16 cluster.
# Creates and deletes its own cluster; never connects to anything else.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=${PGBIN:-/usr/lib/postgresql/16/bin}
DIR=$(mktemp -d); export PGHOST=$DIR PGPORT=54329 PGUSER=postgres PGDATABASE=postgres
trap '"$BIN/pg_ctl" -D "$DIR/d" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
"$BIN/initdb" -D "$DIR/d" -U postgres -A trust >/dev/null
"$BIN/pg_ctl" -D "$DIR/d" -o "-k $DIR -p $PGPORT -c listen_addresses=" -w -l "$DIR/log" start >/dev/null
run(){ psql -qX -v ON_ERROR_STOP=1 "$@"; }
M=supabase/migrations
run -c "CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;"
run -f sql/tests/cp-tt-geofence-01-disposable-setup.sql
run -c "ALTER TABLE public.module_state_entries ADD revision bigint DEFAULT 1, ADD updated_at timestamptz DEFAULT now();
CREATE FUNCTION public.module_state_visible_value(text,text,text,uuid) RETURNS text LANGUAGE sql AS 'SELECT \$3';"
# The shipped function bodies this migration edits.
body(){ awk -v want="CREATE OR REPLACE FUNCTION $2(" 'index($0,want)==1{on=1} on{print} on&&/^\$[a-z]*\$;/{exit}' "$M/$1" | run; }
body 20261121061831_cp_tt_offsite_home_note_account_exemptions.sql public.timetracker_attendance_commit_v2
body 20261207140000_cp_tt_visibility_01_workspace_wide.sql public.timetracker_gps_snapshot
body 20261124180000_cp_app_load_02_lightweight_timetracker_retrieval.sql private.timetracker_clock_snapshot
body 20261124180000_cp_app_load_02_lightweight_timetracker_retrieval.sql public.timetracker_clock_snapshot
# The geofence also edits the attendance commit, so it goes first as in production.
run -f $M/20261215150000_cp_tt_geofence_01_sites_and_enforcement.sql
run -f $M/20261217210000_cp_tt_clockout_confirm_01.sql
if run -f $M/20261217210000_cp_tt_clockout_confirm_01.sql 2>/dev/null; then echo "FAIL: second run was accepted"; exit 1; fi
run -f sql/tests/cp-tt-clockout-confirm-01-disposable-acceptance.sql
