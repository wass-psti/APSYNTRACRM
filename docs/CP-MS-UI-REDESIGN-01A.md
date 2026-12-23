# CP-MS-UI-REDESIGN-01A | Material Sourcing

## Assessment and decisions

The signed CRM shell owns routing, the role projection, loading, focus handoff and delegated actions. The loaded register has a route-local React renderer and a native fallback. The native renderer also owns Add Material, and existing controllers own the detail drawer, requests, quote/pricing, supplier references, archive and import/batch tools. Before the redesign, both register renderers duplicated action eligibility and mixed navigation with administrative actions. The narrow table pinned both Part number and Created, obscuring much of the scrollable area. The overview metrics could only be viewed by horizontal scroll on narrow screens. Legacy form, request and drawer styles used inconsistent backgrounds, focus treatments and dark-theme colors.

The redesign shares action presentation between the renderers. It keeps the CRM sidebar and its collapse, search and route behavior, with mobile and collapsed-sidebar actions retained. The local action bar separates views from register tools. Metrics wrap, the dashboard can be expanded from Add Material, and only the material-name column is pinned on narrow layouts; desktop keeps both identity columns pinned. The form, drawer, supported request and procurement panels, and import/batch dialogs use the existing Material Sourcing palette with consistent focus and spacing. The form associates help text with controls and preserves the existing parser and submission controller.

The route retains its React and TypeScript build boundary. Its React controls reuse the existing shadcn/ui Button and named Lucide icons; the DOM renderer uses the existing Lucide registry. Route-owned CSS keeps native and React presentations aligned without adding a package, CSS reset, animation engine, runtime service or another board. Motion is limited to color and border transitions and honors reduced motion.

## Changed sources

| Area | Files |
| --- | --- |
| Route integration and cache invalidation | `index.html`, `frontend/app.js`, `frontend/material-sourcing-react-host.js` |
| Shared action presentation and native register | `frontend/apps/MaterialSourcing/presentation.js`, `native-screen.js`, `native-screen.css` |
| React register | `ui/MaterialRegistry.js`, `ui/components/RegistryMetrics.js`, `ui/components/MaterialIcon.tsx`, `tsconfig.json` |
| Forms, requests and overlays | `frontend/material-sourcing-add-material.js`, `frontend/apps/MaterialSourcing/request-lifecycle-ui.js`, `request-lifecycle.css`, route stylesheet |
| Qualification | `scripts/cp-ms-crm-03-browser.mjs`, `scripts/pages-smoke.mjs`, `frontend/tests/cloudflare-production-build.test.mjs`, `frontend/tests/cp-crm-fe-mod-02a-react.test.mjs`, `material-sourcing-request-lifecycle.test.mjs` |

No database, authorization, calculation, schema, write, transport or workspace changes were made. Add Material for an existing Requestor still uses the create-only policy from #1535. No real records are needed for fixture acceptance.

## Verification and release gates

1. Pass repository lint, type check, static-source check, production build and frontend regressions.
2. Pass native browser workflows with synthetic rows: routes, filter and sort, public CSV, load costs, archive/restore, import, batch, RFQ, supplier references, and existing save recovery. Test Admin and Requestor Add Material without creating live records. Confirm all five protected form fields absent for Requestors and existing operational controls remain in place.
3. At 1440/834/390/320 px in both themes, assert no page-level horizontal overflow or clipped form controls. Confirm the register retains its own horizontal scroller and on compact widths keeps just the material name pinned. Confirm the primary action contrast is at least 4.5:1.
4. Verify the production package and React/native parity. Use the default Cloudflare release path after qualifying CI. Read back the deployed assets and verify signed browser navigation and rendering when an authorized account is available. Production Requestor session and actual create acceptance are separate from hosted fixture coverage; do not claim either from deployment alone.
