#!/usr/bin/env bash
# Real GoTrue / PostgreSQL sessions, private storage and scanner, disposable CI only.
set -euo pipefail
test "${CI:-}" = true
test "${S3_ENDPOINT:-}" = http://127.0.0.1:9000
test "${S3_BUCKET:-}" = plpde-ci-photos
test "${CLAMD_HOST:-}" = 127.0.0.1
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
ID="pl-document-auth-$$"
NETWORK="$ID-net"
DB="$ID-pg"
AUTH="$ID-auth"
DB_PASSWORD="$(openssl rand -hex 24)"
JWT_SECRET="$(openssl rand -hex 48)"
cleanup(){
 docker rm -fv "$AUTH" "$DB" plpde-ci-s3 plpde-ci-scanner plpde-ci-mail >/dev/null 2>&1 || true
 docker network rm "$NETWORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT
image='docker.io/supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'
if ! docker pull "$image"; then
 image='public.ecr.aws/supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b'
 docker pull "$image"
fi
docker network create "$NETWORK" >/dev/null
docker run -d --name "$DB" --network "$NETWORK" -p 127.0.0.1::5432 -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:17.6 >/dev/null
ready=false
for attempt in $(seq 1 60); do
 if docker exec "$DB" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then ready=true;break;fi
 sleep 1
done
test "$ready" = true
for file in supabase/tests/project-leads/fixture.sql supabase/migration-candidates/project-leads-foundation.sql supabase/migration-candidates/project-leads-signed-registry.sql supabase/migration-candidates/project-leads-access-management.sql supabase/migration-candidates/project-leads-native-intake.sql supabase/migration-candidates/project-leads-native-lifecycle.sql supabase/migration-candidates/project-leads-client-detail-projection.sql supabase/migration-candidates/project-leads-engineering-foundation.sql supabase/migration-candidates/project-leads-engineering-lifecycle.sql supabase/migration-candidates/project-leads-boq-read.sql supabase/migration-candidates/project-leads-boq-line-lifecycle.sql supabase/migration-candidates/project-leads-boq-commercial.sql supabase/migration-candidates/project-leads-boq-bulk.sql supabase/migration-candidates/project-leads-catalog.sql supabase/migration-candidates/project-leads-rfq.sql supabase/migration-candidates/project-leads-rfq-reply.sql supabase/migration-candidates/project-leads-rfq-finalize.sql supabase/migration-candidates/project-leads-client-document-gateway.sql supabase/migration-candidates/project-leads-rfq-documents.sql supabase/migration-candidates/project-leads-act-03.sql supabase/migration-candidates/project-leads-act-04-handover-preparation.sql supabase/tests/project-leads/document-fixture.sql; do
 docker exec -i "$DB" psql -X -q -U postgres -v ON_ERROR_STOP=1 < "$ROOT/$file"
done
docker exec "$DB" psql -X -q -U postgres -v ON_ERROR_STOP=1 -c "alter role postgres in database postgres set search_path = auth, public;"
docker run --rm --network "$NETWORK" \
 -e DB_NAMESPACE=auth -e GOTRUE_DB_DB_NAMESPACE=auth \
 -e DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e GOTRUE_DB_DRIVER=postgres -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 -e GOTRUE_JWT_SECRET="$JWT_SECRET" \
 "$image" auth migrate >/dev/null
# Replace only the disposable fixture helpers, matching the live contract's session lookup.
docker exec -i "$DB" psql -X -q -U postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
CREATE OR REPLACE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=auth.uid()
 AND s.id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid
 AND (s.not_after IS NULL OR s.not_after>now()))
$$;
CREATE OR REPLACE FUNCTION public.current_workspace_id(u uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT m.workspace_id FROM public.workspace_members m WHERE m.user_id=u AND m.active LIMIT 1
$$;
SQL
docker run -d --network "$NETWORK" --name "$AUTH" -p 127.0.0.1::9999 \
 -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DB_NAMESPACE=auth -e GOTRUE_DB_DB_NAMESPACE=auth -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 \
 -e GOTRUE_JWT_SECRET="$JWT_SECRET" -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated \
 -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
 -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_MAILER_AUTOCONFIRM=true \
 "$image" >/dev/null
auth_port="$(docker port "$AUTH" 9999/tcp | tail -1 | sed 's/.*://')"
db_port="$(docker port "$DB" 5432/tcp | tail -1 | sed 's/.*://')"
test -n "$auth_port";test -n "$db_port"
bash "$ROOT/supabase/tests/project-leads/start-document-services.sh"
if ! command -v pdftotext >/dev/null; then sudo apt-get update && sudo apt-get install -y poppler-utils;fi
docker run -d --name plpde-ci-mail -p 127.0.0.1:8025:8025 axllent/mailpit:v1.34.1 >/dev/null
mail_ready=false
for attempt in $(seq 1 40); do
 if curl -fsS http://127.0.0.1:8025/api/v1/info >/dev/null; then mail_ready=true;break;fi
 sleep 1
done
test "$mail_ready" = true
PLPDE_SYNTHETIC_COSTING=true RFQ_TEST_MAIL_URL=http://127.0.0.1:8025 DOCUMENT_AUTH_URL="http://127.0.0.1:$auth_port" DOCUMENT_DATABASE_URL="postgres://postgres:$DB_PASSWORD@127.0.0.1:$db_port/postgres?sslmode=disable" \
 node --experimental-strip-types "$ROOT/supabase/tests/project-leads/document-signed-browser.mjs"
