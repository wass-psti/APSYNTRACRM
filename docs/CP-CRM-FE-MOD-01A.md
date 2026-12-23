# CP-CRM-FE-MOD-01A — Baseline and Compatibility Certification

**Status:** IMPLEMENTED — repository inventory, compatibility register, contract documentation, reusable React host adapter, and automated host tests are prepared.  
**Baseline commit:** `eb1c42e7998abd4b2c77fe3f60e418fa00edc14c`  
**Repository:** `wass-psti/APSYNTRACRM` · **Branch:** `main` · **Visibility:** Public

## 1. Objective and scope

Establish a verifiable frontend baseline for incremental modernization across APSYNTRA CRM applications and shared interfaces.

This checkpoint does not replace the CRM shell, migrate operational workflows, redesign the backend, or change production authority.

### Included

- Inventory all registered applications and their current source/build boundaries.
- Record hash routes, board identities, and Work Management ownership.
- Capture the existing authentication, data-access, workspace, and synchronization contracts.
- Inventory the authoritative Soft Minimalist design tokens and CSS build order.
- Document the root React/TypeScript position and independent React application versions.
- Introduce a small reusable React root lifecycle adapter and use it in the existing IntraCom mount adapter.
- Record Cloudflare packaging and the existing CI/deployment verification path.
- Capture the existing test and performance evidence, including unresolved evidence.

### Explicitly unchanged

- Main CRM shell and its Vanilla JavaScript entry point.
- Existing application routes and deep links.
- Existing Supabase Auth implementation and session behavior.
- Existing `DomainApi`, RPC names, arguments, responses, and database records.
- Workspace identity, application ownership, application membership, and role behavior.
- Existing CSS source order, theme behavior, and Content Security Policy.
- Cloudflare Worker name, URL, configuration, and deployment mechanism.
- Existing operational workflows and data.

No SQL migration, backend change, new permission, new role, or new authentication mechanism is part of this checkpoint.

## 2. Certified repository snapshot

The baseline was read from the public `main` branch at `eb1c42e7998abd4b2c77fe3f60e418fa00edc14c`.

| Measure | Observed baseline |
|---|---:|
| Git tree entries | 4,294 |
| Files under `frontend/` | 1,494 |
| Frontend JavaScript files | 1,143 |
| Frontend CSS files | 141 |
| Frontend TypeScript/declaration files | 87 |
| Root frontend test files matching `frontend/tests/*.test.mjs` | 674 |
| Application directories under `frontend/apps/` | 10 |
| Registered board-backed application modules | 12 |
| Registered auxiliary applications, including enabled DDA | 6 |
| Total registered Work Management application entries | 18 |
| Ordered CSS inputs in the Priority 5 manifest | 90 |
| Defined `--sm-*` tokens in `frontend/soft-minimalist.css` | 39 |

The large legacy controller remains the primary application entry: `frontend/app.js` is approximately 996 KB of source text and contains the current hash-route handling. It is not a safe target for wholesale replacement in this phase.

The detailed source inventory and route register are in [CP-CRM-FE-MOD-01A Application Inventory](./CP-CRM-FE-MOD-01A-APPLICATION-INVENTORY.md).

## 3. Architecture findings

### 3.1 Existing main CRM

| Responsibility | Existing source of truth |
|---|---|
| Browser entry and route dispatch | `index.html`, `frontend/app.js` |
| Authentication/session | `frontend/session.js` — `AuthClient` |
| Signed data/RPC access | `frontend/data.js` — `DomainApi` |
| Workspace identity | `frontend/workspace-identity.js` |
| Application ownership | `frontend/workspace-application-ownership.js` |
| Application route matching | `frontend/workspace-application-routing.js` |
| Workspace preference | `frontend/workspace-preference.js` |
| Realtime/invalidation synchronization | `frontend/platform-sync.js` |
| Shared sidebar/navigation | `frontend/shell-navigation.js` |
| Shell DOM reconciliation | `frontend/application-shell-dom.js` |
| Generic board UI/services | `frontend/board/` |
| Authentication UI/domain helpers | `frontend/auth/` |

The React layer must consume these existing boundaries. It must not instantiate a competing Supabase client, create a second session store, or independently reproduce workspace/application ownership.

