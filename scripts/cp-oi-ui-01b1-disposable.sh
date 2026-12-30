#!/usr/bin/env bash
# Hosted disposable PostgreSQL only. Never links to any external database.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="oi-history-$$"
TMP=$(mktemp -d)
NET="$DB-net"; REST="$DB-rest"
DB_PASSWORD=$(openssl rand -hex 24)
trap 'docker rm -fv "$REST" "$DB" >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
docker run -d --rm --name "$DB" -e POSTGRES_PASSWORD="$DB_PASSWORD" postgres:17-alpine >/dev/null
run(){ docker exec -i "$DB" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres; }
for i in $(seq 1 40); do
 if docker exec "$DB" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
 sleep 1
done
run < sql/tests/cp-oi-native-02f-prerequisites.sql
run < supabase/migrations/20261019112718_m195_order_intake_readonly_foundation.sql
run < supabase/migrations/20261124075640_cp_oi_native_02f_legacy_read.sql
run <<'SQL'
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,email text,status text);
CREATE FUNCTION public.is_platform_admin(actor uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT coalesce((SELECT allowed FROM public.fixture_access WHERE user_id=actor),false)
$$;
SQL
run < supabase/migrations/20261124110118_cp_oi_native_05a_operational_lifecycle.sql
run < supabase/migrations/20261124121228_cp_oi_native_07_confirmation_audit.sql
run < supabase/migrations/20261125004655_cp_oi_native_08_documents.sql
run < sql/candidates/cp-oi-ui-01b1-historical-details.sql
run < sql/tests/cp-oi-ui-01b1-historical-details.sql
header="SET ROLE authenticated; SELECT set_config('request.jwt.claims','{\"sub\":\"10000000-0000-4000-8000-000000000001\"}',false);"
oid="20000000-0000-4000-8000-000000000001"
before=$(echo "SELECT md5(string_agg(id::text||':'||md5(payload::text),',' ORDER BY id)) FROM public.order_intake_legacy_orders;" | docker exec -i "$DB" psql -XAtq -U postgres)
set +e
(echo "$header SELECT (public.order_intake_legacy_update_details('$oid',5,'{\"notes\":\"concurrent edit\"}')).revision;" | run >"$TMP/edit" 2>&1) &
edit_pid=$!
(echo "$header SELECT (public.order_intake_legacy_change('$oid',5,'status','Delivered')).revision;" | run >"$TMP/status" 2>&1) &
status_pid=$!
wait "$edit_pid"; edit_code=$?
wait "$status_pid"; status_code=$?
set -e
if [[ $edit_code -eq 0 && $status_code -ne 0 ]]; then grep -q ORDER_INTAKE_REVISION_CONFLICT "$TMP/status"
elif [[ $status_code -eq 0 && $edit_code -ne 0 ]]; then grep -q ORDER_INTAKE_REVISION_CONFLICT "$TMP/edit"
else cat "$TMP/edit" "$TMP/status"; exit 1; fi
after=$(echo "SELECT md5(string_agg(id::text||':'||md5(payload::text),',' ORDER BY id)) FROM public.order_intake_legacy_orders;" | docker exec -i "$DB" psql -XAtq -U postgres)
[[ "$before" == "$after" ]]
run <<SQL
DO \$\$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry WHERE id='$oid' AND revision=6 AND currency='USD' AND po_amount='2.00100000000000000003') THEN RAISE EXCEPTION 'Concurrent revision/readback mismatch'; END IF;
 IF (SELECT count(*) FROM public.order_intake_lifecycle_events WHERE order_id='$oid')<>5 THEN RAISE EXCEPTION 'Concurrent audit mismatch'; END IF;
END \$\$;
SQL
echo 'CP_OI_UI_01B1_DISPOSABLE_PASS: 909 source payloads preserved, currency precision, revision conflict, workspace isolation, audit, native preservation, concurrent edit/status'

if [[ "${OI_VERIFY_OVERVIEW:-0}" == 1 ]]; then
  cmp -s sql/candidates/cp-oi-discussion-01.sql supabase/migrations/20261230025640_cp_oi_discussion_01.sql || { echo "Registered Order Intake discussion migration differs from qualified candidate" >&2; exit 1; }
  run < supabase/migrations/20261230025640_cp_oi_discussion_01.sql
  run <<'SQL'
INSERT INTO public.fixture_access VALUES ('10000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000001',true);
INSERT INTO public.workspace_members VALUES ('00000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004',true);
INSERT INTO public.profiles(id,display_name,status) VALUES
 ('10000000-0000-4000-8000-000000000001','Discussion Owner','active'),
 ('10000000-0000-4000-8000-000000000004','Discussion Peer','active');
-- The peer has module read access but is not a platform administrator.
CREATE OR REPLACE FUNCTION public.is_platform_admin(actor uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT actor<>'10000000-0000-4000-8000-000000000004'::uuid
 AND coalesce((SELECT allowed FROM public.fixture_access WHERE user_id=actor),false)
$$;
SQL
  docker network create "$NET" >/dev/null
  docker network connect "$NET" "$DB"
  run <<SQL
CREATE ROLE authenticator LOGIN PASSWORD '$DB_PASSWORD';
GRANT authenticated,anon TO authenticator;
CREATE FUNCTION public.has_module_access(p_module_id text) RETURNS boolean
LANGUAGE sql STABLE AS \$\$
 SELECT public.has_module_access(p_module_id,auth.uid())
\$\$;
REVOKE ALL ON FUNCTION public.has_module_access(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_module_access(text) TO authenticated;
SQL
  JWT_SECRET=$(openssl rand -hex 48)
  # Use the same immutable PostgREST 16.4 manifest as the other signed browser
  # acceptance runners; fall back to ECR only for that identical digest.
  pull_verified_image(){
    local image
    for image in "$@"; do
      if docker image inspect "$image" >/dev/null 2>&1 || docker pull "$image" >&2; then
        printf '%s\n' "$image"
        return 0
      fi
    done
    return 1
  }
  POSTGREST_IMAGE=$(pull_verified_image \
    'docker.io/postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df' \
    'public.ecr.aws/supabase/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df')
  docker run -d --network "$NET" --name "$REST" -p 127.0.0.1::3000 \
    -e PGRST_DB_URI="postgres://authenticator:$DB_PASSWORD@$DB:5432/postgres" \
    -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$JWT_SECRET" \
    "$POSTGREST_IMAGE" >/dev/null
  REST_PORT=$(docker port "$REST" 3000/tcp | tail -1 | sed 's/.*://')
  OI_FIXTURE_JWT_SECRET="$JWT_SECRET" OI_OVERVIEW_FIXTURE="$DB" \
    node scripts/order-intake-overview-performance.mjs "$REST_PORT"
  OI_FIXTURE_JWT_SECRET="$JWT_SECRET" OI_OVERVIEW_FIXTURE="$DB" \
    node scripts/order-intake-document-signed.mjs "$REST_PORT"
  OI_FIXTURE_JWT_SECRET="$JWT_SECRET" OI_OVERVIEW_FIXTURE="$DB" \
    node scripts/cp-oi-discussion-signed.mjs "$REST_PORT"
fi
