# Fund Tracker native context pilot

This draft enables a standalone Fund Tracker route using signed app identity rather than the shared board loader. Direct entry, saved native links and legacy bookmarks resolve through the same route. The generic board catalog is deferred on cold Fund Tracker entry and fetched when leaving the app for a route that uses it. The former board alias redirects without looking up a board.

## Release boundary

Apply the unregistered resolver only to a disposable environment when testing the draft. Do not merge or deploy before the backend is available in the target environment and the end-to-end release gate passes. There are no changes to existing roles, workflow permissions, domain RPCs, or registered migrations. TimeTracker's independent shared-inbox read is unchanged. The legacy board and historical data remain untouched.

## Repeatable acceptance

- Run `node scripts/cp-native-fund-tracker-context-parity.mjs | psql -X -v ON_ERROR_STOP=1 "$DISPOSABLE_DATABASE_URL"` against a fresh disposable database. Four existing role results and eight denied cases must match using the repository workspace and membership resolvers with synthetic JWT/host fixture boundaries. The native result must work without the board relation.
- Run `node scripts/fund-tracker-native-route-browser.mjs` after building test hosts and installing Chromium. The full CRM shell uses a signed API fixture. Verify direct app launch, saved native request links, and legacy bookmarks for WAO, WASS, and PSTI with zero legacy Fund Tracker or board catalog requests.
- Run `bash scripts/cp-frt-flow03g-disposable-lifecycle-acceptance.sh` with Docker. The company matrix uses the existing signed functions for request list and detail, Finance and GM approval, release, balanced accounting, liquidation receipt registration/readback, and closure. It uses synthetic Storage metadata and rolls back all company-matrix writes.

The browser fixture is not a production sign-in, and the database matrix does not certify Storage byte transfers. Before activation, run the browser against a real disposable auth/API/Storage stack as well; check upload/download bytes and release with no access-policy changes.
