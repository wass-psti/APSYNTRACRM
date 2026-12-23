# CP-CRM-CF-04C — Runner Restoration, Production Credential and Automated Release Checkpoint

**Status:** In progress; release blocked before runner allocation  
**Repository:** `wass-psti/APSYNTRACRM` (private)  
**Production branch:** `main`  
**Main revision inspected before this checkpoint commit:** `4d75ca301abb2cdefaef71f38a2116e750ca71ec`  
**Production Worker:** `apsyntracrm`  
**Production URL:** https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/  
**GitHub Support case:** `#5083672`

## Executive result

The existing GitHub Actions workflow and direct Cloudflare API deployment architecture were preserved. The production Actions secret `CLOUDFLARE_API_TOKEN` is now present in repository secrets. A Cloudflare Worker external CI/CD token creation-success screen was observed in the authenticated Worker settings tab. The secret value was not retrieved, printed, or committed.

GitHub Actions remains blocked before runner allocation. Two post-secret workflow dispatches failed with all six PostgreSQL jobs reporting `runner_id=0`, no runner name and no steps. The frontend job was skipped. Therefore, no PostgreSQL tests, frontend tests, build, dry-run, deployment, hosted workflow verifier, or rollback ran.

No account upgrade, spending-limit change, budget increase, payment change, self-hosted runner, local repository clone, or alternate deployment architecture was introduced. No production deployment was attempted.

## 1. GitHub Actions runner and Support

Existing Support case `#5083672` remains the escalation. No matching response was found in the connected Gmail search. The currently open GitHub Support contact page showed a virtual-assistant connection error; the Support requests page returned a not-found page. The case status could not be read from the current Chat-mode browser, which is read-only.

Workflow dispatch evidence:

