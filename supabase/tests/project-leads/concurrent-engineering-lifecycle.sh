#!/usr/bin/env bash
set -euo pipefail
: "${CONTAINER:?Disposable container required}"
psql_cmd(){ docker exec -i "$CONTAINER" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
psql_cmd <<'SQL'
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","updatedAt")
VALUES('86000000-0000-4000-8000-000000000003','ENG-OPS-CONCURRENT','Concurrent register fixture','40000000-0000-4000-8000-000000000001',now());
INSERT INTO project_leads.engineering_register_items(id,"leadId",kind,title,"updatedAt") VALUES('86000000-0000-4000-8000-000000000004','86000000-0000-4000-8000-000000000003','RISK','Concurrent risk',now());
SQL
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
write_one(){
 psql_cmd -v marker="$1" <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
\set VERBOSITY verbose
SELECT public.project_leads_update_engineering_register_v1('00000000-0000-4000-8000-000000000001','86000000-0000-4000-8000-000000000003','86000000-0000-4000-8000-000000000004',1,jsonb_build_object('kind','RISK','title',:'marker','description','','status','OPEN'))->'mutation'->>'version';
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
 IF (SELECT version FROM project_leads.engineering_register_items WHERE id='86000000-0000-4000-8000-000000000004')<>2 OR
 (SELECT count(*) FROM project_leads.audit_logs WHERE "entityId"='86000000-0000-4000-8000-000000000004' AND action='engineering.register.updated')<>1 THEN RAISE EXCEPTION 'Concurrent engineering revision or audit mismatch'; END IF;
END $pl$;
SELECT 'PROJECT_LEADS_ENGINEERING_LIFECYCLE_CONCURRENT_PASS';
SQL