### 3.2 Existing React boundaries

The repository already contains multiple independent React build environments:

| Area | Runtime/build baseline | Boundary |
|---|---|---|
| Main CRM dependencies | React/React DOM 19.3.1; Vite 8.3.8 | Existing Vite CRM build |
| IntraCom | React 19.3.1; Vite library build | Self-contained generated React bundle |
| WASS/PSTI Inventory | Next.js 16.5.0; React 19.3.1; TypeScript 5.9.3 | Separate Next export plus generated native host bundle |
| Paseo de Lomboy | React 19.3.1 resolved by lock; Vite 7.3.8; TypeScript 5.9.3 | Separate Vite application |
| Material Sourcing integration | React/React DOM 18.3.1; Vite 6.4.6; TypeScript 5.8.3 | Separate integration build |
| Huly Supabase package | TypeScript 5.8.3; Node package | Backend/integration library, not a React UI |

These are separate package and build boundaries. A shared host contract does not mean one global React singleton or an immediate version consolidation. React 18 and React 19 applications must remain isolated until a separately tested migration establishes otherwise.

### 3.3 Root TypeScript position

The root CRM package currently has no TypeScript compiler dependency and no root `tsconfig.json`. TypeScript already exists inside Paseo, Inventory, Material Sourcing, and the Huly Supabase package.

The recommendation is incremental TypeScript adoption for new React modules only. The existing JavaScript application should remain importable during transition. The TypeScript foundation specification is recorded in [React Host Contract](./CP-CRM-FE-MOD-01A-REACT-HOST-CONTRACT.md).

No TypeScript, Tailwind, Radix, React Router, state-management, form, or test-library dependency was added to the root package in this checkpoint.

## 4. Authentication and data contracts

### Authentication

The active browser path constructs the existing `AuthClient` in provider mode. It uses the repository's existing GoTrue client integration with:

- Existing Supabase URL and public publishable key from `frontend/config.js`.
- Existing storage key `apsyntra.crm.auth.v1`.
- Provider-managed session persistence and automatic token refresh.
- Password sign-in through the existing provider method.
- Verified user identity before the application treats the session as ready.
- Existing local-scope sign-out behavior.

The legacy tab-scoped session entry is a migration input, not a second active authentication system. `FRONTEND-INTEGRATION.md` was corrected to describe the implementation currently present in `frontend/session.js`.

The React host receives the existing `auth` object from its caller. It does not read or write tokens, create a provider, or change logout/session behavior.

### Data access

`DomainApi` remains the existing data-access boundary. It uses the current `AuthClient` and signed bearer token to call existing Supabase REST/RPC endpoints. It also owns the existing board/context read coordination and in-memory cache invalidation behavior.

New React components must call existing application services or receive the existing `api` instance. They must not introduce direct table access or duplicate RPC contracts.

### Workspace and synchronization

- Work Management identity remains the canonical existing workspace identity.
- Application registration and route ownership remain sourced from the current ownership manifest.
- Workspace selection continues through the existing preference/lifecycle implementation.
- PlatformSync events remain invalidation hints; authoritative data is re-read through the existing signed API.
- The route adapter is a navigation compatibility layer, not a replacement for server-side authorization.

## 5. Design-token and stylesheet baseline

`frontend/soft-minimalist.css` remains the authoritative Soft Minimalist token source. It defines 39 tokens across color, radius, spacing, shadow, focus, and motion.

The Priority 5 CSS builder concatenates 90 ordered source stylesheets into `frontend/apsyntra-styles.bundle.css`. Source order is a compatibility contract. The 39 light-theme `--sm-*` definitions and 12 dark-theme `--x-*` definitions are enumerated in [CP-CRM-FE-MOD-01A Design Token Inventory](./CP-CRM-FE-MOD-01A-DESIGN-TOKENS.md). No global reset, stylesheet reordering, token replacement, or Tailwind preflight was introduced.

The current HTML policy includes `style-src-attr 'none'`. New component primitives that rely on runtime inline style attributes must be checked in the deployed browser context. This checkpoint does not relax CSP.

## 6. Reusable React host foundation

