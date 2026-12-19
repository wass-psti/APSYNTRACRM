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

## CP-FRT-SOLIDJS-01A.3 — Register integration and deadline alerts

- Added URL-backed active/archive selection through the existing Fund Tracker route parser and href builder.
- Added a register-only company filter that remains independent of the requesting company used for new requests, metrics, vouchers, and PDFs.
- Connected archive presentation to the existing signed archive retrieval path. No new RPC, SQL migration, or financial data projection was introduced.
- Preserved each archived row's originating company code through the Solid restore action and native fallback so cross-company archive restoration targets the original company.
- Added SolidJS archive search and status filters, company-aware columns, and the existing restore action presentation.
- Added deadline-first alerts for signed overdue and due-soon aggregates plus the existing pending-liquidation count. The existing signed liquidation-aging panel remains below the charts; alert badges do not calculate or infer deadlines.
- Removed the obsolete Pending Liquidation banner and duplicate Notifications/Archive Storage toolbar entries from the register presentation while retaining the existing notification dialog handler and archive restore action.
- Updated the native fallback to expose the same active/archive and company filters, deadline alert, and aging placement until Solid parity is accepted.
- Updated host/module cache versions for the controller, archive renderer, wizard progress, voucher navigation, and Solid stylesheet.
- Added route/model, native fallback, Solid presentation, browser parity, and due-soon-only alert regression coverage.


## Compatibility boundary

The CRM application shell and shared React packages remain in place for other applications. Fund Tracker no longer imports React or React DOM in its presentation bundle. Existing HTML-rendered finance detail, voucher editor, and secondary view surfaces are still rendered by the legacy Fund Tracker controller and string-template modules in this first migration slice. They remain functional while their Solid component replacements are completed; this revision must not be described as the entire application migration.

## Preserved behavior

No SQL, Supabase migration, role, permission, financial authorization, amount threshold, approval transition, transfer persistence, liquidation deadline, accounting, voucher, or attachment contract is changed.

## Required acceptance

1. npm ci installs the committed lockfile.
2. npm run build:fund-tracker-solid creates the self-contained Solid bundle and stylesheet with no React/React DOM imports.
3. npm run typecheck:fund-tracker-solid passes.
4. Existing Fund Tracker domain, navigation, finance workflow, approval-card, attachment, and responsive browser tests pass.
5. Native controller and Solid presentation retain equivalent visible request rows, status labels, actions, and Finance/GM state.
6. The production asset packager includes the exact generated Solid JS/CSS files.
7. Active/archive and independent register-company filters preserve URL state and do not change the requesting company.
8. Solid and native presentations show equivalent deadline alerts and signed aging placement without duplicate banners.

## Remaining migration work

Convert the voucher/accounting editor, liquidation/attachment dialogs, company profiles, comments, notifications, and remaining company navigation into Solid components. Move view-local presentation state and event handling into Solid while keeping existing domain services and signed controller operations as the authoritative business layer. Remove the legacy string-rendering fallback only after those surfaces pass parity and responsive acceptance.

## CP-FRT-SOLIDJS-01A.4 — Request wizard and recipient selection

- SolidJS owns the three wizard pages, step signal, keyed expense-row rendering, recipient inputs, QR controls, and draft restoration of expense rows.
- Native fallback is retained. The optional Solid bundle is prepared before opening a modal; the live form body is mounted before edit hydration, repeat/draft recovery, or recipient and PO picker binding. On a failed mount, restore the original native nodes before attaching controllers.
- Page changes hide rather than replace inputs; selected saved recipients and browser File objects survive navigation. Edit row IDs stay attached to retained row nodes.
- Shared browser constraint validation, request name generation, exact decimal calculations, FormData collection, local-draft privacy, signed recipient and QR operations, PO lookup, and submission/duplicate handling remain authoritative and are not duplicated.
- Packaged Worker Chromium acceptance exercises native and Solid creation with the same synthetic payload, required fields, adding/editing/removing expense rows, recipient save/selection, file retention, QR upload, edit identities, and viewport bounds. Existing browser matrix covers desktop, tablet, and mobile.
- Qualification is pending until the new exact-head typecheck, build, browser regression, and required GitHub Actions checks pass. No production financial records, schema, or permissions changed.
