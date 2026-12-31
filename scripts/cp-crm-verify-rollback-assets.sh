#!/usr/bin/env bash
# Verify the captured Worker version has propagated to both primary assets.
# Each attempt checks the pair together; an HTTP 200 with stale bytes is not success.
set -euo pipefail

: "${EXPECTED_ROOT_SHA256:?Missing captured root fingerprint}"
: "${EXPECTED_APP_SHA256:?Missing captured app fingerprint}"
[[ "$EXPECTED_ROOT_SHA256" =~ ^[0-9a-f]{64}$ && "$EXPECTED_APP_SHA256" =~ ^[0-9a-f]{64}$ ]] || {
  echo "::error::Invalid captured rollback asset fingerprint."
  exit 1
}

base='https://apsyntracrm.watchdog-521.workers.dev'
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
nonce="$(date +%s)-$$"

probe_asset() {
  local name="$1" path="$2" expected="$3" attempt="$4"
  local headers="$temp/$name.headers" body="$temp/$name.body"
  local status hash edge fetched=false
  : > "$headers"
  : > "$body"
  if status="$(curl --fail --silent --show-error --connect-timeout 5 --max-time 10 \
    -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' \
    --dump-header "$headers" --output "$body" --write-out '%{http_code}' \
    "$base$path?rollback-check=$nonce-$attempt")"; then
    fetched=true
  fi
  [[ "$status" =~ ^[0-9]{3}$ ]] || status=unavailable
  edge="$(awk 'tolower($1)=="cf-ray:" {sub(/\r$/, "", $2); ray=$2} END {print ray}' "$headers")"
  [[ "$edge" =~ ^[A-Za-z0-9-]{1,80}$ ]] || edge=unavailable
  hash="$(sha256sum "$body" | awk '{print $1}')"
  printf 'Rollback verification attempt %s/3 asset=%s http=%s sha256=%s cf-ray=%s transport_ok=%s\n' \
    "$attempt" "$name" "$status" "$hash" "$edge" "$fetched"
  [[ "$fetched" == true && "$status" == 200 && "$hash" == "$expected" ]]
}

# 3 attempts, 20 seconds apart, with concurrent requests capped at 10 seconds
# each: at most about 70 seconds, matching the release propagation retry cadence.
for attempt in 1 2 3; do
  root_ok=false
  app_ok=false
  probe_asset root '/APSYNTRACRM/' "$EXPECTED_ROOT_SHA256" "$attempt" &
  root_pid=$!
  probe_asset app '/APSYNTRACRM/frontend/app.js' "$EXPECTED_APP_SHA256" "$attempt" &
  app_pid=$!
  if wait "$root_pid"; then root_ok=true; fi
  if wait "$app_pid"; then app_ok=true; fi
  if [[ "$root_ok" == true && "$app_ok" == true ]]; then
    echo "The previous Worker version was restored and both primary assets match their pre-deployment SHA-256 fingerprints."
    exit 0
  fi
  if [[ "$attempt" -lt 3 ]]; then sleep 20; fi
done

if [[ "$root_ok" != true ]]; then
  echo "::error::Rollback root asset did not match the pre-deployment production asset after three attempts."
fi
if [[ "$app_ok" != true ]]; then
  echo "::error::Rollback app.js did not match the pre-deployment production asset after three attempts."
fi
exit 1
