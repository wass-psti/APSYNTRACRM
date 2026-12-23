# CP-FT-REACT-02A — Complete FuelTrack+ React UI/UX Modernization

## Objective
Complete the native React migration of all seven FuelTrack+ workspaces and deliver a consistent professional interface across desktop, tablet and mobile.

## Scope
- M1: Native React Approvals queue, metrics, request context, rejection reason input and existing approve/reject actions.
- M2: Native React LightFuels queue, completed transactions, receipt actions, two-stage refueling dialog and existing form fields.
- M3: Native React Activity timeline, daily metrics, event filters, search, expansion, hourly chart and audit export.
- M4: Unified shell and visual system across Dashboard, Analytics, All Requests, New Fuel Request, Approvals, LightFuels and Activity.
- M5: Responsive browser acceptance at 1440, 768, 390 and 360 CSS pixels; light/dark themes; focus and reduced-motion support.
- M6: Preserve all seven routes, data-action contracts, element IDs, form names, event delegation and deep links.
- M7: Type-check, build, regression, Chromium acceptance, merge to public main, and verify the existing production deployment path.

## Technical decisions
- Reuse existing signed FuelTrack snapshots and the existing approval, LightFuels and activity projection functions.
- Render operational sections with native React elements. Keep legacy markup only as the existing React-mount fallback.
- Preserve existing CRM event handlers, decision mutations, receipt-storage client, request revisions and signed form submission contract.
- No database migrations, RPC changes, new dependencies, roles, permission rules or unrelated security work.
- No gradient descent, backpropagation, model training, fine-tuning or model-parameter update path is introduced.

## Measurable acceptance
1. All seven sections render with `data-fueltrack-renderer="react"`; M1–M3 do not use the legacy bridge in normal operation.
2. Approvals renders the verified queue, daily metrics, request details and existing approve/reject controls.
3. LightFuels renders verified queue and completed records, receipt actions, and the original two-stage refueling form with unchanged IDs and field names.
4. Activity renders the signed event page, Manila-local daily counts, search, event filters, expansion, hourly chart and export.
5. Existing model validation and role behavior remain unchanged; no totals are inferred from Board items.
6. Responsive browser acceptance passes at 1440, 768, 390 and 360 CSS pixels without page-level horizontal overflow.
7. TypeScript, React bundle build, frontend regression tests, existing FuelTrack browser acceptance and new seven-section Chromium acceptance pass.
8. Acceptance tests create no production records.
9. Repository remains public and inference-only architecture remains unchanged.
