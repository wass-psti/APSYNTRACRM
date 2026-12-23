#!/bin/sh
set -eu
# CP-PL-PDE-2C6A signed BOQ qualification. All resources are disposable and use an isolated Docker network.
# No production Supabase credentials, customer tickets, or existing local stack.
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)
test "${CI:-}" = true
test "${GITHUB_ACTIONS:-}" = true
ID="pl-boq-$$"
NETWORK="$ID-net"
DB="$ID-pg"
AUTH="$ID-auth"
REST="$ID-rest"
DB_PASSWORD=$(openssl rand -hex 24)
JWT_SECRET=$(openssl rand -hex 48)
cleanup(){
 docker rm -f "$REST" "$AUTH" "$DB" >/dev/null 2>&1 || true
 docker network rm "$NETWORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT HUP INT TERM

# The official mirrors serve the identical multi-platform manifests. Pin content
# and fall back only to the same image, never a different version or test fixture.
pull_verified_image(){
 primary="$1"
 fallback="$2"
 for image in "$primary" "$fallback"; do
  if docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image" >&2; then
   printf '%s\n' "$image"
   return 0
  fi
 done
 echo "FAIL: both verified registries unavailable for $primary" >&2
 return 1
}
GOTRUE_IMAGE=$(pull_verified_image \
 'docker.io/supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b' \
 'public.ecr.aws/supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b')
POSTGREST_IMAGE=$(pull_verified_image \
 'docker.io/postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df' \
 'public.ecr.aws/supabase/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df')

docker network create "$NETWORK" >/dev/null
docker run -d --rm --network "$NETWORK" --name "$DB" \
 -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:17.6 >/dev/null
ready=0
i=0
while [ "$i" -lt 40 ]; do
 # The postgres:17 image starts a temporary socket-only server during initdb.
 # Require the final TCP listener to avoid racing the temporary server shutdown.
 if docker exec "$DB" pg_isready -h 127.0.0.1 -p 5432 -U postgres >/dev/null 2>&1; then ready=1;break;fi
 i=$((i+1));sleep 1
done
if [ "$ready" -ne 1 ];then echo "FAIL: disposable database did not become ready";exit 1;fi

for file in supabase/tests/project-leads/fixture.sql supabase/migration-candidates/project-leads-foundation.sql supabase/migration-candidates/project-leads-signed-registry.sql supabase/migration-candidates/project-leads-access-management.sql supabase/migration-candidates/project-leads-native-intake.sql supabase/migration-candidates/project-leads-native-lifecycle.sql supabase/migration-candidates/project-leads-act-01.sql supabase/migration-candidates/project-leads-act-02.sql supabase/migration-candidates/project-leads-client-detail-projection.sql supabase/migration-candidates/project-leads-engineering-foundation.sql supabase/migration-candidates/project-leads-engineering-lifecycle.sql supabase/migration-candidates/project-leads-boq-read.sql supabase/migration-candidates/project-leads-boq-line-lifecycle.sql supabase/migration-candidates/project-leads-boq-commercial.sql supabase/migration-candidates/project-leads-boq-bulk.sql supabase/migration-candidates/project-leads-catalog.sql supabase/migration-candidates/project-leads-rfq.sql supabase/migration-candidates/project-leads-rfq-reply.sql supabase/migration-candidates/project-leads-rfq-finalize.sql supabase/migration-candidates/project-leads-rfq-compare.sql supabase/migration-candidates/project-leads-rfq-apply.sql supabase/migration-candidates/project-leads-team.sql supabase/migration-candidates/project-leads-act-03.sql supabase/tests/project-leads/boq-signed-base.sql supabase/tests/project-leads/boq-read-fixture.sql; do
 docker exec -i "$DB" psql -X -q -U postgres -v ON_ERROR_STOP=1 < "$ROOT/$file"
done
# Existing test roles are not broadened; this is PostgREST's disposable connection role.
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres \
 -c "create role authenticator login password '$DB_PASSWORD'; grant authenticated, anon to authenticator;"

# Initialize GoTrue's own ephemeral auth schema using its pinned migration tooling.
# GoTrue queries auth identities with unqualified names; ensure the disposable
# DB role resolves auth tables first, as Supabase's dedicated Auth role does.
docker exec "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres \
 -c "alter role postgres in database postgres set search_path = auth, public;"

docker run --rm --network "$NETWORK" \
 -e DB_NAMESPACE=auth \
 -e GOTRUE_DB_DB_NAMESPACE=auth \
 -e DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e GOTRUE_DB_DRIVER=postgres \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 \
 -e GOTRUE_JWT_SECRET="$JWT_SECRET" \
 "$GOTRUE_IMAGE" auth migrate >/dev/null
echo 'ISOLATED_GOTRUE_SCHEMA_MIGRATED'
docker exec -i "$DB" psql -X -q -U postgres -v ON_ERROR_STOP=1 <<'SQL'
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
CREATE OR REPLACE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.user_id=auth.uid() AND s.id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid AND (s.not_after IS NULL OR s.not_after>now()))
$$;
CREATE OR REPLACE FUNCTION public.current_workspace_id(u uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT m.workspace_id FROM public.workspace_members m WHERE m.user_id=u AND m.active LIMIT 1 $$;
SQL


docker run -d --network "$NETWORK" --name "$AUTH" \
 -p 127.0.0.1::9999 \
 -e GOTRUE_DB_DRIVER=postgres \
 -e GOTRUE_DB_DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DB_NAMESPACE=auth \
 -e GOTRUE_DB_DB_NAMESPACE=auth \
 -e GOTRUE_API_HOST=0.0.0.0 \
 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 \
 -e GOTRUE_JWT_SECRET="$JWT_SECRET" \
 -e GOTRUE_JWT_EXP=3600 \
 -e GOTRUE_JWT_AUD=authenticated \
 -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
 -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
 -e GOTRUE_DISABLE_SIGNUP=false \
 -e GOTRUE_MAILER_AUTOCONFIRM=true \
 "$GOTRUE_IMAGE" >/dev/null

docker run -d --network "$NETWORK" --name "$REST" \
 -p 127.0.0.1::3000 \
 -e PGRST_DB_URI="postgres://authenticator:$DB_PASSWORD@$DB:5432/postgres" \
 -e PGRST_DB_SCHEMAS=public \
 -e PGRST_DB_ANON_ROLE=anon \
 -e PGRST_JWT_SECRET="$JWT_SECRET" \
 -e PGRST_OPENAPI_SERVER_PROXY_URI=http://127.0.0.1 \
 "$POSTGREST_IMAGE" >/dev/null

auth_port=$(docker port "$AUTH" 9999/tcp | tail -1 | sed 's/.*://')
rest_port=$(docker port "$REST" 3000/tcp | tail -1 | sed 's/.*://')
if [ -z "$auth_port" ] || [ -z "$rest_port" ];then
 echo 'FAIL: isolated services have no loopback port'
 for service in "$AUTH" "$REST"; do
  echo "DIAGNOSTIC $service $(docker inspect --format '{{.State.Status}}' "$service" 2>/dev/null || echo missing)"
  docker logs --tail 16 "$service" 2>&1 | sed -E 's@postgres://[^ ]+@postgres://[redacted]@g;s/(password|secret|token)[=:][^ ]+/\1=[redacted]/gi' | tail -16
 done
 exit 1
fi

node "$ROOT/supabase/tests/project-leads/boq-signed-browser.mjs" "$auth_port" "$rest_port" "$DB"
