#!/usr/bin/env bash
# Throwaway PostgreSQL 16 cluster. Never touches a real project.
set -euo pipefail
cd "$(dirname "$0")/.."
bin="${PG_BIN:-/usr/lib/postgresql/16/bin}"; dir="$(mktemp -d)"; chmod 700 "$dir"
as() { if [[ $EUID -eq 0 ]]; then runuser -u postgres -- "$@"; else "$@"; fi; }
[[ $EUID -eq 0 ]] && chown postgres "$dir"
trap 'as "$bin/pg_ctl" -D "$dir/d" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
as "$bin/initdb" -D "$dir/d" -A trust -U postgres >/dev/null
as "$bin/pg_ctl" -D "$dir/d" -o "-k $dir -c listen_addresses=''" -w start >/dev/null
sql() { "$bin/psql" -h "$dir" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
sql <<'SQL'
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA private;
CREATE TABLE public.work_boards(id uuid PRIMARY KEY);
CREATE TABLE public.work_board_columns(id uuid PRIMARY KEY,board_id uuid,column_key text,name text,data_type text,system_key text,required boolean DEFAULT false,visible boolean DEFAULT true,position int DEFAULT 0,config jsonb,updated_at timestamptz,updated_by uuid);
CREATE TABLE public.work_board_item_values(item_id uuid,column_id uuid,value jsonb);
CREATE TABLE private.wm_r143_group_recovery_v2(board_id uuid);
CREATE FUNCTION private.wm_r143c_board_has_recovery_v1(p_board uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE board_id=p_board) $$;
CREATE FUNCTION private.wm_r143c_column_guard_v1() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE TRIGGER wm_r143c_column_guard BEFORE DELETE OR UPDATE ON public.work_board_columns FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_column_guard_v1();
SQL
python3 - <<'PY' | sql
import glob,re
out={}
for path in sorted(glob.glob('supabase/migrations/*.sql')):
    text=open(path,encoding='utf-8').read()
    for name in ('work_board_normalize_column_shape','work_board_normalize_column_config'):
        for m in re.finditer(r'create or replace function public\.'+name+r'\(.*?\bas (\$\w*\$).*?\1;?',text,re.I|re.S): out[name]=m.group(0)
for name in ('work_board_normalize_column_shape','work_board_normalize_column_config'): print(out[name].rstrip(';')+';')
PY
for run in 1 2; do sql -f supabase/migrations/20261230210000_cp_board_labels_recovery_01.sql; done
sql -f sql/tests/cp-board-labels-recovery-01-disposable.sql
