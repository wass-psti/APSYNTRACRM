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
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA private; GRANT USAGE ON SCHEMA private TO authenticated;
CREATE TABLE public.fixture_people(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),who text,crm text,tt text,owner boolean,status text,active boolean,may_edit boolean);
INSERT INTO public.fixture_people(who,crm,tt,owner,status,active,may_edit) VALUES
 ('owner','member','Employee',true,'active',true,true),('admin','admin','Employee',false,'active',true,true),
 ('system admin','member','System Admin',false,'active',true,true),('it administrator','member','IT Administrator',false,'active',true,false),
 ('hr','member','HR',false,'active',true,false),('member','member','Employee',false,'active',true,false),('viewer','viewer','Employee',false,'active',true,false),
 ('left','admin','System Admin',true,'active',false,false),('suspended','admin','System Admin',true,'suspended',true,false);
CREATE VIEW public.profiles AS SELECT id,status FROM public.fixture_people;
CREATE VIEW public.workspace_members AS SELECT '00000000-0000-4000-8000-000000000001'::uuid workspace_id,id user_id,active FROM public.fixture_people;
CREATE TABLE private.ws01_member_roles(workspace_id uuid,user_id uuid,relation text);
INSERT INTO private.ws01_member_roles SELECT '00000000-0000-4000-8000-000000000001',id,'owner' FROM public.fixture_people WHERE owner;
CREATE FUNCTION public.apsyntra_crm_effective_role(u uuid,w uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT crm FROM public.fixture_people WHERE id=u $$;
CREATE FUNCTION public.module_role_for(m text,u uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT tt FROM public.fixture_people WHERE id=u $$;
CREATE FUNCTION private.apsyntra_workspace_teams_manager(uuid,uuid) RETURNS boolean LANGUAGE sql AS 'SELECT true';
SQL
# The real role helpers, exactly as CP-WS-TEAMS-DIRECTORY-02 ships them.
python3 - <<'PY' | sql
import re
text=open('supabase/migrations/20261230110000_cp_ws_teams_directory_02.sql',encoding='utf-8').read()
for name in ('apsyntra_workspace_role_of','apsyntra_workspace_role_manager'):
    print(re.search(r'CREATE OR REPLACE FUNCTION private\.'+name+r'\(.*?AS (\$\w*\$).*?\1;',text,re.S).group(0))
PY
for run in 1 2; do sql -f supabase/migrations/20261230190000_cp_ws_view_only_01.sql; done
sql -f sql/tests/cp-ws-view-only-01-disposable.sql
