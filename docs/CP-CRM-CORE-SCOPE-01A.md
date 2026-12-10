# CP-CRM-CORE-SCOPE-01A — APSYNTRA CRM 2.0 Platform-Wide Scope, Completion Baseline and Acceptance Ledger

**Evidence cut:** 10 December 2026 (Asia/Manila)  
**Repository:** [wass-psti/APSYNTRACRM](https://github.com/wass-psti/APSYNTRACRM) — public  
**Baseline branch:** `main`  
**Baseline source commit:** [`ea753aa0e1690f0ee806f4fb23ae185e8a82577c`](https://github.com/wass-psti/APSYNTRACRM/commit/ea753aa0e1690f0ee806f4fb23ae185e8a82577c)  
**Scope:** Main APSYNTRA CRM 2.0 platform, shared shell and CRM-owned services. Internal delivery status of the 20 integrated applications is not rolled into this denominator.

## 1. Executive baseline

The main CRM is operational and has an established public mainline and Cloudflare Worker delivery path. The current source tree contains the shared shell, authentication/session client, workspace and application registry, board services, global search, administration surfaces, notification integrations, and React host foundation.

The baseline deliberately separates source implementation from automated qualification, genuine signed-session interaction, responsive acceptance, and production-hosted acceptance. A merged change is not counted as hosted acceptance until the exact mainline revision has passed its deployment and hosted verification workflow.

### Current measured baseline

| Measure | Result |
|---|---:|
| Core capability domains | 10 |
| Acceptance gates per domain | 5 |
| Total weighted acceptance gates | 50 |
| Weight per gate | 2 percentage points |
| VERIFIED gates | 31 / 50 |
| IMPLEMENTED-UNVERIFIED gates | 19 / 50 |
| Strict verified acceptance | **62%** |
| Weighted delivery maturity | **81%** |

**Scoring rule**

- VERIFIED = 2 points per gate.
- IMPLEMENTED-UNVERIFIED = 1 point per gate.
- PENDING / BLOCKED = 0 points per gate.
- Each domain has equal weight (10%); each of its five gates is worth 2%.
- Strict verified acceptance counts only VERIFIED gates.
- Weighted delivery maturity includes half credit for implemented but not fully accepted gates.

The 80% figure is a transparent maturity score, not a claim that 80% of all possible product ideas have been delivered. The 50-gate denominator is the fixed main-CRM core scope defined below. Native application feature backlogs remain separately measured.

## 2. Scope boundary

### Included in the main CRM denominator

1. Authentication and session lifecycle as consumed by the CRM shell.
2. Workspace identity, selection, restoration and application registration.
3. Shared CRM shell, navigation, responsive layout and common controls.
4. Main CRM Dashboard and Overview.
5. Board catalog, board navigation, groups and lifecycle.
6. Board detail, items, columns, data operations and shared collaboration.
7. CRM Global Search, navigation and declared native-record adapter coverage.
8. Main-shell notifications and activity integration.
9. CRM settings, user/team administration and role-configuration interfaces.
10. Shared frontend services, React host integration, performance qualification, packaging and production delivery.

### Explicitly outside this denominator

- Internal business workflows and completion percentages of FuelTrack+, TradeLink, TimeTracker, Fund Tracker, IntraCom, WorkTracer, Inventory, Project Leads and the other registered applications. They retain their own application-specific milestone ledgers.
- Production database schema or permission redesign.
- New roles, access restrictions, RLS changes or authentication-policy expansion.
- New infrastructure or replacement of the existing Supabase/Cloudflare architecture.
- Model training, retraining, fine-tuning, gradient descent, backpropagation or model-parameter updates.

The CRM application registry, shared navigation and cross-application search/notification integration remain in scope even when the target business records belong to an integrated application.

## 3. Current application registry

The current ownership manifest contains **20 registered Work Management applications**: 12 board-backed modules and 8 auxiliary applications. The live navigation presents 19 separate entries because Toolbox Issues is intentionally represented through its TalkBox dependency rather than a second visible navigation entry.

### Board-backed registrations (12)

| Application key | Registered application |
|---|---|
| `fueltrans` | FuelTrans Support Portal |
| `tools` | Tool Traceability |
| `toolbox` | Toolbox Issues (represented through TalkBox navigation) |
| `frt` | Fund Tracker |
| `fueltrack` | FuelTrack+ |
| `tradelink` | TradeLink |
| `timetracker` | TimeTracker |
| `orders` | Order Intake |
| `evaluation` | Employee Evaluation |
| `charter` | Charter Navigator |
| `aims` | APS AIMS |
| `materials` | Material Sourcing |

### Auxiliary registrations (8)

| Application key | Registered application |
|---|---|
| `inventory` | WASS/PSTI Inventory |
| `intracom` | IntraCom Portal |
| `fm1-ticketing` | FM1 Ticketing |
| `paseo-de-lomboy` | Paseo de Lomboy |
| `talkbox` | TalkBox |
| `chatroom` | Chatroom |
| `daily-department-activity` | WorkTracer Portal |
| `project-leads` | Project Leads Pre-Design Engineering |

The prior 18-entry inventory is a historical snapshot and must not be used as the current application-registration count. DDA is release-enabled and Project Leads registration/lifecycle flags are enabled in the current source.

**Authoritative source:** `frontend/workspace-application-ownership.js`, `frontend/dda-release.js`, and `frontend/apps/ProjectLeads/registration.js`.

## 4. Main CRM route and component inventory

### Core CRM routes

| Route family | Purpose |
|---|---|
| `#/overview` | Main CRM Overview |
| `#/boards` | Board catalog |
| `#/boards/:boardId` | Board workspace |
| `#/boards/:boardId/items` | Board item presentation |
| `#/boards/:boardId/native/:module/:recordId` | Native board-backed record detail |
| `#/settings` | CRM settings |
| `#/security` | Existing security settings surface (preserved; no expansion in this scope) |
| `#/role-configuration` | Existing role configuration surface |
| `#/user-role-management` | User Role Management |
| `#/foundation` | Platform foundation |
| `#/acceptance` | Acceptance and operational evidence |
| `#/login`, `#/register` | Authentication entry |
| `#/forgot-password`, `#/reset-password` | Existing password recovery |
| `#/invitations/accept` | Workspace invitation acceptance |

Integrated application routes are resolved through the existing ownership and routing manifests. They are catalogued above but their internal screens are not counted as main CRM core gates.

### Shared UI and presentation components

- `frontend/application-shell-dom.js` — shell DOM lifecycle and reconciliation.
- `frontend/shell-navigation.js` and `frontend/workspace-ui.js` — navigation and workspace presentation.
- `frontend/overview-visuals.js`, `frontend/overview-experience.css` — Overview presentation.
- `frontend/board/` — shared board models, services and presentation.
- `frontend/global-search.js`, `frontend/global-search.css`, `frontend/search-experience.js` — Global Search and search controls.
- `frontend/settings-experience.css`, `frontend/settings-visuals.js` — settings presentation.
- `frontend/user-role-management.js`, `frontend/role-configuration-ui.js`, `frontend/teams/` — administration interfaces.
- `frontend/profile-avatar.js`, `frontend/profile-avatar-client.js` — profile image presentation and signed Storage access.
- `frontend/react/host/mount-react-host.js` — reusable React host lifecycle.

### Shared services and integrations

| Responsibility | Existing implementation |
|---|---|
| Authentication and session | `frontend/session.js` — existing AuthClient |
| Signed API/RPC access | `frontend/data.js` — existing DomainApi |
| Workspace identity and lifecycle | `frontend/workspace-identity.js`, `frontend/workspace-preference.js`, `frontend/workspace-lifecycle-client.js` |
| Application ownership and routes | `frontend/workspace-application-ownership.js`, `frontend/workspace-application-routing.js` |
| Cross-tab and Realtime invalidation | `frontend/platform-sync.js` and existing board cache channels |
| Board data and navigation | `frontend/board/` |
| Global Search registry | `frontend/global-search-adapters.js`, `frontend/global-search-native-apps.js` |
| Backend services | Existing Supabase Auth, PostgREST/RPC, Realtime and Storage |
| Build and deployment | Existing Vite/package scripts, `scripts/package-cloudflare-assets.mjs`, `wrangler.jsonc`, GitHub Actions and Cloudflare Worker `apsyntracrm` |

No parallel Auth client, DomainApi, route dispatcher, workspace store or database repository is part of this baseline.

## 5. Weighted acceptance ledger

**Gate definitions**

- **M1 — Implementation/contracts:** source and existing API/route contracts are present.
- **M2 — Automated qualification:** relevant regression and contract tests pass.
- **M3 — Signed interaction:** a genuine signed-session interaction has been exercised.
- **M4 — Responsive/accessibility:** the scoped interface has responsive and accessibility acceptance.
- **M5 — Hosted/persistence:** the exact deployed production behavior or persistence has been verified.

Status: **V** = VERIFIED; **P** = IMPLEMENTED-UNVERIFIED.

| Domain (10% each) | M1 | M2 | M3 | M4 | M5 | Domain score |
|---|---:|---:|---:|---:|---:|---:|
| 1. Authentication and session lifecycle | V | V | V | P | V | 9/10 |
| 2. Workspace identity and application registry | V | V | V | V | P | 9/10 |
| 3. Shared shell and navigation | V | V | V | V | V | 10/10 |
| 4. Dashboard and Overview | V | V | P | P | P | 7/10 |
| 5. Board catalog, groups and lifecycle | V | V | P | P | P | 7/10 |
| 6. Board detail, items, columns and collaboration | V | V | V | P | V | 9/10 |
| 7. Global Search and discovery | V | V | V | P | V | 9/10 |
| 8. Notifications and activity integration | P | P | P | P | P | 5/10 |
| 9. Settings, teams and role-configuration interfaces | V | V | P | P | P | 7/10 |
| 10. Shared services, performance and release | V | V | P | V | V | 9/10 |
| **Total** | **30 VERIFIED gates** |  |  |  | **20 partial gates** | **80/100** |

The table yields 31 fully verified gates (62 strict acceptance points) and 19 implemented-but-not-fully-accepted gates (19 maturity points). No partial gate is presented as a completed hosted acceptance.

### Evidence and qualifications

1. **Authentication/session:** `CP-CRM-SESSION-01A` records completed implementation, regression, isolated Chromium recovery and production signed-session refresh. Mobile-specific authentication flow acceptance is not included in this baseline.
2. **Workspace:** current ownership/routing source and workspace B2/B3 signed and deployed acceptance workflows establish the workspace contracts. The current signed browser session confirms the Work Management context; cross-device persistence was not re-run in this execution.
3. **Shared shell:** PR #1204 delivered the responsive shell correction. Its 48/48 responsive preview scenarios and production asset verification passed; the latest mainline frontend workflow also verified the shared responsive shell against the deployed Worker.
4. **Dashboard/Overview:** source, Overview tests and the React TimeTracker Overview migration are present. This is not equivalent to a fresh signed, four-viewport acceptance of every main Dashboard widget.
5. **Board catalog:** source, board catalog/count/pagination tests and PostgreSQL 17 contract checks are present. The signed browser session showed the live catalog context, but this execution did not perform a new end-to-end board-list mutation or mobile catalog acceptance.
6. **Board operations:** CP-A12.1 records genuine signed acceptance across 12 boards (12/12), 24 successful HTTP 204 conditional writes and 12 expected HTTP 409 stale-write conflicts. The separate responsive presentation gate remains partial.
7. **Global Search:** the signed production acceptance recorded `⌘K` palette opening, module/board and remote-record results, keyboard selection, record navigation, Escape handling and focus restoration. Current source has 15 native adapters, covering the 12 board-backed modules plus FM1 and the Toolbox/TalkBox dependency. The historic Global Search document predates this expanded adapter source and should be reconciled rather than used as a current adapter count.
8. **Notifications/activity:** notification capabilities exist in separate application surfaces. The main-shell notification control is currently wired to the TimeTracker notification RPC; Order Intake, FRT, IntraCom and Chatroom retain their own notification or mention paths. A single CRM-wide aggregated inbox and its unified read-state acceptance have not been established.
9. **Administration/settings:** source and automated suites exist for settings, teams, role configuration and User Role Management. A fresh signed hosted CRUD and responsive matrix for all these screens was not part of this execution.
10. **Shared services/performance/release:** the current mainline validation and production Worker delivery passed on the preceding main revision. CP-CRM-PERF-01B signed baseline passed; CP-CRM-PERF-01A sustained signed workload remains in progress. The avatar improvement has merged to the current main head, but its new mainline deploy/hosted verification is still running.

## 6. Current mainline and production evidence

### Previous verified production revision before avatar integration

- Commit: [`670667fe21e89a34cedcfdfaa74f64ccc40b647e`](https://github.com/wass-psti/APSYNTRACRM/commit/670667fe21e89a34cedcfdfaa74f64ccc40b647e)
- Workflow: [APSYNTRA CRM Frontend Validation #48552385803](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48552385803)
- Result: successful frontend validation, deployment to the existing Cloudflare Worker, exact hosted asset verification, responsive shell and hosted runtime checks.

### Latest mainline change

- PR #1250 — [Avatar hydration request deduplication](https://github.com/wass-psti/APSYNTRACRM/pull/1250)
- Merge commit: [`4184616ee527e4073852384ca4a4201956963929`](https://github.com/wass-psti/APSYNTRACRM/commit/4184616ee527e4073852384ca4a4201956963929)
- PR-head qualification: [workflow #48208067595](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48208067595) — eight jobs succeeded; Supabase Preview was skipped.
- Mainline workflow for avatar merge commit `4184616ee527e4073852384ca4a4201956963929`: [workflow #48556038522](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48556038522) — frontend and disposable acceptance passed, but deployment steps 40–48 were **SKIPPED**. This run did not deploy the avatar change.

### Latest verified code-bearing production revision
- Commit: [`ea753aa0e1690f0ee806f4fb23ae185e8a82577c`](https://github.com/wass-psti/APSYNTRACRM/commit/ea753aa0e1690f0ee806f4fb23ae185e8a82577c), which includes PR #1250 and the later PR #1364 TimeTracker application change (outside this CRM-core scope).
- Workflow: [APSYNTRA CRM Frontend Validation #48556867076](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48556867076) — **SUCCESS**.
- Production Worker version: `e0112a7b-5fb4-4738-add2-0810834bdd34`.
- Deployment, exact hosted asset verification and hosted runtime checks (steps 40–46) succeeded. The live responsive matrix emitted `CP_CRM_FE_RESP_01A1_LIVE_WORKER_MATRIX_PASS`.
- Current repository `main` head at this evidence cut: [`cf40e204293535fad284e366255c8e960ce4eabf`](https://github.com/wass-psti/APSYNTRACRM/commit/cf40e204293535fad284e366255c8e960ce4eabf), the documentation-only merge of PR #1369.
- The intervening code-bearing repository commit [`e5b0bf0fedb1edd4079fe109bcc4dde1cab09f28`](https://github.com/wass-psti/APSYNTRACRM/commit/e5b0bf0fedb1edd4079fe109bcc4dde1cab09f28) is PR #1367, a Project Leads database-migration candidate. Its changed files are documentation, Supabase baseline/manifest files and the candidate SQL migration; it does not change CRM frontend runtime files.
- The migration-related mainline validation [workflow #48559168470](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48559168470) is separate from this CRM-core scope. The verified Worker version `e0112a7b-5fb4-4738-add2-0810834bdd34` remains the latest deployed frontend runtime for the main CRM core.
- Disposition: **PR #1250 MERGED / MAINLINE-QUALIFIED / PRODUCTION-DEPLOYED as part of revision `ea753aa`**.

### Additional retained evidence

- [CP-CRM-FE-RESP-01A](https://github.com/wass-psti/APSYNTRACRM/blob/670667fe21e89a34cedcfdfaa74f64ccc40b647e/docs/CP-CRM-FE-RESP-01A.md) — responsive shell correction and preview matrix.
- [CP-CRM-SESSION-01A](https://github.com/wass-psti/APSYNTRACRM/blob/670667fe21e89a34cedcfdfaa74f64ccc40b647e/docs/CP-CRM-SESSION-01A.md) — auth recovery and signed-session acceptance.
- [CP-A12 Board Foundation baseline](https://github.com/wass-psti/APSYNTRACRM/blob/670667fe21e89a34cedcfdfaa74f64ccc40b647e/docs/CP-A12-BOARD-FOUNDATION-BASELINE.md) — 12-board signed CRUD/CAS acceptance.
- [CP-CRM Global Search baseline](https://github.com/wass-psti/APSYNTRACRM/blob/670667fe21e89a34cedcfdfaa74f64ccc40b647e/docs/CP-CRM-GLOBAL-SEARCH-01.md) — signed production search acceptance; adapter count requires reconciliation against current source.
- [CP-CRM-PERF-01B](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48556867170) — latest signed application baseline passed.
- [CP-CRM-PERF-01A](https://github.com/wass-psti/APSYNTRACRM/actions/runs/48556866700) — latest signed runtime/sustained workload still in progress at the evidence cut.

## 7. Independent implementation candidates

These are separate main-CRM work packages. They must receive separate feature branches, focused tests and separate PRs. They are not merged merely because they appear in this ledger.

### Candidate A — CP-CRM-NOTIFICATIONS-01A: Unified CRM notification inbox

**Verified gap:** the main-shell notification surface currently reads TimeTracker notifications; other application notification and mention sources remain separate.

**Proposed scope**
- Establish a small shared notification projection over existing signed notification sources.
- Integrate existing TimeTracker, IntraCom, Chatroom, Order Intake, FRT and board activity sources where their current contracts permit.
- Preserve each source's existing read/acknowledgement contract.
- Provide source labels, unread counts, filters, deep links and empty/error states in the CRM shell.
- Avoid new database schema or a new permission model unless an existing contract proves insufficient.

**Measurable acceptance**
- Each included source has a contract test and source-specific fixture.
- Duplicate notifications are reconciled by stable source identity.
- Read/unread changes persist through the existing source API.
- At least two independent signed accounts verify delivery and read-state behavior where applicable.
- Desktop, tablet and mobile inbox acceptance passes.
- Exact Worker deployment and hosted acceptance pass.

### Candidate B — CP-CRM-GLOBAL-SEARCH-03A: Auxiliary application search coverage

**Verified baseline:** 15 adapters are present; the 12 board-backed modules are covered. Six auxiliary applications do not currently have dedicated native-record adapters: WorkTracer Portal, Project Leads, WASS/PSTI Inventory, IntraCom Portal, Paseo de Lomboy and Chatroom.

This is a proposed coverage expansion, not a claim that the existing board-backed search implementation is defective.

**Proposed independent PR batches**
1. Collaboration records — Chatroom and, after its native activation state is confirmed, IntraCom.
2. Work and project records — WorkTracer Portal and Project Leads.
3. Operational records — Inventory and Paseo de Lomboy.

**Measurable acceptance**
- Use existing signed read contracts only.
- Each adapter has bounded results, workspace scoping, stable record identity, safe excerpts and a valid destination.
- Detail navigation opens the correct record without changing the existing application API.
- Failure of one adapter does not suppress other search results.
- Tests cover empty, duplicate, stale, unavailable and signed-context-changed cases.
- Registry capacity and latency are measured before expanding the current 20-adapter cap.
- No new role, permission, table or RPC is added merely to support the UI.

### Candidate C — CP-CRM-CORE-UI-ACCEPTANCE-01A: Dashboard and board-catalog hosted matrix

**Verified gap:** source and regression coverage exist, but this baseline does not contain fresh signed hosted interaction evidence for every Dashboard widget and board-catalog state across desktop, tablet and mobile.

**Measurable acceptance**
- Main Dashboard and board catalog each have a defined interaction matrix.
- Desktop, tablet portrait, tablet landscape and mobile pass.
- Search, filter, navigation, empty state, refresh, pagination and error recovery are exercised.
- No horizontal overflow, console errors or failed required requests.
- Read-only acceptance is used unless a specific CRUD operation is part of the approved test.
- Hosted evidence references the exact deployed Worker revision.

### Candidate D — CP-DB-CPU-18G production observation

PR #1250 is already merged and included in the verified production revision `ea753aa`. Its remaining acceptance is measurement of the actual Storage request reduction, not another implementation PR.

**Measurable acceptance**
- Compare duplicate signed-URL requests per stable avatar path against the documented pre-change workload.
- Verify repeated renders reuse the loaded image.
- Confirm changed avatar paths load correctly and stale responses do not replace newer images.
- Report actual Storage request reduction; do not claim a fixed PostgreSQL CPU reduction without measured evidence.

## 8. Existing PR reconciliation

- PR #1250 was independently qualified and merged as described above.
- The older icon-consolidation PRs #1112 and #1114 are duplicate/stale proposals with substantially outdated bases. They are not treated as independently qualified CRM-core changes and were not merged.
- Other open PRs that implement individual native application features remain outside this main-CRM core scope unless they change a shared CRM-owned service or shell contract.

Do not create empty or speculative PRs merely to increase PR count. Each new PR must contain an independently useful implementation, tests and a measurable acceptance boundary.

## 9. Parallel implementation and merge policy

- Independent CRM-core features use separate branches and PRs.
- Shared files and registry insertion points are reconciled before integration.
- Each PR must pass its focused tests and applicable frontend/regression workflows.
- Multiple qualified PRs are merged into public `main` in a coordinated integration window.
- After each merge, refresh the remaining branch base and rerun affected checks against the resulting integration state.
- Production deployment and hosted acceptance are verified against exact revisions; merge success alone is not release acceptance.
- Preserve the existing serialized release/deployment behavior. Do not launch overlapping production changes.
- Production database activation remains outside this milestone and requires its applicable explicit approval.

## 10. Recommended execution order

1. Finish current mainline workflow #48556038522 and verify the avatar change on the deployed Worker.
2. Start CP-CRM-NOTIFICATIONS-01A with the source adapters and shared read model.
3. Start CP-CRM-GLOBAL-SEARCH-03A in independent application-domain PRs.
4. Run CP-CRM-CORE-UI-ACCEPTANCE-01A against the current production Worker.
5. Reconcile the 50-gate ledger after each accepted batch; do not change the denominator to make progress appear higher.

## 11. Non-regression requirements

- Preserve the existing AuthClient, DomainApi, Supabase project and Cloudflare Worker.
- Preserve current workspace identity, application ownership, routes and session behavior.
- Preserve existing RPC names, arguments, response contracts and data ownership.
- No production database migration or activation in this scope.
- No unnecessary security/authorization restrictions or role changes.
- No new dependencies or architecture rewrite without a demonstrated need.
- No gradient descent, backpropagation, training, retraining, fine-tuning or parameter-update mechanisms.

**Disposition:** CP-CRM-CORE-SCOPE-01A establishes the main-CRM core denominator and evidence baseline. The weighted delivery maturity is 81%; strict verified acceptance is 62%. Avatar PR #1250 is merged and deployed as part of code-bearing revision `ea753aa` (Worker version `e0112a7b-5fb4-4738-add2-0810834bdd34`). The current main head `551d` is a documentation-only merge; the remaining sustained performance measurement is tracked by workflow #48556866700.
