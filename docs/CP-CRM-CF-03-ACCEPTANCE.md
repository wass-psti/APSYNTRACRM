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

- `.github/workflows/apsyntra-frontend.yml`: removes the Pages artifact-build, Pages deploy and live-Pages smoke jobs. Full frontend and disposable PostgreSQL validation remain.
- `.github/workflows/cp-crm-cf-01.yml`: remains the production Cloudflare delivery workflow and retains exact-commit, migration-manifest, account/service identity, and post-deploy hosted-source checks.
- Production auto-deploy remains bound to `main` through the existing `CF_WATCHDOG_PRODUCTION_AUTO_DEPLOY=true` variable.
- `scripts/verify-pages-source.mjs` is retained as a public-source exclusion check; its name does not make GitHub Pages a deployment target.

## M4 — GitHub Pages retirement

The application now invokes the existing service-worker helper in retirement mode. On the former Pages origin, it unregisters only the APSYNTRA-owned service worker and deletes only APSYNTRA-namespaced public static caches. On Cloudflare, it does not register or unregister a worker.

GitHub Pages has not yet been unpublished. Retirement must follow successful merge, exact-commit Cloudflare deployment, callback validation and signed application acceptance.

## M5 — Final certification gates

- [ ] Implementation branch CI passes.
- [ ] Merge to `main`.
- [ ] Exact `main` commit is deployed to the existing Worker.
- [ ] Hosted Worker assets match the validated source.
- [ ] Signed Auth restoration, refresh and recovery callback are accepted.
- [ ] Access-request confirmation callback is accepted.
- [ ] Invitation destination contract is accepted without enabling any dormant invitation feature.
- [ ] Paseo public and admin route rendering is accepted in a browser.
- [ ] Desktop and mobile application entry are accepted.
- [ ] No live application code or production workflow depends on GitHub Pages.
- [ ] GitHub Pages is unpublished and the API confirms no Pages deployment remains.

## Scope and execution constraints

No database migration, application-role change, permission expansion, RLS change, credential rotation, new service, training loop or model-parameter optimization is introduced. Existing inference-only execution remains unchanged.

**Current classification:** IMPLEMENTED-UNVERIFIED on the feature branch for source changes; production Auth redirect allowlist update VERIFIED; Cloudflare HTTP baseline VERIFIED; GitHub Pages unpublishing and final signed/browser certification PENDING.
