# APSYNTRA CRM React and Three.js migration

## Direction

Use React and TypeScript for accessible controls, navigation, forms and tables. Use Three.js for a visual with a reason to be spatial, not as an application framework or a replacement for semantic HTML. Use the existing Lucide library for icons. Add libraries against a measured need, not by count. Keep signed domain clients, server authorization and public deployment behavior unchanged.

## First release

The Overview renders its existing signed dashboard immediately. A React/Three.js scene adds a decorative workspace illustration for supported desktop users after idle, with no animation loop, network data, input capture or new role checks. The existing artwork and controls remain available on phones, under reduced motion, when data saving is requested, or when WebGL cannot render. Only the visible dashboard can request the local 3D bundle. It is disposed when the route leaves and reuses the attached host when the shell preserves its DOM.

Measure: no initial Three.js request; a 240 KB compressed scene budget; no change in dashboard actions, keyboard operation, or accessible names; no production-record writes. Verify desktop rendering, context loss and route detach, phone and reduced-motion no-load, unsupported WebGL fallback, and exact hosted bytes for the new assets. Roll out only through green exact-head CI and the existing serialized deployment.

## Remaining migration

1. Replace the still-shipped Fund Tracker SolidJS views with React, beginning with a read-only presentation, then registry and filters, then approval, wizard, liquidation and voucher interactions. Remove Solid tooling only when no entry or tests still depend on it. Verify WAO/WASS/PSTI signed workflow parity including submitted values and attachment readback before rollout.
2. Replace remaining legacy app and shell DOM renderers in small slices using the existing React adapters where available. Use a route-to-renderer inventory so mixed applications are never counted as fully React. Verify direct routes, saved links, keyboard/mobile operation and the current role matrix for each slice.
3. Add Three.js only to appropriate visual surfaces across the apps. Never make routine work, authorization or fallback depend on WebGL. Maintain direct-to-main delivery after each slice clears its verified gates; retain standalone Boards and their workflows.

## CP-CRM-REACT-THREE-01A.1 — Fund Tracker Executive Dashboard (M1)

- Replaced the Executive Dashboard presentation and its status, category, trend and liquidation-aging charts with a React 19 component.
- Retained the existing money.ts functions for exact decimal-string and BigInt financial calculations; no finance RPC, data projection, approval workflow, database schema or permission behavior changed.
- Kept the existing SolidJS host as the transitional lifecycle owner for the remaining Fund Tracker views. The Executive Dashboard is mounted and updated through the existing React host adapter and is disposed with its parent view.
- Reused the existing React/Lucide dependencies and the current dashboard CSS. No new dependency or Three.js runtime was added to this data presentation.
- Kept the React dashboard in its own lazy-loaded bundle so the ordinary register does not download the executive charts or the request wizard. The new asset is included in the Cloudflare package and exact-byte release inventory.
- Added a browser acceptance harness for WAO, WASS and PSTI covering dashboard updates, exact financial values, zero-data states, category rendering, chart semantics, aging availability and untrusted category text.
- Added the React dashboard build and acceptance to the APSYNTRA frontend workflow and updated host asset cache versions.
- M1 exit requires: React dashboard mount/update/dispose, 17 browser assertions across three company fixtures, existing Solid host and finance regression suites, TypeScript checks, and exact-head CI. Production promotion remains subject to the normal batch release and hosted verification.

## CP-CRM-REACT-THREE-01A.1 — Registry and Filters (M2)
- Migrated the active Fund Tracker request registry, row actions, sort controls, selection, archive list and filters to React components in the existing lazy-loaded React UI bundle.
- Kept the native form field names, submit behavior and delegated action attributes so the existing CRM controller continues to own filter submission, filing, request detail, archive, restore, delete, bulk approval, batch liquidation and pagination.
- Preserved the existing signed registry projection, company-scoped request rows, role display, amount formatting and sorting functions. No RPC or authorization behavior was changed.
- Preserved the SolidJS host lifecycle and native/Solid fallback components while the React registry and filters load. The React bundle remains lazy-loaded and shared with the Executive Dashboard.
- Added browser acceptance for two-row registry rendering, filter FormData contract, sorting, row selection, archive presentation, restore/delete action wiring and responsive dashboard/registry viewports.
- M2 exit requires the registry browser acceptance, all existing Fund Tracker unit tests, TypeScript checks, exact release asset inventory and exact-head CI.

