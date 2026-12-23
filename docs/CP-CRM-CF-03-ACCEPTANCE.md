# CP-CRM-CF-03 — Cloudflare Sole Production Origin

**Repository:** `wass-psti/APSYNTRACRM`  
**Target branch:** `main`  
**Production frontend:** `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/`  
**Supabase project:** `jtlusodorfnyzgyuewkz`  
**Scope:** Frontend origin, callback routing, static delivery and deployment lifecycle only.

## Architecture decision

Cloudflare Workers is the sole intended APSYNTRA CRM production frontend. The existing Worker service, Supabase project, Edge Functions, Auth provider, database, Storage, APIs, RLS policies and GitHub repository remain authoritative and unchanged except for the explicit Auth redirect allowlist addition described below.

The Supabase project is shared with Watchdog Automation Work Management. Its global `auth.site_url` remains `https://wass-psti.github.io/WatchdogAutomationWorkManagement/#/` because changing that project-wide fallback would alter the unrelated Work Management application's email callbacks. APSYNTRA CRM uses explicit `redirectTo` URLs; those are individually allowlisted for the Cloudflare Worker.

## M1 — Canonical origin and callbacks

Implementation branch changes:
- `index.html`: canonical link now points to the Cloudflare production URL.
- `frontend/auth/account-flows.js`: password recovery callback uses the Cloudflare production URL.
- `frontend/request-access.js`: access-request confirmation callback uses the Cloudflare production URL.
- `server/ws02d-resend-provider.mjs`, `server/ws02d-trusted-delivery.mjs`, and trusted invitation Edge source: invitation links/default destinations use the Cloudflare production URL.
- Existing Pages and Work Management redirect allowlist entries are retained during cutover.

Production Auth configuration:
- Added the Cloudflare application root, signup callback and recovery callback to `auth.additional_redirect_urls`.
- The CLI diff contained exactly one update: `auth.additional_redirect_urls`.
- The update was applied and a second read-only diff confirmed that no additional redirect-list change remains.
- The existing Work Management `auth.site_url`, SMTP, MFA, email confirmation, rate limits, database pooler and Storage configuration were not changed.

## M2 — Production compatibility

Baseline read-only HTTP checks against the existing Worker:
- `/APSYNTRACRM/`: HTTP 200.
- `/APSYNTRACRM/frontend/app.js`: HTTP 200.
- `/APSYNTRACRM/frontend/apsyntra-styles.bundle.css`: HTTP 200.
- `/APSYNTRACRM/paseo/`: HTTP 200.

Paseo deep links are served using the committed `paseo/404.html` SPA fallback and return HTTP 404 at the transport layer. Browser-level route rendering and functional acceptance are still required; HTTP fallback delivery alone is not counted as an accepted admin route.

Existing Edge Function CORS continues to accept both the former Pages origin and Cloudflare during cutover. No server-side permission, role, grant or RLS behavior is changed by this migration.

## M3 — CI/CD consolidation

- `.github/workflows/apsyntra-frontend.yml` retains full frontend and disposable PostgreSQL validation. Its frontend job now verifies the origin-neutral public-source boundary and builds the Cloudflare public runtime; it no longer packages a GitHub Pages artifact or invokes Pages smoke checks.
- `.github/workflows/cp-crm-cf-01.yml` remains the production Cloudflare delivery workflow. After successful full validation on `main`, it packages the exact validated commit, runs the local Workers runtime acceptance, preserves migration-manifest verification and account/service identity checks, and deploys only when the validated commit is still the current `main`.
- The Cloudflare production package intentionally excludes the legacy `service-worker.js`; the hosted smoke test requires that route to return HTTP 404.
- Production auto-deploy remains bound to `main` through the existing `CF_WATCHDOG_PRODUCTION_AUTO_DEPLOY=true` variable.
- `scripts/verify-pages-source.mjs` is retained as an origin-neutral public-source boundary check. It no longer requires `.nojekyll` or a Pages-specific artifact.
- The legacy Pages artifact builder and smoke scripts are not invoked by the production validation or delivery workflows.

## M4 — GitHub Pages retirement

The application invokes the existing service-worker helper in retirement mode. On the former Pages origin, it unregisters only the APSYNTRA-owned service worker and deletes only APSYNTRA-namespaced public static caches. On Cloudflare, it does not register or unregister a worker.

The legacy service-worker source remains in the repository temporarily so the still-published Pages origin can deliver the updated frontend and perform cleanup for existing clients. It is excluded from the Cloudflare production artifact.

**Current Pages state:** GitHub Pages is still configured as a legacy build from `main` at the repository root, its API status is `built`, and its public URL still returns HTTP 200. The former Pages Actions deployment job is removed, but the legacy branch-source build remains active until the Pages site is unpublished. Therefore Pages retirement is not yet complete.

Retirement must follow successful merge, the exact-commit Cloudflare deployment, delivery of the service-worker retirement update to the former Pages origin, signed application acceptance and verification that APSYNTRA's owned service worker has been unregistered.

## M5 — Final certification gates

- [ ] Implementation branch CI passes.
- [ ] Merge to `main`.
- [ ] Exact `main` commit is deployed to the existing Worker.
- [ ] Hosted Worker assets match the validated source.
- [ ] Cloudflare does not publish or register the legacy service worker.
- [ ] Former Pages origin has delivered the retirement update and APSYNTRA's owned service worker/cache entries are removed.
- [ ] Signed Auth restoration, refresh and recovery callback are accepted.
- [ ] Access-request confirmation callback is accepted.
- [ ] Invitation destination contract is accepted without enabling any dormant invitation feature.
- [ ] Paseo public and admin route rendering is accepted in a browser.
- [ ] Desktop and mobile application entry are accepted.
- [ ] No live application code or production workflow depends on GitHub Pages.
- [ ] GitHub Pages is unpublished and the API confirms no Pages deployment remains.

## Scope and execution constraints

No database migration, application-role change, permission expansion, RLS change, credential rotation, new service, training loop or model-parameter optimization is introduced. Existing inference-only execution remains unchanged.

**Current classification:** Canonical URL/callback changes and production Auth redirect allowlist VERIFIED; Cloudflare baseline HTTP checks VERIFIED; branch source and CI changes IMPLEMENTED-UNVERIFIED pending the updated branch run; exact-main deployment, authenticated browser acceptance, Pages service-worker cleanup and Pages unpublishing PENDING.
