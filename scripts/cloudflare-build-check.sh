#!/usr/bin/env bash
# Deterministic pre-deployment checks for GitHub-built Cloudflare API releases.
set -euo pipefail

BASE="http://127.0.0.1:8791"
LOG="$(mktemp)"
PID=""

cleanup() {
  if [[ -n "$PID" ]]; then
    kill "$PID" 2>/dev/null || true
    wait "$PID" 2>/dev/null || true
  fi
  rm -f "$LOG"
}
trap cleanup EXIT

echo "== Cloudflare production build regression tests =="
node --version
npm --version
node --check scripts/deploy-cloudflare-preview.mjs
node --check scripts/package-cloudflare-assets.mjs

test_files=(
  frontend/tests/cloudflare-production-build.test.mjs
  frontend/tests/application-role-configuration.test.mjs
  frontend/tests/cp-role-ui01.test.mjs
  frontend/tests/native-application-role-assignment.test.mjs
  frontend/tests/role-configuration-client.test.mjs
  frontend/tests/role-configuration-experience.test.mjs
  frontend/tests/role-configuration-gate.test.mjs
  frontend/tests/role-configuration-ui.test.mjs
  frontend/tests/tool-traceability-native-route.test.mjs
)

# Include the dedicated application-role-tab regression test once that
# feature is merged into main; do not fail older main revisions while it is absent.
for test_file in frontend/tests/*role*tab*.test.mjs; do
  if [[ -f "$test_file" ]]; then
    test_files+=("$test_file")
  fi
done

node --test "${test_files[@]}"

echo "== Validate the exact production Worker configuration without uploading =="
npm run deploy:cloudflare:production -- --dry-run

echo "== Start the local Workers runtime =="
WRANGLER_SEND_METRICS=false npx --yes wrangler@4.166.0 dev \
  --config wrangler.jsonc --local --ip 127.0.0.1 --port 8791 >"$LOG" 2>&1 &
PID="$!"

ready=0
for attempt in $(seq 1 45); do
  if curl --silent --show-error --fail "$BASE/APSYNTRACRM/" -o /dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$PID" 2>/dev/null; then
    cat "$LOG" >&2
    echo "FAIL: local Wrangler runtime exited before becoming ready" >&2
    exit 1
  fi
  sleep 2
done

if [[ "$ready" -ne 1 ]]; then
  cat "$LOG" >&2
  echo "FAIL: local Wrangler runtime did not become ready" >&2
  exit 1
fi

echo "== Compare the packaged runtime byte-for-byte in Workers local runtime =="
bash scripts/verify-cloudflare-preview.sh "$BASE"

echo "PASS: Cloudflare build checks completed before production deployment."
