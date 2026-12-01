# CP-CRM-CF-04A — GitHub Build and Direct Cloudflare Artifact Delivery

**Status:** Workflow integrated into the existing frontend validation job; production execution awaits GitHub Actions billing availability and the repository deployment secret  
**Repository:** `wass-psti/APSYNTRACRM` (private)  
**Production branch:** `main`  
**Existing Worker:** `apsyntracrm`  
**Cloudflare account:** `521910d64f92c18a0e6e3eb1b2e93c71`  
**Production URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/

## Architecture

GitHub is the source-code authority and build runner. GitHub Actions checks out the exact commit merged into `main`, installs the committed lockfile, builds and validates the public runtime, and invokes the pinned Wrangler CLI. Wrangler sends the validated Worker package to the existing Cloudflare account through the Cloudflare API. Cloudflare Workers hosts the production application and preserves the existing `workers.dev` URL.

No Cloudflare Workers Builds Git connection or Cloudflare GitHub App repository integration is required. No dashboard upload is used for routine releases.

GitHub does not provide a separate general-purpose build execution service for repository code outside Actions. Direct GitHub-native build and deployment therefore requires an operational GitHub Actions runner. The account's currently blocked Actions billing state must be resolved before this workflow can execute; this implementation does not change billing or create a paid budget.

## Existing infrastructure preserved

- Private GitHub repository and full commit history.
- Existing Cloudflare account and Worker `apsyntracrm`.
- Existing `workers.dev` hostname and `/APSYNTRACRM/` application path.
- Existing `wrangler.jsonc`, asset allowlist, packaging script and Supabase Auth vendor build.
- Existing Supabase project, client configuration, database state, authentication and authorization behavior.
- Existing Worker versions and rollback history.

No new Worker, Cloudflare Git integration, Pages project, custom domain, database migration, runtime binding or application permission rule is introduced.

## GitHub workflow

Workflow: `.github/workflows/apsyntra-frontend.yml` (existing `frontend` job; deployment runs only on `main`)

Trigger: the existing frontend validation workflow's application-relevant push paths. The deployment steps are guarded to run only for `refs/heads/main`.

Execution order:

1. Reuse the existing frontend validation job's checkout and runner.
2. Reuse the existing frontend validation job's Node.js setup and locked dependency installation.
3. Reuse the existing frontend validation job's `npm ci --no-audit --no-fund` against the committed `package-lock.json`.
4. Reuse the existing frontend validation job's public-source check, pinned Supabase Auth vendor build and curated Cloudflare asset packaging.
5. Complete the existing full frontend test suite, browser acceptance and local Workers runtime verification, then run the explicit role-management and Tool Traceability regression tests and a Wrangler dry run.
6. Verify the deployment secret exists without printing its value.
7. Run `npm run deploy:cloudflare:production`. The existing deploy entrypoint verifies the exact Worker name/account and confirms that the Worker already exists before running pinned Wrangler 4.166.0.
8. Run `npm run verify:cloudflare:production` against the existing production hostname. The verifier uses unique cache-busting query parameters and compares the hosted application and required assets byte-for-byte with the exact checked-out commit.
9. Retry hosted verification up to three times to allow for edge propagation.
10. If deployment succeeded but post-deployment acceptance still fails, run `wrangler rollback` to restore the preceding Worker version and verify that the primary production routes are available.

The deployment steps are part of the existing `frontend` job, so no second runner, checkout or dependency installation is added. That job waits for all existing disposable PostgreSQL acceptance jobs, then completes the frontend, role-management, Tool Traceability, browser and local Workers checks before deploying. Deployment is guarded to run only on `main`; feature branches continue to receive validation without production deployment. Main-branch runs are not canceled when a newer commit arrives, preventing cancellation during an active production deploy or rollback; the latest pending run proceeds after the active release finishes.

A failed install, package build, regression test, dry run, missing deployment secret or deployment preflight prevents the deploy step from running. The workflow serializes production releases so two deployments cannot race.

