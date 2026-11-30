# APSYNTRACRM — Manual Wrangler Production Deployment

**Status:** Canonical manual production release procedure  
**Effective:** 2026-11-30  
**Production URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**Existing Worker:** apsyntracrm  
**Cloudflare account:** 521910d64f92c18a0e6e3eb1b2e93c71

This procedure permanently replaces the GitHub Actions production-deployment job. GitHub remains the source-code repository; Wrangler performs production uploads and deployments. No Cloudflare Workers Builds connection, second Worker, Pages project, or alternate deployment architecture is introduced.

## Operating decisions

- Repository-level GitHub Actions stays disabled. Existing workflow files are retained.
- The deploy-production job was removed from the historical Cloudflare workflow. Re-enabling Actions later will not silently restore automatic production deployment.
- The existing Worker name, account, URL, static asset configuration, and deployment history are preserved.
- Production releases must come from an exact commit already present on origin/main, not an unmerged pull-request branch.
- Build and package the tracked public runtime with the existing scripts/package-cloudflare-assets.mjs. It deliberately uses git ls-files; use a Git checkout, not a source ZIP.
- The existing scripts/deploy-cloudflare-preview.mjs filename is historical. It is guarded to deploy only the existing apsyntracrm production Worker and is exposed through the clearer npm command below.
- The deployment command preflights the existing Worker before upload. It must not create a replacement Worker.

## Prerequisites

- Node.js >=22.12.0 and npm.
- Git access to wass-psti/APSYNTRACRM.
- Wrangler 4.166.0 (pinned by the existing deployment script).
- An authenticated Wrangler profile for the Watchdog Cloudflare account.
- Permission to edit/deploy the existing apsyntracrm Worker.

Check the authenticated account before a release:

~~~sh
npx --yes wrangler@4.166.0 whoami
npx --yes wrangler@4.166.0 deployments list --name apsyntracrm
~~~

For an existing Worker, Cloudflare's minimum deployment role is **Workers Editor scoped to that Worker**. Do not grant account Admin or unrelated zone/Pages permissions. If the current Wrangler OAuth session cannot deploy, use a Cloudflare API token scoped to the existing Worker with Workers Editor, keep it in the shell environment only, and never commit it to the repository. The current remote Wrangler session can list deployment history; write access must still be confirmed by a future approved release.

## Manual release procedure

Run from a clean checkout of the exact current main revision. A temporary checkout on the authorized deployment machine is sufficient; a permanent local development setup is not required.

### 1. Select and record the release revision

~~~sh
git fetch origin main
git switch --detach origin/main
test -z "$(git status --porcelain)"
git rev-parse HEAD
~~~

Record the 40-character SHA. Confirm it is the intended, reviewed main revision before proceeding.

### 2. Install locked dependencies and run regression checks

~~~sh
npm ci --no-audit --no-fund
npm run check
npm test
~~~

Resolve failures before deployment. Run the checkpoint-specific signed browser and backend acceptance tests as required by the release.

### 3. Build and package the exact Cloudflare public runtime

~~~sh
npm run build:cloudflare:production
~~~

This command verifies the public-source boundary, rebuilds the pinned Supabase Auth browser vendor, and packages only tracked public runtime assets. It verifies the required entry points and excludes the retired service worker, Supabase project files, scripts, and documentation from the upload.

### 4. Verify the package in the local Workers runtime

In terminal 1:

~~~sh
WRANGLER_SEND_METRICS=false npx --yes wrangler@4.166.0 dev --config wrangler.jsonc --local --ip 127.0.0.1 --port 8791
~~~

Wait until the local Worker responds. In terminal 2, from the same checkout:

~~~sh
npm run verify:cloudflare:local
~~~

This compares the local Worker responses byte-for-byte against the selected checkout, including the redirect, application entry point, not-found behavior, native-access modules, FuelTrans assets, Paseo routes, and retired service-worker behavior. Stop the local Worker with Ctrl-C after verification.

### 5. Deploy manually to the existing production Worker

~~~sh
npm run deploy:cloudflare:production
~~~

This invokes the existing guarded Wrangler deployment script. It checks the fixed Worker name and account, verifies that the existing Worker can be listed, and then runs the pinned Wrangler deploy command. Do not change wrangler.jsonc to point to another account or Worker.

### 6. Verify the hosted production release

~~~sh
npm run verify:cloudflare:production
npx --yes wrangler@4.166.0 deployments list --name apsyntracrm
~~~

The hosted verifier checks redirects, HTTP status, not-found behavior, exact asset bytes, application access modules, FuelTrans assets, Paseo routes, and that private/test files and the retired service worker are not published.

Then complete the relevant authenticated browser acceptance against the production URL. Static asset verification alone is not signed application acceptance.

Record:
- deployed main commit SHA;
- Cloudflare Worker version ID and deployment timestamp;
- test results;
- hosted byte-for-byte verification result;
- signed browser acceptance result.

## Rollback

Before each deployment, record the currently active known-good Worker version from:

~~~sh
npx --yes wrangler@4.166.0 deployments list --name apsyntracrm
~~~

If post-deployment acceptance fails, roll back to that recorded version:

~~~sh
npx --yes wrangler@4.166.0 rollback <KNOWN_GOOD_VERSION_ID> --name apsyntracrm --message "Rollback to previous accepted APSYNTRACRM release" --yes
~~~

Verify the Worker deployment list and production availability after rollback. For byte-for-byte verification of the rolled-back assets, use the Git checkout matching that known-good version.

## npm commands

| Command | Purpose |
| --- | --- |
| npm run build:cloudflare:production | Validate source boundary and package the production assets |
| npm run verify:cloudflare:local | Verify local Wrangler runtime against the current checkout |
| npm run deploy:cloudflare:production | Deploy the existing production Worker through Wrangler |
| npm run verify:cloudflare:production | Verify hosted production against the current checkout |

## What remains disabled or unchanged

- GitHub Actions remains disabled at repository level.
- No GitHub Actions workflow performs production deployment.
- GitHub repository, branches, commits, pull requests, and workflow definitions are preserved.
- The existing Cloudflare Worker, account, URL, bindings/configuration, and deployment history are preserved.
- No Cloudflare Workers Builds connection, new Worker, Pages project, production database migration, or new dependency is added.
- No automatic billing/spending-limit increase is required for manual Wrangler deployment.