Added `frontend/react/host/mount-react-host.js`.

The helper:

- Uses the already installed React and React DOM dependencies.
- Creates one React root for the supplied container.
- Passes an `onReady` callback to the mounted component.
- Returns the established `{ ready, dispose }` lifecycle shape.
- Resolves readiness once.
- Resolves readiness as `false` if disposed before the component signals ready.
- Makes disposal idempotent.
- Unmounts the React root during disposal.
- Contains no authentication, workspace, routing, storage, or backend logic.

The existing IntraCom source adapter now delegates to this helper while preserving its exported `mountIntracomReactHost(container, options)` contract. The IntraCom application itself, its native activation flag, its route, and its backend behavior were not changed.

Inventory, Paseo, and Material Sourcing retain their independent mount/build boundaries in this checkpoint.

The helper has isolated lifecycle tests in `frontend/tests/react-host-contract.test.mjs`. The existing IntraCom production build continues to bundle React into its self-contained generated host asset.

## 7. Cloudflare delivery compatibility

The production Worker remains:

- Worker: `apsyntracrm`
- Public origin: `https://apsyntracrm.watchdog-521.workers.dev/APSYNTRACRM/`
- Wrangler asset directory: `./.cloudflare-build`
- HTML handling: `auto-trailing-slash`
- Missing-path handling: `404-page`
- Compatibility date: `2026-11-03`
- Configuration: `wrangler.jsonc`

The packager stages the public application beneath `.cloudflare-build/APSYNTRACRM/`; the Worker serves that prefix at the production URL. The validated production package contained 679 files (including 23 Inventory assets) and approximately 16.35 MB before upload. The existing generated IntraCom React bundle and stylesheet are rebuilt from source before packaging.

`scripts/package-cloudflare-assets.mjs` remains responsible for packaging the public runtime. It includes the main frontend, Paseo static output, generated IntraCom assets, Inventory static export, and Inventory native host assets. It excludes test fixtures, source-only build directories, Supabase source, scripts, documentation, and the retired service worker.

The package builder rebuilds the IntraCom and Inventory host assets before packaging. It retains its file-count, per-file-size, path, and SHA-256 copy checks.

The latest pre-change `APSYNTRA CRM Frontend Validation` run on the baseline commit was **SUCCESS**: run [47609189092](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47609189092). Its frontend job completed the Cloudflare build, local Worker verification, desktop/mobile browser checks, exact-commit production deployment, hosted asset verification, and IntraCom production runtime verification.

No Worker configuration, hostname, asset prefix, release workflow, or deployment credential was changed.

## 8. Test and performance evidence

### Automated test baseline

The root test command is:

```bash
npm test
```

It runs `node --test frontend/tests/*.test.mjs` and the existing pretest build steps. The baseline tree contains 674 matching root frontend test files. The current main frontend validation workflow passed on the baseline commit.

The new React host contract tests are included by the existing root test glob. The helper and test were also added to the existing syntax, lint, and formatting command lists.


### Post-implementation validation

The exact final source commit `ee325c1aa4fda5344d076674c4e062813acc6dfe` passed the main-branch workflow [47615989569](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47615989569). Evidence from that run:

- Root frontend suite: 4,754 tests; 4,752 passed, 2 intentionally skipped, 0 failed.
- IntraCom build and host/browser checks passed.
- Desktop, tablet portrait, tablet landscape, and mobile browser acceptance passed against the deployed Worker; no page errors, console errors, failed requests, or horizontal overflow were reported by the IntraCom production acceptance.
- Cloudflare deployment completed; hosted byte-for-byte verification and release asset evidence passed.
- The deployed Worker version was `2d1f1a94-885f-41a5-b739-13f293a5c010`.

This run validates the React host integration and the existing frontend release path. It does not replace the separately identified CP-CRM-PERF-01B signed performance benchmark, whose FuelTrans benchmark failure remains pending attribution.

### Performance evidence and limitations

The existing CP-CRM-PERF-01 protocol uses 30 samples per profile/scenario and reports nearest-rank P50/P95. The historical signed route observation from 2026-11-27 exercised 16 route hashes and loaded 15 distinct screen roots, with zero page errors, zero unhandled rejections, and one observed long task (118 ms). It was a single-pass observation, not a statistically valid P95 or a current performance certification.