## Cloudflare API credential

Create one Cloudflare API token specifically for this deployment workflow. Use a custom token with the **Workers Editor** role scoped to the single existing Worker `apsyntracrm` in account `521910d64f92c18a0e6e3eb1b2e93c71`. Do not use the global API key, Account Admin, Workers Admin, zone DNS, billing, Pages or unrelated product permissions.

Store the token as a GitHub Actions repository secret named:

`CLOUDFLARE_API_TOKEN`

The workflow exposes the secret only to the deployment and rollback steps. It is never written to the repository, build artifact, logs, or application runtime. The account ID is a non-secret identifier already pinned in `wrangler.jsonc`.

Use the existing Worker dashboard's **Settings → API token for external CI/CD → Create token** control. Cloudflare describes this control as creating an account API token that can deploy only the selected Worker. Name it `GitHub Actions APSYNTRACRM Production Deploy`, copy the one-time value directly into GitHub repository Settings → Secrets and variables → Actions → New repository secret, using the name `CLOUDFLARE_API_TOKEN`. Do not paste the token into chat, source files or logs. If the Worker-specific token control cannot be used, stop and reassess the available least-privilege scope before creating a broader credential.

## GitHub Pages retirement recheck

A live repository inspection found that GitHub Pages had become configured again with `main` as its legacy source and that `https://wass-psti.github.io/APSYNTRACRM/` returned the CRM with HTTP 200. The Pages site was unpublished through the repository Pages API. A subsequent read of the Pages configuration returned HTTP 404 (no configured Pages site). The public endpoint continued to return the previous HTML from the GitHub Pages CDN with `Cache-Control: max-age=600` and a cache-hit response. Treat this as stale edge content until the cache expires and the public endpoint is rechecked; do not consider Pages retirement fully certified based on the configuration API alone.

## GitHub Actions billing dependency

The earlier account inspection showed that Actions usage was blocked by the account's zero-dollar Actions budget after the included compute allowance was exhausted. This is separate from Cloudflare API deployment. The direct API architecture eliminates Cloudflare's GitHub App connection, but it does not eliminate the need for a GitHub Actions runner.

No billing setting, subscription, payment method or spending budget is changed by this implementation. Until GitHub permits Actions job startup again, the workflow can be reviewed and merged but cannot be runtime-certified or perform automatic production delivery.

No local/self-hosted runner is introduced: that would require a machine to remain online and would contradict the no-local-setup requirement.

## Rollback behavior

Cloudflare Workers supports version rollback through Wrangler. The workflow attempts rollback only after a successful deploy step followed by failed hosted acceptance. It does not roll back when a pre-deployment build or test fails. Rollback creates a new deployment pointing at the previous version; it does not modify Supabase resources or application data.

## Acceptance criteria

- A merge into `main` automatically starts this workflow when GitHub Actions is operational.
- The exact main commit is built and tested before deployment.
- The package contains only the existing approved public runtime.
- The existing `apsyntracrm` Worker is updated through the Cloudflare API.
- No Cloudflare GitHub App or Workers Builds connection is required.
- The existing `workers.dev` URL and application path remain unchanged.
- A failed pre-deployment build or test cannot publish.
- A post-deployment asset mismatch triggers a rollback attempt.
- Existing Supabase integrations, authentication, role assignments and database state remain unchanged.
- No unnecessary paid domain, Worker, subscription, database migration or application authorization change is introduced.
- No gradient descent, backpropagation, model training or training-related dependency/process is introduced.

## Outstanding activation gates

1. GitHub Actions account-level billing must permit job startup without an unapproved spending change.
2. The single-Worker Cloudflare API token must be created and saved as `CLOUDFLARE_API_TOKEN` in repository Actions secrets.
3. The first workflow must complete successfully against the actual hosted Worker.
4. The production asset comparison and authenticated browser acceptance must pass before final certification.
