#!/usr/bin/env bash
# Read-only static response verification against the checked-out release.
set -euo pipefail
base="${1:?Supply local CI or hosted production origin}"
case "$base" in
  http://127.0.0.1:8791|https://apsyntracrm.watchdog-521.workers.dev) ;;
  *) echo 'Unexpected production origin' >&2; exit 1 ;;
esac
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
request() {
  curl --silent --show-error --connect-timeout 8 --max-time 25 --retry 2 --retry-all-errors --retry-delay 1 --retry-max-time 20 "$@"
}
same_asset() {
  local url="$1" file="$2" expected="$3" actual
  # CP-CRM-CF-ASSET-VERSION-01: entry pages are version-stamped at packaging time, so
  # compare against the packaged copy that was deployed when it is present.
  if [[ -f ".cloudflare-build/APSYNTRACRM/$file" ]]; then file=".cloudflare-build/APSYNTRACRM/$file"; fi
  # Add a unique query key so Cloudflare edge cache cannot return a stale prior release during certification.
  actual="$(request -o "$temp/body" -w '%{http_code}' "$base$url?__cf_verify=$(date +%s%N)")"
  test "$actual" = "$expected" || { echo "FAIL $url: expected $expected, received $actual" >&2; exit 1; }
  cmp "$file" "$temp/body" || { echo "FAIL $url: response differs from checkout" >&2; exit 1; }
  echo "PASS $expected $url byte-for-byte"
}
test "$(request -o /dev/null -w '%{http_code}' "$base/")" = 302
test "$(request -o /dev/null -w '%{redirect_url}' "$base/")" = "$base/APSYNTRACRM/"
same_asset /APSYNTRACRM/ index.html 200
# Verify the actual not-found fallback; direct /404.html is normalized by auto-trailing-slash.
same_asset /APSYNTRACRM/__cf_missing_root_route 404.html 404
same_asset /APSYNTRACRM/frontend/app.js frontend/app.js 200
same_asset /APSYNTRACRM/frontend/board/inline/ui/generated/board-inline-react-host.js frontend/board/inline/ui/generated/board-inline-react-host.js 200
same_asset /APSYNTRACRM/frontend/board/collaboration/ui/generated/board-update-rich-host.js frontend/board/collaboration/ui/generated/board-update-rich-host.js 200
same_asset /APSYNTRACRM/frontend/board/collaboration/ui/generated/board-update-rich-host.css frontend/board/collaboration/ui/generated/board-update-rich-host.css 200
same_asset /APSYNTRACRM/frontend/board/collaboration/ui/board-update-attachments.css frontend/board/collaboration/ui/board-update-attachments.css 200
same_asset /APSYNTRACRM/frontend/board/collaboration/board-updates-social.js frontend/board/collaboration/board-updates-social.js 200
same_asset /APSYNTRACRM/frontend/board/collaboration/board-update-mentions.js frontend/board/collaboration/board-update-mentions.js 200
same_asset /APSYNTRACRM/frontend/board/collaboration/board-update-management.js frontend/board/collaboration/board-update-management.js 200
same_asset /APSYNTRACRM/frontend/board/collaboration/board-update-link.js frontend/board/collaboration/board-update-link.js 200
same_asset /APSYNTRACRM/frontend/board/inline/inline-items.js frontend/board/inline/inline-items.js 200
same_asset /APSYNTRACRM/frontend/board/presentation/monday-board.css frontend/board/presentation/monday-board.css 200
same_asset /APSYNTRACRM/frontend/board/presentation/team-board-theme.js frontend/board/presentation/team-board-theme.js 200
same_asset /APSYNTRACRM/frontend/apps/CrmShell/ui/overview-scene/overview-scene.css frontend/apps/CrmShell/ui/overview-scene/overview-scene.css 200
same_asset /APSYNTRACRM/frontend/apps/CrmShell/ui/overview-scene/generated/overview-three-host.js frontend/apps/CrmShell/ui/overview-scene/generated/overview-three-host.js 200
same_asset /APSYNTRACRM/frontend/mobile-home.js frontend/mobile-home.js 200
# CP-TT-OT-OVERNIGHT-01D.4.3: independently verify the shipped overtime runtime modules.
same_asset /APSYNTRACRM/frontend/time-tracker-native.js frontend/time-tracker-native.js 200
same_asset /APSYNTRACRM/frontend/time-tracker-overtime.js frontend/time-tracker-overtime.js 200
# The retired Pages-only service worker must never be registered or published on Cloudflare.
test "$(request -o /dev/null -w '%{http_code}' "$base/APSYNTRACRM/service-worker.js")" = 404
# CP-NATIVE-ACCESS-SPLIT-02B: verify the access and role-management module bytes.
same_asset /APSYNTRACRM/frontend/native-access-policy.js frontend/native-access-policy.js 200
same_asset /APSYNTRACRM/frontend/native-application-role-assignment.js frontend/native-application-role-assignment.js 200
same_asset /APSYNTRACRM/frontend/native-application-role-editor.js frontend/native-application-role-editor.js 200
same_asset /APSYNTRACRM/frontend/user-role-management.js frontend/user-role-management.js 200
same_asset /APSYNTRACRM/frontend/user-role-batch.js frontend/user-role-batch.js 200
same_asset /APSYNTRACRM/frontend/native-application-access.js frontend/native-application-access.js 200
same_asset /APSYNTRACRM/frontend/apps/ToolTraceability/role-policy.js frontend/apps/ToolTraceability/role-policy.js 200
# CP-02D.2: verify the FuelTrans native adapter and mounted form.
same_asset /APSYNTRACRM/frontend/data.js frontend/data.js 200
same_asset /APSYNTRACRM/frontend/fueltrans/supabase-client.js frontend/fueltrans/supabase-client.js 200
same_asset /APSYNTRACRM/frontend/fueltrans/app.js frontend/fueltrans/app.js 200
same_asset /APSYNTRACRM/frontend/fueltrans-native.js frontend/fueltrans-native.js 200
same_asset /APSYNTRACRM/frontend/fueltrans/storage-client.js frontend/fueltrans/storage-client.js 200
same_asset /APSYNTRACRM/frontend/fueltrans-lazy.js frontend/fueltrans-lazy.js 200
same_asset /APSYNTRACRM/frontend/startup-guard.js frontend/startup-guard.js 200
same_asset /APSYNTRACRM/frontend/apsyntra-styles.bundle.css frontend/apsyntra-styles.bundle.css 200
same_asset /APSYNTRACRM/frontend/apps/TradeLink/ui/generated/tradelink-react-host.css frontend/apps/TradeLink/ui/generated/tradelink-react-host.css 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/ui/generated/intracom-react-host.js frontend/apps/Intracom/ui/generated/intracom-react-host.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/ui/generated/intracom-react-host.css frontend/apps/Intracom/ui/generated/intracom-react-host.css 200
same_asset /APSYNTRACRM/frontend/intracom-host.js frontend/intracom-host.js 200
same_asset /APSYNTRACRM/frontend/workspace-identity.js frontend/workspace-identity.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/portal.js frontend/apps/Intracom/portal.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/domain.js frontend/apps/Intracom/domain.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/fixtures.js frontend/apps/Intracom/fixtures.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/notifications.js frontend/apps/Intracom/notifications.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/storage.js frontend/apps/Intracom/storage.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/presentation.js frontend/apps/Intracom/presentation.js 200
same_asset /APSYNTRACRM/frontend/apps/Intracom/styles.css frontend/apps/Intracom/styles.css 200
same_asset /APSYNTRACRM/frontend/vendor/supabase-auth.js frontend/vendor/supabase-auth.js 200
same_asset /APSYNTRACRM/frontend/vendor/frt-pdf-engine.js frontend/vendor/frt-pdf-engine.js 200
same_asset /APSYNTRACRM/paseo/ paseo/index.html 200
same_asset /APSYNTRACRM/paseo/courts paseo/404.html 404
same_asset /APSYNTRACRM/paseo/admin/sign-in paseo/404.html 404
same_asset /APSYNTRACRM/paseo/pages-redirect.js paseo/pages-redirect.js 200
same_asset /APSYNTRACRM/paseo/pages-restore.js paseo/pages-restore.js 200
test "$(request -o /dev/null -w '%{http_code}' "$base/APSYNTRACRM/frontend/tests/service-reliability.test.mjs")" = 404
test "$(request -o /dev/null -w '%{http_code}' "$base/APSYNTRACRM/supabase/config.toml")" = 404
echo 'PASS read-only static production smoke; authenticated functionality requires separate acceptance.'
