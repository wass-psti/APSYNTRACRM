# CP-CRM-FE-MOD-01G — Frontend modernization closeout and migration standard

Audit anchor: `cea319c1c959ddd2bad1e6f9b0d2ad2b71fa36e7` (public main, 2026-12-07).
Production reference: [workflow 47783663320](https://github.com/wass-psti/APSYNTRACRM/actions/runs/47783663320), Worker version `3131219c-6038-4814-a37a-1b07331ffae5`.
This is an additive, documentation-only standard. It supplements [01A inventory](CP-CRM-FE-MOD-01A-APPLICATION-INVENTORY.md), [design tokens](CP-CRM-FE-MOD-01A-DESIGN-TOKENS.md), [host contract](CP-CRM-FE-MOD-01A-REACT-HOST-CONTRACT.md), [01B runtime](CP-CRM-FE-MOD-01B.md), and [native application standard](APSYNTRA-STANDALONE-APPLICATION-STANDARD.md). Existing functional contracts take precedence. Do not reinterpret this document as an authorization, dependency, deployment or architecture change.

## 1. M1 — Current architecture inventory

The complete recursive Git tree returned 4,439 entries (including directories), not truncated. At the anchor, `frontend/app.js` is 1,013,094 bytes / 17,415 newline-split lines. Its route/state/controller responsibilities are a migration constraint, not an instruction to rewrite it. There are 685 files matching frontend/tests/**/*.test.{js,mjs,ts}, 270 scripts/**/*.mjs and 165 workflow entries. Counts are source inventory, not executed test counts.

The ownership manifest contains 12 board-backed registrations and seven auxiliaries (DDA enabled, Chatroom added since 01A). Registered entries are not a guarantee that every user sees every entry. Sources: [ownership](../frontend/workspace-application-ownership.js), [routing](../frontend/workspace-application-routing.js), [DDA flag](../frontend/dda-release.js).

| Registry entry | Existing boundary | Direction |
| --- | --- | --- |
| FuelTrans | frontend/fueltrans/ and fueltrans-* | Candidate |
| Tool Traceability | frontend/apps/ToolTraceability/ and tool-traceability-* | Candidate |
| Toolbox Issues | frontend/board/; TalkBox dependency | Shared board, defer |
| Fund Tracker | frontend/apps/FundTracker/ and frt-* | Candidate |
| FuelTrack+ | frontend/apps/FuelTrack/ and fueltrack-v3-* | Candidate |
| TradeLink | frontend/apps/TradeLink/, frontend/tradelink/, tradelink-* | Candidate |
| TimeTracker | frontend/apps/TimeTracker/ and time-tracker-* | Certified hybrid; retain |
| Order Intake | frontend/order-intake-* | Candidate |
| Employee Evaluation | frontend/apps/EmployeeEvaluation/ | Candidate |
| Charter Navigator | frontend/board/ | Shared board, defer |
| APS AIMS | frontend/board/ | Shared board, defer |
| Material Sourcing | frontend/apps/MaterialSourcing/, material-sourcing-* | Candidate; separate integration stays independent |
| Inventory | packages/wass-psti-inventory/ and inventory-host.js | Existing React/Next build; retain |
| IntraCom | frontend/apps/Intracom/ and intracom-host.js | Existing React; retain |
| FM1 Ticketing | frontend/fm1/ | Candidate |
| Paseo de Lomboy | frontend/apps/Paseo/source/ | Existing independent React build; retain |
| TalkBox | frontend/talkbox-* | Candidate, retain Toolbox board |
| WorkTracer Portal (DDA) | frontend/apps/DailyDepartmentActivity/ and dda-native-host.js | Candidate |
| Chatroom | frontend/apps/Chatroom/ and chatroom-host.js | Existing React; retain |

Root package: React/React DOM 19.3.1, auth-js 2.119.2, pdfmake 0.3.14; TypeScript 5.9.3, Vite, ESLint, Prettier, Playwright and axe-core are existing development tools. See [package](../package.json). Do not unify independent runtime versions or build systems merely for consistency.

## 2. M2–M3 — Reuse and component contracts

| Existing source | Verified reusable contract | Usage boundary |
| --- | --- | --- |
| [create-react-host-adapter](../frontend/react/host/create-react-host-adapter.js) | ready, update(nextProps), dispose(); updates merge props, no update after disposal | React root lifecycle only |
| [mount-react-host](../frontend/react/host/mount-react-host.js) | Production React adapter | Independent bundles may include their own runtime |
| [mount-crm-react-host](../frontend/react/host/mount-crm-react-host.ts) | mountCrmReactHost(container, Component, runtime, props) | Wrap existing runtime, do not own routes |
| [crm-runtime](../frontend/react/platform/crm-runtime.ts) | createCrmRuntime({auth,api,workspace}); useCrmAuth/Api/Workspace; optional runtime hook | Supplied references, no new network or subscriptions |
| [dropdown-manager](../frontend/dropdown-manager.js) | registerDropdownTrigger, registerOpenDropdown, getOpenDropdownDismiss, getOpenDropdownCount | Existing DOM dropdown ownership |
| [foreground-overlay](../frontend/foreground-overlay.js) | calculateMenuPlacement, calculateActionMenuPlacement, calculateSelectMenuPlacement, showForegroundPopover | Existing placement and dismissal behavior |
| [lucide-icons](../frontend/lucide-icons.js) | LUCIDE_ICON_NAMES, lucideNodes, lucideMarkup | Use supported semantic names; decorative icons hidden, labelled controls |
| [platform-sync](../frontend/platform-sync.js) | existing scoped invalidation, in-flight/queued synchronization | Preserve signed authoritative rereads |
| [application-loading](../frontend/application-loading.js) | existing loading presentation | Reuse rather than add parallel global loader |
| [application-role-tabs](../frontend/application-role-tabs.js) | existing app-local role presentation | No new role semantics |

Concrete duplication: the Material Sourcing request-lifecycle renderer and Order Intake renderer each implement the same five-character HTML escaping map (&, <, >, double and single quotes). See [request lifecycle](../frontend/apps/MaterialSourcing/request-lifecycle-ui.js) and [Order Intake UI](../frontend/order-intake-ui.js). React text escaping can remove this duplication in migrated text nodes; retain existing escaping for legacy HTML/attributes. Do not mass replace helpers without context-specific regression coverage.

Repeated outer host scope checks are not proven unnecessary duplication: application-specific asynchronous readiness, signed identity, route and workspace disposal are intentional. Reuse shared root adapter rather than extracting a generic outer lifecycle prematurely. Domain-specific grids, financial forms, GPS, attendance, custody, request and approval workflows remain application-owned. A reusable table/dialog component requires two concrete compatible consumers and tests before extraction; no speculative component package in 01G.

## 3. M4 — Design system

Existing light source [soft-minimalist.css](../frontend/soft-minimalist.css) declares 39 distinct --sm-* tokens; dark source [dark-simplified-system.css](../frontend/dark-simplified-system.css) defines --x-* palette and overrides semantic tokens. Ordered [style manifest](../scripts/priority5-style-manifest.mjs) has 90 input CSS paths plus the generated bundle path. Preserve source ordering. Use existing --sm-bg, --sm-surface, --sm-ink, --sm-text, --sm-border, --sm-accent, semantic success/warning/danger, --sm-radius-control/card, and --sm-space-* values instead of inventing new palettes. Typography follows existing font and heading roles; do not change global fonts. Retain scoped CSS, reduced-motion behavior, focus visibility, labels, distinct Lucide icons, existing foreground overlays, and no horizontal document overflow. Verify both themes, actual computed contrast and native controls; do not assume token names guarantee contrast. This is a standard, not a claim that every existing app already has identical styling. No global reset, new styling framework or cascade changes.

## 4. M5 — File organization

Use the existing application directory or root module family. For a new migrated feature, organize ui/components for reusable UI within the application, ui/mount for the host, ui/styles.css for scoped styling, domain/model helpers for pure projections and existing clients for data access. Keep frontend/react for cross-app host/runtime utilities, frontend/tests for regression tests, scripts for browser/build harnesses and docs for evidence. Keep app.js as the existing route and delegated controller owner; introduce a small screen projection seam rather than moving unrelated handlers. Prefer ordinary functions, clear names, short modules and explicit state transitions. Existing import paths and independently packaged applications stay intact; no bulk directory relocation.

## 5. M6–M7 — Signed controllers and lifecycle

Use the existing [AuthClient](../frontend/session.js), [DomainApi](../frontend/data.js), application client and signed workspace context. Reuse action names, data attributes, named form fields, RPC arguments and response/error semantics. Do not add a client, duplicate token storage, a second router, permission checks, a write fallback, or direct component database access. React owns only its mounted descendants; native HTML fallback is a presentation fallback, not an alternate data or write path.

Reference [TimeTracker host](../frontend/time-tracker-react-host.js), [IntraCom host](../frontend/intracom-host.js) and [Chatroom host](../frontend/chatroom-host.js). Scope root reuse to matching container, user and workspace; dispose when scope is invalidated. Retain ready/update/dispose, discard stale async results, remove component-owned effects, subscriptions, timers, listeners and observers. Never use innerHTML over mounted React descendants. Preserve focus, drafts, selected rows, scroll and filters where the existing contract calls for it. Do not remove signed revalidation to optimize request counts. A fallback must not weaken existing behavior. Shared provider runtime is a snapshot, not a new authority.

## 6. M8 — Verification and acceptance standard

Use exact commit and deployment identities. Existing [primary workflow](../.github/workflows/apsyntra-frontend.yml), [TimeTracker integration](../.github/workflows/cp-tt-fm1-app-02.yml), [host tests](../frontend/tests/react-host-contract.test.mjs), [runtime tests](../frontend/tests/react-platform-context.test.js), [TimeTracker host tests](../frontend/tests/time-tracker-react-host.test.mjs), [dropdown tests](../frontend/tests/dropdown-manager.test.mjs), and [overlay tests](../frontend/tests/foreground-overlay.test.mjs) are reference infrastructure. Use existing npm scripts, strict typecheck for frontend/react, changed-source lint/format, deterministic CSS/bundle generation, focused unit/contract tests and relevant full regressions. Include isolated PostgreSQL tests when contracts are affected; no production writes for routine acceptance.

Per feature: inventory prior behavior; establish matching and denial cases; verify same results, row identity, totals, permissions, no extra unapproved RPCs and request/error behavior; test stale responses, repeated mount/update/disposal, keyboard/focus/labels, light/dark, 1440x900, 1024x768, 834x1112, 390x844, and embedded/standalone when applicable. Require 16 presentation combinations when both modes apply. Verify actual signed admin/ordinary-role UI where applicable, non-destructive by default; separately authorize any production record mutation. Retain CSV/PDF/round-trip parity when relevant. Compare paired rendering timings, ordered RPCs, heap/node/listener behavior with identical fixtures and disclose natural GC vs normalized comparisons. No training mechanisms. Distinguish fixture, CI, hosted and actual signed evidence. Do not infer unlimited leak freedom from bounded metrics.

Retained 01F evidence (prior operational certification, not rerun for 01G): 4,826 frontend tests passed, 2 skipped, 0 failed; 8/8 primary jobs; 716/716 current release assets; 192/192 screen checks across 16 combinations; 12/12 signed screen acceptance; paired benchmark 300 transitions including warmup, no material comparative regression. TimeTracker remains closed. No production regression rerun is justified for this documentation-only change.

## 7. M9 — Repeatable migration playbook

1. Freeze exact source/production baseline and inventory screens, actors, API contracts, events, state, exports and accepted exceptions.
2. Identify a bounded read-only screen and existing tests. Define parity with measurable counts/fields/filters and preserve existing write controllers.
3. Introduce a structured screen model from existing signed data, without adding RPCs. Keep native fallback and route.
4. Mount using the existing shared runtime and lifecycle adapter. Reuse design tokens and existing controls; keep business logic in existing modules.
5. Verify functional parity, role-sensitive presentation, state and lifecycle, responsive/accessibility, request and performance comparisons. Resolve only reproduced defects.
6. Integrate through established mainline CI; retain concurrent changes. Use the existing serialized Worker pipeline only when runtime source changes warrant deployment. Certify exact hosted asset fingerprints and genuine signed acceptance before closing.
7. Extend to the next workflow only after the previous feature is certified; stop when measurable value is exhausted.

## 8. M10 — Application prioritization

Reproducible footprint: count tracked .js/.jsx/.ts/.tsx/.mjs under the named application directory/root-prefix family, excluding generated, dist, node_modules, tests, fixtures, .next, .test and .spec paths. These are byte counts, not LOC or cyclomatic complexity. Shared app.js and board runtime are excluded from individual totals; no claim that bytes measure user traffic. Material Sourcing native: 28 files / 273,385 bytes; separate integrations/material-sourcing: 28 files / 167,841 bytes (not part of native migration). Generic frontend/board: 61 code files / 447,095 bytes. Other existing React apps are excluded from candidate ranking because they already have separate architecture.

Score = 3V + 2B + 2I + R - 2K; V improvement opportunity, B footprint burden, I estimated operational importance, R readiness of bounded migration, K change risk (each 1–5). B from code bytes: <=50k = 1; <=100k = 2; <=175k = 3; <=300k = 4; >300k = 5. V/I/R/K are explicitly engineering estimates, not usage analytics or quantitative risk probabilities; tie-break by readiness, then name. Rank is recommendation, not an instruction to migrate automatically.

| Rank | Candidate | Files | Bytes | V/B/I/R/K | Score | Rationale |
| ---: | --- | ---: | ---: | --- | ---: | --- |
| 1 | Material Sourcing | 28 | 273385 | 5/4/5/5/3 | 32 | Registry has an explicit native entry, projections, five-role capabilities and extensive existing contract tests; isolate table first. |
| 2 | FuelTrans | 45 | 375855 | 4/5/4/4/3 | 28 | Existing separated ticketing domain; retain workflow and client-managed memberships. |
| 3 | Fund Tracker | 40 | 325999 | 5/5/5/3/5 | 28 | High reuse potential, but company context, finance approvals, recipients and disbursement make a first migration risky. |
| 4 | TradeLink | 27 | 377352 | 5/5/5/3/5 | 28 | Document revisions, PDF, approvals, finance and 53 distinct matching switch labels in the shell. |
| 5 | Employee Evaluation | 31 | 197597 | 4/4/4/4/3 | 26 | Existing modular directory and scoring; retain period and framework semantics. |
| 6 | Order Intake | 22 | 128300 | 4/3/5/4/3 | 26 | Historical payloads, lifecycle, financial confirmation and PDF parity; good follow-on registry candidate. |
| 7 | FuelTrack+ | 17 | 166956 | 4/3/4/4/3 | 24 | Multiple dashboard and approval views; retain finance and receipt contracts. |
| 8 | FM1 Ticketing | 8 | 128148 | 3/3/4/4/3 | 21 | Existing modular foundation with dedicated regression; assess only after higher-value candidates. |
| 9 | Tool Traceability | 8 | 62770 | 3/2/4/5/3 | 20 | Small existing native shell; reservation and custody transactions remain authoritative. |
| 10 | WorkTracer Portal (DDA) | 8 | 85378 | 3/2/3/4/2 | 19 | Existing dedicated native host; limited duplication opportunity. |
| 11 | TalkBox | 6 | 52203 | 3/2/3/4/3 | 17 | Shares Toolbox Issues board dependency; do not create parallel issue data. |

Existing React/hybrid exclusions: TimeTracker (55 files/764397 bytes), IntraCom (14/200499), Chatroom (7/67591), Inventory (29/231675), Paseo (71/231633). These counts include the respective source family only. Toolbox Issues, Charter Navigator and APS AIMS share the generic board engine; assess that engine jointly, never as three copied apps. No live telemetry or user productivity measurements were collected.

## 9. Recommended next scope — CP-CRM-FE-MOD-02A

Material Sourcing native registry read-only migration foundation. It has an explicit [native entry](../frontend/apps/MaterialSourcing/native-entry.js), [native screen](../frontend/apps/MaterialSourcing/native-screen.js), existing [tracker projections](../frontend/material-sourcing-tracker.js), [capabilities](../frontend/apps/MaterialSourcing/feature-capabilities.js) and dedicated contract tests. The native renderer defines public/identity/operational column sets and existing mrh-native actions. Keep the separate React integration unchanged.

Acceptance gates:
- A1: inventory all registry columns, KPI counts, search/filter/sort, pagination where present, ordinary-only CSV, requestor/account name, stored currencies and five existing role projections. Record exact signed read/controller contracts.
- A2: introduce structured registry model; no extra RPC or data source, identical projected rows, counts, column visibility and manual/automatic pricing output.
- A3: mount registry presentation through shared host/runtime, preserve native fallback, canonical route and all existing actions. Do not migrate editors, procurement, quotation pricing, attachments, request lifecycle, batch/import, archive or writes in this first increment.
- A4: verify public/ordinary vs commercial-capable read presentation, five role fixtures, loading/empty/error, focus/scroll and 16 applicable presentations; preserve existing frontend/backend role decisions.
- A5: existing Material Sourcing unit/contract/CSV and integration regressions pass, no new dependencies/migrations, no production writes. Merge only through existing safeguards, certify exact Worker release and genuine signed read-only UI. Do not start A2 until A1 is reconciled.

## 10. M11–M12 — Delivery and closeout

01G changes only this Markdown standard. The primary workflow push path list contains specific docs, not this new path; production packaging excludes docs. Do not manually dispatch a deployment for documentation. Confirm exact diff, internal references, candidate ancestry, applicable repository checks and main integration; leave production source unchanged. Do not claim closure before integration is verified.

| Gate | Evidence |
| --- | --- |
| M1 | Complete tree and current 19-entry ownership inventory |
| M2 | Shared and domain responsibilities; concrete duplicate escaping example |
| M3 | Source-backed reusable contracts |
| M4 | Existing token/cascade/icon standard, not a new redesign |
| M5 | Additive organization standard |
| M6 | Signed controller compatibility rules |
| M7 | Actual host lifecycle contract |
| M8 | Reusable acceptance procedure with retained baseline |
| M9 | Seven-step migration playbook |
| M10 | Source-footprint and explicit judgment ranking, Material Sourcing 02A boundary |
| M11 | Documentation diff, references and applicable merge gates; runtime tests retained |
| M12 | Close only after public main contains the reviewed standard |

No changes to runtime, roles, credentials, backend, dependencies or training mechanisms are authorized or required by 01G.
