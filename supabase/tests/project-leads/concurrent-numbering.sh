#!/usr/bin/env bash
# Dedicated PostgreSQL service container, never production.
set -euo pipefail
: "${CONTAINER:?Disposable container required}"
psql_cmd(){ docker exec -i "$CONTAINER" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
psql_cmd <<'SQL'
INSERT INTO project_leads.lead_type_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'concurrency-fixture','Concurrency fixture',99,now());
INSERT INTO project_leads.lead_source_definitions(id,key,label,"sortOrder","updatedAt") VALUES(gen_random_uuid(),'concurrency-fixture','Concurrency fixture',99,now());
SQL
create_one(){
 local label="$1"
 psql_cmd -v lead_name="$label" <<'SQL'
BEGIN;
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true),set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
SELECT public.project_leads_create_lead_v1('00000000-0000-4000-8000-000000000001',jsonb_build_object('name',:'lead_name','clientId','50000000-0000-4000-8000-000000000001','typeKey','concurrency-fixture','sourceKey','concurrency-fixture','assignees',jsonb_build_array(jsonb_build_object('userId','20000000-0000-4000-8000-000000000001','roleOnLead','contributor'))))->'lead'->>'leadNo';
SELECT pg_sleep(0.3);
COMMIT;
SQL
}
# Multiple separate database sessions contend on the annual number lock.
pids=()
for n in 1 2 3 4 5 6; do create_one "Concurrent lead fixture $n" & pids+=("$!"); done
for pid in "${pids[@]}"; do wait "$pid"; done
psql_cmd <<'SQL'
DO $pl$
BEGIN
 IF (SELECT count(*) FROM project_leads.leads WHERE name LIKE 'Concurrent lead fixture %')<>6 OR
    (SELECT count(DISTINCT "leadNo") FROM project_leads.leads WHERE name LIKE 'Concurrent lead fixture %')<>6 THEN RAISE EXCEPTION 'Concurrent numbering failure'; END IF;
 IF (SELECT count(*) FROM project_leads.audit_logs a JOIN project_leads.leads l ON l.id=a."entityId" WHERE l.name LIKE 'Concurrent lead fixture %' AND a.action='lead.created')<>6 THEN RAISE EXCEPTION 'Concurrent audit failure'; END IF;
END $pl$;
SELECT 'PROJECT_LEADS_CONCURRENT_NUMBERING_PASS';
SQL
