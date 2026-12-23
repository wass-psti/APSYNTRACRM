# CP-FT-REACT-01A — FuelTrack+ React Application Foundation

## Objective

Move the FuelTrack+ application shell and section navigation to React while retaining the existing signed CRM runtime, board projections, business operations, and route contracts.

## Scope delivered

- Added a dedicated React host for FuelTrack+ using the repository's existing React 19, Vite, and shared React host adapter.
- Moved the application header, signed-session status, read-only preflight control, and seven-section navigation into a React component.
- Kept the existing hash routes and all seven canonical sections: Dashboard, Analytics, All Requests, New Fuel Request, Approvals, LightFuels, and Activity.
- Preserved the existing page renderers as a compatibility bridge. Their output remains escaped by the existing renderer and their delegated CRM actions remain connected to the current application event handlers.
- Added same-user/workspace host reuse, disposal on route/session changes, stale asynchronous mount protection, and a native-renderer fallback if the React bundle or stylesheet cannot load.
- Added a dedicated Vite library build and included the generated host JavaScript and stylesheet in the Cloudflare runtime package.
- Added responsive, scoped React shell styling while retaining the existing theme colors and page design. Existing light/dark theme behavior, EN/TL localization, ARIA landmarks, keyboard navigation, and reduced-motion preferences remain authoritative. No additional UI framework or dependency was introduced.

## Explicitly unchanged

- No Supabase migrations, RPCs, tables, data, or storage objects.
- No new authentication provider, role, permission, or authorization rule.
- No changes to approval, request submission, refueling, receipt, activity, or export business operations.
- No changes to the #/fueltrack route contract or native application board.
- Existing Admin, PumpAttendant, and User presentation/visibility, request lifecycle, board integration, and fleet filters remain owned by the current application; no new role or permission rules are introduced.
- Analytics remains Overview, Fuel Price, Efficiency, Frequency, Requestors, and Odometer; Service and Receipts remain excluded.
- No fabricated records or dashboard values.
- No gradient descent, model training, parameter updates, or training-related dependencies.

## Acceptance criteria

| ID | Measurable outcome |
|---|---|
| M1 | A React root mounts the FuelTrack+ application shell using the existing signed CRM runtime. |
| M2 | All seven existing sections render navigation links to their existing canonical hash routes. |
| M3 | The active tab is derived from the current section and exposes aria-current="page". |
| M4 | Same-workspace renders update the existing React root without remounting; route/session changes dispose it. |
| M5 | Failed or stale React bundle loads retain the existing renderer as a compatibility fallback. |
| M6 | The production package builds and includes the FuelTrack React host JavaScript and CSS. |
| M7 | Existing business handlers, backend contracts, and data records remain unchanged. |

## Migration boundary

This stage establishes React ownership of the FuelTrack+ application shell. The seven page bodies still use the existing renderer during the transition. They will be migrated into React components in the subsequent milestones; the legacy renderer is not considered retired by this stage.

## Next implementation

**CP-FT-REACT-01B — Dashboard and Analytics React migration**

- Convert Dashboard and Analytics page bodies into typed React components.
- Preserve the existing signed and board-only data projections.
- Retain chart values, filter state, export actions, loading states, and unavailable-data messaging.
- Acceptance: both pages render through React without legacy HTML injection; their existing routes, data projections, and actions remain unchanged.
