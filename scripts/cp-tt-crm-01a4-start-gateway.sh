#!/usr/bin/env bash
set -euo pipefail
docker run --detach --name tt-conflict-gateway --network host \
  -e PGRST_DB_URI=postgres://tt_gateway:disposable_gateway@127.0.0.1:5432/postgres \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_SERVER_PORT=3100 -e PGRST_JWT_SECRET="$TT_FIXTURE_JWT_SECRET" \
  postgrest/postgrest:v14.5
