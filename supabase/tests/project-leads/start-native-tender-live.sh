#!/usr/bin/env bash
# Only GitHub-hosted disposable Supabase; never links a production project.
set -euo pipefail
test "${CI:-}" = true
test "${GITHUB_ACTIONS:-}" = true
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
WORK="$(mktemp -d)"
PROJECT="pl-native-tender-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT:-1}"
cli(){ supabase --workdir "$WORK" "$@"; }
cleanup(){
 rc=$?
 if test "$rc" -ne 0; then
  docker logs "supabase_edge_runtime_$PROJECT" 2>&1 | grep -F 'PROJECT_LEADS_PROCUREMENT_DIAGNOSTIC' || true
 fi
 cli stop --project-id "$PROJECT" --no-backup >/dev/null 2>&1 || true
 rm -rf "$WORK"
}
trap cleanup EXIT
mkdir -p "$WORK/supabase/migrations" "$WORK/supabase/functions"
cp -R "$ROOT/supabase/functions/project-leads-procurement" "$WORK/supabase/functions/"
cat > "$WORK/supabase/config.toml" <<CONF
project_id = "$PROJECT"
[db]
major_version = 17
port = 55432
shadow_port = 55430
[api]
port = 55431
[db.seed]
enabled = false
[auth]
site_url = "http://127.0.0.1:55431"
[auth.email]
enable_signup = true
enable_confirmations = false
[storage]
enabled = true
[edge_runtime]
enabled = true
[functions.project-leads-procurement]
verify_jwt = true
CONF
cli start --exclude studio,mail,analytics,pooler > "$WORK/start.log" 2>&1 || {
 tail -n 25 "$WORK/start.log" | sed -E 's#(postgres(ql)?://)[^ ]+#\1[redacted]#g'; exit 1;
}
cli status -o env > "$WORK/status.env"
# Only pass explicitly recognized disposable settings; never eval status output.
export LOCAL_STATUS="$WORK/status.env"
export PL_NATIVE_DB="supabase_db_$PROJECT"
docker inspect --format '{{.State.Running}}' "$PL_NATIVE_DB" | grep -qx true
psql_local(){ docker exec -i "$PL_NATIVE_DB" psql -X -q -U postgres -v ON_ERROR_STOP=1; }
psql_local <<'SQL'
CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,PRIMARY KEY(workspace_id,user_id));
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=auth.uid()
 AND s.id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid
 AND (s.not_after IS NULL OR s.not_after>now()))
$$;
CREATE FUNCTION public.current_workspace_id(u uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.workspace_id FROM public.workspace_members m WHERE m.user_id=u AND m.active LIMIT 1
$$;
CREATE FUNCTION public.apsyntra_role_require_scope(w uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 IF auth.uid() IS DISTINCT FROM '30000000-0000-4000-8000-000000000005'::uuid OR w IS DISTINCT FROM public.current_workspace_id(auth.uid()) THEN
 RAISE EXCEPTION 'CRM administrator scope denied' USING ERRCODE='42501'; END IF;
END $$;
SQL
for file in \
  supabase/migration-candidates/project-leads-foundation.sql \
  supabase/migration-candidates/project-leads-signed-registry.sql \
  supabase/migration-candidates/project-leads-access-management.sql \
  supabase/migration-candidates/project-leads-native-intake.sql \
  supabase/migration-candidates/project-leads-native-lifecycle.sql \
  supabase/migration-candidates/project-leads-client-detail-projection.sql \
  supabase/migration-candidates/project-leads-engineering-foundation.sql \
  supabase/migration-candidates/project-leads-engineering-lifecycle.sql \
  supabase/migration-candidates/project-leads-boq-read.sql \
  supabase/migration-candidates/project-leads-boq-line-lifecycle.sql \
  supabase/migration-candidates/project-leads-boq-commercial.sql \
  supabase/migration-candidates/project-leads-boq-bulk.sql \
  supabase/migration-candidates/project-leads-catalog.sql \
  supabase/migration-candidates/project-leads-rfq.sql \
  supabase/migration-candidates/project-leads-rfq-reply.sql \
  supabase/migration-candidates/project-leads-rfq-finalize.sql \
  supabase/migration-candidates/project-leads-client-document-gateway.sql \
  supabase/migration-candidates/project-leads-rfq-documents.sql \
  supabase/migration-candidates/project-leads-act-03.sql \
  supabase/tests/project-leads/document-fixture.sql \
  supabase/migration-candidates/project-leads-native-tender-documents.sql \
  supabase/migration-candidates/project-leads-act-04-native-lead-documents.sql \
  supabase/migration-candidates/project-leads-act-04-handover-preparation.sql \
  supabase/migration-candidates/project-leads-act-04-native-procurement.sql
do
 psql_local < "$ROOT/$file"
done
psql_local <<'SQL'
INSERT INTO project_leads.stage_definitions(id,key,label,"sortOrder","updatedAt")
 VALUES('50000000-0000-4000-8000-000000000003','native-tender-fixture','Native tender fixture',999,now());
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","updatedAt")
 VALUES('50000000-0000-4000-8000-000000000004','NATIVE-TENDER-CI','Disposable tender','50000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000001',now());
NOTIFY pgrst, 'reload schema';
SQL
cd "$ROOT"
node --test supabase/tests/project-leads/native-tender-live.test.mjs
