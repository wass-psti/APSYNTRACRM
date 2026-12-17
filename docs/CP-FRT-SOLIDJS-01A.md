# CP-FRT-SOLIDJS-01A — Fund Tracker SolidJS migration

## Objective

Move Fund Tracker presentation components from React to SolidJS without changing its financial domain, API contracts, database behavior, or approval rules.

## Implemented in this revision

- Replaced the Fund Tracker React presentation bundle with a SolidJS bundle.
- Converted the dashboard overview, request registry, approval cards, detail navigation, voucher navigation, and three-step wizard progress to Solid components.
- Migrated the User Manual view to SolidJS while retaining the native manual markup as the host fallback.
- Migrated the Executive Dashboard to SolidJS, reusing the shared status-distribution and liquidation-aging components while preserving signed aggregate semantics.
- Migrated OPEX Analytics to SolidJS, including six-month trends, category breakdown, signed liquidation aging, and the existing Risk-Aware Intercompany Matrix actions.
- Replaced Fund Tracker's React host adapter with a route-local Solid host using Solid store reconciliation and DOM rendering.
- Added an explicit Solid mount-readiness promise so the CRM host and packaged Worker acceptance can wait for the component lifecycle before interacting with the view.
- Reused the repository's Lucide SVG catalog; no second icon package was added.
- Kept the signed Fund Tracker controller, domain projections, API calls, approval decisions, liquidation services, accounting integration, attachment services, and database contracts unchanged.
- Added a dedicated Solid JSX TypeScript configuration and locked the Solid runtime and Vite integration versions.
- Updated the Cloudflare asset inventory and existing browser/CI contracts to build and verify the Solid bundle.

## Compatibility boundary

The CRM application shell and shared React packages remain in place for other applications. Fund Tracker no longer imports React or React DOM in its presentation bundle. Existing HTML-rendered finance detail, wizard form, voucher editor, and secondary view surfaces are still rendered by the legacy Fund Tracker controller and string-template modules in this first migration slice. They remain functional while their Solid component replacements are completed; this revision must not be described as the entire application migration.

## Preserved behavior

No SQL, Supabase migration, role, permission, financial authorization, amount threshold, approval transition, transfer persistence, liquidation deadline, accounting, voucher, or attachment contract is changed.

## Required acceptance

1. npm ci installs the committed lockfile.
2. npm run build:fund-tracker-solid creates the self-contained Solid bundle and stylesheet with no React/React DOM imports.
3. npm run typecheck:fund-tracker-solid passes.
4. Existing Fund Tracker domain, navigation, finance workflow, approval-card, attachment, and responsive browser tests pass.
5. Native controller and Solid presentation retain equivalent visible request rows, status labels, actions, and Finance/GM state.
6. The production asset packager includes the exact generated Solid JS/CSS files.

## Remaining migration work

Convert the wizard form, voucher/accounting editor, liquidation/attachment dialogs, and remaining company navigation into Solid components. Move view-local presentation state and event handling into Solid while keeping existing domain services and signed controller operations as the authoritative business layer. Remove the legacy string-rendering fallback only after those surfaces pass parity and responsive acceptance.
