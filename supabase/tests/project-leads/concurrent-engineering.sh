#!/usr/bin/env bash
set -euo pipefail
: "${CONTAINER:?Disposable container required}"
psql_cmd(){ docker exec -i "$CONTAINER" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
psql_cmd <<'SQL'
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","updatedAt")
VALUES('85000000-0000-4000-8000-000000000003','ENG-CONCURRENT','Concurrent engineering fixture','40000000-0000-4000-8000-000000000001',now());
SQL
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
write_one(){
 psql_cmd -v marker="$1" <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
\set VERBOSITY verbose
SELECT public.project_leads_save_engineering_brief_v1('00000000-0000-4000-8000-000000000001','85000000-0000-4000-8000-000000000003',1,jsonb_build_object('standards',:'marker','siteConditions','','ioCounts','{"di":0,"do":0,"ai":0,"ao":0}'::jsonb,'protocols','[]'::jsonb,'powerRatings','','environment',''))->'lead'->>'version';
SELECT pg_sleep(0.5);
COMMIT;
SQL
}
write_one A >"$tmp/a" 2>&1 & a=$!
write_one B >"$tmp/b" 2>&1 & b=$!
success=0
if wait "$a"; then success=$((success+1)); fi
if wait "$b"; then success=$((success+1)); fi
if [[ "$success" != 1 ]] || [[ $(grep -l PT409 "$tmp"/a "$tmp"/b | wc -l) != 1 ]]; then cat "$tmp"/a "$tmp"/b; exit 1; fi
psql_cmd <<'SQL'
DO $pl$
BEGIN
 IF (SELECT version FROM project_leads.leads WHERE id='85000000-0000-4000-8000-000000000003')<>2 OR
 (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='85000000-0000-4000-8000-000000000003' AND action='engineering.brief.updated')<>1 THEN RAISE EXCEPTION 'Concurrent engineering revision or audit mismatch'; END IF;
END $pl$;
SELECT 'PROJECT_LEADS_ENGINEERING_CONCURRENT_WRITE_PASS';
SQL
