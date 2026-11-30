# CP-CRM-CF-03 — Cloudflare Sole Production Origin

**Date:** 30 November 2026 (Asia/Manila)  
**Repository:** `wass-psti/APSYNTRACRM`  
**Branch:** `main` (after merge)  
**Canonical frontend:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**Worker:** `apsyntracrm` — account `521910d64f92c18a0e6e3eb1b2e93c71`  
**Supabase:** `jtlusodorfnyzgyuewkz`

## Scope

Establish Cloudflare Workers as the only published APSYNTRA CRM frontend while preserving the private GitHub repository, GitHub Actions, the existing Supabase project, authentication/session behavior, application authorization, RLS, and the shared Watchdog Automation Work Management deployment.

## Architecture decisions

1. The canonical CRM URL is the Cloudflare Worker path above.
2. The shared Supabase Auth Site URL remains `https://wass-psti.github.io/WatchdogAutomationWorkManagement/#/`. This project also serves Work Management; changing its global Site URL would disrupt that application.
3. Only APSYNTRA CRM-specific Auth redirect entries are replaced with Cloudflare equivalents. Existing Work Management and local-development redirects are preserved.
4. The APSYNTRA invitation URL is set to the Cloudflare CRM path. The shared invitation CORS default remains GitHub Pages for Work Management, while the Worker remains an explicitly allowed origin.
5. The legacy Pages service worker is retired. The app calls the existing namespaced cleanup path after startup; Cloudflare does not register a service worker.
6. GitHub remains the private source repository and CI authority. The exact validated `main` commit is packaged and deployed by the existing Cloudflare workflow. No second backend or authorization layer is introduced.

## Acceptance evidence

| Gate | Evidence | Result |
|---|---|---|
| Canonical URL and callbacks | `index.html`, `frontend/auth/account-flows.js`, `frontend/request-access.js` | Implemented; CI pending |
| Invitation destination | `APSYNTRA_INVITE_APP_URL` and shared Edge source fallback | Implemented; production secret update pending |
| Shared Supabase Site URL | Read-only config pull confirmed Work Management URL | Preserved |
| Edge CORS | `scripts/cp-crm-cf-03-edge-cors-acceptance.mjs` | Live read-only preflight passed before merge for all six relevant functions; WAM Pages compatibility also passed |
| Service-worker retirement | `frontend/app.js` calls `registerStaticCache({enabled:false})`; retirement unit tests | Implemented; hosted Pages cleanup pending |
| CI/CD | Main validation packages Worker assets; CF workflow deploys only exact validated main SHA | Implemented; CI pending |
| GitHub Pages | Repository Pages API retirement | Pending |
| Auth/session reload | Existing signed Cloudflare browser session observed; post-deployment reload acceptance | Pending |
| Desktop/mobile | Browser acceptance at production Worker | Pending |
| No model training | No model, optimizer, training, fine-tuning or weight-update code/workflow touched or introduced | Not applicable; preserved |

## Boundaries preserved

- No database migrations or data mutations.
- No role, permission, RLS, session-revocation, or authorization policy changes.
- No change to Work Management's global Supabase Site URL or Pages deployment.
- No change to invitation feature activation flags or SMTP credentials.
- No gradient descent, backpropagation, training, retraining, fine-tuning, or iterative weight-update execution.

## Remaining migration actions

1. Merge the validated source and allow the Cloudflare main-branch release to complete.
2. Update only the CRM-specific Supabase Auth redirect entries and the APSYNTRA invitation URL setting.
3. Verify hosted Worker assets, Edge CORS, authenticated session restoration, and desktop/mobile behavior.
4. Verify the Pages service-worker retirement release, then unpublish GitHub Pages for this repository only.
5. Re-read repository Pages state and confirm the Cloudflare Worker is the sole published CRM frontend.