## CP-CRM-REACT-THREE-01A.1 — Request Detail (M3)
- Migrated the request-detail presentation, approval/transfer cards, activity timeline, discussion display and section navigation to React.
- Preserved the existing approval-stage projection, workflow progress projection, bank-execution evidence, audit/comment readers and attachment metadata.
- Preserved every delegated action name and request ID field for Finance approval, GM release, bank execution, voucher, liquidation, audit export, comments, mentions and attachments.
- The React detail is loaded only when a request is selected. The existing Solid detail remains available as a fallback if the React bundle cannot load.
- Added browser acceptance for pending-finance presentation, information fields, balance, approval controls, transfer confirmation, activity, comments, navigation focus, unavailable detail and loading states.
- M3 exit requires the detail browser acceptance, existing detail/approval/liquidation tests, TypeScript checks, exact release asset inventory and exact-head CI.

## CP-CRM-REACT-THREE-01A.1 — Manual and OPEX Analytics (M4)
- Migrated the Fund Tracker user manual and OPEX analytics presentation to React, including comparative trends, category bars, department matrix, burn-rate chart, liquidation aging and intercompany exposure/settlement tables.
- Reused the exact-decimal money utilities and existing OPEX/intercompany projections. Existing CSV downloads, range selection, delegated intercompany actions and role-dependent presentation remain connected to the existing host.
- Kept the existing SolidJS and native views as recoverable fallbacks. Manual and OPEX React modules load only when those views are opened.
- Added browser acceptance for the manual content and mobile layout, OPEX metrics/charts, department totals, date presets, intercompany matrices, loan and obligation actions, and unavailable-ledger recovery.
- M4 exit requires the manual/OPEX browser acceptance, full Fund Tracker regression suite, TypeScript checks, release packaging and exact-head CI.

## CP-CRM-REACT-THREE-01A.1 — Tracker Overview (M5)
- Migrated the Fund Tracker overview toolbar, company selector, deadline banner, KPI cards, status distribution, status comparison and filter-panel composition to React.
- Connected the React overview directly to the shared React filter form and retained the existing native delegated actions for new requests, notifications, activity, archive, company selection, import, refresh, status filters and CSV export.
- Preserved the existing Solid/native overview as a recovery fallback. The React overview and registry share the same lazy-loaded bundle.
- Extended browser acceptance to verify the overview and registry render together, deadline alerts, company selection, metrics, charts, filters, sorting, selection and archive state.

## CP-CRM-REACT-THREE-01A.1 — React Host Integration (M6)
- Updated the existing native browser acceptance harness to build and load the React dashboard bundle when it mounts the Solid host directly. This preserves the same host contract used by the production loader and prevents a false missing-loader failure in browser regression.
- Removed the extra table marker from the React registry host container so the existing one-table DOM contract remains exact; the actual React table retains its legacy marker for CSS and delegated browser compatibility.
- Re-ran the native Chromium acceptance against the production-built Solid host plus React dashboard bundle. Verified active/archive views, company filtering, deadline ordering, all approval-stage projections and existing approval-card delegated payloads.
- M6 exit requires the four React-specific browser suites, native Chromium parity, full frontend regression, exact Cloudflare asset packaging, signed hosted acceptance and exact-head CI.

## CP-CRM-REACT-THREE-01A.1 — Worker Browser Parity (M6.1)
- Matched the React status legend and comparative chart axis to the existing native projection, including the original nice-step calculation and tick labels. Removed the duplicate status-filter legend.
- Preserved the existing detail-navigation marker and filter draft state when host snapshots update.
- Kept the React loader in the host's update projection and supplied it to the direct-mount browser fixture. The legacy browser harness now waits for the asynchronous React overview, registry and detail views before comparing their content and actions.
- Verified the exact local Worker browser acceptance: 16 presentations, 12 role fixtures, 10 filter fixtures, and eight desktop/tablet/mobile light/dark combinations. All passed; median mount times were 7.05–7.80 ms.

## CP-CRM-REACT-THREE-01A.1 — CI Browser Runtime Compatibility (M6.2)
- The shared frontend workflow installs a system Chromium executable for its browser lanes. The four React browser acceptance scripts now accept the existing CHROME_BIN override, and the Fund Tracker source-contract workflow exports the installed executable before running them.
- This removes the Playwright browser-cache assumption without adding a browser download, dependency, skipped test, or reduced assertion.
- Rebuilt the Solid host and React dashboard/wizard bundles; all four React acceptance suites passed locally (17 dashboard, 28 registry, 19 detail, 25 manual/OPEX assertions). ESLint and JavaScript syntax checks passed.