A later main-commit run, [47609189249](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47609189249), for CP-CRM-PERF-01B completed with **FAILURE** in the signed disposable FuelTrans benchmark. The failure is now attributed: the benchmark expected six dashboard count requests but observed seven. The current dashboard issues six KPI count reads through `stats()`; the route lifecycle also triggers one active queue-badge count read through `refreshQueueBadge()`. Both use the same `select=id&limit=1` request shape, so the benchmark observer classifies the badge read as another ticket count. The PostgreSQL board-group-view and local Realtime/Storage jobs passed. This is a benchmark accounting/expectation mismatch, not evidence that a signed read failed. The failed run did not produce a valid performance percentile for that dashboard sample.

The complete authenticated, platform-wide performance baseline remains a separate evidence gap. CP-CRM-PERF-01B remains open for full-host workload and resource attribution, and its FuelTrans observer should distinguish KPI counts from the sidebar badge count before the next valid P50/P95 run. The historical performance documents explicitly distinguish app fixtures and read-only route observations from a full signed CRM session and a matched platform-wide workload.

## 9. Risk and dependency register

| Risk | Evidence | Treatment in this checkpoint |
|---|---|---|
| Main controller coupling | Large `frontend/app.js`; extensive hash-route handling | Do not replace; migrate behind adapters |
| Route/deep-link regression | Existing hash routes and route ownership manifest | Preserve route strings and board IDs |
| Session duplication | Existing provider-backed `AuthClient` | Reuse the existing object |
| RPC drift | Large existing `DomainApi` and RPC allowlists | Preserve names, payloads, and responses |
| Workspace navigation drift | Ownership manifest and server-backed workspace lifecycle | Keep manifest as source of truth |
| React version conflict | Material Sourcing React 18 vs React 19 apps | Keep independent build boundaries |
| CSS cascade regression | 90 ordered source stylesheets | Keep manifest order and existing tokens |
| CSP incompatibility | `style-src-attr 'none'` | Browser-test new primitives; do not relax policy |
| Cloudflare asset omission | Explicit runtime package manifest and generated host assets | Preserve builder and verify hosted fingerprints |
| Incomplete performance evidence | Latest CP-CRM-PERF-01B run failed in FuelTrans benchmark | Keep performance attribution pending |
| Generated bundle drift | IntraCom bundle is generated from source | Rebuild through existing build pipeline |

## 10. Acceptance register

| ID | Acceptance criterion | Result |
|---|---|---|
| M1 | Complete application and shared-module inventory | **IMPLEMENTED** |
| M2 | Route, board identity, and workspace compatibility register | **IMPLEMENTED** |
| M3 | Existing authentication and data-access contracts captured | **IMPLEMENTED** |
| M4 | Existing design-token and CSS source-order inventory | **IMPLEMENTED** |
| M5 | Reusable React root host lifecycle prepared and adopted by IntraCom adapter | **IMPLEMENTED** |
| M6 | Incremental React/TypeScript foundation specified without root-wide conversion | **IMPLEMENTED** |
| M7 | Existing Cloudflare asset and deployment boundaries documented | **IMPLEMENTED** |
| M8 | Baseline test/performance evidence recorded with explicit failures and limitations | **IMPLEMENTED; full signed performance certification remains PENDING** |
| M9 | No backend contract, database, authentication, access, or operational workflow changes | **PRESERVED** |
| M10 | No gradient descent, backpropagation, model training, retraining, fine-tuning, or parameter-update path introduced | **SATISFIED** |

## 11. Next phase

After this baseline checkpoint passes its post-commit CI and hosted verification, the next planned phase is **CP-CRM-FE-MOD-01B — React and TypeScript Foundation**.

That phase should extend the reusable host and add the smallest shared provider/adapter layer. It must still leave the CRM shell and operational workflows in place until their own migration acceptance is complete.

**Certification boundary:** CP-CRM-FE-MOD-01A establishes the migration baseline and the first reusable host contract. It does not certify that all applications have already been migrated to React, nor does it claim the outstanding platform-wide signed performance benchmark has passed.
