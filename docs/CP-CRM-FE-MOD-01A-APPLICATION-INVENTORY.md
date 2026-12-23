# CP-CRM-FE-MOD-01A — Application and Shared-Module Inventory

**Baseline:** `main` at `eb1c42e7998abd4b2c77fe3f60e418fa00edc14c`  
**Workspace owner:** Work Management (`00000000-0000-4000-8000-000000000001`)

This inventory is derived from the current `BOARD_MODULES`, `WORK_MANAGEMENT_APPLICATIONS`, auxiliary application registration, route manifest, and repository tree. It records existing ownership and paths; it does not change which accounts can access an application.

## 1. Registered applications

The manifest contains 12 board-backed modules and six auxiliary applications, including DDA because `DDA_RELEASE_ENABLED` is currently `true`. There are 18 registered Work Management application entries.

| ID | Current navigation label | Canonical route | Kind | Existing board ID / dependency | Current source/build boundary |
|---|---|---|---|---|---|
| `fueltrans` | FuelTrans Support Portal | `#/fueltrans` | Native | `b520cefe-6abb-446a-abec-ae5589329a99` | `frontend/fueltrans/`, `frontend/fueltrans-native.js`, `frontend/fueltrans-lazy.js`, `frontend/fueltrans-application-route.js` |
| `tools` | Tool Traceability | `#/tool-traceability` | Native | `47df2cdc-503a-4a22-a35c-06f72be5c56b` | `frontend/apps/ToolTraceability/`, `frontend/tool-traceability-application.js`, `frontend/tool-traceability-host.js`, `frontend/tool-traceability-route.js` |
| `toolbox` | Toolbox Issues | `#/boards/e761b849-f144-4ad2-a418-af9e68b5cc58` | Board | `e761b849-f144-4ad2-a418-af9e68b5cc58` | Generic board runtime in `frontend/board/`; TalkBox uses this existing board dependency |
| `frt` | Fund Tracker | `#/fund-tracker` | Native | `f36da8fe-8d9d-4629-9938-12533cb3ca39` | `frontend/apps/FundTracker/`, `frontend/fund-tracker-application.js`, `frontend/fund-tracker-native.js`, `frontend/frt-*.js` |
| `fueltrack` | FuelTrack+ | `#/fueltrack` | Native | `7af78b3f-67bf-4600-9aa1-9006d19d486e` | `frontend/apps/FuelTrack/`, `frontend/fueltrack-v3-*.js` |
| `tradelink` | TradeLink | `#/tradelink` | Native | `264ca40d-6e4a-4e4f-97e6-3bd77c97cd88` | `frontend/apps/TradeLink/`, `frontend/tradelink/`, `frontend/tradelink-*.js` |
| `timetracker` | TimeTracker | `#/time-tracker` | Native | `46bf4ee7-368a-4c35-842c-8593ea1f6ac3` | `frontend/apps/TimeTracker/`, `frontend/time-tracker-*.js` |
| `orders` | Order Intake | `#/order-intake` | Native | `d045708b-6e36-4f0a-92fc-f0b8baf93de3` | `frontend/order-intake-*.js`, `frontend/order-intake-application.css` |
| `evaluation` | Employee Evaluation | `#/employee-evaluation` | Native | `d1593528-36a6-4644-82f9-58873d3c136b` | `frontend/apps/EmployeeEvaluation/`, `frontend/employee-evaluation-application.js`, `frontend/employee-evaluation-host.js`, `frontend/employee-evaluation-route.js` |
| `charter` | Charter Navigator | `#/boards/8219a2a9-be85-479e-af0c-e4a399495f58` | Board | `8219a2a9-be85-479e-af0c-e4a399495f58` | Generic board runtime in `frontend/board/` |
| `aims` | APS AIMS | `#/boards/991d8263-fc7d-49f0-9207-387edd51d299` | Board | `991d8263-fc7d-49f0-9207-387edd51d299` | Generic board runtime in `frontend/board/` |
| `materials` | Material Sourcing | `#/material-sourcing` | Native | `617c4c0f-e343-4b3b-8456-50d47dcbaf99` | `frontend/apps/MaterialSourcing/`, `frontend/material-sourcing-*.js`; `integrations/material-sourcing/` is a separate React 18 integration build |
| `inventory` | WASS/PSTI Inventory | `#/inventory` | Auxiliary | No board ID | `packages/wass-psti-inventory/`, `frontend/inventory-host.js`, `scripts/build-inventory-host.mjs` |
| `intracom` | IntraCom Portal | `#/intracom` | Auxiliary | No board ID | `frontend/apps/Intracom/`, `frontend/intracom-host.js`, `scripts/build-intracom-react-host.mjs` |
| `fm1-ticketing` | FM1 Ticketing | `#/fm1` | Auxiliary | No board ID | `frontend/fm1/`, `frontend/fm1-application.css` |
| `paseo-de-lomboy` | Paseo de Lomboy | `#/paseo` | Auxiliary | No board ID | `frontend/apps/Paseo/source/` plus the separately packaged `paseo/` output |
| `talkbox` | TalkBox | `#/talkbox` | Auxiliary | Depends on the existing `toolbox` module | `frontend/talkbox-application.js`, `frontend/talkbox-native.js`, `frontend/talkbox-ui.js`, and related TalkBox modules |
| `daily-department-activity` | WorkTracer Portal | `#/daily-department-activity` | Auxiliary | No board ID | `frontend/apps/DailyDepartmentActivity/`, `frontend/dda-native-host.js`, `frontend/dda-release.js` |