| Run | Tested revision | Result |
|---|---|---|
| [46625321170](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46625321170) | `9e7932e3565a08d53ff1e682fca236bb3cd9e7df` | Failed before runner allocation |
| [46626669355](https://github.com/wass-psti/APSYNTRACRM/actions/runs/46626669355) | `8e3131b20de592f3c5fc3b12247a36ced62ac73b` | Failed before runner allocation |

For both runs, all six PostgreSQL prerequisite jobs had `runner_id=0`, an empty runner name, and zero steps. The frontend job was skipped. These are runner-start failures, not SQL or frontend test failures.

The billing overview showed $18.51 gross metered usage and $18.51 included usage. The previously verified Actions budget remains $0.00 and blocked. No spending or billing setting was changed.

## 2. Production credential

GitHub repository Settings → Actions secrets confirms:

- `CLOUDFLARE_API_TOKEN` — present; created 2026-12-01 10:18:25 UTC.
- `CF_WATCHDOG_PREVIEW_API_TOKEN` — remains separate.

The Cloudflare Worker settings tab showed a successful external CI/CD token creation dialog for the existing Worker. The prior CP-CRM-CF-04B evidence established that this dedicated flow creates an account token scoped to the individual Worker with `Individual Workers Editor` permission.

The credential value is intentionally absent from this document. GitHub's secret metadata cannot prove that the stored value is accepted by Cloudflare. Its live validity must be established by the existing deployment workflow once a runner can execute.

## 3. Production origin and byte comparisons

Direct cache-busted requests were compared against GitHub source bytes at revision `4d75ca301abb2cdefaef71f38a2116e750ca71ec`. Directory index routes were followed through their canonical redirects.

| Asset | Main SHA-256 | Hosted SHA-256 | Result |
|---|---|---|---|
| `index.html` | `62513c1c3f92fe16a73e093a7abf91f5482e8f1ddd4d29bcb78a17b4a2471629` | Same | Match |
| `frontend/app.js` | `d938b2f80803950d193050c4445c2e894bbf96faedb56c7b1ad0787cd041d74d` | `c7f9bb967b8a7fb98072fd3a2fd9dc31a640dddf6017051ab155fe22aefdf66f` | **Mismatch** |
| `paseo/index.html` | `a138a7a229b81d99666431cd452aa6f4eada6080ad5d8a056ccfee55b7cc1e39` | Same | Match |
| `frontend/vendor/supabase-auth.js` | `abb7783f7f7eee5c853dd05fcd037f9adc25c323f4af25ac0bd163a0207ae8a0` | Same | Match |

This is a targeted comparison, not the complete production asset manifest. The existing workflow's full hosted verifier remains required.

## 4. FuelTrans asset investigation

The production route `/APSYNTRACRM/frontend/fueltrans-native.js` returned HTTP 200 (2,980 bytes). These FuelTrans source assets matched byte-for-byte against the inspected main revision:

| Asset | SHA-256 | Result |
|---|---|---|
| `frontend/fueltrans-native.js` | `33c5357e2a1b76d160c70eddf7c6ceb69cd86dd7c3a47f6bf87de898d1eee6ce` | Match |
| `frontend/fueltrans-lazy.js` | `82abf4f32e0ba24e3bd9c2e8d8b7e6b66ec11a469410e818beeec0874010d474` | Match |
| `frontend/fueltrans/app.js` | `36f4cae1e9a43073f4dfa6548896d6da7857c309353b5afa5899f91716fba20b` | Match |
| `frontend/fueltrans/supabase-client.js` | `84b23fefb7aab984722eaca290017b174f0e62a52fd01f241d3ad29d28995a51` | Match |
| `frontend/fueltrans-native.css` | `c8ae206d5ba04f7cd0abc9ade35e6fcb7f750da29e5c7aa048501e9096327acc` | Match |

Both main and hosted `frontend/app.js` contain the FuelTrans lazy-module import. This verifies asset availability and byte parity for these FuelTrans files, but does not prove that the authenticated browser mounted the native host. Browser-level FuelTrans runtime acceptance remains open.

## 5. Existing workflow and rollback

The existing `.github/workflows/apsyntra-frontend.yml` remains authoritative. It already includes the six PostgreSQL prerequisite jobs, frontend regression suite, role-management and Tool Traceability tests, Cloudflare dry-run, deployment, hosted asset verification, conditional Worker rollback, and post-rollback availability checks.

The workflow has a `push` trigger for `main` with relevant source-path filters, plus `workflow_dispatch`. The rollback is conditional on a successful deployment followed by a later job failure. These mechanisms are implemented in source but have not been executed successfully in this checkpoint.

## 6. Production origin and session evidence

| Check | Result |
|---|---|
| Cloudflare application root | HTTP 200 |
| Former GitHub Pages URL | HTTP 404; `Site not found` |
| Authentication/session restoration | Previously passed in CP-CRM-CF-04B; not re-exercised in this checkpoint |
| Twelve canonical application routes | Prior navigation smoke had FuelTrans runtime uncertified |
| Full hosted asset verifier | Not executed |
| Production deployment | Not attempted |
| Rollback | Not executed |

## 7. Acceptance matrix

| Gate | Status |
|---|---|
| Existing workflow retained | Verified |
| Worker-specific token creation flow | Success screen observed |
| Repository secret `CLOUDFLARE_API_TOKEN` | Present |
| Live credential acceptance by Cloudflare | Pending runner execution |
| Support case #5083672 resolution | Blocked / not accessible |
| GitHub Actions runner allocation | Blocked; `runner_id=0` |
| PostgreSQL and frontend tests | Not executed |
| Exact latest-main build | Not executed |
| Cloudflare API deployment | Not attempted |
| Full byte-for-byte asset verification | Not executed; targeted comparisons recorded |
| FuelTrans asset parity | Verified for five listed files |
| FuelTrans authenticated browser mount | Pending |
| Authentication/session restoration | Prior evidence only |
| Pages retirement | Verified HTTP 404 |
| Automatic deployment | Workflow configured; successful execution pending |
| Rollback | Implemented; execution pending |
| No additional spending | Preserved |
| No training/optimization paths | Preserved; no training-related code, dependency or execution introduced |

## 8. Required continuation

1. Access and obtain an update on existing GitHub Support case `#5083672`; request runner restoration without upgrading the account or changing the $0 budget.
2. Once runner eligibility is restored, dispatch the workflow against the then-current exact `main` SHA. Do not bypass PostgreSQL or frontend prerequisites.
3. Let the workflow verify the stored `CLOUDFLARE_API_TOKEN` through its existing Cloudflare dry-run/deployment path.
4. Require all PostgreSQL and frontend checks to pass before production deployment.
5. Require the full hosted asset verifier to pass; resolve the `frontend/app.js` mismatch through the validated automated release.
6. Re-test authenticated browser navigation for all twelve applications, including FuelTrans native mount, plus session restoration.
7. Verify automatic main-branch delivery and controlled rollback behavior; record actual run IDs and final asset hashes.

No application runtime code, database migration, role configuration, authorization behavior, Cloudflare Worker configuration, or deployment architecture was changed. No gradient descent, backpropagation, training, retraining, fine-tuning, iterative weight updates, or model-parameter optimization was introduced or executed.
