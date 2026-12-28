#!/usr/bin/env bash
set -euo pipefail
# CP-GLOBAL-REFRESH-02G candidate-only genuine GoTrue + PostgREST acceptance.
# No existing containers, projects or production credentials are used.
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
ID="ddarefresh-$$"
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
trap cleanup EXIT INT TERM
command -v docker >/dev/null
command -v node >/dev/null
command -v python3 >/dev/null
pull_verified_image(){
 for image in "$1" "$2"; do
  if docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image" >&2; then
   printf '%s\n' "$image";return 0
  fi
 done
 return 1
}
# Same verified official versions and immutable manifests used by the native
# IntraCom GoTrue acceptance runner. Fallback only to the identical digest.
GOTRUE_IMAGE=$(pull_verified_image \
 'docker.io/supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b' \
 'public.ecr.aws/supabase/gotrue:v2.197.0@sha256:1736a63078f5922b198c4cbe50f80ab9a2d3b54fe8b7b6cfb2e9dc5dbbc12c6b')
POSTGREST_IMAGE=$(pull_verified_image \
 'docker.io/postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df' \
 'public.ecr.aws/supabase/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df')
docker network create "$NETWORK" >/dev/null
docker run -d --rm --network "$NETWORK" --name "$DB" -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:17-alpine >/dev/null
ready=0
for n in $(seq 1 40); do
 if docker exec "$DB" pg_isready -h 127.0.0.1 -p 5432 -U postgres >/dev/null 2>&1;then ready=1;break;fi
 sleep 1
done
test "$ready" -eq 1
sql(){ docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres; }
sql <<SQL
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create role authenticator login password '$DB_PASSWORD';
grant authenticated,anon to authenticator;
create schema auth;
alter role postgres in database postgres set search_path=auth,public;
SQL
docker run --rm --network "$NETWORK" \
 -e DB_NAMESPACE=auth -e GOTRUE_DB_DB_NAMESPACE=auth \
 -e DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e GOTRUE_DB_DRIVER=postgres -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 -e GOTRUE_JWT_SECRET="$JWT_SECRET" \
 "$GOTRUE_IMAGE" auth migrate >/dev/null
sql < "$ROOT/scripts/sql/dda-bounded-refresh-gotrue-fixture.sql"
# Reuse exact installed authorization helper bodies and exact DDA migrations.
# The extraction avoids replaying unrelated CRM modules against the fixture.
python3 "$ROOT/scripts/dda-bounded-refresh-gotrue-sources.py" "$ROOT" | sql
for file in \
 supabase/migrations/20261126075745_cp_dda_fe_03a_prod_persistence_rpc.sql \
 supabase/migrations/20261210075059_cp_wt_cert_01a_task_management.sql \
 supabase/migrations/20261211032617_cp_wt_enh_02a_multiple_task_owners.sql; do
 sql < "$ROOT/$file"
done
python3 "$ROOT/scripts/dda-bounded-refresh-gotrue-sources.py" "$ROOT" --patch-dda | sql
sql < "$ROOT/supabase/migration-candidates/dda-bounded-refresh.sql"

docker run -d --network "$NETWORK" --name "$AUTH" -p 127.0.0.1::9999 \
 -e GOTRUE_DB_DRIVER=postgres \
 -e GOTRUE_DB_DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DATABASE_URL="postgres://postgres:$DB_PASSWORD@$DB:5432/postgres?sslmode=disable" \
 -e DB_NAMESPACE=auth -e GOTRUE_DB_DB_NAMESPACE=auth \
 -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 \
 -e API_EXTERNAL_URL=http://127.0.0.1:9999 -e GOTRUE_SITE_URL=http://127.0.0.1:9999 \
 -e GOTRUE_JWT_SECRET="$JWT_SECRET" -e GOTRUE_JWT_EXP=3600 -e GOTRUE_JWT_AUD=authenticated \
 -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
 -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_MAILER_AUTOCONFIRM=true "$GOTRUE_IMAGE" >/dev/null
docker run -d --network "$NETWORK" --name "$REST" -p 127.0.0.1::3000 \
 -e PGRST_DB_URI="postgres://authenticator:$DB_PASSWORD@$DB:5432/postgres" \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$JWT_SECRET" \
 -e PGRST_OPENAPI_SERVER_PROXY_URI=http://127.0.0.1 "$POSTGREST_IMAGE" >/dev/null
auth_port=$(docker port "$AUTH" 9999/tcp | tail -1 | sed 's/.*://')
rest_port=$(docker port "$REST" 3000/tcp | tail -1 | sed 's/.*://')
test -n "$auth_port";test -n "$rest_port"
node "$ROOT/scripts/dda-bounded-refresh-gotrue.mjs" "$auth_port" "$rest_port" "$DB"
