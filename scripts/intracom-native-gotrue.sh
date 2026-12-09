#!/bin/sh
set -eu
# CP-IC-CRM-03A.1. All resources are disposable and use an isolated Docker network.
# No production Supabase credentials, customer tickets, or existing local stack.
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
ID="cpic03a1-$$"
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
 -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:17-alpine >/dev/null
ready=0
i=0
while [ "$i" -lt 40 ]; do
 # The postgres:17 image starts a temporary socket-only server during initdb.
 # Require the final TCP listener to avoid racing the temporary server shutdown.
 if docker exec "$DB" pg_isready -h 127.0.0.1 -p 5432 -U postgres >/dev/null 2>&1; then ready=1;break;fi
 i=$((i+1));sleep 1
done
if [ "$ready" -ne 1 ];then echo "FAIL: disposable database did not become ready";exit 1;fi

# Minimal isolated tables, matching the upstream contracts observed in production.
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create schema dda;
create table public.profiles(id uuid primary key,display_name text,status text not null);
create table public.workspaces(id uuid primary key);
create table public.workspace_members(workspace_id uuid not null references public.workspaces(id),user_id uuid not null references public.profiles(id),active boolean not null,primary key(workspace_id,user_id));
create table dda.department(workspace_id uuid not null,id text not null,name text not null,parent_id text,primary key(workspace_id,id));
create table dda.person(workspace_id uuid not null,id uuid not null,name text not null,department_id text,company text not null,primary key(workspace_id,id),foreign key(workspace_id,department_id) references dda.department(workspace_id,id));
create function auth.uid() returns uuid language sql stable as $$
 select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
SQL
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

# Test the same session and workspace helper interfaces using actual GoTrue
# sessions and PostgREST JWT claims. No production auth schema is modified.
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres <<'SQL'
create function private.wm_board_config_session_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s where s.user_id=auth.uid()
 and s.id=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid
 and (s.not_after is null or s.not_after>now()))
$$;
create function public.current_workspace_id(u uuid) returns uuid language sql stable security definer set search_path='' as $$
 select m.workspace_id from public.workspace_members m where m.user_id=u and m.active limit 1
$$;
SQL
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres < "$ROOT/scripts/sql/intracom-directory-source-fixture.sql"
for file in intracom-core-persistence intracom-core-read intracom-signed-rpc intracom-directory-reconciliation intracom-directory-ga-canonical-fix intracom-command-receipt-recovery; do
 docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres < "$ROOT/supabase/migration-candidates/$file.sql"
done
# Apply the new feature schema only inside this disposable PostgreSQL/GoTrue stack.
docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres < "$ROOT/supabase/migrations/20261209073500_cp_intracom_portal_06a_announcements_onboarding.sql"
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

node "$ROOT/scripts/intracom-native-gotrue.mjs" "$auth_port" "$rest_port" "$DB"