### Navigation compatibility notes

- `Toolbox Issues` remains a registered board module and dependency. The current navigation resolver deliberately suppresses its separate navigation entry because TalkBox is the user-facing issue-management entry. Do not delete the board registration or change the TalkBox dependency.
- Board-backed navigation entries continue to be reconciled against the signed workspace board catalog. Do not hard-code visibility from this inventory.
- Material Sourcing retains its existing `materialAccess`-dependent navigation behavior.
- DDA is included by the current release flag. That flag is release coordination metadata, not a new role or permission.
- All 18 entries remain owned by the existing Work Management workspace. The Main Workspace is not to be populated with these applications by this frontend modernization.

## 2. Shared interface route register

The main CRM retains hash-based routes. The following shared routes are present in the current main application source:

| Interface | Existing route |
|---|---|
| Overview | `#/overview` |
| Boards index | `#/boards` |
| Board detail | `#/boards/{boardId}` |
| Settings | `#/settings` |
| Security | `#/security` |
| User Role Management | `#/user-role-management` |
| Foundation | `#/foundation` |
| Acceptance | `#/acceptance` |
| Login | `#/login` |
| Registration route | `#/register` |
| Forgot password | `#/forgot-password` |
| Reset password | `#/reset-password` |
| Invitation acceptance | `#/invitations/accept` |

Existing nested/deep-link patterns include `#/fm1/ticket/{ticketId}`, `#/time-tracker/attendance/{recordId}`, and `#/time-tracker/overtime/{recordId}`.

Shared interface capabilities that do not each have a standalone route include the sidebar, workspace selector, account menu, application ordering, global search, board search, theme controls, notifications, dialogs, dropdowns, overlays, tables, and form controls.

The application route adapter must preserve the exact existing hash semantics, including browser back/forward and deep links. A React Router instance must not take ownership of the top-level CRM route in this checkpoint.

## 3. Workspace and navigation contracts

| Contract | Existing source | Compatibility rule |
|---|---|---|
| Work Management workspace identity | `frontend/workspace-identity.js` | Keep the canonical ID and identity resolver |
| Registered application ownership | `frontend/workspace-application-ownership.js` | Keep the 12 board IDs and auxiliary registrations |
| Route-to-application matching | `frontend/workspace-application-routing.js` | Preserve native routes and board route matching |
| Workspace preference | `frontend/workspace-preference.js` | Keep the existing account-specific preference and signed lifecycle restore |
| App ordering | `frontend/shell-navigation.js` | Preserve existing read/write contract and current ordering behavior |
| Cross-tab/Realtime updates | `frontend/platform-sync.js` | Keep events as invalidation hints followed by signed reads |

The route ownership helper is a presentation/navigation compatibility layer. Existing signed backend APIs remain authoritative for data operations. This checkpoint introduces no additional authorization rule.

## 4. Shared module inventory

Counts below are repository-tree counts at the baseline commit. They include tests and generated files where those exist.

