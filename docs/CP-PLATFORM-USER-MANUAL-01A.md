# CP-PLATFORM-USER-MANUAL-01A — Unified Cross-Application User Manual

## Current candidate

- Pull request: [#1534](https://github.com/wass-psti/APSYNTRACRM/pull/1534)
- Qualification branch: `cp-platform-user-manual-01a-foundation`
- Reconciled base: `main` at `232caa480ea98a5086bd172aec8ec2932e8e51df` (includes PR #1536 Material Sourcing UI Redesign)
- Deployment: the manual itself is not yet deployed; no manual-related production changes have been made.

## Architecture and implementation

The shared entry point is injected into the existing CRM top bar by the current shell navigation lifecycle. The modal uses the existing CRM React host, TypeScript, shadcn-style controls, Tailwind CSS and Lucide. The directory is derived from the current rendered workspace navigation, and route identifiers use the canonical application registry with a normalized route fallback for future apps.

The content catalog is `frontend/apps/CrmShell/ui/manual-catalog.ts`. It provides case-insensitive cross-application search, application filtering, prerequisites, ordered steps, expected outcomes, troubleshooting and source evidence. The guided step reader is part of `UserManual.tsx`. Existing Fund Tracker, TradeLink and Employee Evaluation manuals remain authoritative and are linked, not replaced.

No new runtime dependency, database table, migration, API, role, RLS rule, authentication flow or workspace setting is introduced by this User Manual PR.

## Registry reconciliation

The current source configuration contains 20 registered application records: 12 board-backed modules and 8 auxiliary registrations (including DDA/WorkTracer and Project Leads). The observed signed-in Work Management navigation displayed 18 user-facing apps. Toolbox Issues is an internal board dependency used by TalkBox and is not a separate visible app. Project Leads is registered and enabled in source but was not exposed in the observed signed-in navigation projection. Neither hidden entry is exposed by the manual directory.

The 18 visible applications receive dynamic navigation starter guides. Source-backed detailed articles cover TimeTracker clock/leave/attendance/OT; Fund Tracker request search; FuelTrack+ requests/approvals/LightFuels/activity; TradeLink manual entry; Paseo booking; Chatroom conversations/groups; FuelTrans ticketing/queue/analytics/shift/stations; TalkBox issues/meetings; Tool Traceability requests/catalog/history; Order Intake PO creation/workflow; Employee Evaluation manual; WorkTracer tasks/insights/setup; IntraCom discussions/notifications/workspaces/toolbox/reports; Inventory movements/transfers/purchasing/reports; and Material Sourcing register/request/import/batch workflows.

See:
- `docs/user-manual/README.md` — architecture, content standards and maintenance.
- `docs/user-manual/coverage-ledger.md` — 20 registered / 18 visible reconciliation, application feature inventory, source references and acceptance gaps.
- `docs/user-manual/maintenance-ledger.md` — initial application maintenance record, update triggers and evidence-backed status vocabulary.

## Material Sourcing Requestor register creation

The reconciled mainline includes the signed Requestor register-creation capability and the newer PR #1536 Material Sourcing presentation. The manual was rechecked against the updated navigation, Release Queue, register and Add Material form. Production Supabase records migration `20261214042825_cp_ms_register_requestor_create`. The associated atomic creation, sourcing security, mainline role and disposable lifecycle acceptance workflows passed on main revision `173f627cce141ea2b141fa01468358ae31465ebc`.

The manual documents the Requestor-specific ordinary-field form and idempotent receipt. It explicitly excludes pricing/vendor fields and does not imply Admin, commercial-edit, bulk-import or batch-operation privileges. Dedicated signed browser acceptance through the live Requestor account remains pending.

## Known feature limitations recorded in the manual

- FM1's source contract reports `AWAITING_ACCEPTANCE`; the guide documents navigation only.
- Paseo's payment flow is conditional on its configured guest submission service. If payment is unavailable, the page states that no payment request was issued. The guide explicitly tells users not to transfer funds.
- Inventory financial valuation is not implemented; some transaction/purchasing views can report unavailable when their native service data is absent.
- Board-backed Charter Navigator and APS AIMS use shared board UI; board-specific columns are not inferred.
- Hidden application registrations are not surfaced as manual options unless they appear in the current navigation.

## Qualification strategy

The main frontend workflow includes:
1. Unit tests for catalog completeness, hidden-app exclusion, search, application scope, source evidence and existing manual deep links.
2. A synthetic Playwright browser test for entry-point injection, current application context, navigation sections, search, guided steps, existing Fund Tracker/TradeLink/Employee Evaluation manual links, future route fallback, focus restoration, workspace-change dismissal, and preservation of the underlying application content.
3. Eight responsive presentations (320, 390, 768 and 1440 px in light and dark themes).
4. Sanitized synthetic light-desktop and dark-mobile screenshots retained as a 30-day GitHub Actions artifact.
5. Existing full frontend, React host, Cloudflare packaging and browser regressions.

No production data or live customer/employee details are used in screenshots.

## Acceptance status

- Architecture and implementation: **IMPLEMENTED**.
- Registry and application coverage reconciliation: **IMPLEMENTED**.
- Catalog and synthetic browser tests: **IMPLEMENTED; latest full qualification passed**.
- Full feature-by-feature documentation across all applications: **PARTIAL**; navigation starters are not equivalent to complete workflow manuals.
- Production merge and Worker deployment: **PENDING**.
- Signed hosted production acceptance of the User Manual: **PENDING**.

Do not merge or certify the platform-wide manual until the latest full validation run passes, the exact main revision is verified, the production Worker is reconciled, and hosted acceptance is recorded.