| Area | Files | JavaScript | CSS | TypeScript | Purpose |
|---|---:|---:|---:|---:|---|
| `frontend/apps/` | 266 | 90 | 41 | 86 | Ten application source folders |
| `frontend/board/` | 72 | 61 | 0 | 0 | Shared board model, services, presentation |
| `frontend/auth/` | 8 | 7 | 1 | 0 | Auth behavior and UI helpers |
| `frontend/teams/` | 5 | 4 | 1 | 0 | Team interfaces |
| `frontend/organization/` | 1 | 1 | 0 | 0 | Organization module |
| `frontend/fm1/` | 9 | 8 | 0 | 0 | FM1 application modules |
| `frontend/fueltrans/` | 58 | 41 | 7 | 0 | FuelTrans domain/UI modules |
| `frontend/tradelink/` | 7 | 7 | 0 | 0 | TradeLink modules |
| `frontend/tests/` | 692 | 677 | 0 | 0 | 674 root `.test.mjs` files plus fixtures/helpers |
| `frontend/vendor/` | 2 | 2 | 0 | 0 | Pinned browser vendor modules |
| `integrations/material-sourcing/` | 78 | 11 | 1 | 27 | Separate React 18 integration |
| `packages/huly-supabase/` | 39 | 14 | 0 | 10 | TypeScript Node integration package |
| `packages/wass-psti-inventory/` | 31 | 2 | 1 | 17 | Separate Next.js/React Inventory application |

Additional shared root modules include `frontend/app.js`, `frontend/session.js`, `frontend/data.js`, `frontend/config.js`, `frontend/shell-navigation.js`, `frontend/application-shell-dom.js`, `frontend/workspace-*.js`, `frontend/native-client.js`, and `frontend/platform-sync.js`.

The feature source organization is intentionally mixed: some application folders contain canonical modules, while other application logic remains in root-level `frontend/*` modules. The existence of a folder does not imply that all implementation files have already been moved there. Do not perform mass relocation as part of React modernization.

## 5. React and TypeScript package boundaries

| Project | React | Build | TypeScript | Relevant existing libraries |
|---|---|---|---|---|
| Root CRM | 19.3.1 | Vite 8.3.8 | No root compiler/config | React, React DOM |
| Paseo | 19.3.1 resolved by lock | Vite 7.3.8 | 5.9.3 | React Router, TanStack Query, React Hook Form, Zod, Tailwind 4, Motion, Vitest, Testing Library |
| Inventory | 19.3.1 | Next.js 16.5.0 plus Vite native-host build | 5.9.3 | Tailwind 4, class-variance-authority, clsx, tailwind-merge |
| Material Sourcing integration | 18.3.1 | Vite 6.4.6 | 5.8.3 | Existing React UI and integration-specific dependencies |
| Huly Supabase | Not a React UI | Node package | 5.8.3 | Backend/integration types and tests |

Do not deduplicate or hoist these independent runtimes during CP-CRM-FE-MOD-01A. Material Sourcing's React 18 boundary is particularly important; it must not be mounted inside a React 19 root.

## 6. Migration inventory status

| Application/interface group | Current state | First modernization treatment |
|---|---|---|
| Main CRM shell and shared interfaces | Vanilla JavaScript | Keep as host until a later shell phase |
| Board infrastructure | Shared Vanilla JavaScript modules | Keep services and route contracts; migrate presentation incrementally |
| TimeTracker, Fund Tracker, FuelTrack+, TradeLink, Order Intake, Employee Evaluation | Primarily existing Vanilla JavaScript application modules | Migrate each application separately after shared foundation acceptance |
| Tool Traceability, FuelTrans, FM1, TalkBox, DDA | Existing native/legacy host lifecycle | Preserve host contracts; introduce React only per accepted module |
| IntraCom | Existing React 19 self-contained bundle | First reusable-host pilot; no workflow/backend change |
| Inventory | Independent Next.js/React application and generated native host | Keep its independent build and theme/lifecycle behavior |
| Paseo | Independent React/TypeScript Vite application | Keep its route and build boundary |
| Material Sourcing integration | Independent React 18/Vite application | Keep React 18 boundary pending separate compatibility decision |
| Charter Navigator and APS AIMS | Board-backed interfaces using shared board runtime | Keep board route/identity contracts |

This is a migration inventory, not an instruction to migrate all listed applications in one release.
